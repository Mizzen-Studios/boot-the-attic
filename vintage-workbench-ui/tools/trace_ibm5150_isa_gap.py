"""Measure observed front-face ridges in an original IBM 5150 ISA gap.

python trace_ibm5150_isa_gap.py german-original.jpg > isa-optical.json
Requires NumPy, Pillow and Shapely. No pins, nets, unseen copper, or scale inferred.
"""
import hashlib
import io
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from shapely.geometry import Polygon

PIN = '2b0e39a51ebef394f292f331ddbb362af86ad5e6c0e94b1dab20427a21710a38'
URL = 'https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg'
STARTS = (653,666,679,692,705,718,731,743,757,770,782,796,809)
Y0, Y1 = 1245, 1320
LEVELS = (.40, .50, .60)


def extract(jpeg):
    if hashlib.sha256(jpeg).hexdigest() != PIN:
        raise ValueError('Expected the pinned German 5150 photograph')
    with Image.open(io.BytesIO(jpeg)) as image:
        if image.size != (3206,2294):
            raise ValueError('Unexpected donor size')
        r,g,b = np.moveaxis(np.asarray(image.convert('RGB'),dtype=float),-1,0)
    signal = g+b-.8*r
    segments, polys = [], []
    for index, start in enumerate(STARTS, 1):
        centres, contrast = [], []
        edges = {level:([],[]) for level in LEVELS}
        x = start
        for y in range(Y0,Y1):
            row = signal[y]
            x += int(np.argmax(row[x-3:x+4]))-3
            left_bg = float(np.median(row[x-6:x-4]))
            right_bg = float(np.median(row[x+5:x+7]))
            prominence = float(row[x]-max(left_bg,right_bg))
            if prominence < 62:
                raise ValueError(f'Contact-like or weak ridge {index} at {(x,y)}')
            centres.append([x,y])
            contrast.append(prominence)
            for level in LEVELS:
                sides = []
                for sign,bg in ((-1,left_bg),(1,right_bg)):
                    boundary = bg+level*(row[x]-bg)
                    for n in range(1,7):
                        inner, outer = row[x+sign*(n-1)],row[x+sign*n]
                        if outer < boundary <= inner:
                            fraction = (inner-boundary)/(inner-outer)
                            sides.append([x+sign*((n-1)+float(fraction)),y])
                            break
                    else:
                        raise ValueError(f'Open ridge border {index} at {(x,y)}')
                for edge,point in zip(edges[level],sides):
                    edge.append(point)
        shape_ranges = []
        for level in LEVELS:
            left,right = edges[level]
            shape = Polygon(left+list(reversed(right)))
            if not shape.is_valid:
                raise ValueError(f'Crossing profile for {index}')
            shape_ranges.append(shape)
        shape = shape_ranges[1].simplify(.32,preserve_topology=True)
        clearance = min((other.distance(shape_ranges[0]) for other in polys),default=None)
        if clearance is not None and clearance < 3:
            raise ValueError(f'Non-independent path {index}')
        polys.append(shape_ranges[0])
        segments.append(dict(id=f'isa-gap-{index:02}',
            ringPx=[[round(x,3),round(y,3)] for x,y in shape.exterior.coords],
            startCenterPx=centres[0],endCenterPx=centres[-1],
            crossSections=len(centres),minRidgeContrast=round(min(contrast),2),
            areaPxByThreshold=[round(p.area,3) for p in shape_ranges],
            minSpaceToPreviousPx=round(clearance,3) if clearance is not None else None))
    return dict(schemaVersion=1,target='IBM 5150 early 16–64 KiB, visible component-side ISA inter-slot spans',
        donor=dict(url=URL,sha256=PIN,sizePx=[3206,2294],credit='German',license='CC BY-SA 3.0'),
        coordinateSystem='Original full-resolution photo pixels, x right and y down',
        thresholds=LEVELS, scope='Visible ridge spans only, clipped before the connector ends. Geometry and layer depths under packages and solder mask, net identities, and fabrication dimensions are not established.',
        segments=segments)


if __name__ == '__main__':
    print(json.dumps(extract(Path(sys.argv[1]).read_bytes()),ensure_ascii=False,indent=2))
