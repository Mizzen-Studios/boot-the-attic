"""Record a projection-only headphone axis check from an original DMG-01.

Usage: python measure_dmg_jack03_side.py dmg-bottom.jpg
Requires NumPy. Pixel measurements cannot be turned into millimetres from
this view: camera calibration and component back-side datums are unavailable.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

SHA256 = "3317ab579caad6b8c490b46f24112279ed307b714071f41623f250dd7fc07429"
SOURCE = "https://b13rg.icecdn.tech/images/GBDMG/originals/DMG_Bottom.jpg"
SERIES = "https://b13rg.icecdn.tech/Gameboy_DMG/#the-logic-board"
ORIGINAL = (3032, 1396)
WORKING = (1100, 506)
# Inner bore's visible dark boundary. Don't sample the metallic contact at
# 6 o'clock. The working frame is the whole image resized to width 1100.
FIT = ((562,147),(579,155),(585,170),(579,185),(548,187),(539,170),(546,155))
CHECKS = ((552,149),(584,165),(583,178),(542,177),(541,162))
FRONT_VISUAL_BOUND = ((401,75),(478,76),(637,75),(709,76))
BACK_VISUAL_BOUND_NO_LID_TAB = ((400,401),(480,400),(638,400),(707,399))
SEAM_EDGES = ((299,219),(419,219),(503,218),(616,219),(717,220),(815,220))


def line_at(points,x):
    return float(np.polyval(np.polyfit(*np.array(points).T,1),x))


def construct(photo):
    if hashlib.sha256(photo).hexdigest() != SHA256:
        raise ValueError("Expected the pinned original DMG bottom elevation photo")
    a = np.array(FIT,float)
    xy = a-a.mean(axis=0)
    cx,cy,c = np.linalg.lstsq(np.column_stack([2*xy,np.ones(len(xy))]),
                             np.sum(xy*xy,axis=1),rcond=None)[0]
    radius = float(np.sqrt(c+cx*cx+cy*cy))
    centre = a.mean(axis=0)+[cx,cy]
    holdout = np.abs(np.linalg.norm(np.array(CHECKS)-centre,axis=1)-radius)
    if max(holdout) > 3:
        raise ValueError(f"Visible bore held-out rim points do not land on circle: {holdout}")
    seam = line_at(SEAM_EDGES,centre[0])
    front = line_at(FRONT_VISUAL_BOUND,centre[0])
    back = line_at(BACK_VISUAL_BOUND_NO_LID_TAB,centre[0])
    if not front < centre[1] < seam < back:
        raise ValueError("Unexpected aperture/seam visual ordering")
    offset = seam-centre[1]
    return dict(schemaVersion=1,
                target="Original assembled Game Boy DMG-01 bottom view; case serial G06184423 (CPU-03, LCD-05), not Unit #1",
                source=SOURCE, sourcePage=SERIES, sourceSha256=SHA256,
                sourceResolutionPx=ORIGINAL, workingResolutionPx=WORKING,
                frame="1100 px full-image width; x right, y down; front visual silhouette above case seam; back visual silhouette near battery cover below.",
                innerBoreFitPx=FIT, innerBoreHeldOutPx=CHECKS,
                innerBoreHeldOutResidualPx=holdout.round(3).tolist(),
                shellSeamPointsPx=SEAM_EDGES,
                shellFrontVisualBoundPx=FRONT_VISUAL_BOUND,
                shellBackVisualBoundExcludingBatteryCoverLipPx=BACK_VISUAL_BOUND_NO_LID_TAB,
                opticalCentrePx=centre.round(3).tolist(),
                opticalRadiusPx=round(radius,3),
                seamAtAxisXPx=round(seam,3),
                projectedOffsetTowardFrontPx=round(float(offset),3),
                projectedOffsetOverVisibleLocalShellHeight=round(float(offset)/(back-front),4),
                projectedOffsetOverApparentBoreDiameter=round(float(offset)/(2*radius),4),
                verifiedProjection="The visible bore centre is on the front side of the projected case seam.",
                notVerified="No metric Z, boss height, PCB elevation, jack engagement depth, 3D clearance, or same-Unit-#1 calibration; no substitution of nominal exterior thickness or 3.5 mm plug diameter.")


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    print(json.dumps(construct(Path(sys.argv[1]).read_bytes()),indent=2))
