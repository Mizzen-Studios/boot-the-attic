"""Reproject the two existing Rev.16 rear-track GLBs into the front photo frame.

The projection modifies every XY ribbon vertex, not just its centreline.
No new tracks, package heights or fabricated continuity result.
"""
from __future__ import annotations

import json
from pathlib import Path
import struct
import sys

SHA='896c30e101054ecaed1b8b29381e54ea20a6f1b68576e68f68015acda26e6d7b'
KNOWN={('outside-rf-1','outside-rf-2'),('right-wide-bent','right-vertical-neck','right-short-z')}

def reproject(raw, reg):
    magic, ver, size, n, tag = struct.unpack_from('<4sIII4s', raw)
    if (magic, ver, size, tag) != (b'glTF',2,len(raw),b'JSON'):
        raise ValueError('Invalid GLB')
    doc=json.loads(raw[20:20+n])
    ids=tuple(node['name'] for node in doc['nodes'])
    if (ids not in KNOWN or doc.get('extras',{}).get('donor',{}).get('sha256') != SHA
            or reg.get('donors',{}).get('rear',{}).get('sha256') != SHA):
        raise ValueError('Unexpected rear geometry or registration donor')
    byte_len, kind=struct.unpack_from('<I4s',raw,20+n)
    payload=bytearray(raw[28+n:])
    if kind!=b'BIN\0' or byte_len!=len(payload):
        raise ValueError('Invalid BIN chunk')
    f=reg['frame']
    w,h=f['rearShape']
    size_px=f['frontWidth']
    margin_x,margin_y,edge_x,edge_y=f['frontDatum']
    width_px=edge_x-margin_x
    board_aspect=(edge_y-margin_y)/width_px
    t=f['reflectedRearToFront']

    def transform(x,y,z):
        # Invert original ribbon GLB coordinates, then use the reflected matrix.
        a,b=(w-1)*(x+.5)/size_px, ((w-1)*z+(h-1)/2)/size_px
        u,v,q=(r[0]*a+r[1]*b+r[2] for r in t)
        if q < .5: raise ValueError('Unstable face alignment')
        return (u*size_px/q-margin_x)/width_px-.5, y, (v*size_px/q-margin_y)/width_px-board_aspect/2

    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            a=doc['accessors'][prim['attributes']['POSITION']]
            view=doc['bufferViews'][a['bufferView']]
            if a['componentType']!=5126 or a['type']!='VEC3' or view.get('byteStride',12)!=12:
                raise ValueError('Unexpected position accessor format')
            start=view.get('byteOffset',0)+a.get('byteOffset',0)
            vertices=[]
            for j in range(a['count']):
                offs=start+12*j
                struct.pack_into('<3f',payload,offs,*transform(*struct.unpack_from('<3f',payload,offs)))
                vertices.append(struct.unpack_from('<3f',payload,offs))
            axes=tuple(zip(*vertices))
            a['min']=[min(q) for q in axes]
            a['max']=[max(q) for q in axes]
    doc['extras']['coordinateFrame']='Front optical board-width units, registered from separate Rev.16 rear specimen, no installed-fit claim.'
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    return (struct.pack('<4sII',b'glTF',2,28+len(js)+len(payload))
        +struct.pack('<I4s',len(js),b'JSON')+js
        +struct.pack('<I4s',len(payload),b'BIN\0')+payload)

if __name__=='__main__':
    model,reg,out=map(Path,sys.argv[1:])
    out.write_bytes(reproject(model.read_bytes(),json.loads(reg.read_text())))
