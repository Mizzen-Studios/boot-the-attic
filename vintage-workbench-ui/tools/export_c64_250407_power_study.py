"""Register C64 Rev. B WG A 47284 axial power capacitors for an offline study.

Run: python export_c64_250407_power_study.py wg.jpg pal-397220.jpg 250407_.kicad_pcb
Requires NumPy and Pillow. stdout is JSON. The specimen photo is not redistributed.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

WG = ("https://commons.wikimedia.org/wiki/File:0430_-_C64_Mainboard_ASSY250407_RevB.jpg",
      "f0c06ee54082545fc553f99477e182439f4c1e3748cb0d5c80fe5c11751baf04", (4460, 2332))
PAL = ("https://refurbished-commodore.com/c64-s-no-397220",
       "918275e915bb88373b1ff4a1c022e20cae9b53e04dd0784f6aa6b4a88816bb7b", (1170, 596))
CAD = ("https://github.com/bwack/C64-250407-Replica-KiCad/blob/9bf17bb868248b12fb12210d66be3a37ec4ab832/250407_.kicad_pcb",
       "77a929c5f9506e355429bd419ba7c7db1057dd6a577b0631bda4fe4b49c10ed7", None)
# CAD XY mount-hole centre, independent hand-picked original photo centre.
FIT = [
    ((24.5872, 71.75), (228, 296)),
    ((24.5872, 223.75), (226, 1931)),
    ((398.6, 223.75), (4225, 1918)),
    ((196.6, 71.75), (2093, 302)),
]
HOLDOUT = [
    ((105.156, 71.75), (1107, 301)),
    ((216.4, 223.75), (2301, 1931)),
    ((398.6, 59.75), (4233, 192)),
]
# Each shaft is measured between its visible jacket/end-cap boundaries.
# Midbody widths come from three cross-sections, far from the end crimps.
# The CAD pin centres are not used to fit the homography.
PARTS = {
    "C88": {
        "value": (470, 50),
        "comparisonValue": (1000, 25),
        "jacket": "silver Nitsuko CE02W",
        "endsPx": [(3525, 1035), (3524, 1368)],
        "sectionsPx": [(3458, 3598, 1100), (3458, 3597, 1197), (3459, 3598, 1300)],
        "jointsPx": [(3504, 1444), (3504, 933)],
        "replicaMm": [(330.2, 178.308), (330.2, 130.688)],
    },
    "C90": {
        "value": (470, 50),
        "comparisonValue": (470, 50),
        "jacket": "silver Nitsuko CE02W",
        "endsPx": [(3715, 1027), (3710, 1356)],
        "sectionsPx": [(3640, 3783, 1090), (3640, 3781, 1185), (3638, 3780, 1292)],
        "jointsPx": [(3694, 1437), (3694, 931)],
        "replicaMm": [(347.98, 178.435), (347.98, 130.815)],
    },
    "C19": {
        "value": (2200, 16),
        "comparisonValue": None,
        "jacket": "black",
        "endsPx": [(3937, 1170), (3937, 1499)],
        "sectionsPx": [(3869, 4007, 1230), (3869, 4008, 1322), (3868, 4008, 1423)],
        "jointsPx": [(3943, 1571), (3944, 1068)],
        "replicaMm": [(372.0104, 191.135), (372.0104, 143.515)],
    },
}


def checked(data, reference):
    url, digest, size = reference
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f"Input is not the pinned source: {url}")
    if size and Image.open(io.BytesIO(data)).size != size:
        raise ValueError(f"Unexpected image dimensions: {url}")
    return {"url": url, "sha256": digest, "sizePx": size}


def homography(pairs):
    a = []
    b = []
    for (x, y), (u, v) in pairs:
        a.extend([[x, y, 1, 0, 0, 0, -x*u, -y*u], [0, 0, 0, x, y, 1, -x*v, -y*v]])
        b.extend([u, v])
    return np.r_[np.linalg.solve(a, b), 1].reshape(3, 3)


def transform(matrix, positions):
    p = np.asarray(positions).reshape(-1, 2)
    q = np.column_stack([p, np.ones(len(p))]) @ matrix.T
    return q[:, :2] / q[:, 2:]


def generate(wg, pal, cad):
    refs = {"wg-a-47284": checked(wg, WG), "pal-397220": checked(pal, PAL),
            "bwack-coordinate-reference-only": checked(cad, CAD)}
    matrix = homography(FIT)
    inverse = np.linalg.inv(matrix)

    def residuals(mm, px):
        return np.linalg.norm(transform(matrix, mm) - px, axis=1).round(2).tolist()

    held_out = residuals(*zip(*HOLDOUT))
    if max(held_out[:2]) > 12 or held_out[2] > 24:
        raise ValueError("Original photo does not register to the pinned comparison frame")
    parts = []
    for ref, p in PARTS.items():
        axis = transform(inverse, p["endsPx"])
        leads = transform(inverse, p["jointsPx"])
        d = axis[1] - axis[0]
        length = float(np.linalg.norm(d))
        perpendicular = np.array([-d[1], d[0]]) / length
        samples = []
        for a, b, y in p["sectionsPx"]:
            l, r = transform(inverse, [(a, y), (b, y)])
            samples.append(abs(np.dot(r-l, perpendicular)))
        width = float(np.median(samples))
        if not 28 < length < 35 or not 11 < width < 16 or max(samples)-min(samples) > .4:
            raise ValueError(f"Unexpected optical body dimensions: {ref}")
        check = residuals(p["replicaMm"], p["jointsPx"])
        if max(check) > 16:
            raise ValueError(f"Lead registration failed independently for {ref}")
        parts.append(dict(ref=ref, capacitanceUf=p["value"][0], voltageV=p["value"][1],
                          comparison397220CapacitanceUfVoltageV=p["comparisonValue"],
                          jacket=p["jacket"], bodyAxisPx=p["endsPx"],
                          bodyWidthSamplesPx=p["sectionsPx"],
                          bodyAxisMm=np.round(axis, 3).tolist(), jacketLengthMm=round(length, 2),
                          projectedDiameterMm=round(width, 2),
                          joints=[dict(photoPx=xy, opticalMm=mm, replicaPadMm=probe,
                                       polarity=sign, distancePx=dx)
                                  for xy, mm, probe, sign, dx in zip(p["jointsPx"],
                                      np.round(leads, 3).tolist(), p["replicaMm"], ["+", "-"], check)]))
    return dict(schemaVersion=1, specimen="WG A 47284, ASSY 250407 artwork 251137 Rev. B",
                scope="Offline component-side optical study. Length/diameter are projected values; fit, standoff, lead paths, solder, hidden copper and factory originality aren't verified.",
                sources=refs, coordinateSystem="Original unrotated donor frame; XY in millimetres mapped into pinned replica datum (not adoption of its copper).",
                fit=FIT, holdouts=[dict(cadMm=m, observedPx=p, distancePx=d)
                                   for (m, p), d in zip(HOLDOUT, held_out)],
                parts=parts)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ["wg_photo", "pal_photo", "kicad_board"]:
        cli.add_argument(name, type=Path)
    a = cli.parse_args()
    print(json.dumps(generate(a.wg_photo.read_bytes(), a.pal_photo.read_bytes(),
                              a.kicad_board.read_bytes()), indent=2, ensure_ascii=False))
