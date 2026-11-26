#!/usr/bin/env python3
"""Register the actual Atari 800 motherboard CPU/expansion socket bank.

Usage: python measure_atari800_socket_bank.py mahalko.jpg [--overlay marked.png]
The photograph is a populated board, not metric CAD or a contact pinout.
Requires Pillow, NumPy, SciPy.
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

SOURCE = 'https://commons.wikimedia.org/wiki/File:Atari_800_-_Internal_components_-_laid_out_flat.jpg'
SOURCE_SHA256 = 'b32ae89800bf02bd2c5b442fce26f363d3c88f23f6cf10ea406641d31006e367'
SIZE = (3520,1588)
CROP = (1825,192,2555,620)
# Crop-local x limits and y endpoints for the one visible spring face.
# Do not treat the near row of silver solder features as a second spring face.
ROWS = (
    ('CPU J101', 28, (100,612,50,37), ((64,59),(640,52))),
    ('RAM (rear)',22,(180,588,136,127),((142,147),(617,139))),
    ('RAM (middle)',22,(183,595,200,191),((148,217),(621,206))),
    ('RAM (front)',22,(186,603,278,268),((149,291),(634,277))),
    ('ROM personality J107',22,(188,613,350,339),((149,363),(638,350))),
)
# Hand-marked housing centreline intersections from a different motherboard in
# the Sams printed p. 15 / PDF p. 22 scan rendered at 120 dpi. Right is rear.
# This is a cross-donor layout check only, not calibration.
SAMS_CENTRELINE_X = (1633,1518,1420,1329,1230)


def projected_order(results):
    ys = np.array([item['axisYAtNativeX2225Px'] for item in results])
    # CPU, second RAM and ROM fit a simple 1-D projective comparison.
    # Use outer RAM rows only as independent comparison checks.
    q = np.array(SAMS_CENTRELINE_X,dtype=float)
    q=(q[0]-q)/(q[0]-q[-1])
    y=(ys-ys[0])/(ys[-1]-ys[0])
    ids=[0,2,4]
    fit = np.linalg.solve(np.array([[q[i],1,-q[i]*y[i]] for i in ids]),y[ids])
    pred=(fit[0]*q+fit[1])/(fit[2]*q+1)
    checks=[dict(row=results[i]['role'], residualSpanFraction=round(abs(float(pred[i]-y[i])),4))
            for i in (1,3)]
    if any(c['residualSpanFraction']>.045 for c in checks):
        raise ValueError('Cross-donor layout residual exceeds 4.5% of CPU-to-ROM optical span')
    return dict(source='https://markfixesstuff.com/wp-content/uploads/2026/10/Sams-Computerfacts-Technical-Service-Data-Atari-Model-800-Computer-1984Sams.pdf#page=22',
                printedPage='15', axisXAt120DpiPx=SAMS_CENTRELINE_X,
                fittedRowIndices=[0,2,4], heldOutChecks=checks,
                limits='Approximate housing axes from a different specimen, not fitted heights, metric pitch or proof of a shared board revision.')


def measure(source):
    if hashlib.sha256(source.read_bytes()).hexdigest()!=SOURCE_SHA256:
        raise ValueError('Expected the pinned Mahalko Atari 800 motherboard photograph')
    with Image.open(source) as photo:
        if photo.size!=SIZE:
            raise ValueError('Wrong photograph dimensions')
        crop=photo.convert('RGB').crop(CROP)
    rgb=np.asarray(crop,dtype=np.int16)
    r,g,_=np.moveaxis(rgb,-1,0)
    yy,xx=np.indices(r.shape)
    origin=np.array(CROP[:2])
    results=[]
    for role,expected,band,flanges in ROWS:
        x1,x2,y1,y2=band
        trend=y1+(xx-x1)*(y2-y1)/(x2-x1)
        trials=[]
        for delta in (-9,0,9):
            mask=((xx>=x1)&(xx<=x2)&(np.abs(yy-trend)<=10)&
                  (r>181+delta)&(g>135+delta)&(r-g>5))
            profile=gaussian_filter1d(mask.sum(axis=0).astype(float),1)
            peaks,_=find_peaks(profile,distance=12,prominence=1.2)
            if len(peaks)!=expected:
                raise ValueError(f'{role}: {len(peaks)} contact highlights instead of {expected}')
            samples=[]
            for x in peaks:
                sy,sx=np.nonzero(mask[:,x-4:x+5])
                sx=sx+x-4
                w=r[sy,sx]-145
                samples.append([np.average(sx,weights=w),np.average(sy,weights=w)])
            trials.append(np.asarray(samples))
        mid=trials[1]
        drift=max(np.linalg.norm(t-mid,axis=1).max() for t in trials)
        pitch=np.diff(mid[:,0])
        axis=np.polyfit(mid[:,0],mid[:,1],1)
        straight=np.max(np.abs(mid[:,1]-np.polyval(axis,mid[:,0])))
        if drift>2.4 or pitch.min()<17 or pitch.max()>20.3 or straight>4.0:
            raise ValueError(f'{role}: unstable contact centres or inconsistent row pitch')
        results.append(dict(role=role, visibleSpringCentresPx=(mid+origin).round(3).tolist(),
                            photographedHousingScrewEarCentresPx=(np.asarray(flanges)+origin).tolist(),
                            axisYAtNativeX2225Px=round(float(np.polyval(axis,400)+origin[1]),3),
                            contactPitchPxRange=[round(float(v),3) for v in (pitch.min(),pitch.max())],
                            maximumThresholdDriftPx=round(float(drift),3),
                            maxYAxisResidualPx=round(float(straight),3)))
    if any(a['axisYAtNativeX2225Px']>=b['axisYAtNativeX2225Px']
           for a,b in zip(results,results[1:])):
        raise ValueError('Rows no longer run rear to front')
    return crop, dict(schema='atari800-motherboard-socket-bank-optical-v1',source=SOURCE,
                       originalPhotoCredit='Dale Mahalko, Wikimedia Commons',
                       photoLicense='https://creativecommons.org/licenses/by-sa/3.0/',
                       sourceSha256=SOURCE_SHA256,sourceSizePx=SIZE, cropBoxPx=CROP,
                       coordinates='Full original image pixels, x right, y down.',
                       roleReference='https://www.atariverse.com/files/technical/Atari%20400-800%20Field%20Service%20Manual%20%28Updated%29.pdf',
                       rowsRearToFront=results, crossDonorCheck=projected_order(results),
                       scope='Visible spring highlights and housing ear centres for one actual board. No electrical pin numbering, absolute millimetres, depth, guide dimensions, or hidden contacts inferred. Three physical RAM positions are deliberately not assigned individual J102–104 numbers.')


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('photo',type=Path)
    cli.add_argument('--overlay',type=Path)
    args=cli.parse_args()
    crop,record=measure(args.photo)
    if args.overlay:
        draw=ImageDraw.Draw(crop)
        def mark(point,color,r):
            x,y=(point[i]-CROP[i] for i in (0,1))
            draw.ellipse((x-r,y-r,x+r,y+r),outline=color,width=1)
        for row in record['rowsRearToFront']:
            for pt in row['visibleSpringCentresPx']:
                mark(pt,'cyan',4)
            for pt in row['photographedHousingScrewEarCentresPx']:
                mark(pt,'magenta',6)
        crop.save(args.overlay)
    print(json.dumps(record,ensure_ascii=False,indent=2))
