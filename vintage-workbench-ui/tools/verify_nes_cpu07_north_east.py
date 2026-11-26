"""python verify_nes_cpu07_north_east.py original.jpg registration.json first-window.json front.jpg out"""
import argparse
import json
from pathlib import Path
import struct

from export_nes_cpu07_north_east import make, measure, read_pinned, X0, Y0
from register_nes_cpu07_optical_windows import make as register

cli=argparse.ArgumentParser(description=__doc__)
for name in ('source','prior_register','prior_trace','front_photo','output'):
    cli.add_argument(name,type=Path)
args=cli.parse_args()
raw=args.source.read_bytes()
ev,windows=make(raw)
codec=lambda value: json.loads(json.dumps(value))
assert codec(ev)==json.loads((args.output/'nes-cpu07-north-east.json').read_text())
sample_counts=[]
for label,copper_faces in [('north',122),('east',80)]:
    assert codec(windows[label])==json.loads((args.output/f'nes-cpu07-{label}-contours.json').read_text())
    glb=(args.output/f'nes-cpu07-{label}.glb').read_bytes()
    magic,ver,length,jsonsize,tag=struct.unpack('<4s4I',glb[:20])
    assert (magic,ver,length,tag)==(b'glTF',2,len(glb),0x4e4f534a)
    m=json.loads(glb[20:20+jsonsize])
    assert m['extras']['sourceSha256']==ev['sourceSha256']
    q=next(a for a in m['meshes'] if a['name']=='backCopper')
    assert m['accessors'][q['primitives'][0]['indices']]['count']==3*copper_faces
    sample_counts.append(sum(s['sampleCount'] for p in ev['windows'][label]['routes'].values()
                             for s in p['segmentSamples']))
assert sample_counts==[2029,355]

rgb=read_pinned(raw)
false_line_absolute=[(2220,738),(2610,738)]  # North window clearance between the y=76 and y=89 optical ridges.
try:
    measure(rgb,[(x-X0,y-Y0) for x,y in false_line_absolute])
except ValueError as err:
    assert 'ridge' in str(err)
else:
    raise AssertionError('False optical path made it through the gap test')

files=[args.prior_register.read_bytes(),args.prior_trace.read_bytes(),
       (args.output/'nes-cpu07-north-east.json').read_bytes(),args.front_photo.read_bytes()]
alignment=register(*files)
assert codec(alignment)==json.loads((args.output/'nes-cpu07-optical-front-rear.json').read_text())
assert len(alignment['paths'])==15
assert max(m['componentPredictionErrorPx'] for m in alignment['heldOut'])==12.64
assert alignment['maxTraceThresholdDriftComponentPx'] < .08
assert len(alignment['visibleEndpointChecks'])==12
assert max(m['projectedErrorComponentPx'] for m in alignment['visibleEndpointChecks']) < 10
try:
    register(files[0]+b' ',*files[1:])
except ValueError as err:
    assert 'pinned' in str(err)
else:
    raise AssertionError('Modified registration was not rejected')
print('PASS: 7 routes and 2 separate meshes; 2,384 profiles; false gap and altered calibration rejected; 15 front predictions within registered frame; 12 visible component endpoints checked.')
