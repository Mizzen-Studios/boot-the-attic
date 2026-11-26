#!/usr/bin/env python3
"""Create a binary approximation of visible tracks from Gekkio DMG Unit #1."""
import argparse
import hashlib
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import grey_opening, label, maximum_filter

SOURCE = 'ff7d1f42320fe1ae39c74688954408808c785f9ce3f940b32f2c638fd23436ec'
# Isolate exposed board fields, avoiding the large cartridge socket and side hardware.
FIELDS = [(97, 19, 651, 488), (649, 97, 813, 490), (79, 280, 162, 336)]
EXCLUSIONS = [
    (102, 16, 281, 160), (418, 17, 450, 66), (574, 17, 607, 67),
    (617, 28, 645, 83), (492, 63, 537, 137), (434, 76, 489, 103),
    (282, 146, 541, 336), (535, 108, 693, 283), (534, 345, 721, 488),
    (720, 288, 841, 464), (694, 90, 812, 267), (226, 252, 279, 389),
    (208, 175, 251, 245), (210, 301, 233, 349), (185, 305, 207, 336),
    (293, 358, 379, 488), (194, 416, 243, 464), (596, 328, 634, 370),
    (68, 313, 142, 339), (86, 282, 141, 312), (773, 447, 812, 490),
]


def build(source: Path, output: Path) -> None:
    if hashlib.sha256(source.read_bytes()).hexdigest() != SOURCE:
        raise ValueError('Expected the pinned Gekkio Unit #1 component-side photograph')
    photo = np.asarray(Image.open(source).convert('RGB'), dtype=np.int16)
    red, green, blue = photo.transpose((2, 0, 1))
    # Bare optical contrast, not continuity: thin greener/yellower ridges on solder mask.
    signal = green
    contrast = signal - grey_opening(signal, size=13)
    allowed = np.zeros(red.shape, dtype=bool)
    for x0, y0, x1, y1 in FIELDS:
        allowed[y0:y1, x0:x1] = True
    for x0, y0, x1, y1 in EXCLUSIONS:
        allowed[y0:y1, x0:x1] = False
    silk = (green - red < 30) | (green > 217)
    candidates = allowed & (green - red > 33) & (green - blue > 25)
    candidates &= (contrast > 24) & ~maximum_filter(silk, size=3)
    labels, _ = label(candidates, structure=np.ones((3, 3), dtype=bool))
    retained = np.bincount(labels.ravel()) >= 12
    retained[0] = False
    alpha = (retained[labels] * 255).astype(np.uint8)
    image = Image.new('RGBA', (red.shape[1], red.shape[0]), (236, 228, 151, 0))
    image.putalpha(Image.fromarray(alpha))
    image.save(output, optimize=True)


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('source', type=Path)
    cli.add_argument('output', type=Path)
    args = cli.parse_args()
    build(args.source, args.output)
