"""Map IBM 5150 16–64 KiB tantalum references to the pinned donor.

Usage: python register_ibm5150_tantalums.py dos.webp reference-dir > evidence.json
Requires NumPy; downloaded references are read-only inputs and not vendored.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
FIT = [((42,68),(30,81)),((735,61),(914,79)),((46,534),(27,659)),((742,523),(919,662))]
HOLDOUT = [((398,247),(478,310)),((397,62),(480,83)),((400,529),(477,656)),((737,241),(912,307))]
MARKS = {'+5':[(57,312,59,389),(397,196,484,250),(519,295,629,371),(43,507,28,616),(357,519,420,651),(643,506,788,627)],
'-5':[(95,41,103,49),(156,41,179,50),(218,39,260,51),(281,42,335,50),(672,500,824,625)],
'+12':[(64,40,58,48),(126,40,137,48),(189,40,213,51),(249,41,289,53),(744,490,913,610)],
'-12':[(699,497,852,620)]}

DONOR_BLOB = "7c5a56011ffd668dd55ddf685384ae6d2b15ea9a"
DONOR_SIZE = (960, 687)
DONOR_SOURCE = "https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg"
REFERENCE_ROOT = "https://minuszerodegrees.net/5150/misc/"
REFERENCES = {
    "+5": ("5volt_caps_plus", "2e829fe225bba7451c3f2e28572dbedfa08bdcb11ccd4b1c8ab8da851cde681f"),
    "-5": ("5volt_caps_minus", "a98d417ecf2e591f07dc32af6f2ad904b26957fd85b7ce65cfdf0ae0355499f4"),
    "+12": ("12volt_caps_plus", "fb60ac71fee7a9b384ee22534f694520049a2fbb5b3ec45ee9e91829804a1171"),
    "-12": ("12volt_caps_minus", "9ed954617be5661f6fdafb583b2bf913a3151e29093fbfed5cc7b1eed426b784"),
}


def register(donor, references):
    header = f"blob {len(donor)}\0".encode("ascii")
    if hashlib.sha1(header + donor).hexdigest() != DONOR_BLOB:
        raise ValueError("Not the pinned IBM 5150 donor photograph")
    ref_details = {}
    for rail, (stem, expected) in REFERENCES.items():
        name = f"5150_{stem}_16_64KB.jpg"
        if hashlib.sha256((references / name).read_bytes()).hexdigest() != expected:
            raise ValueError(f"Not the pinned reference: {name}")
        ref_details[rail] = dict(url=REFERENCE_ROOT + name, sha256=expected)
    a, targets = [], []
    for (x, y), (u, v) in FIT:
        a.extend([[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]])
        targets.extend([u,v])
    transform = np.append(np.linalg.solve(a, targets), 1).reshape(3,3)

    def project(point):
        q = transform @ [*point, 1]
        return q[:2] / q[2]

    def error(point, observed):
        return round(float(np.linalg.norm(project(point) - observed)), 2)

    holdout_results = [dict(referencePx=p, donorRotatedPx=t, residualPx=error(p, t))
                       for p, t in HOLDOUT]
    if max(row["residualPx"] for row in holdout_results) > 7:
        raise ValueError("Reference registration drifted")

    width, height = DONOR_SIZE
    parts = []
    for rail, marks in MARKS.items():
        for x, y, u, v in marks:
            residual = error((x, y), (u, v))
            if residual > 16:
                raise ValueError("Body centre does not match nearby reference parts")
            parts.append(dict(railV=int(rail), bodyCenterPx=[width-1-u, height-1-v],
                              comparisonPx=[x,y], residualPx=residual,
                              comparisonRailAnnotation=rail if rail != "-12" else
                              "Macro (234,137), located in the whole-board frame using the adjacent power connector and composite connector"))
    if len({tuple(x["bodyCenterPx"]) for x in parts}) != 17:
        raise ValueError("Expected 17 distinct tantalum bodies")
    return dict(schemaVersion=1, target="IBM 5150 16–64 KiB planar, pictured specimen",
                donor=dict(source=DONOR_SOURCE, gitBlob=DONOR_BLOB, sizePx=DONOR_SIZE),
                coordinateSystem="Unrotated donor pixel centres, x right, y down. Visible package bodies only.",
                referenceFrames=ref_details,
                separateCountAndParityPairsSource="https://retrocmp.de/ibm/5150/16-64.htm",
                comparisonSystem="Fit, holdout and comparison positions use a donor rotated 180° to match the annotated whole-board photo, a different specimen. Retain body centres picked directly from the donor, not transformed guesses.",
                scope="Optical identity and approximate body centre. No asserted pin locations, polarity, capacitance, package heights, hidden copper or same-specimen electrical continuity.",
                fit=FIT, holdouts=holdout_results, parts=parts)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("donor", type=Path)
    cli.add_argument("reference_directory", type=Path)
    args = cli.parse_args()
    print(json.dumps(register(args.donor.read_bytes(), args.reference_directory),
                     ensure_ascii=False, indent=2))
