# SPDX-License-Identifier: GPL-3.0-only
from pathlib import Path
import numpy as np
from scipy.ndimage import label, binary_fill_holes
from PIL import Image
from contourpy import contour_generator
import hashlib, json
points = [
 ('P6.5',(92,187),(92,187),(120,105.2),True), ('P6.2',(92,229),(92,228),(120,108.7),False),
 ('P6.1',(92,270),(92,269),(120,112.2),False),('P6.4',(93,312),(93,310),(120,115.7),False),
 ('P6.3',(92,353),(93,352),(120,119.2),True),
 ('bar.left',(317,140),(318,140),(139.05,101.05),True),('bar.right',(670,140),(671,139),(169.05,101.05),True),
 ('LED.left',(759,232),(759,233),(176.46,109.1),False),('LED.right',(788,233),(788,233),(179,109.1),False),
 ('reset.left',(176,311),(175,310),(127.1,115.5),False),('reset.right',(294,311),(294,310),(137.1,115.5),False),
 ('power.left',(506,311),(506,310),(155,115.5),False),('power.right',(625,310),(625,310),(165,115.5),False),
 ('power.top',(565,263),(565,262),(160,111.5),False),('power.bottom',(565,333),(565,332),(160,117.5),False),
]
def affine(x,y,fit):
    a=np.c_[np.ones(len(x)),x]
    tr=np.linalg.lstsq(a[fit],y[fit],rcond=None)[0]
    err=np.linalg.norm(a@tr-y,axis=1)
    return tr,err
f,b,mm=map(np.array,zip(*[(p[1],p[2],p[3]) for p in points]))
fit=np.array([p[4] for p in points])
tr,err=affine(f,mm,fit)
_,reverse_error=affine(f,b,fit)
reg,_=affine(b,f,fit)
print('Scale mm per px',np.linalg.norm(tr[1:],axis=1),'Fit max mm',err[fit].max(),'hold-out max mm',err[~fit].max(),'rear holdout max px',reverse_error[~fit].max())
assert err[~fit].max()<.35 and reverse_error[~fit].max()<3.3
source=Path('front.png').read_bytes()
a=np.asarray(Image.open('front.png')).astype(int)
b=(a[:,:,0]-a[:,:,2]>45)&(a[:,:,0]-a[:,:,1]>30)&(a[:,:,0]>95)&(a[:,:,0]<215)
l,n=label(b)
board=l==np.argmax(np.bincount(l.ravel())[1:])+1
fill=binary_fill_holes(board)
holes,n=label(fill&~board)
def ring(mask):
    rings=contour_generator(z=mask.astype(float)).lines(.5)
    assert len(rings)==1 and np.array_equal(rings[0][0],rings[0][-1])
    xy=rings[0][:-1]
    return np.rint((np.c_[np.ones(len(xy)),xy]@tr)*1e6).astype(int).tolist()
hole_ids=[holes[y,x] for x,y in f]
assert hole_ids[1]==0
# Residual red material makes this aperture inconsistent on the front scan.
# Use the visible inner rim on the rear face, mapped into the front plane.
angles=np.arange(32)*2*np.pi/32
rear_ring=np.c_[np.ones(32),92.5+6.5*np.cos(angles),228+7*np.sin(angles)]
front_ring=rear_ring@reg
hand_ring=np.rint((np.c_[np.ones(32),front_ring]@tr)*1e6).astype(int).tolist()
assert len(set(hole_ids))==15 and sum(bool(i) for i in hole_ids)==14 and not any(holes[y,x] in hole_ids[0:1]+hole_ids[2:] for x,y in ((236,263),(236,335)))
shape=[ring(fill),*(ring(holes==i) if i else hand_ring for i in hole_ids)]
output={'schema':'pcb-contours-v1','coordinateUnit':'nm','thicknessNm':1_600_000,'curveToleranceNm':50000,
'sourceSha256':hashlib.sha256(source).hexdigest(),
'surfaces':{'body':[shape]},'sourceNotes':'Scan-derived outline and drill apertures. Scale registered to replacement CAD, thickness placeholder 1.6 mm. No copper, mask or fitted packages.'}
Path('body.json').write_text(json.dumps(output,separators=(',',':'))+'\n')
Path('probes.json').write_text(json.dumps({'present':(np.c_[np.ones(len(f)),f]@tr).tolist(),'absent':(np.array([[1,236,263],[1,236,335]])@tr).tolist()}))
print('Outline vertices:',len(shape[0]),'holes:',len(shape)-1)
