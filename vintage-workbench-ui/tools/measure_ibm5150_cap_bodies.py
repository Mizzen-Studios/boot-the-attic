"""Extract optical tantalum silhouettes from the pinned IBM 5150 donor.
Usage: python measure_ibm5150_cap_bodies.py dos.webp ibm5150-tantalums.json [ibm5150-planar-top.json]
Uses Pillow and NumPy. Estimates in-plane footprint extents, not height.
"""
import hashlib
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

from register_ibm5150_tantalums import DONOR_BLOB, DONOR_SIZE

# Board datum from the four straight-edge intersections in donor pixels.
# Upper left and lower right are extrapolated across the small corner reliefs.
CORNERS_PX = [(15, 16), (945, 30), (942, 658), (15, 657)]
CORNERS_MM = [(0, 0), (279.4, 0), (279.4, 215.9), (0, 215.9)]


def board_projection(points):
    design, targets = [], []
    for (x, y), (u, v) in zip(CORNERS_PX, CORNERS_MM):
        design.extend([[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]])
        targets.extend([u,v])
    matrix = np.append(np.linalg.solve(design, targets), 1).reshape(3,3)

    a = np.column_stack([points, np.ones(len(points))]) @ matrix.T
    return a[:,:2] / a[:,2:]


def construct(donor, evidence, planar=None):
    if hashlib.sha1(f"blob {len(donor)}\0".encode("ascii") + donor).hexdigest() != DONOR_BLOB:
        raise ValueError("Not the pinned donor")
    if evidence.get('donor', {}).get('gitBlob') != DONOR_BLOB:
        raise ValueError("Evidence refers to another donor")
    image = Image.open(io.BytesIO(donor)).convert('RGB')
    if image.size != DONOR_SIZE:
        raise ValueError("Unexpected image size")

    def segment(x, y, chroma):
        # Chroma separation rejects green solder mask, while the connected
        # component touching the picked centre excludes nearby capacitors.
        pixels = image.load()
        def blue(a,b):
            r,g,c = pixels[a,b]
            return c > 110 and c-r >= 40 and c-g >= chroma
        window = {(a,b) for b in range(y-14,y+15)
                  for a in range(x-14,x+15) if blue(a,b)}
        if not window:
            raise ValueError(f"No blue pixels at {(x,y)}")
        seed = min(window, key=lambda p:(p[0]-x)**2 + (p[1]-y)**2)
        if abs(seed[0]-x) + abs(seed[1]-y) > 3:
            raise ValueError(f"No centre match at {(x,y)}")
        part, stack = {seed}, [seed]
        window.remove(seed)
        while stack:
            a,b = stack.pop()
            for p in ((a-1,b),(a+1,b),(a,b-1),(a,b+1)):
                if p in window:
                    window.remove(p)
                    part.add(p)
                    stack.append(p)
        if len(part) < 90 or any(abs(a-x)>=14 or abs(b-y)>=14 for a,b in part):
            raise ValueError(f"Ambiguous silhouette at {(x,y)}: chroma={chroma}, pixels={len(part)}")
        return board_projection(sorted(part))

    parts = []
    for part in evidence['parts']:
        x,y = part['bodyCenterPx']
        trials = [segment(x, y, chroma) for chroma in (21, 24, 27)]
        spans = np.array([np.ptp(t,axis=0) for t in trials])
        if (np.ptp(spans, axis=0)>1.7).any():
            raise ValueError(f"Threshold-sensitive body at {(x,y)}")
        parts.append(dict(railV=part['railV'], bodyCenterPx=[x,y],
                          bodyCenterMm=board_projection([(x,y)])[0].round(2).tolist(),
                          projectedExtentsMm=spans[1].round(2).tolist(),
                          thresholdSpanMm=np.ptp(spans,axis=0).round(2).tolist()))
    if len(parts) != 17 or len({tuple(p['bodyCenterPx']) for p in parts}) != 17:
        raise ValueError("Expected 17 distinct bodies")
    result = dict(schemaVersion=1, donorGitBlob=DONOR_BLOB,
                nominalBoardMm=[279.4,215.9], referenceCornersPx=CORNERS_PX,
                scope="Optical XY viewing study; body shadows, lens skew, solder, lead pitch, height and clearance are not measured.",
                parts=parts)


    if planar is not None:
        if planar.get("photo", {}).get("gitBlob") != DONOR_BLOB:
            raise ValueError("Planar package evidence comes from a different donor")
        def center(point):
            return board_projection([point])[0].round(2).tolist()
        banks = planar["ramBanks"]
        if [(b["bank"],len(b["parts"])) for b in banks] != [(0,9),(1,9),(2,9),(3,9)]:
            raise ValueError("Unexpected RAM bank layout")
        if sum(p["fitted"] for p in planar["romSocketCentres"]) != 5:
            raise ValueError("Expected five fitted ROMs")
        result["packages"] = dict(
            ram=[dict(bank=b["bank"], role=p["role"], mount=b["mount"], centerMm=center(p["px"]))
                 for b in banks for p in b["parts"]],
            rom=[dict(fitted=p["fitted"], centerMm=center(p["px"]))
                 for p in planar["romSocketCentres"]],
            isa=[dict(contacts=62, centerMm=center(p)) for p in planar["expansionSockets"]],
            scope="Optical XY centers only. Heights and package geometry in renderer are nominal display proxies.")
    return result


if __name__ == '__main__':
    photo, ev, *optional = map(Path, sys.argv[1:])
    planar = json.loads(optional[0].read_text()) if optional else None
    print(json.dumps(construct(photo.read_bytes(), json.loads(ev.read_text()), planar), indent=2))
