"""Convert the pinned JACK 03 optical drawing to board-space contour rings.

Usage: python export_dmg_jack_03.py DMG-JACK-03.svg > contours.json
Requires svgpathtools and Shapely; see the PCB reconstruction audit.
Only the observed rear copper is emitted. Do not use as fabrication artwork.
"""
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

from shapely.geometry import Point, Polygon, box
from shapely.geometry.polygon import orient
from shapely.ops import unary_union
from svgpathtools import parse_path

SOURCE = '2064da2a734cb52ede6f0c6de3dc5296f1abc5fd28558db51da139b0c8e91e3f'
SVG = '{http://www.w3.org/2000/svg}'
LABEL = '{http://www.inkscape.org/namespaces/inkscape}label'
PX_PER_MM = 25.20  # provisional scale from original-jack footprint check
NATIVE_WIDTH = 1880
STUDY_THICKNESS_NM = 1_600_000  # rendering proxy, not measured
ORIGIN = (14, 18)

# View coordinates in the 1000 px-wide copy of the pinned stripped photograph,
# same reflected (component-side) X orientation as the upstream SVG.
OUTLINE = [(17, 62), (66, 18), (974, 18), (980, 30), (980, 216),
           (930, 219), (927, 389), (396, 390), (18, 388), (12, 377)]
# Solder-face centres and radii read from the actual stripped photograph.
ROUND_OPENINGS = [
 (454,55,12),(514,57,12),(578,55,12),(640,55,11),
 (716,73,12),(716,265,12),(794,74,12),(794,266,12),
 (599,136,12),(601,328,12),(945,57,12),(944,183,12),
 (871,234,12),(873,358,12),
 (269,178,23),(268,316,24),(481,266,63),
]
CLOSED_SLOTS = [(155,86,178,151),(234,75,300,98),(363,87,387,153)]
EDGE_CUTS = [(183,335,205,407),(385,339,408,407)]
GROUPS = {
 'SW': [(267,217),(842,145)],
 'GND': [(970,141),(1112,300)],
 'GND_OUT': [(327,591),(693,620),(1114,650)],
 'R_IN': [(1087,142),(1487,169)],
 'R_FILT': [(1483,526),(1636,467)],
 'R_OUT': [(1612,693),(471,211)],
 'L_IN': [(1205,142),(1339,166)],
 'L_FILT': [(1759,340),(1336,527)],
 'L_OUT': [(1771,144),(652,229)],
}
# Samples above are exact values used in prior nine-net verification. Do not
# treat them as mechanical centres or assign them to an alternative revision.
OFFSET = complex(-5.9504326, 10.044748)


def manual_body():
    void = [Point(x,y).buffer(r, quad_segs=16) for x,y,r in ROUND_OPENINGS]
    void += [box(*rect) for rect in CLOSED_SLOTS + EDGE_CUTS]
    notch = box(0,203,91,300).union(
        Point(91,251.5).buffer(48.5, quad_segs=16))
    return Polygon(OUTLINE).difference(unary_union([*void, notch]))


def traced_poly(element):
    rings = []
    for path in parse_path(element.attrib['d']).continuous_subpaths():
        if not path.isclosed():
            raise ValueError('Open source path')
        points = []
        for segment in path:
            # Linear segments are exact. Sample curves at roughly 3 source px.
            count = 1 if segment.__class__.__name__ == 'Line' else max(4, int(segment.length() / 3)+1)
            for i in range(count):
                p = (segment.point(i/count) + OFFSET) * (1000/NATIVE_WIDTH)
                points.append((p.real, p.imag))
        rings.append(Polygon(points))
    outer, *holes = rings
    if not all(h.within(outer) and h.exterior.is_ccw != outer.exterior.is_ccw for h in holes):
        raise ValueError('Unexpected SVG fill winding')
    poly = outer.difference(unary_union(holes))
    if not poly.is_valid:
        raise ValueError('Non-simple source polygon')
    return poly


def ring(coords):
    return [[round((x-ORIGIN[0])*1e6/PX_PER_MM),
             round((y-ORIGIN[1])*1e6/PX_PER_MM)] for x,y in list(coords)[:-1]]


def encode(poly):
    sets = [poly] if poly.geom_type == 'Polygon' else list(poly.geoms)
    res = []
    for shape in sets:
        if shape.is_empty or shape.geom_type != 'Polygon' or shape.area < 0.1:
            continue
        shape = orient(shape.simplify(0.13, preserve_topology=True), sign=1)
        res.append([ring(shape.exterior.coords), *(ring(h.coords) for h in shape.interiors)])
    return res


def construct(source):
    if hashlib.sha256(source).hexdigest() != SOURCE:
        raise ValueError('Expected the pinned JACK 03 trace drawing')
    root = ET.fromstring(source)
    traces = [g for g in root if g.get(LABEL) == 'Traces']
    if len(traces) != 1 or traces[0].get('transform') != 'translate(-5.9504326,10.044748)':
        raise ValueError('Unexpected trace frame')
    shapes = {p.get(LABEL):traced_poly(p) for p in traces[0].iter(SVG+'path')}
    if set(shapes) != set(GROUPS):
        raise ValueError('Expected nine PCB copper group names')
    for name, samples in GROUPS.items():
        for x, y in samples:
            pt = Point(x * 1000 / NATIVE_WIDTH, y * 1000 / NATIVE_WIDTH)
            if [n for n, p in shapes.items() if p.covers(pt)] != [name]:
                raise ValueError(f'Source pad mismatch: {name} at {x},{y}')
    body = manual_body()
    if body.geom_type != 'Polygon' or not body.is_valid or len(body.interiors) != 20:
        raise ValueError('Invalid laminate or wrong enclosed-hole count')
    for i,(name,poly) in enumerate(shapes.items()):
        if any(poly.intersection(other).area > 0.1 for other in list(shapes.values())[i+1:]):
            raise ValueError(f'Source overlap at {name}')
    # Report individual contours after clipping to the laminate and its holes.
    copper = {name:encode(poly.intersection(body)) for name,poly in shapes.items()}
    if any(len(v) != 1 for v in copper.values()):
        raise ValueError('Clipping split or lost a copper region')
    laminate_rings = encode(body)
    if len(laminate_rings) != 1 or len(laminate_rings[0]) != 21:
        raise ValueError('Lost a hole during export')

    def restore(rings):
        poly = Polygon(rings[0], rings[1:])
        if not poly.is_valid:
            raise ValueError('Quantization produced invalid rings')
        return poly

    laminate = restore(laminate_rings[0])
    exported = [restore(v[0]) for v in copper.values()]
    # 0.01 mm tolerance is only for independently simplified vector edges,
    # not a claim about the physical tolerances of the original hardware.
    if not all(laminate.buffer(10_000).covers(p) for p in exported):
        raise ValueError('Copper extends past the laminate or through a cutout')
    if any(p.intersection(q).area > 1_000_000 for i,p in enumerate(exported) for q in exported[i+1:]):
        raise ValueError('Exported copper groups overlap')
    return dict(schema='pcb-optical-contours-v1',coordinateUnit='nm',
                sourceSha256=SOURCE, thicknessNm=STUDY_THICKNESS_NM,
                curveToleranceNm=16000,
                opticalScope='Game Boy DMG JACK 03 bare board; original rear routing traced by Gekkio. Approximate dimensions and unmeasured laminate thickness; no front copper, fitted packages, solder or plating.',
                backCopperGroups={k:len(v) for k,v in copper.items()},
                opticalCredit='Gekkio, DMG-JACK-03.svg (CC BY 4.0), vector paths tessellated and clipped to a study outline.',
                opticalSource='https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK-03.svg',
                opticalLicense='https://creativecommons.org/licenses/by/4.0/',
                surfaces={'body':laminate_rings, 'backCopper':[p for group in copper.values() for p in group]})


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: export_dmg_jack_03.py DMG-JACK-03.svg')
    print(json.dumps(construct(Path(sys.argv[1]).read_bytes()),separators=(',',':')))
