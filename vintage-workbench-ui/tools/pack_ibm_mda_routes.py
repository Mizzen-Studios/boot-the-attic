"""Make one-bit visible routing artwork for the component side of German's MDA photo."""
import base64
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

PIN='20e13c2d7e4861a21cf47be24817baca9e895a0ea9b1ccb304ca59ae4ac323c1'
# Fitted-component keepouts leave only visually inspected routing corridors.
WINDOWS=((39,103,455,135),(531,96,779,148),(113,218,438,236),(497,215,790,232),
         (807,263,1100,279),(801,289,1066,317),(81,94,208,113),(551,309,781,325))
def pack(data):
    buf=bytearray()
    runs=np.r_[0,np.flatnonzero(data[1:]!=data[:-1])+1,len(data)]
    for a,b in zip(runs[:-1],runs[1:]):
        run=(int(b-a)<<1)|int(data[a])
        while run>127:
            buf.append((run&127)|128)
            run>>=7
        buf.append(run)
    return base64.b64encode(buf).decode()
def extract(path):
    if hashlib.sha256(path.read_bytes()).hexdigest()!=PIN:
        raise ValueError('Wrong IBM MDA donor bytes')
    with Image.open(path) as im:
        r,g,b=np.moveaxis(np.asarray(im.convert('RGB').resize((1200,426)),dtype=np.float32),-1,0)
    shine=g+b-.7*r
    mask=np.zeros(shine.shape,dtype=bool)
    for l,t,rgt,bot in WINDOWS:
        v=shine[t:bot,l:rgt]
        loc=(v-ndimage.median_filter(v,size=7)>9)&((g-r)[t:bot,l:rgt]>17)&((b-r)[t:bot,l:rgt]>9)
        labels,n=ndimage.label(loc,structure=np.ones((3,3)))
        counts=np.bincount(labels.ravel(),minlength=n+1)
        keep=(counts>=9);keep[0]=False
        mask[t:bot,l:rgt]|=keep[labels]
    return mask
if __name__=='__main__':
    mask=extract(Path(sys.argv[1]))
    print('// German / Wikimedia Commons. Derived mask, CC BY-SA 3.0. No photographic image bundled.')
    print('export const mdaMaskSize='+json.dumps([mask.shape[1],mask.shape[0]])+';')
    print('export const mdaMaskPixelCount='+str(mask.sum())+';')
    print('export const mdaMaskBits='+json.dumps(pack(mask.ravel()))+';')
