"""Derive passive optical geometry/mask from Wodan's licensed 6173520 donor."""
import base64
import hashlib
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
from scipy.ndimage import label, find_objects, binary_erosion

PINNED = '82288ac92c8793f6581c6f0d0c1d836df5fc6f1e0e569fd7a9c832e4b2c738a2'
# Registration drawn on a proportional 1,400 × 596 reference grid.
OUTLINE = ((42,550),(65,184),(703,177),(703,52),(1202,46),(1204,171),(1326,171),(1354,545))
HOLES = ((721,74,6),(721,141,6),(778,153,9),(1057,387,8),(223,394,7))
UCT = (33,40,1364,558)
W, H = UCT[2]-UCT[0], UCT[3]-UCT[1]
def run(src, out):
    assert hashlib.sha256(src.read_bytes()).hexdigest() == PINNED, 'Wrong registered donor'
    original = Image.open(src).convert('RGB')
    rgb = original.resize((1400,596), Image.Resampling.LANCZOS)
    mask = Image.new('L', rgb.size)
    draw = ImageDraw.Draw(mask)
    draw.polygon(OUTLINE, fill=255)
    for x,y,r in HOLES:
        draw.ellipse((x-r,y-r,x+r,y+r), fill=0)
    # Clear printed label, slot, locator hardware and altered stain/buckle patches.
    for region in [(797,156,898,212),(933,155,988,179),(195,367,247,418),(1024,365,1073,408)]:
        draw.rectangle(region, fill=0)
    yy,xx = np.indices((596,1400))
    channel = rgb.getchannel('G')
    g = np.asarray(channel).astype(np.int16)
    high = np.asarray(channel.filter(ImageFilter.GaussianBlur(3))).astype(np.int16)
    r,_,b = np.moveaxis(np.asarray(rgb).astype(np.int16),2,0)
    optical = (high-g >= 3) & (g-r>15) & (g-b>12) & (g>45) & binary_erosion(np.asarray(mask)>0,iterations=4)
    optical &= ((yy>=218)&(yy<=534)) | ((xx>1100)&(yy>=150)&(yy<=219))
    # Only isolate features with a short local run. No gap filling or net inference.
    optical = optical[UCT[1]:UCT[3], UCT[0]:UCT[2]]
    bright = (g>141) & (g-r<25) & (g-b<42) & (np.asarray(mask)>0)
    bright &= (yy>54)&(yy<160)&(xx>710)&(xx<1196)
    bright &= ~((xx>=753)&(xx<=828)&(yy<82)) # connector lands, modelled separately
    ids,count = label(bright)
    joints = []
    for k, sl in enumerate(find_objects(ids,count),1):
        y,x = sl
        ay,ax = np.nonzero(ids[sl]==k)
        if 3<=len(ax)<=65 and max(len(range(y.start,y.stop)),len(range(x.start,x.stop)))<=11:
            joints.append((round(x.start+float(ax.mean()),2),round(y.start+float(ay.mean()),2)))
    stream = optical.ravel()
    cuts = np.r_[0, np.flatnonzero(stream[1:] != stream[:-1])+1, stream.size]
    buf = bytearray()
    for a,b in zip(cuts[:-1],cuts[1:]):
        word = ((int(b)-int(a)) << 1) | int(stream[a])
        while word > 127:
            buf.append((word & 0x7f) | 0x80)
            word >>= 7
        buf.append(word)
    b64 = base64.b64encode(buf).decode('ascii')
    with out.open('w', encoding='utf-8') as f:
        f.write("// SPDX-License-Identifier: CC-BY-SA-4.0\n// Derived from Wodan's 6173520 PCB photo; see IBM-5150-MODEL-F-KEYBOARD.md.\n")
        f.write(f"export const maskFrame={list(UCT)};\nexport const outline={list(map(list,OUTLINE))};\nexport const holes={list(map(list,HOLES))};\n")
        f.write(f"export const opticalPixels={int(optical.sum())};\nexport const solderXY={list(map(list,joints))};\n")
        f.write("export const opticalBits=\n"+' +\n'.join(repr(b64[i:i+120]) for i in range(0,len(b64),120))+";\n")
    print(f'{int(optical.sum())} optical marks, {len(joints)} separate representative solder candidates')
if __name__ == '__main__':
    run(Path(sys.argv[1]),Path(sys.argv[2]))
