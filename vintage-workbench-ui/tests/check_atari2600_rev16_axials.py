"""Check the generated optical evidence and exported mesh anchors.

python check_atari2600_rev16_axials.py original.jpg evidence.json study.glb
"""
import json
import math
from pathlib import Path
import struct
import sys

from measure_atari2600_rev16_axials import checked_data

photo, evidence, model = map(Path, sys.argv[1:])
data = checked_data(photo.read_bytes())
assert data == json.loads(evidence.read_text()), "Evidence is not reproduced from pinned source"
try:
    checked_data(photo.read_bytes()[:-1])
except ValueError:
    pass
else:
    raise AssertionError("Modified source image accepted")
raw = model.read_bytes()
magic, version, size, json_len, tag = struct.unpack_from('<4s3I4s',raw)
assert (magic,version,size,tag) == (b'glTF',2,len(raw),b'JSON')
doc = json.loads(raw[20:20+json_len])
assert not doc.get('images')
bodies = {node['extras']['ref']:node for node in doc['nodes'] if 'ref' in node.get('extras',{})}
assert len(bodies)==13 and 'C226' not in bodies
assert len(doc['meshes'])==1+13*5
left,top,right,bottom = data['datum']['cornerPx1250']
height=(bottom-top)/(right-left)
for part in data['parts']:
    if not part['meshed']:
        continue
    body=bodies[part['ref']]
    p,q=part['bodyAxisInBoardWidths']
    center=((p[0]+q[0])/2-.5, (p[1]+q[1])/2-height/2)
    assert math.dist((body['translation'][0],body['translation'][2]),center)<1e-7
    assert len(body['children'])==4
    assert body['extras']['capacitanceNf']==part['capacitanceNf']
    assert body['extras']['bodyAxisAtNativePx']==[v for xy in part['bodyAxisAtNativePx'] for v in xy]
assert {bodies[k]['extras']['capacitanceNf'] for k in bodies if k!='C244'} == {1}
assert bodies['C244']['extras']['capacitanceNf']==10
print('PASS: pinned donor reproduces placement; changed input rejected; 13 matching GLB centres, 52 lead mesh sections; coverage and values exact to evidence')
