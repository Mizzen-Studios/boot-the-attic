"""Extract three visible component-side trace segments from an original Issue 4B.

Usage: python trace_zx_issue4b_ic6.py putnik.jpg > zx-issue4b-ic6-copper.json
Requires Pillow and Shapely. Optical masks only, not electrical net or fab data.
"""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys

from PIL import Image
from shapely.geometry import LineString, Point, box
from shapely.ops import unary_union

SHA = "0d2f64a6f5e7066df67222fd1d15f55f88434cd72a69a6d14bd290e72419eb3a"
URL = ("https://k1.spdns.de/Vintage/Sinclair/82/Sinclair%20ZX%20Spectrum/"
       "PCB%20Images%20%28orthogonal%29/XL/"
       "ZX%20Spectrum%20PCB%20issue%204B%20%5BPera%20Putnik%5D%20wHS.jpg")
# Hand-selected corridors contain only clearly visible pale metal strips east of
# IC6. Endpoints truncate before holes, lead bodies, silk, and obscured junctions.
REGIONS = {
    "ic6-east-upper": [(991,1271),(997,1272),(1003,1277),(1025,1298)],
    "ic6-east-middle": [(983,1285),(996,1285),(1000,1288),(1003,1293),(1003,1320),
                        (1006,1325),(1011,1328)],
    "ic6-east-lower": [(983,1314),(990,1316),(995,1320),(997,1324),(998,1329),
                       (1002,1334),(1006,1336)],
}
# At the lower end the final few pale pixels fade; do not chase foreground glare.
THRESHOLDS = (132, 137, 142)


def connected(points, seed):
    todo = [seed]
    seen = {seed}
    while todo:
        x,y = todo.pop()
        for d in ((1,0),(-1,0),(0,1),(0,-1)):
            q = (x+d[0],y+d[1])
            if q in points and q not in seen:
                seen.add(q)
                todo.append(q)
    return seen


def extract(data):
    if sha256(data).hexdigest() != SHA:
        raise ValueError("Unexpected source photo digest")
    im = Image.open(BytesIO(data)).convert("RGB")
    if im.size != (2492,1570):
        raise ValueError("Unexpected photo dimensions")
    px = im.load()
    records, outlines = [], []
    for name, anchors in REGIONS.items():
        line = LineString(anchors)
        xmin,ymin,xmax,ymax = (int(v) for v in line.bounds)
        corridor = line.buffer(3.2, cap_style=2)
        ranges = []
        for t in THRESHOLDS:
            candidates = set()
            for y in range(ymin-4,ymax+5):
                for x in range(xmin-4,xmax+5):
                    r,g,b = px[x,y]
                    if (r+g+b)/3 >= t and max(r,g,b)-min(r,g,b) <= 55 and corridor.covers(Point(x,y)):
                        candidates.add((x,y))
            if not candidates:
                raise ValueError(f"{name}: no contrasting pixels")
            start = Point(anchors[0])
            seed = min(candidates,key=lambda p:(start.distance(Point(p)),p))
            keep = connected(candidates,seed)
            if any(min(Point(a).distance(Point(p)) for p in keep) > 4.5 for a in anchors):
                raise ValueError(f"{name} at {t}: only a fragment of the trace survived")
            ranges.append(keep)
        p = unary_union([box(x-.5,y-.5,x+.5,y+.5) for x,y in sorted(ranges[1])])
        if p.geom_type != "Polygon" or not p.is_valid or p.interiors:
            raise ValueError(f"{name}: unexpected outline shape")
        sizes = list(map(len,ranges))
        if min(sizes)<line.length*1.8 or max(sizes)/min(sizes)>1.55:
            raise ValueError(f"{name}: implausible mask size or threshold sensitivity {sizes}")
        if any(p.distance(old)<1.0 for old in outlines):
            raise ValueError(f"{name}: touches another optical segment")
        outlines.append(p)
        points = [[round(x,2),round(y,2)] for x,y in p.simplify(.28,preserve_topology=True).exterior.coords]
        records.append(dict(id=name, guidancePx=anchors, ringPx=points, pixelCounts=sizes,
                            areaOverGuideLengthPx=round(sizes[1]/line.length,2)))
    return dict(schemaVersion=1, target="ZX Spectrum Issue 4B, component side beside IC6",
                donor=dict(url=URL,sha256=SHA,sizePx=im.size), paletteThresholds=THRESHOLDS,
                scope="Three non-clickable visible metal segments only. Endpoints, hidden connections, solder coating, net names, layer thickness and manufacture dimensions are not established.",
                segments=records)


if __name__ == "__main__":
    print(json.dumps(extract(Path(sys.argv[1]).read_bytes()), indent=2))
