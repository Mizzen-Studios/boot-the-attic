"""Register visible component placement on the Gekkio Unit 1 DMG JACK 03.
Usage: python register_dmg_jack_03_parts.py populated-front.jpg contours.json
Requires numpy. Package heights and case fit are not measured by this source.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

from export_dmg_jack_03 import ORIGIN, PX_PER_MM, SOURCE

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
TERMINALS = [(455, 55), (514, 57), (578, 55), (640, 55)]


def construct(photo, contours):
    if hashlib.sha256(photo).hexdigest() != PHOTO_SHA:
        raise ValueError("Expected the pinned populated Game Boy JACK 03 photograph")
    if contours.get("sourceSha256") != SOURCE or contours.get("schema") != "pcb-optical-contours-v1":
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
    out = {}
    for ref, (kind, value, axis, width) in PARTS.items():
        nx, ny = np.subtract(axis[1], axis[0])
        normal = np.array((-ny, nx)) / np.hypot(nx, ny) * width
        a, b = nm([project(axis[0]), project(axis[0] + normal)])
        out[ref] = dict(kind=kind, value=value, axisNm=nm(map(project, axis)),
                        opticalWidthNm=round(float(np.linalg.norm(np.subtract(b, a)))),
                        leadLocationsNm=nm([({**FIT, **CHECK})[f"{ref} {end}"][1] for end in ("upper", "lower")]))
    return dict(schema="dmg-jack-03-fitted-optical-study-v1",
                photo=PHOTO_URL, photoSha256=PHOTO_SHA, tracedBoardSha256=SOURCE,
                manual=MANUAL, manualPages=["2-13", "2-14"],
                fitAnchors=FIT, heldOutAnchors=CHECK, heldOutErrorPx=err,
                fitTransform=matrix.round(9).tolist(),
                cadOriginNm=contours["surfaces"]["body"][0][0][0],
                scope="Approximate optical XY placement only; no measured heights, bore depth, solder, or case clearance.",
                parts=out, jack=dict(ref="18395 assembly: small jack 18400",
                                    silhouetteNm=nm(map(project, JACK)),
                                    socketNoseNm=nm(map(project, [(114, 266), (207, 299)])),
                                    mountingBoreCentersNm=nm(map(project, [(64, 178), (280, 179)]))),
                harness=dict(ref="4C-64L", wireOrder=["white", "black", "black", "black"],
                             boardTerminalsNm=nm(TERMINALS)))


if __name__ == "__main__":
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    print(json.dumps(construct(Path(sys.argv[1]).read_bytes(),
                               json.loads(Path(sys.argv[2]).read_text())), indent=2))
