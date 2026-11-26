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
    for chip, rows in groups.items():
        assert len(rows) == 2
        groups[chip] = []
        for row in rows:
            assert row.shape == (20, 2)
            xyw = np.column_stack((row/scale, np.ones(20))) @ inverse.T
            component = xyw[:, :2]*scale/xyw[:, 2, None]
            uv = np.round(component / [4570, 3330] * UV_SCALE).astype(int)
            if not ((uv > 0)&(uv < UV_SCALE)).all():
                raise ValueError('Joint escaped face UV range')
            groups[chip].append(uv.tolist())
    return ("// Generated from pinned Evan-Amos rear donor + board registration.\n"
            "// U5/U6 optical centres in component UV; row order is not electrical pin numbering.\n"
            f"export const nesCpu07SolderUvScale={UV_SCALE};\n"
            f"export const nesCpu07SolderRows={json.dumps(groups, separators=(',',':'))};\n")


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    for field in ('rear', 'registration', 'output'):
        parser.add_argument(field, type=Path)
    args = parser.parse_args()
    args.output.write_text(pack(args.rear, args.registration))
