"""Prepare approximate apparent-mask copper artwork from pinned CPU-07 originals.

python pack_nes_cpu07_optical_surface.py front.jpg rear.jpg registration.json output.mjs
Requires NumPy, Pillow. No original images are bundled. This is not a validated
netlist, and obscured or ambiguous routing stays absent.
"""
import argparse
import base64
import hashlib
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image

W,H = 1143,833
PINS = {
    'front':'2158318ca6e7c913fce4220e8763dc8df4b37e70fea50cf29a1c975556a5b46c',
    'rear':'64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10',
    'registration':'014cc1a1d04c67a993e76594208825b8e9d33b1b41313ec5ce75cd70f6bf6ebe',
}
def validate(source,key):
    if hashlib.sha256(source).hexdigest()!=PINS[key]:
        raise ValueError(f'Expected original pinned CPU-07 {key} input')
    return source


def image(raw,kind):
    return Image.open(BytesIO(validate(raw,kind))).convert('RGB')


def optical(img):
    r,g,b=np.moveaxis(np.asarray(img).astype(np.float32),-1,0)
    # Laminate mask hues separate light ridges from the darker clearance and
    # exclude neutral metal, white silk, orange ceramics and dark component
    # bodies. These appearance tests deliberately make no connectivity claim.
    return (r>48)&(g-r>17)&(g-b>22)&(g>75)&(r/(g+.1)>.40)


def encode(bits):
    row=bits.ravel()
    spans=np.concatenate(([0],np.nonzero(row[1:]!=row[:-1])[0]+1,[len(row)]))
    blocks=bytearray()
    for i,j in zip(spans,spans[1:]):
        n=int(j-i)
        value=(n<<1)|int(row[i])
        while value>=128:
            blocks.append((value&127)|128)
            value>>=7
        blocks.append(value)
    return base64.b64encode(blocks).decode('ascii')


def pack(front_raw,rear_raw,reg_raw):
    reg=json.loads(validate(reg_raw,'registration'))
    front,rear=image(front_raw,'front'),image(rear_raw,'rear')
    if (front.size,rear.size)!=((4570,3330),(5280,3690)):
        raise ValueError('Unexpected donor image dimensions')
    fit=next(r for r in reg['fits'] if r['minimumRgb']==243)
    m=np.asarray(fit['componentToSolderHomography'])
    f=fit['inverseScale']
    if np.linalg.det(m)>=0:
        raise ValueError('Board registration must reflect the solder face')
    # Inverse sampling: output is the same unreflected component UV frame
    # as the support geometry. The study view later flips the entire plate.
    mapping=np.diag([f,f,1])@m@np.diag([front.width/(f*W),front.height/(f*H),1])
    mapping/=mapping[2,2]
    source_rear=rear.transform((W,H),Image.Transform.PERSPECTIVE,mapping.ravel()[:8],
                               Image.Resampling.BILINEAR)
    fbits,rbits=optical(front.resize((W,H),Image.Resampling.LANCZOS)),optical(source_rear)
    # The probe is an optics confidence report, not a number of physical nets.
    if not all(.1<=m.mean()<=.65 for m in (fbits,rbits)):
        raise ValueError('Unexpected optical mask coverage')
    return (("// Generated CPU-07 appearance artwork from Evan-Amos originals (public domain).\n"
             "// No PCB photography, schematic-derived edges or inferred continuity are bundled.\n"
             f"export const nesCpu07MaskSize=[{W},{H}];\n"
             f"export const nesCpu07OpticalBits={{front:'{encode(fbits)}',rear:'{encode(rbits)}'}};\n"),
             fbits,rbits)


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    for name in ['front','rear','registration','output']:
        cli.add_argument(name,type=Path)
    a=cli.parse_args()
    data,front,rear=pack(*(p.read_bytes() for p in (a.front,a.rear,a.registration)))
    a.output.write_text(data)
    print(f"{front.shape[1]} × {front.shape[0]} optical mask; front={front.sum()}, rear={rear.sum()} marked pixels")
