"""Generate the exact-donor Atari 2600A Rev 16 axial-placement evidence.

Usage: python measure_atari2600_rev16_axials.py Evan-Amos-original.jpg
Measurements are hand-picked optical landmarks, not fabricated PCB artwork.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path

DONOR = "https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg"
DONOR_SHA256 = "cfc9dd83331a83b62a9ddcb8a6364f1e385e7931578e6dea74efa7bbb08a5273"
NATIVE = (6620, 3960)
SCALE = NATIVE[0] / 1250
OEM_LAYOUT = "https://vtda.org/docs/computing/Atari/FD100133_Atari2600FieldServiceManualRev02_Jan83.pdf#page=27"
# Optical intersections of four edges in unmirrored 1250 px-wide view.
BOARD = (48, 63, 1208, 685)
# pad left/right, body ends left/right (axial centres), projected transverse diameter.
# All coordinates are optical selections in the same 1250 px-wide donor frame.
AXIALS = {
    "C223": ((894,178),(953,178),(911,179),(939,178),12.5),
    "C224": ((894,196),(953,197),(911,196),(940,196),12.5),
    "C225": ((894,216),(953,215),(910,215),(939,216),12.6),
    "C226": ((894,232),(951,231),(910,232),(938,232),None),
    "C227": ((285,168),(345,169),(301,169),(328,169),12.3),
    "C228": ((285,187),(345,188),(302,187),(330,188),12.5),
    "C229": ((285,208),(346,208),(301,207),(329,208),12.5),
    "C230": ((285,229),(345,229),(301,228),(330,228),12.7),
    "C231": ((493,160),(552,160),(509,160),(537,160),12.3),
    "C232": ((493,175),(552,175),(509,175),(538,175),12.7),
    "C233": ((281,361),(342,364),(299,362),(327,364),12.8),
    "C234": ((894,390),(953,392),(910,392),(939,392),12.7),
    "C235": ((894,360),(952,361),(910,362),(938,362),12.6),
    "C244": ((894,408),(953,409),(909,409),(938,410),12.6),
}
OCCLUSION = {"C226": "Foam switch collar obscures part of the lower-right body; not meshed."}


def checked_data(photo: bytes) -> dict:
    if hashlib.sha256(photo).hexdigest() != DONOR_SHA256:
        raise ValueError("Expected the pinned original Atari Rev 16 donor JPEG")
    if set(AXIALS) != {f"C{i}" for i in range(223, 236)} | {"C244"}:
        raise ValueError("Unexpected capacitor designator set")
    left, top, right, bottom = BOARD
    board_width = right - left

    def coords(xy):
        x, y = xy
        if not (left < x < right and top < y < bottom):
            raise ValueError("Selected landmark outside the board datum")
        return [round(x * SCALE), round(y * SCALE)]

    def board_xy(xy):
        # Both axes measured in board-width units; preserves image aspect.
        return [round((xy[0] - left) / board_width, 7),
                round((xy[1] - top) / board_width, 7)]

    parts = []
    all_pads = set()
    for name, (pl, pr, bl, br, diameter) in AXIALS.items():
        if not pl[0] < bl[0] < br[0] < pr[0]:
            raise ValueError(f"{name}: body not between donor pads")
        pad_pitch = math.dist(pl, pr)
        body_length = math.dist(bl, br)
        if not 53 <= pad_pitch <= 67 or not 24 <= body_length <= 32:
            raise ValueError(f"{name}: unexpected axial dimensions")
        if abs(pl[1] - pr[1]) > 4 or abs(bl[1] - br[1]) > 4:
            raise ValueError(f"{name}: mislabeled axial landmarks")
        if pl in all_pads or pr in all_pads:
            raise ValueError(f"{name}: repeated pad")
        all_pads.update((pl, pr))
        if (diameter is None) != (name in OCCLUSION):
            raise ValueError(f"{name}: evidence for diameter conflicts with occlusion")
        parts.append(dict(ref=name, name="Axial capacitor", capacitanceNf=10 if name == "C244" else 1,
                          layoutSource="Atari field service manual Fig. 2-9, Rev. 16 and up",
                          padCentresAtNativePx=[coords(pl), coords(pr)],
                          bodyAxisAtNativePx=[coords(bl), coords(br)],
                          padCentresInBoardWidths=[board_xy(pl), board_xy(pr)],
                          bodyAxisInBoardWidths=[board_xy(bl), board_xy(br)],
                          projectedDiameterInBoardWidths=round(diameter/board_width,7) if diameter else None,
                          projectedDiameterAtNativePx=round(diameter*SCALE) if diameter else None,
                          opticalAppearance="pink" if name == "C244" else "pale yellow",
                          meshed=diameter is not None, limitation=OCCLUSION.get(name)))
    return dict(schemaVersion=1, target="Atari C015519 Rev 16, domestic four-switch component side",
                donor=dict(url=DONOR, sha256=DONOR_SHA256, dimensionsPx=list(NATIVE),
                           attribution="Evan-Amos, public domain photograph; not included."),
                source=dict(oemLayout=OEM_LAYOUT, figure="2-9"),
                datum=dict(cornerPx1250=[left,top,right,bottom],
                           coordinateSystem="Original photograph x right/y down; board-width units x right/y down from datum, no rectification."),
                scope="Hand-picked front body axes, visual diameter and pad centres. Z, lead bends, plate thickness, refitted part variants and case fit are not measured. No copper or continuity derived.",
                parts=parts)


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("photo", type=Path)
    args = cli.parse_args()
    print(json.dumps(checked_data(args.photo.read_bytes()), indent=2))
