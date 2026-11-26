"""Make one-bit visible routing artwork for the component side of German's diskette adapter photo."""
import base64
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image
from scipy import ndimage

PIN='cb4e49bd38c01c1d2523fb09d8955a9cebe2d5245804275723fc23ab22db641d'
# Fitted-component keepouts leave only visually inspected routing corridors.
WINDOWS=((61,108,855,117),(76,211,839,226),(402,155,479,190),
         (537,103,850,116),(778,333,857,359),(534,348,793,360),
         (112,257,222,274),(78,363,98,386),(672,320,722,350))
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
        raise ValueError('Wrong IBM diskette adapter donor bytes')
    with Image.open(path) as im:
        r,g,b=np.moveaxis(np.asarray(im.convert('RGB').resize((1000,512)),dtype=np.float32),-1,0)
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
    print('export const fdcMaskSize='+json.dumps([mask.shape[1],mask.shape[0]])+';')
    print('export const fdcMaskPixelCount='+str(mask.sum())+';')
    print('export const fdcMaskBits='+json.dumps(pack(mask.ravel()))+';')
