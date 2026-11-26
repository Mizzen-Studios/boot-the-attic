"""Verify pinned two-face registration and centres of all five reprojected tracks."""
import json
import math
from pathlib import Path
import struct
import sys

import numpy as np
from register_atari2600_rev16_faces import report, align_routes, project
from align_atari2600_rev16_track_glb import reproject

front, rear, evidence, original_json, expanded_json, original_glb, expanded_glb, original_aligned, expanded_aligned = map(Path,sys.argv[1:])
_, reg, convert, normalize = report(front,rear)
reg['alignedKnownSpans'] = align_routes([json.loads(p.read_text()) for p in (original_json,expanded_json)],
    convert,normalize,reg['donors']['rear']['sha256'])
assert evidence.read_text() == json.dumps(reg,indent=2)+'\n'
try:
    report(rear,front)
except ValueError:
    pass
else:
    raise AssertionError('Swapped donors accepted')
fwd = np.array(reg['frame']['frontToReflectedRear'])
inv = np.array(reg['frame']['reflectedRearToFront'])
for p in reg['anchorChecks']+reg['independentChecks']:
    xy=p['frontPx']
    assert np.linalg.norm(project(inv,project(fwd,xy))-xy) < 1e-7
assert len(reg['anchorChecks']) == 5 and len(reg['independentChecks']) == 11
assert reg['independentRmsRearPx'] == 4.497 and reg['independentMaxRearPx'] == 8.661
refs={row['id']:row for row in reg['alignedKnownSpans']}
l,t,r,b=reg['frame']['frontDatum']; h=(b-t)/(r-l)
count=0
for a,out in [(original_glb,original_aligned),(expanded_glb,expanded_aligned)]:
    mesh=out.read_bytes()
    assert mesh == reproject(a.read_bytes(),reg)
    _,_,length,n,tag=struct.unpack_from('<4sIII4s',mesh)
    assert (length,tag)==(len(mesh),b'JSON')
    doc=json.loads(mesh[20:20+n])
    for node in doc['nodes']:
        assert not node['extras']['interactive']
        p = doc['meshes'][node['mesh']]['primitives'][0]
        pa = doc['accessors'][p['attributes']['POSITION']]
        pv = doc['bufferViews'][pa['bufferView']]
        prefix=28+n+pv['byteOffset']
        verts=[struct.unpack_from('<3f',mesh,prefix+12*j) for j in range(pa['count'])]
        route=refs[node['name']]['centrelineFrontBoardWidths']
        assert len(verts) == len(route)*2
        for (v,w),(x,y) in zip(zip(verts[::2],verts[1::2]),route):
            d=math.dist(((v[0]+w[0])/2+.5,(v[2]+w[2])/2+h/2),(x,y))
            assert d < .00002, (node['name'],d)
        ia=doc['accessors'][p['indices']]
        iv=doc['bufferViews'][ia['bufferView']]
        idx=struct.unpack_from('<'+'H'*ia['count'],mesh,28+n+iv['byteOffset'])
        for i,j,k in zip(idx[::3],idx[1::3],idx[2::3]):
            p,q,r=verts[i],verts[j],verts[k]
            assert (q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2]) < -1e-9
        count+=1
assert count==5
print('PASS: 5 aperture controls, 11 independent checks, donor-swap rejection and 5 valid reprojected track centres')
