"""Generate a landmark study from Putnik's populated ZX Spectrum Issue 4B photo.

Usage: python measure_zx_issue4b_memory.py original.jpg > zx-issue4b-memory-study.json
Needs Pillow. Points are optical landmarks; do not use as drill artwork.
"""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from statistics import mean, median
from sys import argv
import json

from PIL import Image

SHA256 = "0d2f64a6f5e7066df67222fd1d15f55f88434cd72a69a6d14bd290e72419eb3a"
URL = ("https://k1.spdns.de/Vintage/Sinclair/82/Sinclair%20ZX%20Spectrum/"
       "PCB%20Images%20%28orthogonal%29/XL/"
       "ZX%20Spectrum%20PCB%20issue%204B%20%5BPera%20Putnik%5D%20wHS.jpg")

# All coordinates are x-right, y-down on the original 2492×1570 image.
# TE = upper visible DIP end, BE = lower visible DIP end. These are visible
# package/lead landmarks, not CAD or assumed hidden pad positions.
IC = [
    ("IC13", (62,1207,131,1427), (55,1216), (53,1417)),
    ("IC12", (184,1207,251,1427), (175,1215), (174,1417)),
    ("IC11", (303,1207,371,1427), (295,1216), (295,1417)),
    ("IC10", (425,1207,492,1427), (415,1216), (416,1417)),
    ("IC9", (545,1207,612,1427), (537,1217), (536,1418)),
    ("IC8", (665,1207,732,1427), (656,1218), (656,1419)),
    ("IC7", (785,1207,853,1427), (776,1217), (776,1419)),
    ("IC6", (905,1207,975,1427), (896,1216), (896,1418)),
    ("IC18", (1311,1207,1379,1427), (1301,1216), (1301,1418)),
    ("IC17", (1431,1207,1499,1427), (1422,1216), (1422,1418)),
    ("IC16", (1551,1207,1618,1427), (1542,1216), (1542,1418)),
    ("IC15", (1671,1207,1737,1427), (1662,1216), (1662,1418)),
    ("IC22", (1371,882,1440,1104), (1449,896), (1449,1094)),
    ("IC21", (1491,882,1560,1104), (1568,897), (1568,1095)),
    ("IC20", (1611,882,1680,1104), (1688,898), (1688,1096)),
    ("IC19", (1731,882,1800,1104), (1808,897), (1808,1096)),
]
CAP = [
    ("C5", (237,1465), (205,1452,271,1481)),
    ("C6", (476,1469), (444,1454,510,1486)),
    ("C7", (717,1469), (685,1454,748,1485)),
    ("C8", (958,1470), (926,1455,991,1486)),
    ("C56", (1327,1469), (1296,1455,1359,1485)),
    ("C55", (1512,1469), (1481,1455,1543,1485)),
    ("C64", (1687,1469), (1656,1455,1719,1485)),
]


def run(data):
    if sha256(data).hexdigest() != SHA256:
        raise ValueError("Unexpected donor bytes")
    image = Image.open(BytesIO(data)).convert("RGB")
    if image.size != (2492,1570):
        raise ValueError("Unexpected donor dimensions")
    px = image.load()
    # Local scale from the eight 4116 and eight TMS4532 DIP16
    # lead rows, mechanically nominal 0.100 inches between adjacent leads.
    pitches = [(be[1] - te[1]) / 7 for _, _, te, be in IC]
    scale = median(pitches) / 2.54
    if max(pitches) - min(pitches) > .7:
        raise ValueError("Pin pitch no longer consistent across bank")
    # Datum is the centre of the lower-left board mount hole in this donor
    # view; retain pixel position as authoritative for the viewing model.
    datum = (26,1511)

    def mm(box):
        x1,y1,x2,y2 = box
        return [round((x2-x1)/scale,2),round((y2-y1)/scale,2)]

    def pixel_mean(box):
        return [round(mean(channel),1) for channel in zip(*image.crop(box).get_flattened_data())]

    parts = []
    for ref, bounds, start, end in IC:
        x1,y1,x2,y2 = bounds
        centre = ((x1+x2)/2,(y1+y2)/2)
        cx,cy = map(int,centre)
        grey = pixel_mean((cx-8,cy-8,cx+8,cy+8))
        if max(grey) > 117 or max(grey)-min(grey)>27:
            raise ValueError(f"{ref}: centre not on observed dark DIP body: {grey}")
        for x,y in (start,end):
            bright = max(min(px[a,b]) for a in range(x-9,x+10) for b in range(y-9,y+10))
            if bright < 126:
                raise ValueError(f"{ref}: expected a reflective lead endpoint")
        parts.append(dict(ref=ref, kind="DIP16", observedMarking="4116" if int(ref[2:])<=13 else "TMS4532-15NL3",
                          bodyBoundsPx=bounds,
                          centrePx=centre, projectedBodyExtentsMm=mm(bounds),
                          leadSpanEndpointsPx=[start,end]))
    for ref,(x,y),bounds in CAP:
        reddened = sum(1 for r,g,b in image.crop((x-22,y-8,x+23,y+9)).get_flattened_data()
                       if r>125 and r-g>26 and r-b>26)
        if reddened<100:
            raise ValueError(f"{ref}: red banded axial capacitor absent")
        parts.append(dict(ref=ref,kind="axial capacitor",bodyBoundsPx=bounds,
                          centrePx=[x,y],projectedBodyExtentsMm=mm(bounds)))
    return dict(schemaVersion=1, target="Putnik populated ZX Spectrum 48K Issue 4B",
                donor=dict(url=URL, sha256=SHA256, imagePx=image.size),
                frame="Native photo coordinates; x right, y down. Mm extents are projected only. No heights, mounting dimensions, traces, passive values or occluded parts inferred.",
                datumPx=datum, nominalDIPPitchMm=2.54, localPxPerMm=round(scale,4),
                leadPitchRangePx=[round(min(pitches),4),round(max(pitches),4)], parts=parts)


if __name__ == "__main__":
    print(json.dumps(run(Path(argv[1]).read_bytes()), indent=2))
