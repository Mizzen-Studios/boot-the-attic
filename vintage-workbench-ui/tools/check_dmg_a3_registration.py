#!/usr/bin/env python3
"""Report photo-registration evidence for pinned Game Boy A2/A3 power boards.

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


# October 1990 Unit #1 (CPU-04/LCD-06/JACK 03). These original sides
# have independently cropped perspective; neither is an orthographic scan.
A2_FRONT_SHA256 = "6e788286cfd2ea8b091104fd310912b190fa1334d1390eddd3796cc0cfc8db46"
A2_REAR_SHA256 = "4d046329fcdd5b935d1962af01b2e485f90a02b606beb9e196d1b193f99db387"
A2_FRONT_EDGES = [(12, 10), (210, 17), (41, 760), (134, 755)]
A2_REAR_EDGES = [(277, 21), (29, 24), (278, 957), (166, 959)]
A2_FRONT_LEADS = [
    (55, 48), (158, 51), (56, 352), (163, 351), (76, 417),
    (147, 418), (63, 481), (168, 479), (62, 543), (167, 540),
]
A2_REAR_JOINTS = [
    (225, 68), (99, 68), (238, 460), (118, 455), (222, 543),
    (140, 542), (237, 620), (120, 618), (238, 698), (121, 695),
]
A2_TRANSFORMER_REAR_PX = [
    (174, 177), (212, 193), (234, 231), (235, 272), (210, 307),
    (170, 315), (130, 299), (107, 264), (110, 222),
]


def verify_photo(path: Path, expected: str) -> None:
    if hashlib.sha256(path.read_bytes()).hexdigest() != expected:
        raise ValueError("Photo does not match the pinned specimen or face")


def perimeter_transform(front_edges=FRONT_EDGES, rear_edges=REAR_EDGES) -> np.ndarray:
    front = np.asarray(front_edges, dtype=float)
    rear = np.asarray(rear_edges, dtype=float)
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


def transformer_fit(joints=T1_REAR_PX) -> tuple[float, np.ndarray]:
    x, y = np.asarray(T1_FOOTPRINT_MM, dtype=float).T
    o, z = np.ones(len(x)), np.zeros(len(x))
    design = np.concatenate((
        np.column_stack((x, y, o, z)),
        np.column_stack((-y, x, z, o)),
    ))
    rear = np.asarray(joints, dtype=float)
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


def registration_report(specimen="a3") -> dict:
    if specimen == "a2":
        name = "Gekkio Unit #1, Type A2 power board (September 1990)"
        front_edges, rear_edges = A2_FRONT_EDGES, A2_REAR_EDGES
        front_leads, rear_joints = A2_FRONT_LEADS, A2_REAR_JOINTS
        transformer_joints = A2_TRANSFORMER_REAR_PX
    elif specimen == "a3":
        name = "G24364283, Type A3 power board (February 1991)"
        front_edges, rear_edges = FRONT_EDGES, REAR_EDGES
        front_leads, rear_joints = FRONT_LEADS, REAR_JOINTS
        transformer_joints = T1_REAR_PX
    else:
        raise ValueError(f"Unsupported specimen: {specimen}")
    transform = perimeter_transform(front_edges, rear_edges)
    if np.linalg.det(transform) >= 0:
        raise ValueError("Opposite board faces must register with a mirror reflection")
    scale, transformer_residual = transformer_fit(transformer_joints)
    return {
        "specimen": name,
        "frontToRearPerimeter": summarize(errors(transform, front_edges, rear_edges)),
        "heldOutFrontToRearLeads": summarize(errors(transform, front_leads, rear_joints)),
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
    parser.add_argument('--specimen', choices=('a2', 'a3'), default='a3')
    args = parser.parse_args()
    try:
        front_hash, rear_hash = ((A2_FRONT_SHA256, A2_REAR_SHA256)
                                 if args.specimen == "a2" else (FRONT_SHA256, REAR_SHA256))
        verify_photo(args.front, front_hash)
        verify_photo(args.rear, rear_hash)
        report = registration_report(args.specimen)
    except (OSError, ValueError, np.linalg.LinAlgError) as error:
        parser.error(str(error))
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
