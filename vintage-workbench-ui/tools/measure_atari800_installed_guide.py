"""Read visible memory-guide features from the original Evan-Amos 800 photograph.

Usage: python measure_atari800_installed_guide.py motherboard-native.jpg
Pillow, NumPy and SciPy. Output is candidate source data, not a gauge.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d
from scipy.signal import find_peaks

SOURCE = 'a68cf44e2ee1d88da2080b2a6c209d3f9b4f084d944a0a1b73106a3d3adabce4'
# Optical coordinates scaled into the app's 500×671 image frame.
# Bounds are the visible receptacle shells; station y refers to the visible throat face.
ROWS = (
    ('rear RAM', (157,109,363,132), (117,126)),
    ('middle RAM', (157,145,363,167), (153,162)),
    ('front RAM', (157,180,364,201), (188,197)),
    ('front ROM / OS J107', (148,218,370,237), (224.2,232.4)),
)


def measure(path):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=SOURCE:
        raise ValueError('Expected the pinned original Evan-Amos motherboard photo')
    with Image.open(path) as im:
        if im.size!=(3420,4590):
            raise ValueError('Unexpected original photo dimensions')
        pixels=np.asarray(im.convert('RGB'),dtype=np.float32)
    w,h=3420,4590
    x0,x1=round(168*w/500),round(349*w/500)

    def scan(y,rom,shift):
        yy=y+shift
        radius=1.5 if rom else 1.2
        crop=pixels[round((yy-radius)*h/671):round((yy+radius)*h/671),x0:x1]
        if rom:
            r,_,b=np.moveaxis(crop,-1,0)
            signature=np.maximum(r-b-10,0).mean(axis=0)
        else:
            signature=-crop.mean(axis=(0,2))
        p,_=find_peaks(gaussian_filter1d(signature,3),distance=37,prominence=5 if rom else 6)
        if len(p)!=22:
            raise ValueError(f'{y}: expected 22 visible optical positions, got {len(p)}')
        return (p+x0)*500/w

    out=[]
    for role,bounds,bands in ROWS:
        rom='ROM' in role
        faces=[]
        for y in bands:
            variants=[scan(y,rom,dx) for dx in (-.38,0,.38)]
            xs=variants[1]
            drift=max(np.abs(q-xs).max() for q in variants)
            delta=np.diff(xs)
            if drift>3 or delta.min()<5.6 or delta.max()>10.5:
                raise ValueError(f'{role}: unstable optical row at y={y}')
            faces.append(dict(y=y,x=xs.round(2).tolist(),maxBandDriftPx=round(float(drift),3)))
        if max(abs(a-b) for a,b in zip(faces[0]['x'],faces[1]['x']))>4:
            raise ValueError(f'{role}: the opposite face bands do not agree in station order')
        out.append(dict(role=role,bounds=bounds,faces=faces))
    return dict(schema='atari800-installed-guide-optical-v1', imagePx=[500,671],
                source='https://commons.wikimedia.org/wiki/File:Atari-800-Motherboard-Flat-Top.jpg',
                sourceCredit='Evan-Amos; photograph released into the public domain',
                sourceSha256=SOURCE, appPhotoGitBlob='657d4acde13733d53e422ae2e6b7ddab2cca957a',
                scope='Projected receptacle face and optical station x; marks are not contacts reconstructed, no physical depths, pinout or fit claims.',
                rows=out)

if __name__=='__main__':
    print(json.dumps(measure(Path(sys.argv[1])),ensure_ascii=False,indent=2))
