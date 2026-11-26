"""Verify exact-revision source, reproducible outputs and valid rear-trace faces."""
import json
from pathlib import Path
import struct
import sys

from measure_atari2600_rev16_rear_tracks_expanded import expand
from mesh_atari2600_rev16_rear_tracks import mesh

src, ev, glb = map(Path, sys.argv[1:])
_, data = expand(src)
assert json.dumps(data, indent=2) + '\n' == ev.read_text()
assert [p['contrastCheck'] for p in data['tracks']] == [
    {'pass':13,'samples':14}, {'pass':5,'samples':6}, {'pass':6,'samples':6}]
raw = glb.read_bytes()
assert mesh(data) == raw
magic, version, size, n, code = struct.unpack_from('<4sIII4s',raw)
assert (magic,version,size,code) == (b'glTF',2,len(raw),b'JSON')
doc = json.loads(raw[20:20+n])
assert [node['name'] for node in doc['nodes']] == [p['id'] for p in data['tracks']]
assert all(not node['extras']['interactive'] for node in doc['nodes'])
for expected, item in zip([8,2,6],doc['meshes']):
    p = item['primitives'][0]
    ia = doc['accessors'][p['indices']]
    pa = doc['accessors'][p['attributes']['POSITION']]
    iv = doc['bufferViews'][ia['bufferView']]
    pv = doc['bufferViews'][pa['bufferView']]
    assert ia['count'] == 3*expected
    assert pa['max'][1] < 0
    base = 28+n
    vertices = [struct.unpack_from('<3f',raw,base+pv['byteOffset']+i*12) for i in range(pa['count'])]
    idx = struct.unpack_from('<'+'H'*ia['count'],raw,base+iv['byteOffset'])
    for a,b,c in zip(idx[::3],idx[1::3],idx[2::3]):
        p,q,r = [vertices[i] for i in (a,b,c)]
        assert (q[2]-p[2])*(r[0]-p[0])-(q[0]-p[0])*(r[2]-p[2]) < -1e-9
print('PASS: three exact-donor optical spans, 16 valid non-clickable underside triangles')
