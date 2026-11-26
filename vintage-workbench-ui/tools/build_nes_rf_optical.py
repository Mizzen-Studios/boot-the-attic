#!/usr/bin/env python3
"""Develop the ALPS exposed solder face from Evan-Amos's original CPU-07 photograph."""
import hashlib
import json
import sys
from pathlib import Path

import numpy as np
from contourpy import contour_generator, FillType
from PIL import Image, ImageDraw
from scipy import ndimage

CALIBRATION=((2940,1510,4570,3330),(815,910))
# Working crop pixels; x right, y down. Optical plane only.
OUTLINE=[(142,240),(496,240),(505,147),(620,147),(632,240),(710,240),(710,810),(138,810)]
DONOR_SHA='2158318ca6e7c913fce4220e8763dc8df4b37e70fea50cf29a1c975556a5b46c'

# Two-end packages, centre projected from the original solder-side image.
# Named by visible body family, not an inferred circuit/reference designator.
SMDS=[
 ('axial-rust',230,311,13,7,-23), ('axial-blue',217,339,14,7,-21),
 ('rect-tan',519,263,12,11,-86), ('rect-cream',571,254,17,9,6),
 ('axial-rust',549,335,14,8,90), ('rect-tan',188,432,15,13,87),
 ('axial-cream',240,459,15,8,90), ('axial-blue',323,481,16,8,90),
 ('rect-tan',362,448,15,14,-8), ('axial-tan',472,412,15,9,90),
 ('axial-cream',535,400,14,7,90), ('axial-blue',435,455,15,7,90),
 ('rect-tan',415,452,15,11,90), ('axial-rust',409,492,15,8,90),
 ('rect-tan',436,507,14,11,90), ('axial-tan',486,498,15,7,90),
 ('axial-rust',384,517,16,7,90), ('axial-cream',382,542,16,7,90),
 ('rect-tan',384,580,15,10,90), ('rect-tan',422,544,15,11,8),
 ('axial-tan',453,554,16,7,5), ('axial-rust',406,609,16,8,6),
 ('rect-tan',480,598,15,10,88), ('axial-blue',646,451,15,7,88),
 ('axial-blue',232,494,15,8,-6), ('axial-blue',259,497,13,8,20),
 ('axial-cream',289,539,16,8,83), ('axial-blue',193,556,13,8,-9),
 ('axial-blue',228,582,16,7,5), ('rect-tan',167,657,15,11,90),
 ('axial-blue',198,650,14,8,-46), ('axial-tan',229,655,16,7,5),
 ('axial-cream',235,689,17,8,90), ('axial-rust',270,700,14,7,90),
 ('axial-blue',201,724,16,8,-5), ('axial-blue',365,679,15,8,90),
 ('axial-cream',387,667,15,8,90), ('axial-blue',432,663,15,8,5),
 ('rect-tan',471,667,15,9,43), ('axial-tan',439,687,15,8,7),
 ('rect-black',333,570,14,11,72), ('rect-black',451,583,13,10,43),
]

def simplify(points,tolerance=.65):
    if len(points)<4:return points
    head,tail=points[0],points[-1]
    v=tail-head
    t=np.clip((points-head)@v/(v@v),0,1) if v@v else np.zeros(len(points))
    d=np.sum((points-head-t[:,None]*v)**2,axis=1)
    i=np.argmax(d)
    return np.r_[simplify(points[:i+1],tolerance)[:-1],simplify(points[i:],tolerance)] if d[i]>tolerance**2 else points[[0,-1]]

def export(path):
    raw=path.read_bytes()
    if hashlib.sha256(raw).hexdigest()!=DONOR_SHA: raise ValueError('CPU-07 original component-side photo hash mismatch')
    with Image.open(path) as im:
        assert im.size==(4570,3330)
        im=im.convert('RGB').crop(CALIBRATION[0]).resize(CALIBRATION[1],Image.Resampling.LANCZOS)
    # Draw an inset so the holder, polished tabs and mainboard cannot enter the board's optical mask.
    mask=Image.new('1',CALIBRATION[1]);ImageDraw.Draw(mask).polygon(OUTLINE,fill=1)
    inner=ndimage.binary_erosion(np.array(mask),iterations=4)
    rgb=np.asarray(im,dtype=float)
    r,g,b=np.moveaxis(rgb,2,0)
    green=ndimage.median_filter(g,size=3)
    # Measure visibly dark isolation grooves in the real donor. A dark pixel
    # is not proof of a routed net; occlusion stays occluded and no break is bridged.
    grooves=(green<56)&(g>=r+2)&(g>=b+2)&inner
    grooves=ndimage.binary_opening(grooves,iterations=1)
    # Optical solder relief. Muted colours distinguish pad bodies from route artwork.
    solder=(g>112)&(r>99)&(b>91)&(abs(r-g)<54)&(abs(g-b)<53)&inner
    solder=ndimage.binary_opening(solder,iterations=1)
    labels,n=ndimage.label(solder)
    pads=[]
    for i,sl in enumerate(ndimage.find_objects(labels),1):
        if sl is None:continue
        a,b=sl;q=(labels[sl]==i)
        size=int(q.sum())
        if size<31:continue
        y,x=ndimage.center_of_mass(q)
        if size>460: # extensive shield joints; flatten longitudinal relief
            size=min(size,2100)
        pads.append([round(x+b.start,1),round(y+a.start,1),round((b.stop-b.start)/2,1),round((a.stop-a.start)/2,1),size])
    # Save a mechanical-view QA raster locally, never ship the photo.
    preview=Image.new('RGB',im.size,'#d4d4d4')
    rgb=np.asarray(preview).copy();rgb[np.array(mask)]=[71,111,74];rgb[grooves]=[25,44,27];rgb[solder]=[185,179,161]
    Image.fromarray(rgb).save('mask-preview.png')
    vertices,offsets=contour_generator(z=grooves.astype(float),fill_type=FillType.OuterOffset).filled(.5,1.5)
    rings=[]
    for points,indexes in zip(vertices,offsets):
        outer=points[indexes[0]:indexes[1]]
        if len(outer)<13:continue
        group=[]
        for start,end in zip(indexes,indexes[1:]):
            simple=np.rint(simplify(points[start:end])[:-1]).astype(int).tolist()
            if len(simple)>2:group.append(simple)
        if group:rings.append(group)
    print(f'{len(SMDS)} fitted optical envelopes, {len(pads)} probable solder reliefs, {len(rings)} visible isolation groups')
    data={'outline':OUTLINE,'grooves':rings,'pads':pads,'fitted':SMDS,'sourceSha256':DONOR_SHA}
    return '// Generated by tools/build_nes_rf_optical.py. Evan-Amos original CPU-07 photograph, public domain.\nexport const NES_RF_OPTICAL='+json.dumps(data,separators=(',',':'))+';\n'

if __name__=='__main__':
    Path(sys.argv[2]).write_text(export(Path(sys.argv[1])))
