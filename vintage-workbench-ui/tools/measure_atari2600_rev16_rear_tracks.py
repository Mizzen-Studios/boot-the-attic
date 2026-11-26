"""Export two originally visible narrow rear tracks, not complete net artwork."""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

DONOR = 'https://commons.wikimedia.org/wiki/File:Atari-2600-Four-Switch-Motherboard-04.jpg'
SHA256 = '896c30e101054ecaed1b8b29381e54ea20a6f1b68576e68f68015acda26e6d7b'
SIZE = (1160,622)
CORNER = [(277,33),(1214,330),(997,754),(36,428)]
# Centre-lines picked in board plane (solder-side image orientation).
# End at visible solder surrounds without reconstructing the pads underneath solder.
TRACKS = [
    [(60,52),(60,74),(17,120),(17,432),(72,488),(149,488),(219,557),(269,557)],
    [(106,443),(109,462),(118,470),(154,470),(223,539),(300,539),(309,547),(309,557)],
]
WIDTHS = [5.5,5.0]
# Each track gets separate surface geometry; no reconstructed pads or shielding fill.

def build(path):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=SHA256:
        raise ValueError('Not the pinned original C015519 Rev 16 solder-side donor')
    im=Image.open(path)
    if im.size!=(4880,3080):
        raise ValueError('Unexpected original dimensions')
    width,height=SIZE
    datum=[(0,0),(width-1,0),(width-1,height-1),(0,height-1)]
    dst=np.asarray(CORNER)*im.width/1250
    a=[]
    for (x,y),(u,v) in zip(datum,dst):
        a.extend([[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]])
    m=np.linalg.solve(a,dst.flatten())
    rectified=im.transform(SIZE,Image.Transform.PERSPECTIVE,m,Image.Resampling.BICUBIC)
    return rectified, dict(schemaVersion=1, donor=dict(url=DONOR, sha256=SHA256,
        visibleArtworkMark='C015519 REV 16', attribution='Evan-Amos; public domain photograph not included'),
        datum=dict(view='Solder side, X right and Y down. Reflect X for the component-side view. Not measured in millimetres.',
                  rectifiedPixels=SIZE, cornerPixelsAt1250Wide=CORNER,
                  transformToOriginalNativePixels=m.round(8).tolist()),
        scope='Two visible masked traces near the outer RF side. The drawn widths are approximate; no net names, pad interiors, plating, shielding layers, hidden copper or continuity claimed.',
        tracks=[dict(id=f'outside-rf-{i}', centerlinePx=p, widthPx=w) for i,(p,w) in enumerate(zip(TRACKS,WIDTHS),1)])

def verify(im,data):
    # On this donor both light copper bands are bordered by darker green solder mask.
    out=[]
    for p in data['tracks']:
        tested, matched=0,0
        for a,b in zip(p['centerlinePx'],p['centerlinePx'][1:]):
            v=np.subtract(b,a)
            length=np.linalg.norm(v)
            ortho=np.array([-v[1],v[0]])/length
            for t in np.linspace(.15,.85,max(1,int(length//18))):
                c=a+v*t
                xy=lambda q:tuple(np.rint(q).astype(int))
                centre=np.array(im.getpixel(xy(c)),dtype=float)
                borders=[np.array(im.getpixel(xy(c+s*ortho)),dtype=float) for s in (-8,8)]
                green=centre[0]+centre[2]
                delta=green-max(b[0]+b[2] for b in borders)
                matched+=int(delta>=15)
                tested+=1
        if matched/tested < .65:
            raise ValueError(f"Insufficient donor contrast for {p['id']}: {matched}/{tested}")
        out.append(dict(id=p['id'],contrastMatched=matched,samples=tested))
    return out

if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('photo',type=Path)
    cli.add_argument('--overlay',type=Path)
    args=cli.parse_args()
    im,data=build(args.photo)
    data['contrastCheck']=verify(im,data)
    if args.overlay:
        layer=Image.new('RGBA',im.size)
        d=ImageDraw.Draw(layer)
        for p,c in zip(data['tracks'],[(255,32,107,125),(46,102,255,140)]):
            d.line([tuple(q) for q in p['centerlinePx']],fill=c,width=round(p['widthPx']),joint='curve')
        Image.alpha_composite(im.convert('RGBA'),layer).save(args.overlay)
    print(json.dumps(data,indent=2))
