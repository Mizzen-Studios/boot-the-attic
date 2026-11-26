"""Extract optical tantalum silhouettes from the pinned IBM 5150 donor.
Usage: python measure_ibm5150_cap_bodies.py dos.webp ibm5150-tantalums.json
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


def construct(donor, evidence):
    if hashlib.sha1(f"blob {len(donor)}\0".encode("ascii") + donor).hexdigest() != DONOR_BLOB:
        raise ValueError("Not the pinned donor")
    if evidence.get('donor', {}).get('gitBlob') != DONOR_BLOB:
        raise ValueError("Evidence refers to another donor")
    image = Image.open(io.BytesIO(donor)).convert('RGB')
    if image.size != DONOR_SIZE:
        raise ValueError("Unexpected image size")

    design, targets = [], []
    for (x, y), (u, v) in zip(CORNERS_PX, CORNERS_MM):
        design.extend([[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]])
        targets.extend([u,v])
    matrix = np.append(np.linalg.solve(design, targets), 1).reshape(3,3)

    def mm(points):
        a = np.column_stack([points, np.ones(len(points))]) @ matrix.T
        return a[:,:2] / a[:,2:]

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
        return mm(sorted(part))

    parts = []
    for part in evidence['parts']:
        x,y = part['bodyCenterPx']
        trials = [segment(x, y, chroma) for chroma in (21, 24, 27)]
        spans = np.array([np.ptp(t,axis=0) for t in trials])
        if (np.ptp(spans, axis=0)>1.7).any():
            raise ValueError(f"Threshold-sensitive body at {(x,y)}")
        parts.append(dict(railV=part['railV'], bodyCenterPx=[x,y],
                          bodyCenterMm=mm([(x,y)])[0].round(2).tolist(),
                          projectedExtentsMm=spans[1].round(2).tolist(),
                          thresholdSpanMm=np.ptp(spans,axis=0).round(2).tolist()))
    if len(parts) != 17 or len({tuple(p['bodyCenterPx']) for p in parts}) != 17:
        raise ValueError("Expected 17 distinct bodies")
    return dict(schemaVersion=1, donorGitBlob=DONOR_BLOB,
                nominalBoardMm=[279.4,215.9], referenceCornersPx=CORNERS_PX,
                scope="Optical XY viewing study; body shadows, lens skew, solder, lead pitch, height and clearance are not measured.",
                parts=parts)


if __name__ == '__main__':
    photo, ev = map(Path, sys.argv[1:])
    print(json.dumps(construct(photo.read_bytes(), json.loads(ev.read_text())), indent=2))
