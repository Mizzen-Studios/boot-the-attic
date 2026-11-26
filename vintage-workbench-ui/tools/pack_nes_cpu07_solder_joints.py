#!/usr/bin/env python3
"""Pack verified CPU-07 visible solder centres. Not metrics or electrical pinouts."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

REAR_HASH = '64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10'
REGISTRATION_HASH = '014cc1a1d04c67a993e76594208825b8e9d33b1b41313ec5ce75cd70f6bf6ebe'
UV_SCALE = 1_000_000
U5_ROWS = (((1777, 1315), (2737, 1312)), ((1778, 1617), (2738, 1617)))

# Number of positions and two optical windows per named package. Coordinates
# follow the actual solder rows (not a generic DIP grid) on this pinned photo.
ADDITIONAL_DIP_ROWS = {
    'U1': (12, ((3297, 2118), (3858, 2120)), ((3294, 2269), (3854, 2267))),
    'U2': (10, ((2282, 1767), (2737, 1766)), ((2282, 1919), (2737, 1918))),
    'U3': (8, ((3900, 1204), (4253, 1202)), ((3900, 1357), (4253, 1354))),
    'U4': (12, ((2176, 2173), (2735, 2172)), ((2176, 2325), (2735, 2323))),
    'U7': (8, ((1724, 709), (2078, 709)), ((1724, 861), (2078, 860))),
    'U8': (8, ((1724, 962), (2078, 962)), ((1724, 1113), (2078, 1113))),
    'U9': (7, ((1297, 1515), (1600, 1517)), ((1297, 1666), (1600, 1668))),
    'U10': (8, ((1654, 1871), (2005, 1869)), ((1648, 2023), (2005, 2021))),
}
# Optical row, position (zero-based; never electrical pin numbering).
# U3's rear-left tip is partly hidden by dark residue; do not extrapolate it.
OBSCURED_POSITIONS = {('U3', 0, 0)}


# Two opposed P2 rows, and narrow connector fields outside the RF shield.
# P4 starts at the next clearly exposed land: its left end is covered by
# residue in the original. P1 is occluded by its socket and absent here.
CONNECTOR_SEEDS = {
    'P2': (21, (140, 158, 176), 150, 3, 8, (44, 57), [
        np.linspace((2408, 998), (3574, 995), 24),
        np.linspace((2408, 1125), (3574, 1121), 24),
    ]),
    'P4': (17, (140, 158, 176), 60, 3, 8, (35, 45), [
        np.linspace((1196, 451), (1396, 451), 6),
    ]),
    'P5': (17, (120, 140, 160), 125, 3, 8, (37, 46), [
        np.linspace((817, 786), (818, 1026), 7),
    ]),
    'P6': (35, (120, 140, 160), 800, 5, 11, (94, 151), [
        [(916, 1232), (916, 1333), (917, 1432), (916, 1532), (916, 1683)],
    ]),
}


# Fitted-side body projections locate these groups, but the coordinates
# below are seeded exclusively on metal actually visible on the rear photo.
# RA2 has five fitted contacts; the offset neighboring spot is not part of it.
SUPPORT_SEEDS = {
    'Q1': (22, (120, 140, 160), 65, 5, 9, (42, 59), [[(1424, 1276), (1473, 1276), (1523, 1276)]]),
    'Q2': (22, (120, 140, 160), 65, 5, 9, (42, 59), [[(4039, 763), (4090, 763), (4140, 763)]]),
    'Q3': (22, (120, 140, 160), 65, 5, 9, (42, 59), [[(4041, 953), (4091, 953), (4142, 953)]]),
    'X2': (22, (120, 140, 160), 65, 5, 9, (42, 59), [[(1424, 1911), (1424, 1960), (1424, 2010)]]),
    'TC1': (29, (120, 140, 160), 65, 6, 15, (95, 122), [[(3773, 742), (3773, 850)]]),
    'RA1': (19, (120, 140, 160), 65, 5, 9, (42, 59), [
        np.linspace((2279, 808), (2886, 806), 13),
    ]),
    'RA2': (18, (120, 140, 160), 65, 5, 9, (42, 59), [
        np.linspace((3295, 1487), (3499, 1486), 5),
    ]),
}


# Original-revision through-hole passives: individual optical search seeds
# from explicit front terminal projections or matched front/rear photo crops.
# X1 includes both terminals and the two observed retaining-wire anchors.
PASSIVE_SEEDS = {
    'R6': ((1324, 1382), (1518, 1378)),
    'R2': ((1211, 1747), (1397, 1744)),
    'C41': ((3671, 740), (3674, 804)),
    'C42': ((4076, 845), (4141, 844)),
    'C43': ((3900, 757), (3966, 756)),
    'C44': ((4202, 1013), (4265, 1013)),
    'C45': ((3889, 1131), (3952, 1131)),
    'C25': ((4223, 1422), (4323, 1418)),
    'C-near-U3': ((4212, 1496), (4313, 1490)),
    'C-at-WRAM': ((4028, 2084), (4030, 2172)),
    'C32': ((3167, 1542), (3167, 1636)),
    'C22': ((3133, 2173), (3130, 2272)),
    'C-near-U5-left': ((2926, 1790), (2929, 1898)),
    'C40': ((1728, 909), (1830, 906)),
    'C37-row': ((1388, 535), (1388, 600)),
    'C36-row': ((1337, 531), (1337, 599)),
    'C35-row': ((1288, 531), (1287, 596)),
    'C34-row': ((1239, 531), (1232, 600)),
    'C33-row': ((1183, 534), (1183, 603)),
    'C-near-P5-inner': ((1002, 1019), (1008, 1115)),
    'C18': ((993, 1280), (1094, 1281)),
    'C17': ((991, 1376), (1093, 1377)),
    'C16': ((991, 1479), (1093, 1478)),
    'C15': ((993, 1578), (1095, 1574)),
    'C14': ((995, 1679), (1093, 1684)),
    'C20': ((1472, 1442), (1539, 1444)),
    'C21': ((1323, 1445), (1387, 1446)),
    'C-near-U2': ((2155, 1863), (2153, 1958)),
    'C5': ((1276, 2161), (1360, 2160)),
    'C4': ((1209, 2074), (1209, 2182)),
    'R9': ((3473, 1278), (3270, 1277)),
    'R7': ((3473, 1330), (3269, 1332)),
    'R8': ((3472, 1385), (3268, 1384)),
    'R13': ((4269, 750), (4269, 956)),
    'R12': ((4202, 752), (4204, 954)),
    'R11': ((3939, 855), (3938, 1054)),
    'R10': ((3870, 854), (3877, 1055)),
    'C2': ((2077, 2075), (2066, 2259)),
    'X1': ((3472, 723), (3471, 823), (3269, 650), (3265, 906)),
    'R-at-ram-a': ((4281, 1991), (4284, 2195)),
    'R-at-ram-b': ((4206, 1991), (4206, 2195)),
    'R5': ((1248, 1257), (1248, 1463)),
    'R1': ((1574, 1859), (1578, 2061)),
    'FC1': ((1199, 1817), (1205, 2011)),
    'FC2': ((1282, 1814), (1281, 2016)),
}


def observed_passive_row(rgb, seeds, ref):
    # A small circle separates near-neighbor pads and clips protruding leads.
    return observed_connector_row(rgb, seeds, (16, (110, 130, 150),
                                  20, 6, 12, (40, 290)), ref)


def observed_connector_row(rgb, seeds, limits, ref):
    radius, thresholds, min_pixels, drift_limit, shift_limit, pitch_range = limits
    dy, dx = np.ogrid[-radius:radius + 1, -radius:radius + 1]
    footprint = dx**2 + dy**2 <= radius**2
    seeds = np.asarray(seeds).round().astype(int)
    estimates = []
    for threshold in thresholds:
        row = []
        for x, y in seeds:
            patch = rgb[y-radius:y+radius+1, x-radius:x+radius+1]
            ys, xs = np.where(footprint & (np.min(patch, axis=2) >= threshold))
            if len(xs) < min_pixels:
                raise ValueError(f'{ref}: joint has insufficient observed metal at {(x, y)}')
            row.append((x-radius+xs.mean(), y-radius+ys.mean()))
        estimates.append(row)
    median_threshold = np.array(estimates[1])
    drift = np.linalg.norm(np.array(estimates)-median_threshold, axis=2).max()
    shift = np.linalg.norm(median_threshold-seeds, axis=1).max()
    pitches = np.linalg.norm(np.diff(median_threshold, axis=0), axis=1)
    if not (drift < drift_limit and shift < shift_limit and
            pitches.min() > pitch_range[0] and pitches.max() < pitch_range[1]):
        raise ValueError(f'{ref}: optical centroid changed or failed pitch check')
    return median_threshold


def expect(path, digest):
    data = path.read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise ValueError(f'Unexpected original CPU-07 input: {path}')
    return data


def observed_row(rgb, endpoints):
    midpoint_results = []
    radius = 20
    for threshold in (166, 179, 192):
        row = []
        for x, y in np.linspace(*endpoints, 20).round().astype(int):
            patch = rgb[y-radius:y+radius+1, x-radius:x+radius+1]
            mask = np.min(patch, axis=2) >= threshold
            ys, xs = np.where(mask)
            if len(xs) < 25 or mask[[0, -1]].any() or mask[:, [0, -1]].any():
                raise ValueError(f'Unresolved joint at {(x, y)}')
            row.append((x-radius+xs.mean(), y-radius+ys.mean()))
        midpoint_results.append(row)
    mid = np.array(midpoint_results[1])
    drift = np.linalg.norm(np.array(midpoint_results)-mid, axis=2).max()
    distances = np.linalg.norm(np.diff(mid, axis=0), axis=1)
    if drift >= 3 or distances.min() < 46 or distances.max() > 55:
        raise ValueError('U5 row centroid stability or pitch check failed')
    return mid


def observed_dip_row(rgb, chip, row_index, count, endpoints):
    radius = 20
    dy, dx = np.ogrid[-radius:radius + 1, -radius:radius + 1]
    window = dx**2 + dy**2 <= radius**2
    seeds = [
        (x, y) for i, (x, y) in enumerate(np.linspace(*endpoints, count).round().astype(int))
        if (chip, row_index, i) not in OBSCURED_POSITIONS
    ]
    estimates = []
    for threshold in (166, 179, 192):
        row = []
        for x, y in seeds:
            patch = rgb[y-radius:y+radius+1, x-radius:x+radius+1]
            ys, xs = np.where(window & (np.min(patch, axis=2) >= threshold))
            if len(xs) < 120:
                raise ValueError(f'{chip} row {row_index}: unresolved joint near {(x, y)}')
            row.append((x-radius+xs.mean(), y-radius+ys.mean()))
        estimates.append(row)
    mid = np.array(estimates[1])
    drift = np.linalg.norm(np.array(estimates)-mid, axis=2).max()
    shift = np.linalg.norm(mid-np.array(seeds), axis=1).max()
    distances = np.linalg.norm(np.diff(mid, axis=0), axis=1)
    if drift >= 2 or shift >= 10 or distances.min() < 47 or distances.max() > 55:
        raise ValueError(f'{chip} row {row_index}: light centroid or pitch check failed')
    return mid


def pack(rear, register):
    expect(rear, REAR_HASH)
    report = json.loads(expect(register, REGISTRATION_HASH))
    with Image.open(rear) as im:
        if im.size != (5280, 3690) or im.getexif().get(274, 1) != 1:
            raise ValueError('Unexpected donor dimensions or orientation')
        rgb = np.asarray(im.convert('RGB'))
    fit = next(item for item in report['fits'] if item['minimumRgb'] == 243)
    matrix = np.array(fit['componentToSolderHomography'])
    scale = fit['inverseScale']
    inverse = np.linalg.inv(matrix)
    groups = {
        'U5': [observed_row(rgb, endpoints) for endpoints in U5_ROWS],
        'U6': [np.array(row['solderPixels']) for row in report['u6SolderJointRows']],
    }
    for chip, (count, *endpoints) in ADDITIONAL_DIP_ROWS.items():
        groups[chip] = [
            observed_dip_row(rgb, chip, i, count, line) for i, line in enumerate(endpoints)
        ]
    for ref, (*limits, rows) in (CONNECTOR_SEEDS | SUPPORT_SEEDS).items():
        groups[ref] = [observed_connector_row(rgb, row, limits, ref) for row in rows]
    for ref, seeds in PASSIVE_SEEDS.items():
        groups[ref] = [observed_passive_row(rgb, seeds, ref)]
    for chip, rows in groups.items():
        groups[chip] = []
        for row in rows:
            xyw = np.column_stack((row/scale, np.ones(len(row)))) @ inverse.T
            component = xyw[:, :2]*scale/xyw[:, 2, None]
            uv = np.round(component / [4570, 3330] * UV_SCALE).astype(int)
            if not ((uv > 0)&(uv < UV_SCALE)).all():
                raise ValueError('Joint escaped face UV range')
            groups[chip].append(uv.tolist())
    return ("// Generated from pinned Evan-Amos rear donor + board registration.\n"
            "// Visible solder joint optical centres in component UV; row order is not electrical pin numbering.\n"
            f"export const nesCpu07SolderUvScale={UV_SCALE};\n"
            f"export const nesCpu07SolderRows={json.dumps(groups, separators=(',',':'))};\n")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('rear', 'registration', 'output'):
        parser.add_argument(field, type=Path)
    args = parser.parse_args()
    args.output.write_text(pack(args.rear, args.registration))
