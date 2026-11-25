"""Fit a PCB image to a reference and check independent landmark residuals.

Inputs are manually identified landmarks, not automatically matched features.
Reflection must be explicit. A pixel-space pass is not physical calibration.
"""

import argparse
from dataclasses import dataclass
import json
import math
from pathlib import Path
from typing import Literal, TypedDict

Point = tuple[float, float]
Mirror = Literal["none", "x", "y"]


class RegistrationReport(TypedDict):
    model: Literal["similarity"]
    mirror: Mirror
    scale: float
    rotationDegrees: float
    translation: Point
    fitError: dict[str, float]
    holdoutError: dict[str, float]
    maximumPermittedError: float
    withinTolerance: bool


@dataclass(frozen=True)
class Pair:
    name: str
    moving: Point
    fixed: Point


@dataclass(frozen=True)
class Similarity:
    a: float
    b: float
    tx: float
    ty: float
    mirror: Mirror

    def apply(self, point: Point) -> Point:
        x, y = reflect(point, self.mirror)
        return self.a * x - self.b * y + self.tx, self.b * x + self.a * y + self.ty


def reflect(point: Point, mirror: Mirror) -> Point:
    x, y = point
    return (-x if mirror == "x" else x), (-y if mirror == "y" else y)


def centre(points: list[Point]) -> Point:
    return (sum(p[0] for p in points) / len(points),
            sum(p[1] for p in points) / len(points))


def spread(points: list[Point]) -> Point:
    x, y = centre(points)
    xx = sum((px - x) ** 2 for px, _ in points)
    yy = sum((py - y) ** 2 for _, py in points)
    xy = sum((px - x) * (py - y) for px, py in points)
    trace = xx + yy
    # Reject collinear or deeply clustered-across-one-axis fiducials.
    if trace == 0 or (xx * yy - xy * xy) / trace ** 2 < 0.0025:
        raise ValueError("Fit landmarks must span both board axes")
    return x, y


def fit(pairs: list[Pair], mirror: Mirror) -> Similarity:
    if len(pairs) < 3:
        raise ValueError("At least three fit landmarks are required")
    source = [reflect(p.moving, mirror) for p in pairs]
    target = [p.fixed for p in pairs]
    sx, sy = spread(source)
    tx, ty = spread(target)
    total = real = imag = 0.0
    for (x, y), (u, v) in zip(source, target, strict=True):
        x, y, u, v = x - sx, y - sy, u - tx, v - ty
        total += x * x + y * y
        real += x * u + y * v
        imag += x * v - y * u
    a, b = real / total, imag / total
    if not math.isfinite(math.hypot(a, b)) or math.hypot(a, b) <= 1e-12:
        raise ValueError("Registration scale is invalid")
    return Similarity(a, b, tx - a * sx + b * sy, ty - b * sx - a * sy, mirror)


def point(data: object) -> Point:
    if not isinstance(data, list) or len(data) != 2:
        raise ValueError("Expected a two-element coordinate array")
    x, y = data
    for n in (x, y):
        if type(n) not in (int, float) or not -1e9 <= n <= 1e9:
            raise ValueError("Non-finite, invalid or out-of-range coordinate")
    return float(x), float(y)


def pairs(data: object) -> list[Pair]:
    if not isinstance(data, dict):
        raise ValueError("Expected a named landmark object")
    result = []
    for name, pair in data.items():
        if not isinstance(name, str) or not name.strip() or not isinstance(pair, dict) or set(pair) != {"moving", "fixed"}:
            raise ValueError("Invalid named landmark")
        result.append(Pair(name, point(pair["moving"]), point(pair["fixed"])))
    return result


def residuals(transform: Similarity, samples: list[Pair]) -> dict[str, float]:
    return {p.name: math.dist(transform.apply(p.moving), p.fixed) for p in samples}


def measure(data: object, mirror: Mirror, max_error: float) -> tuple[RegistrationReport, bool]:
    if not 0 < max_error <= 1e9:
        raise ValueError("Expected a positive finite maximum error")
    if not isinstance(data, dict) or set(data) != {"fit", "holdout"}:
        raise ValueError("Expected separate fit and holdout sets")
    training, holdout = pairs(data["fit"]), pairs(data["holdout"])
    if len(holdout) < 2:
        raise ValueError("At least two independent holdout landmarks are required")
    all_pairs = training + holdout
    for values in ([p.name for p in all_pairs], [p.moving for p in all_pairs], [p.fixed for p in all_pairs]):
        if len(set(values)) != len(values):
            raise ValueError("A landmark cannot be reused")
    transform = fit(training, mirror)
    training_errors = residuals(transform, training)
    holdout_errors = residuals(transform, holdout)
    passed = max(*training_errors.values(), *holdout_errors.values()) <= max_error
    return ({
        "model": "similarity",
        "mirror": mirror,
        "scale": math.hypot(transform.a, transform.b),
        "rotationDegrees": math.degrees(math.atan2(transform.b, transform.a)),
        "translation": (transform.tx, transform.ty),
        "fitError": training_errors,
        "holdoutError": holdout_errors,
        "maximumPermittedError": max_error,
        "withinTolerance": passed,
    }, passed)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("landmarks", type=Path)
    parser.add_argument("--mirror", choices=("none", "x", "y"), required=True)
    parser.add_argument("--max-error", type=float, required=True, help="in fixed image coordinate units")
    args = parser.parse_args()
    try:
        if args.landmarks.stat().st_size > 1_000_000:
            raise ValueError("Landmark file exceeds 1 MB")
        report, passed = measure(json.loads(args.landmarks.read_bytes()), args.mirror, args.max_error)
    except (OSError, ValueError) as exc:
        parser.exit(2, f"Registration evidence rejected: {exc}\n")
    print(json.dumps(report, indent=2))
    if not passed:
        parser.exit(1)


if __name__ == "__main__":
    main()
