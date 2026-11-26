"""Verify optical artwork regeneration and approximate alignment on the donor.
python verify_nes_cpu07_optical_inputs.py front.jpg rear.jpg registration.json optical-front-rear.json asset.mjs
"""
import argparse
import json
from pathlib import Path
import numpy as np
from pack_nes_cpu07_optical_surface import pack,W,H

def main():
    cli=argparse.ArgumentParser(description=__doc__)
    for name in ('component','solder','registration','routes','asset'):
        cli.add_argument(name,type=Path)
    a=cli.parse_args()
    src=[q.read_bytes() for q in (a.component,a.solder,a.registration)]
    encoded,front,rear=pack(*src)
    assert encoded==a.asset.read_text()
    for inputs in ([src[1],src[0],src[2]], [src[0],src[1],src[2]+b' ']):
        try:
            pack(*inputs)
        except ValueError as err:
            assert 'pinned' in str(err)
        else:
            raise AssertionError('Wrong donor inputs were accepted')
    assert (front.sum(),rear.sum())==(128530,261731)
    paths=json.loads(a.routes.read_text())['paths']
    totals=[]
    for route in paths:
        centres=np.asarray(route['predictedComponentSourcePixels'])*[W/4570,H/3330]
        hits=[]
        for p,q in zip(centres,centres[1:]):
            length=np.linalg.norm(q-p)
            if length<4:continue
            for t in np.linspace(1.6/length,1-1.6/length,num=max(1,int(length)-3)):
                x,y=np.rint(p+t*(q-p)).astype(int)
                hits.append(rear[y-1:y+2,x-1:x+2].any())
        assert hits and np.mean(hits)>.65
        totals.extend(hits)
    assert len(paths)==15 and np.mean(totals)>.94
    # A previously measured gap, in source-rear coordinates, should not
    # itself become approximated copper after downsampling and mapping.
    fit=next(r for r in json.loads(src[2])['fits'] if r['minimumRgb']==243)
    transform=np.linalg.inv(np.asarray(fit['componentToSolderHomography']))
    u=np.linspace(3890,3960,50);v=np.full(u.shape,2278)
    points=np.stack([u/fit['inverseScale'],v/fit['inverseScale'],np.ones_like(u)],axis=1)
    raw=points @ transform.T
    uv=np.rint((raw[:,:2]/raw[:,2,None])*fit['inverseScale']*[W/4570,H/3330]).astype(int)
    assert np.mean(rear[uv[:,1],uv[:,0]])<.2
    print(f'PASS. {sum(totals)}/{len(totals)} approximate rear samples found within one output pixel; exact fifteen verified paths remain the primary evidence.')

if __name__=='__main__':
    main()
