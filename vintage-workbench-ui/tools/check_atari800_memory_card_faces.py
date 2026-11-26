#!/usr/bin/env python3
"""Measure Atari 800 card front-face landmarks without inferring hidden routing."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import find_objects, label

CARDS = {
    "ram": {
        "title": "Atari 800 16 KiB RAM card",
        "source": "https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg",
        "sha256": "4c3ba097f7d4f970b42517323a6c63b2e035c14cef1c92522f9d65f9e7d84083",
        "nativeSizePx": (4500, 3150),
        "artwork": "C014700 REV F",
        "sticker": "AJ163851",
        "ics": [
            (f"Z{ref}", x, y, "MOSTEK MK4116N-3GP C014331-09")
            for ref, (x, y) in zip(range(512, 504, -1), (
                (265, 446), (356, 444), (452, 442), (550, 440),
                (641, 438), (741, 438), (852, 437), (956, 435),
            ))
        ] + [
            ("Z502", 300, 659, "74LS244N"),
            ("Z504", 454, 664, "DM74LS158N"),
            ("Z503", 614, 663, "DM74LS158N"),
            ("Z501", 748, 663, "SN74LS10NDS"),
        ],
    },
    "rom": {
        "title": "Atari 800 10 KiB OS personality card",
        "source": "https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-10K-ROM.jpg",
        "sha256": "f7cb7651bf0af2e1c805cf81fc89375bef7d40bb2c9647ac14e05c03e1e5b7d7",
        "nativeSizePx": (4470, 3210),
        "artwork": "C012989 REV E",
        "sticker": "AK414300",
        "ics": [
            ("A401", 320, 466, "C014599B"),
            ("A403", 470, 448, "C012499B"),
            ("A402", 619, 470, "C012399B"),
            ("Z401", 727, 452, "DM74LS138N / INS82LS05N"),
            ("Z403", 653, 652, "SN74LS09N"),
            ("Z402", 828, 658, "SN74LS00NDS"),
        ],
    },
}


def aligned_source(path, spec):
    if hashlib.sha256(path.read_bytes()).hexdigest() != spec["sha256"]:
        raise ValueError(f"Wrong pinned image for {spec['title']}")
    with Image.open(path) as image:
        if image.size != spec["nativeSizePx"]:
            raise ValueError("Unexpected source dimensions")
        resized = image.convert("RGB").resize(
            (1120, round(1120 * image.height / image.width)),
            Image.Resampling.BICUBIC,
        )
        return resized.rotate(20.5, resample=Image.Resampling.BICUBIC,
                              expand=True, fillcolor="white")


def contact_centroids(image, offset):
    ox, oy = 375, 752
    crop = np.asarray(image.crop((ox, oy, 928, 783)), dtype=np.int16)
    r, g, b = np.moveaxis(crop, -1, 0)
    islands, _ = label((r > 170 + offset) & (g > 110 + offset)
                       & (r > g + 18) & (g > b + 50))
    found = []
    for k, bounds in enumerate(find_objects(islands), 1):
        if bounds is None:
            continue
        row, col = bounds
        y, x = np.where(islands[bounds] == k)
        if len(x) >= 100:
            found.append((x.mean() + ox + col.start, y.mean() + oy + row.start))
    return np.array(sorted(found))


def measure_card(path, spec):
    image = aligned_source(path, spec)
    variants = [contact_centroids(image, offset) for offset in (-7, 0, 7)]
    if [len(v) for v in variants] != [22, 22, 22]:
        raise ValueError(f"Contact count did not reproduce for {spec['title']}")
    baseline = variants[1]
    error = float(np.max(np.linalg.norm(np.array(variants) - baseline, axis=2)))
    pitch = np.diff(baseline[:, 0])
    if error >= 0.5 or pitch.min() < 22 or pitch.max() > 27:
        raise ValueError("Unstable contact segmentation")
    summary = {k: v for k, v in spec.items() if k != "ics"}
    return {
        **summary,
        "alignedSizePx": image.size,
        "visibleFingerCentroidsPx": baseline.round(3).tolist(),
        "maximumThresholdDriftPx": round(error, 3),
        "visibleIcBodyCentres": [
            {"reference": ref, "alignedCentrePx": [x, y], "observedText": marking}
            for ref, x, y, marking in spec["ics"]
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("ram_photo", type=Path)
    parser.add_argument("os_photo", type=Path)
    args = parser.parse_args()
    try:
        cards = [measure_card(path, CARDS[k]) for k, path in
                 (("ram", args.ram_photo), ("rom", args.os_photo))]
    except (OSError, ValueError) as exc:
        parser.error(str(exc))
    print(json.dumps({
        "coordinates": "Width 1120 before 20.5-degree counterclockwise rotation. Top-left origin, x right, y down.",
        "limits": "Independent photos, not scans. Manual IC body centres and optical finger centroids only; no pin numbering, mm scaling, back-side artwork or common-machine provenance.",
        "cards": cards,
    }, indent=2))


if __name__ == "__main__":
    main()
