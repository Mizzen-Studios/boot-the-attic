"""Register visible component placement on the Gekkio Unit 1 DMG JACK 03.
Usage: python register_dmg_jack_03_parts.py populated-front.jpg contours.json JACK-03.svg DMG-JACK.kicad_sch JACK.net.xml
The XML is KiCad’s kicadxml netlist export of the pinned schematic.
Requires numpy. Package heights and case fit are not measured by this source.
"""
import hashlib
import json
from pathlib import Path
import sys
import xml.etree.ElementTree as ET

import numpy as np

from export_dmg_jack_03 import LABEL, ORIGIN, PX_PER_MM, SOURCE, SVG, traced_poly
from shapely.geometry import LineString, Point

PHOTO_SHA = "239ba3f28f709c9a7b17b2f9720bf4b14f0e26b8c0607c11d623cf92549d4157"
PHOTO_URL = "https://gbhwdb.gekkio.fi/static/dmg/gekkio-1_09_jack_board_front.jpg"
MANUAL = "https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf"

# [populated photo pixel, stripped composite copper-face pixel].
# Joint landmarks are labelled by component, not by electrical polarity.
FIT = {
    "upper chamfer start": ((69, 42), (66, 18)),
    "upper right corner": ((526, 44), (974, 18)),
    "lower right corner": ((501, 244), (927, 389)),
    "lower left edge": ((33, 246), (18, 388)),
    "L3 upper": ((335, 103), (599, 136)),
    "L1 lower": ((398, 172), (716, 265)),
    "C1 lower": ((510, 132), (944, 183)),
}
CHECK = {
    "L3 lower": ((338, 213), (601, 328)),
    "L1 upper": ((397, 69), (716, 73)),
    "L2 upper": ((435, 70), (794, 74)),
    "L2 lower": ((438, 172), (794, 266)),
    "C1 upper": ((510, 64), (945, 57)),
    "C2 upper": ((475, 157), (871, 234)),
    "C2 lower": ((477, 224), (873, 358)),
}
# Endpoints are of the visible axial body, not the pads. Capacitor bodies
# overhang the laminate. Both cap lead pairs bend out from one end.
PARTS = {
    "L1": ("axial choke", "3.3 µH", [(400, 95), (401, 138)], 28),
    "L2": ("axial choke", "3.3 µH", [(440, 95), (440, 140)], 28),
    "L3": ("axial choke", "3.3 µH", [(337, 128), (339, 175)], 29),
    "C1": ("radial electrolytic", "100 µF / 6.3 V", [(550, 97), (646, 100)], 61),
    "C2": ("radial electrolytic", "100 µF / 6.3 V", [(514, 188), (616, 187)], 65),
}
JACK = [(90, 78), (241, 76), (244, 143), (309, 143), (309, 211),
        (243, 211), (243, 267), (85, 267), (85, 211), (28, 212),
        (27, 144), (87, 143)]
# Visible centerlines, hand-digitized in the 670×312 component photo.
# Path order is optical upper/lower, not electrical pin order.
LEAD_CENTERLINES = {
    "L1": [[(397, 69), (401, 76), (402, 84), (403, 94)],
           [(398, 172), (401, 163), (402, 151), (403, 140)]],
    "L2": [[(435, 70), (438, 77), (439, 86), (440, 94)],
           [(438, 172), (439, 163), (440, 151), (440, 140)]],
    "L3": [[(335, 103), (338, 109), (339, 118), (340, 128)],
           [(338, 213), (339, 202), (339, 190), (339, 176)]],
    "C1": [[(510, 64), (514, 70), (519, 80), (525, 83), (536, 84), (549, 86)],
           [(510, 132), (514, 120), (517, 110), (523, 106), (536, 106), (548, 106)]],
    "C2": [[(475, 157), (479, 167), (483, 174), (490, 176), (502, 177), (514, 178)],
           [(477, 224), (480, 212), (485, 205), (492, 202), (505, 201), (514, 201)]],
}
TERMINALS = [(454, 55), (514, 57), (578, 55), (640, 55)]
# Physical pin identities are established by the copper group and schematic.
# The C1 + marking is next to the lower hole and C2 + next to the upper hole.
PINS = {
    "L1": (1, 2), "L2": (1, 2), "L3": (1, 2), "C1": (2, 1), "C2": (1, 2),
}
GROUP_NETS = {
    "L_FILT": "Net-(C1-Pad1)", "R_FILT": "Net-(C2-Pad1)",
    "L_IN": "/L_{IN}", "L_OUT": "/L_{OUT}",
    "R_IN": "/R_{IN}", "R_OUT": "/R_{OUT}",
    "SW": "/SW", "GND": "/GND", "GND_OUT": "/GND_{OUT}",
}
SCHEMATIC = "https://github.com/Gekkio/gb-schematics/blob/032eb9c2578125b157ab88048113b2d52663b819/DMG-JACK/DMG-JACK.kicad_sch"
SCHEMATIC_SHA = "a9d49301be0e04b2ce8f808d3be2b8acf062354e73ee29489e246c4d59778c11"


def net_validator(copper, schematic, netlist):
    if hashlib.sha256(copper).hexdigest() != SOURCE:
        raise ValueError("Expected the pinned JACK 03 trace drawing")
    if hashlib.sha256(schematic).hexdigest() != SCHEMATIC_SHA:
        raise ValueError("Expected the pinned JACK schematic")
    groups = [g for g in ET.fromstring(copper) if g.get(LABEL) == "Traces"]
    if len(groups) != 1 or groups[0].get("transform") != "translate(-5.9504326,10.044748)":
        raise ValueError("Unexpected JACK 03 copper frame")
    regions = {p.get(LABEL): traced_poly(p) for p in groups[0].iter(SVG+"path")}
    if set(regions) != set(GROUP_NETS):
        raise ValueError("Unexpected JACK 03 copper groups")
    root = ET.fromstring(netlist)
    nets = root.findall("./nets/net")
    if {n.get("name") for n in nets} != set(GROUP_NETS.values()) or len(nets) != 9:
        raise ValueError("Expected the nine nets in the pinned JACK schematic")
    pin_to_net = {}
    for net in nets:
        for node in net.findall("node"):
            key = (node.attrib["ref"], int(node.attrib["pin"]))
            if key in pin_to_net:
                raise ValueError(f"Duplicate schematic pin {key}")
            pin_to_net[key] = net.attrib["name"]

    def group_for(ref, pin, p):
        matches = [name for name, poly in regions.items() if poly.covers(Point(p))]
        if len(matches) != 1 or pin_to_net.get((ref, pin)) != GROUP_NETS.get(matches[0]):
            raise ValueError(f"Schematic/optical copper mismatch: {ref}.{pin}: {matches}")
        return matches[0]
    return group_for



def construct(photo, contours, copper, schematic, netlist):
    if hashlib.sha256(photo).hexdigest() != PHOTO_SHA:
        raise ValueError("Expected the pinned populated Game Boy JACK 03 photograph")
    if (contours.get("sourceSha256") != SOURCE or contours.get("schema") != "pcb-optical-contours-v1"
            or contours.get("coordinateUnit") != "nm"):
        raise ValueError("Expected the pinned JACK 03 laminate export")
    matrix, _, rank, _ = np.linalg.lstsq(
        np.array([(*a, 1) for a, b in FIT.values()]),
        np.array([b for a, b in FIT.values()]), rcond=None)
    if rank != 3 or np.linalg.det(matrix[:2]) <= 0:
        raise ValueError("Degenerate or mirrored component side")
    def project(p):
        return np.array((*p, 1)) @ matrix
    err = {k: round(float(np.linalg.norm(project(a) - b)), 3) for k, (a, b) in CHECK.items()}
    if max(err.values()) > 12:
        raise ValueError(f"Registration failed withheld checks: {err}")
    def nm(points):
        return [[round((x - ORIGIN[0]) * 1e6 / PX_PER_MM),
                 round((y - ORIGIN[1]) * 1e6 / PX_PER_MM)] for x, y in points]
    group_for = net_validator(copper, schematic, netlist)
    out = {}
    for ref, (kind, value, axis, width) in PARTS.items():
        nx, ny = np.subtract(axis[1], axis[0])
        normal = np.array((-ny, nx)) / np.hypot(nx, ny) * width
        a, b = nm([project(axis[0]), project(axis[0] + normal)])
        optical_axis = nm(map(project, axis))
        leads = []
        for end, pin, image_points in zip(("upper", "lower"), PINS[ref], LEAD_CENTERLINES[ref]):
            im_hole, bare_hole = ({**FIT, **CHECK})[f"{ref} {end}"]
            if tuple(image_points[0]) != im_hole:
                raise ValueError(f"Lead path does not start at the registered hole: {ref}.{pin}")
            # Use the stripped hole centre at the board entry, then the measured
            # component-side projection unchanged. Do not infer any Z depth.
            path = nm([bare_hole, *map(project, image_points[1:])])
            if not LineString(path).is_simple:
                raise ValueError(f"Lead crosses itself: {ref}.{pin}")
            leads.append(dict(pin=pin, group=group_for(ref, pin, bare_hole),
                              polarity=("+" if pin == 1 else "-") if ref.startswith("C") else None,
                              photoCenterlinePx=image_points, centerlineNm=path))
        if LineString(leads[0]["centerlineNm"]).intersects(LineString(leads[1]["centerlineNm"])):
            raise ValueError(f"Opposite leads cross: {ref}")
        out[ref] = dict(kind=kind, value=value, axisNm=optical_axis,
                        opticalWidthNm=round(float(np.linalg.norm(np.subtract(b, a)))),
                        leads=leads)
    harness = [dict(pin=i, wire=wire, group=group_for("J1", i, p), terminalNm=nm([p])[0])
               for i,(p,wire) in enumerate(zip(TERMINALS, ("white", "black", "black", "black")), 1)]
    return dict(schema="dmg-jack-03-fitted-optical-study-v2",
                photo=PHOTO_URL, photoSha256=PHOTO_SHA, tracedBoardSha256=SOURCE,
                manual=MANUAL, manualPages=["2-13", "2-14"],
                schematic=SCHEMATIC, schematicSha256=SCHEMATIC_SHA,
                fitAnchors=FIT, heldOutAnchors=CHECK, heldOutErrorPx=err,
                fitTransform=matrix.round(9).tolist(),
                cadOriginNm=contours["surfaces"]["body"][0][0][0],
                scope="Approximate optical XY body and exposed lead centerline placement only. Heights, lead diameters, bend elevations, bore depth, solder, and case clearance are not measured.",
                parts=out, jack=dict(ref="18395 assembly: small jack 18400",
                                    silhouetteNm=nm(map(project, JACK)),
                                    socketNoseNm=nm(map(project, [(114, 266), (207, 299)])),
                                    mountingBoreCentersNm=nm(map(project, [(64, 178), (280, 179)]))),
                harness=dict(ref="4C-64L", terminals=harness))


if __name__ == "__main__":
    if len(sys.argv) != 6:
        raise SystemExit(__doc__)
    photo, contours, copper, schematic, netlist = map(Path, sys.argv[1:])
    print(json.dumps(construct(photo.read_bytes(), json.loads(contours.read_text()),
                               copper.read_bytes(), schematic.read_bytes(), netlist.read_bytes()), indent=2))
