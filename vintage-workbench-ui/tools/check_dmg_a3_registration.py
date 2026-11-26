#!/usr/bin/env python3
"""Report photo-registration evidence for G24364283's Type A3 power board.

No PCB is generated: rear joints are not drill centres, and transformer pitch
is a local scale reference, not a calibration of the entire board.
"""

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np

FRONT_SHA256 = "5277085297b7f0fea63f5275570a3606ef21c3989de2d330ba509a188d0eede2"
REAR_SHA256 = "06f0f9619b4aa14f005c5e0fba56ecc0e6d1d3cadb711be25c67b1d3e3c29d40"

# Hand-picked planar perimeter landmarks: top corners, each side of the lower
# shoulder, and the exposed bottom corner. The other bottom corner is obscured.
FRONT_EDGES = [(52, 20), (295, 25), (34, 921), (135, 925), (248, 1042)]
REAR_EDGES = [(267, 14), (49, 26), (284, 854), (183, 859), (74, 973)]
# Independent controls not used to fit the perimeter: opposite ends of the
# input inductor and four sets of through-hole leads along the centre section.
FRONT_LEADS = [
    (102, 65), (224, 70), (80, 453), (197, 458), (96, 537),
    (172, 537), (76, 610), (191, 614), (76, 681), (188, 686),
]
REAR_JOINTS = [
    (220, 53), (111, 59), (234, 397), (134, 405), (227, 477),
    (154, 479), (241, 548), (136, 550), (244, 616), (137, 620),
]
# Gekkio's Transformer_GameBoy_DMG footprint, pin order 1–9, viewed
# from the component side. This is reference package pitch, not OEM artwork.
T1_FOOTPRINT_MM = [
    (0, 0), (-1.44, 2), (-1.44, 4.48), (0, 6.48), (2.36, 7.24),
    (4.72, 6.48), (6.16, 4.48), (6.16, 2), (4.72, 0),
]
# Ordered to test a reflected rear view; pitch alone does not prove pin IDs.
T1_REAR_PX = [
    (180, 152), (214, 164), (235, 194), (235, 230), (211, 262),
    (178, 275), (142, 262), (121, 231), (122, 192),
]


def verify_photo(path: Path, expected: str) -> None:
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError("Photo does not match the pinned specimen or face")


def perimeter_transform() -> np.ndarray:
    front = np.asarray(FRONT_EDGES, dtype=float)
    rear = np.asarray(REAR_EDGES, dtype=float)
    x, y = front.T
    u, v = rear.T
    z, o = np.zeros(len(x)), np.ones(len(x))
    design = np.concatenate((
        np.column_stack((x, y, o, z, z, z, -x * u, -y * u)),
        np.column_stack((z, z, z, x, y, o, -x * v, -y * v)),
    ))
    terms, _, rank, _ = np.linalg.lstsq(design, rear.T.ravel(), rcond=None)
    if rank != 8:
        raise ValueError("Insufficient independent perimeter landmarks")
    return np.append(terms, 1).reshape(3, 3)


def transformer_fit() -> tuple[float, np.ndarray]:
    x, y = np.asarray(T1_FOOTPRINT_MM, dtype=float).T
    o, z = np.ones(len(x)), np.zeros(len(x))
    design = np.concatenate((
        np.column_stack((x, y, o, z)),
        np.column_stack((-y, x, z, o)),
    ))
    rear = np.asarray(T1_REAR_PX, dtype=float)
    terms = np.linalg.lstsq(design, rear.T.ravel(), rcond=None)[0]
    estimate = (design @ terms).reshape(2, -1).T
    scale = float(np.hypot(terms[0], terms[1]))
    return scale, np.linalg.norm(estimate - rear, axis=1)


def errors(transform: np.ndarray, front: list[tuple[int, int]],
           rear: list[tuple[int, int]]) -> np.ndarray:
    projected = np.column_stack((front, np.ones(len(front)))) @ transform.T
    return np.linalg.norm(projected[:, :2] / projected[:, 2, None] - rear, axis=1)


def summarize(residual: np.ndarray) -> dict[str, float | int]:
    return {
        "count": len(residual),
        "rmsPx": round(float(np.sqrt(np.mean(residual ** 2))), 3),
        "maxPx": round(float(np.max(residual)), 3),
    }


def registration_report() -> dict:
    transform = perimeter_transform()
    scale, transformer_residual = transformer_fit()
    return {
        "specimen": "G24364283, Type A3 power board (February 1991)",
        "frontToRearPerimeter": summarize(errors(transform, FRONT_EDGES, REAR_EDGES)),
        "heldOutFrontToRearLeads": summarize(errors(transform, FRONT_LEADS, REAR_JOINTS)),
        "transformerPitchFit": {
            "localPxPerMm": round(scale, 3), **summarize(transformer_residual)
        },
        "boardWideMetricCalibrationVerified": False,
        "pinIdentityVerifiedByPitchAlone": False,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("front", type=Path)
    parser.add_argument("rear", type=Path)
    args = parser.parse_args()
    try:
        verify_photo(args.front, FRONT_SHA256)
        verify_photo(args.rear, REAR_SHA256)
        report = registration_report()
    except (OSError, ValueError, np.linalg.LinAlgError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
