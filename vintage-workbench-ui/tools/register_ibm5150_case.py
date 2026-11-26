"""Cross-check an early IBM 5150 installed board against the pinned top study.

python register_ibm5150_case.py dos.webp ibm5150-planar-top.json installed.jpg
Uses NumPy and Pillow. Report a local optical correspondence, not a 3D fit.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from measure_ibm5150_cap_bodies import board_projection
from register_ibm5150_tantalums import DONOR_BLOB

INSTALLED = "https://www.vintagecomputer.net/ibm/5150/5150_A/sn0159618/IBM5150_0159618_top-insides.jpg"
INSTALLED_SHA = "4fad8e1c3a9f2681b7bfb3fd4341c021f9db95568c4fb6c737d88d529598108e"
LABEL = "https://www.vintagecomputer.net/ibm/5150/5150_A/sn0159618/IBM5150_0159618_16KB-64KB-label.jpg"
SERVICE = "https://www.minuszerodegrees.net/manuals/IBM/IBM_5150_Hardware_Maintenance_and_Service_6025072_AUG81.pdf#page=282"

# DRAM package top centers hand-picked in the reduced installed image.
# Indices 0–7 correspond to the ordered data chips in the donor evidence.
MARKS = {
    0: {5:(276,497), 6:(257,497), 7:(238,496)},
    1: {4:(288,544), 5:(269,543), 6:(249,543), 7:(229,542)},
    2: {0:(362,590), 1:(342,590), 2:(323,590), 3:(303,589), 4:(283,588),
        5:(263,588), 6:(243,587), 7:(223,586)},
    3: {0:(359,637), 1:(339,637), 2:(319,637), 3:(298,636), 4:(278,636),
        5:(258,635), 6:(237,634), 7:(217,633)},
}
FIT = {(0,5),(0,7),(2,0),(2,7),(3,0),(3,7),(3,3)}
MOUNT_LAND = (929, 379)
FASTENER = (321, 676)


def register(donor, layout, installed):
    if hashlib.sha1(f"blob {len(donor)}\0".encode("ascii") + donor).hexdigest() != DONOR_BLOB:
        raise ValueError("Unpinned board donor")
    if layout.get("photo", {}).get("gitBlob") != DONOR_BLOB:
        raise ValueError("Layout differs from the board donor")
    if hashlib.sha256(installed).hexdigest() != INSTALLED_SHA:
        raise ValueError("Unpinned installed specimen")
    with Image.open(io.BytesIO(installed)) as im:
        if im.size != (2027, 1376):
            raise ValueError("Unexpected installed photo size")

    design, targets, points = [], [], []
    for bank, row in MARKS.items():
        parts = layout["ramBanks"][bank]["parts"]
        for i, (u,v) in row.items():
            part = parts[i]
            if part.get("role") != "data":
                raise ValueError("Expected a DRAM data-chip landmark")
            x,y = part["px"]
            used = (bank,i) in FIT
            points.append(dict(bank=bank, index=i, donorPx=[x,y], installedPx=[u,v], fit=used))
            if used:
                design.extend([[x,y,1,0,0,0,-u*x,-u*y], [0,0,0,x,y,1,-v*x,-v*y]])
                targets.extend([u,v])
    coeff, _, rank, _ = np.linalg.lstsq(design, targets, rcond=None)
    if rank != 8:
        raise ValueError("Degenerate photo mapping")
    transform = np.append(coeff, 1).reshape(3,3)

    def project(p):
        q = transform @ [*p,1]
        return q[:2] / q[2]

    def residual(p,q):
        return round(float(np.linalg.norm(project(p)-q)), 3)

    holdout = []
    for x in points:
        x["residualPx"] = residual(x["donorPx"], x["installedPx"])
        if not x["fit"]:
            holdout.append(x["residualPx"])
    fastener_error = residual(MOUNT_LAND, FASTENER)
    if max(holdout) > 5 or fastener_error > 10:
        raise ValueError("Photo registration does not support the fastener correspondence")
    return dict(schemaVersion=1, target="IBM 5150 early 16–64 KiB planar",
                donorGitBlob=DONOR_BLOB,
                comparison=dict(serial="0159618", image=INSTALLED, labelImage=LABEL,
                                imageSha256=INSTALLED_SHA, nativeImagePx=[2027,1376],
                                workingImagePx=[1200,815], samePhysicalBoard=False),
                comparisonFrame="Optical pixels from image top-left. Desk donor uses project 960×687 photo. Installed reference reduced to 1200×815.",
                mount=dict(observedFastenerPx=FASTENER, correspondingDonorLandPx=MOUNT_LAND,
                           projectedInstalledPx=project(MOUNT_LAND).round(3).tolist(),
                           correspondingDonorNominalMm=board_projection([MOUNT_LAND])[0].round(2).tolist(),
                           residualPx=fastener_error),
                registration=dict(transform=transform.round(10).tolist(), points=points,
                                  heldOutMaxPx=max(holdout), heldOutRmsPx=round(float(np.sqrt(np.mean(np.square(holdout)))),3)),
                oem=dict(serviceManual=SERVICE, printedPages="3-107 to 3-110",
                         observedFastenerRole="One front-edge board-retaining screw in the 1981 service depiction",
                         releaseDirection="Slide away from the power supply to release slotted supports",
                         approximateReleaseTranslationMm=12.7),
                scope="Local optical cross-check near the RAM banks and one retaining screw. DRAM photos are different specimens and include non-coplanar package tops. No full-tray transform, drill diameter, standoff count, physical elevation, clearance, or exact fit is certified.")


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    for name in ("donor", "layout", "installed"):
        cli.add_argument(name, type=Path)
    args = cli.parse_args()
    print(json.dumps(register(args.donor.read_bytes(), json.loads(args.layout.read_text()),
                              args.installed.read_bytes()), indent=2))
