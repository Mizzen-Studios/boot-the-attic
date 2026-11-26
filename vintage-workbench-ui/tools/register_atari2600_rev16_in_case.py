"""Register the original Rev.16 PCB plane to a photographed in-shell position.

The installed donor was modified before the photo. Use only visibly preserved
board edges and apertures. No post heights or mating-shell geometry is inferred.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

from register_atari2600_rev16_faces import FRONT_SHA, FRONT_URL, fit, project

SOURCE_PAGE = 'https://chester.me/archives/2019/02/renovating-an-atari-2600-av-mod-capacitors-and-power-adaptor-replacement/'
INSTALLED_URL = 'https://chester.me/img/2019/02/atari-board-with-mod.jpg'
INSTALLED_SHA = '007b840c8de5dae043163b47953bb812330d16f74abc7b30e98b42a6ec8519b1'
CORNERS = [
    ('top-left', (48,63), (44,79)),
    ('top-right', (1208,63), (607,89)),
    ('bottom-right', (1208,685), (573,330)),
    ('bottom-left', (48,685), (91,330)),
]
APERTURES = [
    ('outer-upper-left', (70.5,156.6), (62.2,124.8)),
    ('inside-left', (247.4,295.6), (156,185.4)),
    ('outer-upper-right', (1184.3,157.2), (588.5,136)),
    ('inside-right', (1005.8,295.3), (498.5,190.8)),
]

def register(front, installed):
    if hashlib.sha256(front.read_bytes()).hexdigest() != FRONT_SHA:
        raise ValueError('Expected the pinned standalone front donor')
    if hashlib.sha256(installed.read_bytes()).hexdigest() != INSTALLED_SHA:
        raise ValueError('Expected the pinned photographed installed donor')
    with Image.open(installed) as im:
        if im.size != (700,394):
            raise ValueError('Installed source dimensions changed')
    m = fit(CORNERS)
    checks=[]
    for name, p, actual in APERTURES:
        observed = project(m,p)
        residual=float(np.linalg.norm(observed-actual))
        checks.append(dict(name=name, bareFrontPx1250=p, installedPx=actual,
                           predictedInstalledPx=observed.round(3).tolist(), errorPx=round(residual,3)))
    rms=float(np.sqrt(np.mean([p['errorPx']**2 for p in checks])))
    if rms > 4.9 or max(p['errorPx'] for p in checks) > 6.6:
        raise ValueError('Independent optical aperture checks failed')
    return dict(schemaVersion=1, target='Domestic Atari 2600A Vader single-board Rev. 16',
                donor=dict(url=FRONT_URL, sha256=FRONT_SHA),
                mountedDonor=dict(article=SOURCE_PAGE, photo=INSTALLED_URL, sha256=INSTALLED_SHA, dimensionsPx=[700,394],
                    revisionEvidence='Author identifies Rev.16; C015519 and Rev.16 can be read near the left joystick connector.',
                    exclusions='Do not copy aftermarket A/V jacks, board, wiring, removed RF box, changed capacitors, or cuts. Read visually preserved lands only.'),
                coordinateSystem='Standalone front x/y at 1250 px width; installed x/y in native 700x394 image. Corners are optical planar edge intersections, not exact physical dimensions. Bottom-right extrapolated across nearby wiring and board interruption.',
                fittedCorners=CORNERS,
                independentApertures=checks,
                independentRmsInstalledPx=round(rms,3),
                frontToInstalledNormalized1250=m.round(12).tolist(),
                scope='Photographed PCB position and visibly original aperture XY alignment only. Does not establish screw use in these apertures, post types, actual metric coordinates, board height, lower shell supports or closed-case fit. Specimens differ.')

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('front', type=Path)
    parser.add_argument('installed', type=Path)
    args=parser.parse_args()
    print(json.dumps(register(args.front,args.installed),indent=2))
