"""Measure visible solder-row evidence from the pinned Atari 2600A Rev.16 photo."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.signal import find_peaks

BLOB = "4738eb3d4a1391b0f180c12f61dec5ad1ae62634"
IMAGE_SIZE = (960, 574)
# Half-open bounds (left, top, right, bottom), and expected DIP half-pin count.
ROWS = (
    ("A202/rear", None, 20),  # Hidden by the cartridge housing.
    ("A202/front", (380, 335, 561, 341), 20),
    ("A200/rear", (390, 356, 517, 365), 14),
    ("A200/front", (390, 416, 517, 422), 14),
    ("A201/rear", (337, 435, 517, 443), 20),
    ("A201/front", (337, 495, 517, 502), 20),
    ("A205/rear", (784, 139, 820, 146), 4),
    ("A205/front", (784, 171, 820, 177), 4),
)
THRESHOLDS = (16, 21, 26, 29)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    data = args.source.read_bytes()
    digest = hashlib.sha1(f"blob {len(data)}\0".encode() + data).hexdigest()
    if digest != BLOB:
        parser.exit(2, "Not the pinned Rev.16 component-side photo.\n")
    with Image.open(args.source) as photo:
        if photo.size != IMAGE_SIZE:
            parser.exit(2, "Unexpected photo size.\n")
        image = np.asarray(photo.convert("RGB"), dtype=np.int16)

    report = []
    for ref, box, expected in ROWS:
        if box is None:
            report.append({"row": ref, "state": "occluded", "expectedFromPackage": expected})
            continue
        l, t, r, b = box
        levels = image[t:b, l:r].min(axis=2).max(axis=0)
        candidates = [(find_peaks(levels, prominence=value, distance=7)[0] + l).tolist()
                      for value in THRESHOLDS]
        complete = len(candidates[0]) == expected and all(xs == candidates[0] for xs in candidates[1:])
        row = {"row": ref, "state": "consistent" if complete else "ambiguous",
               "boundsPx": box, "expectedFromPackage": expected,
               "thresholds": THRESHOLDS, "peakColumnsPx": candidates}
        if complete:
            x = np.asarray(candidates[0], dtype=float)
            n = np.arange(x.size)
            pitch, intercept = np.polyfit(n, x, 1)
            residual = np.abs(x - (intercept + pitch * n)).max()
            lo, hi = (8.7, 9.6) if ref.startswith("A205/") else (8.9, 9.4)
            if lo < pitch < hi and residual < 2.8:
                row.update(pitchPx=round(float(pitch), 3),
                           maxFitResidualPx=round(float(residual), 3))
            else:
                row["state"] = "ambiguous"
        report.append(row)

    status = [item["state"] for item in report]
    if status != ["occluded", "consistent", "ambiguous", "ambiguous",
                  "consistent", "consistent", "consistent", "ambiguous"]:
        raise ValueError("Unexpected optical evidence; do not infer missing pins")
    output = {"sourceGitBlob": digest, "imageSizePx": IMAGE_SIZE, "rows": report,
              "scope": "Photo highlights only. Not pad/drill centres or a physical scale."}
    with args.output.open("x", encoding="utf-8") as stream:
        json.dump(output, stream, indent=2)
        stream.write("\n")
    for row in report:
        print(row["row"], row["state"], row.get("pitchPx"), row.get("maxFitResidualPx"))


if __name__ == "__main__":
    main()
