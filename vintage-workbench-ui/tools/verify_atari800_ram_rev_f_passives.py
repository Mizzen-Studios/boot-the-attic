"""Check optical evidence positions survive the Blender GLB export."""
import json
import math
from pathlib import Path
import struct
import sys


def main(evidence_path, glb_path):
    evidence=json.loads(evidence_path.read_text())
    glb=glb_path.read_bytes()
    signature, revision, total, chunk, kind=struct.unpack_from('<4sIIII',glb)
    if signature!=b'glTF' or revision!=2 or total!=len(glb) or kind!=0x4e4f534a:
        raise ValueError('Invalid GLB header')
    data=json.loads(glb[20:20+chunk])
    nodes={n['name']:n for n in data['nodes']}
    if len(nodes)!=len(data['nodes']) or len(nodes)!=69 or len(data['meshes'])!=69:
        raise ValueError('Expected distinct geometry: 1 board + 23 bodies + 45 landmarks')
    def same(actual,expected):
        if not math.isclose(actual,expected,rel_tol=0,abs_tol=1e-7):
            raise ValueError(f'Optical data mismatch: {actual} versus {expected}')
    body_count=joint_count=0
    for part in evidence['visibleParts']:
        ref=part['ref']
        node=nodes[ref+' fitted body study']
        a,b=part['bodyAxisPx']
        x=(a[0]+b[0])/2
        y=(a[1]+b[1])/2
        same(node.get('translation',[0,0,0])[0],(x-664)*.001)
        same(node.get('translation',[0,0,0])[2],(y-566)*.001)
        same(node['scale'][0],math.dist(a,b)*.001)
        same(node['scale'][2],part['projectedWidthPx']*.001)
        if node['extras']['reference']!=ref:
            raise ValueError('Wrong body reference')
        body_count+=1
        for i,joint in enumerate(part['visibleSolderLandmarksPx'],1):
            name=f'{ref} visible solder landmark {i}'
            if joint is None:
                if name in nodes:
                    raise ValueError('An obscured joint was reconstructed')
                continue
            x,y=joint
            node=nodes[name]
            same(node.get('translation',[0,0,0])[0],(x-664)*.001)
            same(node.get('translation',[0,0,0])[2],(y-566)*.001)
            joint_count+=1
    if (body_count,joint_count)!=(23,45):
        raise ValueError('Wrong evidence counts')
    print(f'PASS: {body_count} optical body placements, widths and labels; {joint_count} visible fillet markers')


if __name__=='__main__':
    main(*map(Path,sys.argv[1:]))
