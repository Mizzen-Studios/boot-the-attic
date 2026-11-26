"""Measure three additional visible track spans (previous two not duplicated).

Run with PYTHONPATH pointing to the existing Rev. 16 rear-track tools.
"""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from measure_atari2600_rev16_rear_tracks import build

# The spans end short of the solder-covered pad interiors. Widths are optically
# estimated, in the same rectified pixel plane used by the first two tracks.
TRACKS = [
    ('right-wide-bent', 17.4, [(1062,195),(1085,214),(1085,300),(1118,334),(1118,344)]),
    ('right-vertical-neck', 17.4, [(1051,278),(1051,358)]),
    ('right-short-z', 5.3, [(912,422),(928,422),(944,407),(956,407)]),
]

def contrast(im, pid, width, points):
    tested=matched=0
    for a,b in zip(points,points[1:]):
        v=np.subtract(b,a)
        length=np.linalg.norm(v)
        ortho=np.array([-v[1],v[0]])/length
        for t in np.linspace(.23,.77,max(2,int(length//12))):
            c=a+v*t
            def signal(p):
                r,_,b=im.getpixel(tuple(np.rint(p).astype(int)))
                return r+b
            border=max(signal(c+s*ortho) for s in (-width*.68-2,width*.68+2))
            matched+=int(signal(c)-border>=11)
            tested+=1
    if matched/tested<.72:
        raise ValueError(f'Insufficient contrast for {pid}: {matched}/{tested}')
    return {'pass':matched,'samples':tested}

def expand(path):
    im, evidence = build(path)
    evidence['scope']='Three additional visible masked solder-side spans, estimated widths. No pad interior, net labels, hidden routing, plating or continuity.'
    evidence['tracks']=[]
    for pid,width,points in TRACKS:
        quality=contrast(im,pid,width,points)
        evidence['tracks'].append(dict(id=pid,widthPx=width,centerlinePx=points,contrastCheck=quality))
    return im,evidence

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('photo',type=Path)
    cli.add_argument('--overlay',type=Path)
    args=cli.parse_args()
    im,data=expand(args.photo)
    if args.overlay:
        layer=Image.new('RGBA',im.size)
        d=ImageDraw.Draw(layer)
        for p,c in zip(data['tracks'],[(255,32,107,125),(46,102,255,140),(255,74,9,145),(8,35,255,170),(255,60,20,170)]):
            d.line([tuple(q) for q in p['centerlinePx']],fill=c,width=round(p['widthPx']),joint='curve')
        Image.alpha_composite(im.convert('RGBA'),layer).save(args.overlay)
    print(json.dumps(data,indent=2))
