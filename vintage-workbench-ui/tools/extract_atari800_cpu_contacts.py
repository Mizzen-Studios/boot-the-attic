"""Identify photograph-visible Atari 800 CPU card J101 contact faces, not nets."""
import argparse
from pathlib import Path
from PIL import Image
from scipy.ndimage import label
from contourpy import contour_generator
import hashlib
import json
import numpy as np

def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    path = args.source
    blob = hashlib.sha1(f"blob {path.stat().st_size}\0".encode() + path.read_bytes()).hexdigest()
    if blob != "db27ce66033d002cc9fd213279326bccd98a616d":
        parser.exit(2, "Expected the pinned Evan-Amos Atari 800 CPU-card image.\n")
    with Image.open(path) as f:
        aligned = f.convert("RGB").rotate(21.4, expand=True, fillcolor="white",
                                         resample=Image.Resampling.BICUBIC)
    r, g, b = np.moveaxis(np.asarray(aligned, dtype=np.int16), 2, 0)
    y, x = np.indices(r.shape)
    roi = (x > 260) & (x < 845) & (y > 654) & (y < 692)

    def contacts(offset: int) -> list[tuple[np.ndarray, np.ndarray, int]]:
        gold = roi & (r > 170+offset) & (g > 110+offset) & (r > g+18) & (g > b+50)
        labs, _ = label(gold)
        found = []
        for ident, count in enumerate(np.bincount(labs.ravel())[1:], 1):
            if count < 100:
                continue
            yy, xx = np.where(labs == ident)
            # Threshold holes from glare/pitting are not evidence of missing metal.
            paths = contour_generator(z=(labs == ident).astype(float)).lines(.5)
            outer = max(paths, key=len)
            if not np.array_equal(outer[0], outer[-1]):
                raise ValueError("Non-closed optical contour")
            found.append((np.array([xx.mean(), yy.mean()]), outer[:-1], int(count)))
        return sorted(found, key=lambda a:a[0][0])

    cases = [contacts(d) for d in (-8,0,8)]
    if [len(c) for c in cases] != [28, 28, 28]:
        raise ValueError("Expected 28 separate domains at each threshold")
    centre = np.array([c[0] for c in cases[1]])
    err = max(np.linalg.norm(np.array([c[0] for c in other])-centre, axis=1).max()
              for other in (cases[0],cases[2]))
    spacing = np.diff(centre[:, 0])
    if err >= 1.0 or spacing.min() <= 19 or spacing.max() >= 22:
        raise ValueError("Contact centres failed the optical repeatability or spacing check")

    # Calibrated only to the image. No millimetres inferred from this perspective.
    data = {"sourceGitBlob":blob, "sourceImagePx":[960,679], "alignedImagePx":list(aligned.size),
            "rotationDegCounterClockwise":21.4, "bodyMarking":"AB612981",
            "meaning":"Visible front J101 finger faces only; left to right optical order, not pin numbers.",
            "maxThresholdCentroidDriftPx":round(float(err),3),
            "meanAdjacentCentroidSpacingPx":round(float(spacing.mean()),3),
            "contacts":[{"visualIndex":i+1, "centroidPx":np.round(c,3).tolist(),
                         "outlinePx":o.tolist(), "pixels":int(n)} for i,(c,o,n) in enumerate(cases[1])]}
    with args.output.open("x", encoding="utf-8") as stream:
        json.dump(data, stream, separators=(",", ":"))
        stream.write("\n")
    print("confirmed", len(centre),"contacts at every threshold; drift",round(float(err),3),
          "px; spacing range", np.round([spacing.min(),spacing.max()],3))


if __name__ == "__main__":
    main()
