"""Express all fifteen rear paths in the pinned NES-CPU-07 component frame.

Usage: python register_nes_cpu07_optical_windows.py registration.json rear-window.json north-east.json front.jpg
Uses the prior tested aperture homography; predictions are not fixture geometry.
"""
import argparse
import hashlib
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image

PINS = (
    '014cc1a1d04c67a993e76594208825b8e9d33b1b41313ec5ce75cd70f6bf6ebe',
    '5ad8c2f7ed2a42d28d72ae029307002cc347ea9ef46d38c60f0628b6ae4ad433',
    '34d5688ca79a87da9060e631bb173a3def0a9d261fdc2c417ca040e780200a97',
)


# Separately marked visible component-face pad/lead bodies, not used to
# fit the transform. E1's counterpart is hidden by U3/C47 and is excluded.
VISIBLE_FRONT = {
    'N1': [(2873,405),(1802,502)],
    'N2': [(2670,404),(1852,502)],
    'N3': [(2312,506),(2222,582)],
    'N4': [(2259,505),(2181,568)],
    'E2': [(557,1098),(475,1059)],
    'E3': [(513,1135),(426,1060)],
}


def checked(raw, expected):
    if hashlib.sha256(raw).hexdigest() != expected:
        raise ValueError('Input is not the pinned registration or optical evidence')
    return json.loads(raw)


def back_to_front(fit, rear_pixels):
    scale=fit['inverseScale']
    m=np.asarray(fit['componentToSolderHomography'])
    if np.linalg.det(m) >= 0:
        raise ValueError('Lost expected front/rear reflection')
    p=np.asarray(rear_pixels) / scale
    v=np.column_stack((p,np.ones(len(p)))) @ np.linalg.inv(m).T
    if not (v[:,2] > 0).all():
        raise ValueError('Degenerate homogeneous coordinates')
    return scale*v[:,:2]/v[:,2,None]


def make(*raw):
    reg,first,new=[checked(b, expected) for b, expected in zip(raw[:3], PINS, strict=True)]
    fits=reg['fits']
    front, rear=reg['sources']
    if len(raw)!=4 or hashlib.sha256(raw[3]).hexdigest() != front['sha256']:
        raise ValueError('Not the pinned donor component photograph')
    with Image.open(BytesIO(raw[3])) as photo:
        if list(photo.size)!=front['dimensions']:
            raise ValueError('Donor component image dimensions changed')
    if first['sourceSha256'] != rear['sha256'] or new['sourceSha256'] != rear['sha256']:
        raise ValueError('Evidence mixes donor photographs')
    baseline=next(f for f in fits if f['minimumRgb']==243)
    holds=[m for m in baseline['landmarks'] if m['role']=='held-out']
    actual=np.array([m['componentPixel'] for m in holds])
    estimate=back_to_front(baseline,[m['solderPixel'] for m in holds])
    errors=np.linalg.norm(actual-estimate,axis=1)
    if len(holds)!=4 or max(errors) > 14:
        raise ValueError(f'Inverse registration missed held-out apertures: {errors}')
    all_windows={'cartridgeConnector':first['routes'],
                 **{k:w['routes'] for k,w in new['windows'].items()}}
    mappings, drifts, seen, terminal_checks=[],[],set(),[]
    for name,paths in all_windows.items():
        for identifier,r in paths.items():
            rear_pts=r['rearSourcePixels']
            endpoints=[tuple(rear_pts[0]),tuple(rear_pts[-1])]
            if len(set(endpoints))!=2 or any(e in seen for e in endpoints):
                raise ValueError('Duplicate route endpoints across windows')
            seen.update(endpoints)
            projection=back_to_front(baseline,rear_pts)
            alternatives=np.array([back_to_front(f,rear_pts) for f in fits])
            drift=float(np.linalg.norm(alternatives-projection,axis=2).max())
            if drift>1 or not ((projection>=0)&(projection<np.asarray(front['dimensions']))).all():
                raise ValueError('Unstable or out-of-frame projected path')
            if identifier in VISIBLE_FRONT:
                centres=VISIBLE_FRONT[identifier]
                dist=np.linalg.norm(np.array([projection[0],projection[-1]])-centres,axis=1)
                if max(dist)>13:
                    raise ValueError(f'{identifier}: component endpoint missed visible pad or lead')
                terminal_checks.extend(dict(path=identifier, rearEndpointPx=rear,
                                            visibleComponentCentrePx=observed,
                                            projectedErrorComponentPx=round(float(err),3))
                                       for rear,observed,err in zip(endpoints,centres,dist,strict=True))
            drifts.append(drift)
            mappings.append(dict(window=name, id=identifier,
                                 rearSourcePixels=rear_pts,
                                 predictedComponentSourcePixels=projection.round(3).tolist(),
                                 rgbThresholdMaxDriftComponentPx=round(drift,3)))
    if len(mappings) != 15 or len(terminal_checks)!=12:
        raise ValueError('Expected distinct first-pass and two additional windows')
    return dict(schemaVersion=1,board='Nintendo NES-CPU-07',sourcePins={'component':front,'solder':rear},
                coordinateSystems='Unscaled original source pixels on each face. Back-to-front map has a reflection.',
                scope='Optical cross-face placement estimate only, not exact thickness, hidden routing, same-plane confirmation beneath fitted parts, or physical enclosure fit.',
                registrationEvidenceSha256=PINS[0], traceEvidenceSha256=list(PINS[1:]),
                calibrationThreshold=baseline['minimumRgb'],
                heldOut=[dict(id=m['id'],componentPredictionErrorPx=round(float(e),3))
                         for m,e in zip(holds,errors)],
                visibleEndpointChecks=terminal_checks,
                maxTraceThresholdDriftComponentPx=round(max(drifts),3),paths=mappings)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for name in ('face_registration', 'first_window', 'north_east_windows', 'front_photo'):
        p.add_argument(name,type=Path)
    args=p.parse_args()
    print(json.dumps(make(args.face_registration.read_bytes(),args.first_window.read_bytes(),
                          args.north_east_windows.read_bytes(),args.front_photo.read_bytes()),indent=2))
