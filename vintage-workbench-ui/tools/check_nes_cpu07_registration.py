#!/usr/bin/env python3
"""Register the two pinned NES-CPU-07 photographs, not a metric board drawing."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import label

SOURCES = (
    ("component", (4570, 3330), "2158318ca6e7c913fce4220e8763dc8df4b37e70fea50cf29a1c975556a5b46c",
     "https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Top.jpg"),
    ("solder", (5280, 3690), "64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10",
     "https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg"),
)

# Windows are manually paired in respective unreflected 1100 px-wide thumbnails.
# The algorithm measures the white open aperture, not the surrounding metal.
FIT = (
    ("io_corner", (908, 39), (183, 98)),
    ("io_step", (734, 39), (332, 98)),
    ("opposite_corner", (60, 38), (913, 95)),
    ("io_edge_lower", (907, 421), (183, 426)),
    ("opposite_corner_lower", (25, 557), (943, 544)),
)
CHECK = (
    ("expansion_near_opposite_side", (82, 558), (895, 545)),
    ("expansion_near_io_side", (709, 559), (352, 545)),
    ("io_corner_small", (884, 37), (203, 99)),
    ("opposite_edge_metal_land", (60, 182), (913, 220)),
)


def load_image(path, source):
    name, dimensions, digest, _ = source
    if hashlib.sha256(path.read_bytes()).hexdigest() != digest:
        raise ValueError(f"{name} photo SHA-256 mismatch")
    with Image.open(path) as im:
        if im.size != dimensions or im.getexif().get(274, 1) != 1:
            raise ValueError(f"{name} photo dimensions or orientation mismatch")
        return im.convert("RGB")


def aperture(im, point, threshold):
    x, y = (round(value * im.width / 1100) for value in point)
    radius = 49
    region = np.asarray(im.crop((x-radius, y-radius, x+radius+1, y+radius+1)))
    islands, _ = label(np.min(region, axis=2) >= threshold)
    best = np.bincount(islands.ravel())[1:]
    if not best.size or best.max() < 25:
        raise ValueError(f"No aperture around {point}")
    rows, cols = np.where(islands == best.argmax() + 1)
    if min(rows.min(), cols.min(), 2*radius-rows.max(), 2*radius-cols.max()) < 1:
        raise ValueError(f"Aperture touches edge of window around {point}")
    return np.array([x-radius+cols.mean(), y-radius+rows.mean()])


def u6_landmarks(im):
    # Endpoints were picked on the solder-side image. These are optical
    # centroids in left-to-right order, not electrical pin numbers.
    pixels = np.asarray(im)
    rows = (
        ((3295, 1563), (4258, 1561)),
        ((3295, 1868), (4258, 1864)),
    )
    result = []
    for start, end in rows:
        measurements = []
        for threshold in (166, 179, 192):
            centers = []
            for x, y in np.linspace(start, end, 20).round().astype(int):
                radius = 20
                rgb = pixels[y-radius:y+radius+1, x-radius:x+radius+1]
                mask = np.min(rgb, axis=2) >= threshold
                r, c = np.where(mask)
                if len(r) < 25 or np.any(mask[[0, -1], :]) or np.any(mask[:, [0, -1]]):
                    raise ValueError(f"U6 joint is missing or clipped around {(x, y)}")
                centers.append([x-radius+c.mean(), y-radius+r.mean()])
            measurements.append(centers)
        middle = np.array(measurements[1])
        drift = np.linalg.norm(np.array(measurements) - middle, axis=2).max()
        pitch = np.linalg.norm(np.diff(middle, axis=0), axis=1)
        if drift > 2 or pitch.min() < 46 or pitch.max() > 55:
            raise ValueError("U6 solder centroids fail stability or pitch check")
        result.append({
            "solderPixels": middle.round(3).tolist(),
            "maxThresholdDriftPx": round(float(drift), 3),
            "adjacentSpacingPx": [round(float(pitch.min()), 3), round(float(pitch.max()), 3)],
        })
    return result


def measure(images, threshold):
    return np.array([[aperture(im, p, threshold)
                      for im, p in zip(images, row[1:])] for row in (*FIT, *CHECK)])


def homography(src, dst):
    # Work in normalized frame coordinates to reduce scale ill-conditioning.
    src, dst = src / 5000, dst / 5000
    rows = []
    for (x, y), (u, v) in zip(src, dst):
        rows.extend(((x, y, 1, 0, 0, 0, -u*x, -u*y),
                     (0, 0, 0, x, y, 1, -v*x, -v*y)))
    coef, _, rank, _ = np.linalg.lstsq(rows, dst.ravel(), rcond=None)
    if rank != 8:
        raise ValueError("Registration anchors do not constrain a homography")
    return np.append(coef, 1).reshape(3, 3)


def solve(points, threshold):
    src, dst = points[:, 0], points[:, 1]
    matrix = homography(src[:len(FIT)], dst[:len(FIT)])
    vec = np.column_stack((src/5000, np.ones(len(src)))) @ matrix.T
    predicted = 5000 * vec[:, :2] / vec[:, 2, None]
    errors = np.linalg.norm(predicted-dst, axis=1)
    if np.linalg.det(matrix) >= 0:
        raise ValueError("Registration lost the expected mirror reflection")
    return {
        "minimumRgb": threshold,
        "inverseScale": 5000,
        "componentToSolderHomography": matrix.round(9).tolist(),
        "landmarks": [
            {"id": row[0], "role": "fit" if i < len(FIT) else "held-out",
             "componentPixel": src[i].round(3).tolist(), "solderPixel": dst[i].round(3).tolist(),
             "solderPixelError": round(float(errors[i]), 3)}
            for i, row in enumerate((*FIT, *CHECK))
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("component_photo", type=Path)
    parser.add_argument("solder_photo", type=Path)
    args = parser.parse_args()
    try:
        images = [load_image(path, src) for path, src in
                  zip((args.component_photo, args.solder_photo), SOURCES)]
        thresholds = (232, 243, 250)
        captures = [measure(images, threshold) for threshold in thresholds]
        drift = float(np.linalg.norm(np.array(captures) - captures[1], axis=3).max())
        result = {
            "board": "Nintendo NES-CPU-07",
            "status": "Image registration evidence only; not drill, copper, or CAD geometry.",
            "coordinateSystem": "Raw source pixels, origin top-left, x right and y down on each face.",
            "sources": [
                {"face": face, "dimensions": list(dim), "sha256": sha,
                 "url": url, "author": "Evan-Amos", "license": "public domain"}
                for face, dim, sha, url in SOURCES
            ],
            "maxCentroidDriftPx": round(drift, 3),
            "u6SolderJointRows": u6_landmarks(images[1]),
            "fits": [solve(capture, threshold)
                     for capture, threshold in zip(captures, thresholds)],
        }
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
