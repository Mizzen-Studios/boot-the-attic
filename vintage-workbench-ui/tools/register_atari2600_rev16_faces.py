"""Register separate C015519 Rev.16 component/solder donor photographs optically.

PYTHONPATH=tools python tools/register_atari2600_rev16_faces.py front.jpg rear.jpg
NumPy and Pillow required. No shell dimensions or actual electrical continuity derived.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from measure_atari2600_rev16_rear_tracks import build

FRONT_SHA = 'cfc9dd83331a83b62a9ddcb8a6364f1e385e7931578e6dea74efa7bbb08a5273'
FRONT_URL = 'https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-Flat.jpg'
WIDTH = 1250
FRONT_DATUM = (48,63,1208,685)
# Mounting aperture centres, not screw outer diameter. Coordinates picked in
# the 1250-wide front crop and the existing rear optical plane after X mirror.
ANCHORS = [
    ('outer-upper-left', (70.5,156.6), (20,94)),
    ('outer-upper-right', (1184.3,157.2), (1139,94)),
    ('outer-lower-left', (70.4,637.5), (20,573)),
    ('inside-left', (247.4,295.6), (198,231)),
    ('inside-right', (1005.8,295.3), (957,231)),
]
# Distinct optical solder-landmark checks, not used to fit the transform.
# L/R are location labels, not pin names or same-specimen continuity.
HOLDOUTS = [
    ('C223.left',(894,178),(850,112)), ('C223.right',(953,178),(907,112)),
    ('C224.left',(894,196),(850,130)), ('C224.right',(953,197),(907,131)),
    ('C225.left',(894,216),(850,149)), ('C225.right',(953,215),(907,150)),
    ('C233.left',(281,361),(232,291)), ('C233.right',(342,364),(294,292)),
    ('A203.upper',(95,561),(46,495)), ('A203.middle',(95,575),(46,507)),
    ('A203.lower',(95,588),(46,519)),
]

def project(matrix, xy):
    out=matrix @ np.array([xy[0]/WIDTH, xy[1]/WIDTH, 1])
    if abs(out[2])<.5:
        raise ValueError('Unstable optical transform')
    return WIDTH*out[:2]/out[2]

def fit(anchors):
    rows, target = [], []
    for _, front, reflected in anchors:
        x,y = np.array(front)/WIDTH
        u,v = np.array(reflected)/WIDTH
        rows += [[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]]
        target += [u,v]
    solved, _, rank, _ = np.linalg.lstsq(rows,target,rcond=None)
    if rank!=8:
        raise ValueError('Degenerate optical anchors')
    return np.append(solved,1).reshape(3,3)

def report(front, rear):
    if hashlib.sha256(front.read_bytes()).hexdigest()!=FRONT_SHA:
        raise ValueError('Not the pinned Rev. 16 front component photo')
    rear_im, prior = build(rear)
    rear_im = rear_im.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    mw,mh=rear_im.size
    front_im=Image.open(front)
    if front_im.size!=(6620,3960):
        raise ValueError('Unexpected original dimensions')
    f2b=fit(ANCHORS)
    b2f=np.linalg.inv(f2b)
    b2f /= b2f[2,2]
    if np.linalg.det(f2b) <= 0:
        raise ValueError('Rear reflection must precede fitting')
    def rows(points):
        result=[]
        for name, a, b in points:
            predicted=project(f2b,a)
            residual=np.linalg.norm(predicted-b)
            result.append(dict(name=name,frontPx=a,rearReflectedPx=b,
                predictedRearReflectedPx=predicted.round(2).tolist(), residualRearPx=round(float(residual),3)))
        return result
    fitted=rows(ANCHORS)
    withheld=rows(HOLDOUTS)
    rmse=float(np.sqrt(np.mean([r['residualRearPx']**2 for r in withheld])))
    maxerr=max(r['residualRearPx'] for r in withheld)
    if rmse > 4.95 or maxerr > 8.8:
        raise ValueError('Independent rear alignment check failed')

    def to_front(xy):
        return project(b2f, (mw-1-xy[0],xy[1]))
    def normalized(points):
        a,b,c,_ = FRONT_DATUM
        d=c-a
        return [[round(float((x-a)/d),7),round(float((y-b)/d),7)] for x,y in points]

    result = dict(schemaVersion=1, target='Atari 2600A domestic C015519 Rev 16 two-face alignment',
        donors=dict(front=dict(url=FRONT_URL,sha256=FRONT_SHA,nativeSize=[6620,3960]),rear=prior['donor']),
        scope='Photo-plane alignment across separate nominal-revision specimens. Aperture centres and outer solder landmarks only. No same-specimen, fabrication, chassis-fit, layer or hidden geometry claim.',
        frame=dict(frontWidth=WIDTH,frontDatum=FRONT_DATUM,rearShape=[mw,mh],
                   orientation='Reflect rear X as 1159-x before fitting. Matrices act on [x/1250,y/1250,1] and return a normalized homogeneous result. Multiply by 1250 after divide.',
                   frontToReflectedRear=f2b.round(12).tolist(),reflectedRearToFront=b2f.round(12).tolist()),
        anchorChecks=fitted, independentChecks=withheld,
        independentRmsRearPx=round(rmse,3), independentMaxRearPx=maxerr)
    return rear_im,result,to_front,normalized

def align_routes(route_ingredients, to_front, normalized, rear_sha):
    out=[]
    for evidence in route_ingredients:
        if evidence.get('donor',{}).get('sha256') != rear_sha:
            raise ValueError('Trace source is not from the pinned rear donor')
        for p in evidence['tracks']:
            aligned=[to_front(xy) for xy in p['centerlinePx']]
            xw=p['widthPx']/2
            if len(aligned)<=1:
                raise ValueError('Insufficient track coordinates')
            widths=[]
            for (ax,ay),(bx,by) in zip(p['centerlinePx'],p['centerlinePx'][1:]):
                dx,dy=bx-ax,by-ay
                hyp=np.hypot(dx,dy)
                if hyp==0: raise ValueError('Trace has repeated point')
                cx,cy=(ax+bx)/2,(ay+by)/2
                ox,oy=-dy*xw/hyp,dx*xw/hyp
                pa,pb=to_front((cx-ox,cy-oy)),to_front((cx+ox,cy+oy))
                a,b=normalized((pa,pb))
                widths.append(round(float(np.linalg.norm(np.subtract(a,b))),7))
            out.append(dict(id=p['id'],centrelineFrontBoardWidths=normalized(aligned),
                        segmentProjectedWidthsFrontBoardWidths=widths,interactive=False))
    if len({p['id'] for p in out})!=len(out):
        raise ValueError('Duplicate rear trace IDs')
    return out

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('front', type=Path)
    parser.add_argument('rear', type=Path)
    parser.add_argument('--tracks', nargs='*', type=Path, default=[])
    parser.add_argument('--overlay', type=Path)
    args=parser.parse_args()
    im,data,to_front,normalized=report(args.front,args.rear)
    data['alignedKnownSpans']=align_routes([json.loads(p.read_text()) for p in args.tracks],to_front,normalized,data['donors']['rear']['sha256'])
    if args.overlay:
        draw=ImageDraw.Draw(im)
        for p in data['independentChecks']:
            x,y=p['predictedRearReflectedPx']; u,v=p['rearReflectedPx']
            draw.line((x,y,u,v),fill='yellow',width=1)
            if int(x)==u and int(y)==v: continue
            draw.ellipse((u-3,v-3,u+3,v+3),outline='magenta',width=1)
            draw.line((x-3,y,x+3,y),fill='red',width=1)
            draw.line((x,y-3,x,y+3),fill='red',width=1)
        im.save(args.overlay)
    print(json.dumps(data,indent=2))
