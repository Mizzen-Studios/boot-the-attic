"""Extract approximate IBM 5150 component-face routing from a pinned donor.

Usage: python pack_ibm5150_optical.py german-original.jpg > ibm5150-optical-data.mjs
The crop windows bound visible trace corridors; no net continuity is inferred.
"""
import base64
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

SOURCE = 'https://commons.wikimedia.org/wiki/File:IBM_PC_Motherboard_(1981).jpg'
PIN = '2b0e39a51ebef394f292f331ddbb362af86ad5e6c0e94b1dab20427a21710a38'
SIZE = (1603, 1147)
# Source pixels, x right, y down. Avoid fitted bodies and pin rows.
WINDOWS = (
    (345, 1210, 1065, 1336), (330, 1477, 1090, 1596),
    (340, 1728, 1099, 1841), (315, 1980, 1098, 2095),
    (391, 1001, 1038, 1091), (860, 555, 899, 1000),
    (1470, 578, 1668, 1075), (1478, 1092, 1520, 1385),
    (1971, 598, 2040, 1020), (1705, 1835, 1993, 1939),
    (2060, 1841, 2203, 1993), (2323, 1845, 2488, 1990),
    (2573, 1850, 2746, 1983), (2812, 1845, 3011, 1980),
    (132, 1470, 261, 1924), (634, 215, 895, 245),
    (310, 568, 818, 605), (1614, 575, 1976, 628),
    (1720, 819, 1987, 919), (2262, 723, 2305, 974),
    (2527, 336, 2571, 865), (2785, 341, 2825, 726),
    (180, 215, 201, 988), (83, 765, 102, 1452),
    (820, 391, 1103, 419), (883, 697, 1050, 737),
    (1188, 561, 1435, 586), (1205, 1382, 1441, 1410),
    (1204, 1903, 1457, 1984), (1997, 191, 2047, 394),
    (2051, 918, 2304, 1025), (2315, 431, 2534, 477),
    (2544, 862, 2804, 909), (2830, 896, 3061, 967),
    (314, 963, 775, 1060), (1523, 1501, 1604, 1896),
)

def extract(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != PIN:
        raise ValueError('Expected the pinned German 5150 photograph')
    with Image.open(path) as im:
        if im.size != (3206, 2294):
            raise ValueError('Unexpected donor dimensions')
        r, g, b = np.moveaxis(np.asarray(im.convert('RGB')).astype(np.float32), -1, 0)
    teal = g + b - .8 * r
    background = ndimage.median_filter(teal, size=11)
    candidates = (teal - background > 12) & (g-r > 27) & (b-r > 11) & (g > 87)
    footprint = ndimage.generate_binary_structure(2, 2)
    mask = np.zeros_like(candidates)
    for left, top, right, bottom in WINDOWS:
        region = candidates[top:bottom, left:right]
        labels, count = ndimage.label(region, structure=footprint)
        sizes = np.bincount(labels.ravel(), minlength=count+1)
        select = np.zeros(count+1, dtype=bool)
        for idx, bounds in enumerate(ndimage.find_objects(labels), 1):
            if bounds:
                y, x = (s.stop-s.start for s in bounds)
                long, short = max(x,y), min(x,y)
                select[idx] = (long >= 18 and sizes[idx] >= 25 and short <= 85
                               and long >= short * 1.25)
        mask[top:bottom, left:right] |= select[labels]
    # Preserve even fine ridges if one of four original pixels supports it.
    # The separately measured 13 inter-slot polygons supersede this region.
    mask[1245:1320, 648:813] = False
    return mask.reshape(SIZE[1],2,SIZE[0],2).any(axis=(1,3))

def pack(mask):
    pixels = mask.ravel().astype(np.uint8)
    boundaries = np.r_[0, np.flatnonzero(pixels[1:] != pixels[:-1])+1, len(pixels)]
    packed = bytearray()
    for start, stop in zip(boundaries[:-1], boundaries[1:]):
        run = (int(stop-start) << 1) | int(pixels[start])
        while run >= 128:
            packed.append((run & 127) | 128)
            run >>= 7
        packed.append(run)
    return base64.b64encode(packed).decode('ascii')

if __name__ == '__main__':
    mask = extract(Path(sys.argv[1]))
    if len(sys.argv) > 2:
        Image.fromarray(mask).save(sys.argv[2])
    print('// Approximate component-face route artwork from German, CC BY-SA 3.0.')
    print('// ' + SOURCE)
    print('// Data only: no photograph, hidden copper, or claim of continuity.')
    print(f'export const ibmOpticalSize = {json.dumps(SIZE)};')
    print(f'export const ibmOpticalPixelCount = {int(mask.sum())};')
    print(f'export const ibmOpticalBits = {json.dumps(pack(mask))};')
