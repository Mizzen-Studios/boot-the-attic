"""Capture visible NES-CPU-07 outline arcs and assembly aperture light paths.

Usage: python export_nes_cpu07_optical_laminate.py front.jpg rear.jpg nes-cpu07-registration.json
Requires NumPy, Pillow and SciPy. Produces unclosed optical contour evidence.
"""
import argparse
import hashlib
from io import BytesIO
import json
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import label

PINS = {
    'component': '2158318ca6e7c913fce4220e8763dc8df4b37e70fea50cf29a1c975556a5b46c',
    'solder': '64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10',
    'registration': '014cc1a1d04c67a993e76594208825b8e9d33b1b41313ec5ce75cd70f6bf6ebe',
}
# Each search window is in unscaled-aspect 1500 px wide references; source
# output stays at original JPEG resolution. No seam between runs is invented.
# name, side, travel axis, interval, cross start/end, inward sign
SPECS = (
    ('upper_left', 'solder', 'x', (213,467), (95,100), 1),
    ('upper_left_step', 'solder', 'y', (103,112), (474,474), -1),
    ('upper_inset', 'solder', 'x', (477,1220), (116,114), 1),
    ('upper_right_step', 'solder', 'y', (102,109), (1223,1223), 1),
    ('upper_right', 'solder', 'x', (1230,1304), (94,94), 1),
    ('left_upper', 'solder', 'y', (111,318), (206,206), 1),
    ('port_upper_relief', 'solder', 'y', (324,340), (207,207), 1),
    ('left_blue_port_edge', 'solder', 'y', (342,484), (206,206), 1),
    ('port_lower_relief', 'solder', 'y', (486,502), (207,207), 1),
    ('left_below_port', 'solder', 'y', (503,513), (207,207), 1),
    ('rf_setback', 'solder', 'x', (212,217), (516,516), -1),
    ('left_beside_rf_enclosure', 'solder', 'y', (523,762), (224,224), 1),
    ('bottom_left_before_connector', 'solder', 'x', (230,450), (770,770), -1),
    ('bottom_right_beyond_connector', 'solder', 'x', (1252,1307), (767,767), -1),
    ('right_outer', 'solder', 'y', (107,762), (1310,1313), -1),
    ('front_left_bottom', 'component', 'x', (10,160), (790,791), -1),
    ('front_connector_inset_left', 'component', 'y', (741,785), (166,165), -1),
    ('front_connector_inset_upper', 'component', 'x', (175,912), (730,733), -1),
    ('front_connector_inset_right', 'component', 'y', (742,786), (920,921), 1),
    ('front_right_bottom', 'component', 'x', (928,1017), (795,795), -1),
)
# These apertures can be seen across the mounted black expansion housing.
# A visible light path through the assembly does not establish drill diameter.
SHADOWED = {'expansion_near_opposite_side','expansion_near_io_side'}


def checked(raw,key):
    if hashlib.sha256(raw).hexdigest() != PINS[key]:
        raise ValueError(f'Not the pinned CPU-07 {key} input')


def project(matrix, scale, xy):
    pos=np.column_stack((np.asarray(xy)/scale,np.ones(len(xy))))@matrix.T
    if not (pos[:,2]>0).all():
        raise ValueError('Invalid normalized face mapping')
    return scale*pos[:,:2]/pos[:,2,None]


def trace(im, spec):
    name, side, axis, (lo,hi), (a,b), inward=spec
    ratio=im.shape[1]/1500
    arc=any(flag in name for flag in ('relief','step','setback'))
    step=.5 if arc else 2.5
    span=55 if 'relief' in name else 32
    steps=np.arange(-span,span+1)
    scan=np.arange(lo,hi+.05,step)
    samples, drift=[],[]
    for t in scan:
        rough=(a+(t-lo)/(hi-lo)*(b-a))*ratio
        cross=np.rint(rough + inward*steps).astype(int)
        along=np.full_like(cross,round(t*ratio))
        xi,yi=(along,cross) if axis=='x' else (cross,along)
        if (xi<0).any() or (yi<0).any() or (xi>=im.shape[1]).any() or (yi>=im.shape[0]).any():
            raise ValueError(f'{name} scan is out of frame')
        rgb=im[yi,xi,:]
        g,r,v=rgb[:,1],rgb[:,0],rgb[:,2]
        neutral_rf=name=='left_beside_rf_enclosure'
        thresholds=(12,16,20) if (neutral_rf or name=='front_connector_inset_upper') else (24,28,32)
        match=[]
        for c in thresholds:
            # Require consecutive green laminate pixels, reject the blue
            # expansion connector outside the edge and neutral-white backdrop.
            good=(g-r>c)&(g-v>-15)&(g>65)
            indices=np.flatnonzero(good[:-2]&good[1:-1]&good[2:])
            i=int(indices[0]) if len(indices) else -1
            if i>=2 and i<len(good)-5 and abs(steps[i])<(48 if span==55 else 25):
                match.append(i)
        if len(match)!=3 or max(match)-min(match)>5:
            samples.append(None)
            continue
        i=match[1]
        samples.append([int(xi[i]),int(yi[i])])
        drift.append(max(match)-min(match))
    # Don't fill even single missing rays. Separate optical polylines stop
    # at gaps, and isolated hits are omitted rather than inventing extensions.
    groups=[]
    group=[]
    for s in [*samples,None]:
        if s is None:
            if len(group)>=2:
                groups.append(group)
            group=[]
        else:
            group.append(s)
    count=sum(map(len,groups))
    fraction=count/len(samples)
    if fraction < (.45 if neutral_rf else .67):
        raise ValueError(f'{name} lacks a usable visible edge: {fraction}')
    points=lambda g: orthogonal_simplify(g)
    return dict(side=side,searchAxis=axis,attemptedScanlines=len(samples),retainedScanlines=count,
                maxAcceptedThresholdSpanPx=max(drift),
                chainsSourcePx=[points(g) for g in groups])


def orthogonal_simplify(points):
    """Keep endpoints and fit only within a contiguous optical run."""
    if len(points)<=2:
        return points
    p=np.asarray(points)
    start,end=p[0],p[-1]
    d=end-start
    error=np.abs(d[0]*(p[:,1]-start[1])-d[1]*(p[:,0]-start[0]))/np.linalg.norm(d)
    i=int(np.argmax(error))
    if error[i]<=2.5:
        return [points[0],points[-1]]
    return orthogonal_simplify(points[:i+1])[:-1]+orthogonal_simplify(points[i:])


def aperture(im, p):
    x,y=np.rint(p).astype(int)
    r=56
    roi=im[y-r:y+r+1,x-r:x+r+1,:]
    measured=[]
    for threshold in (232,243,250):
        labelled,_=label(np.min(roi,axis=2)>=threshold)
        labels,n=np.unique(labelled,return_counts=True)
        ji=int(labels[1+np.argmax(n[1:])])
        b,a=np.where(labelled==ji)
        if len(a)<25 or min(a.min(),b.min(),2*r-a.max(),2*r-b.max())<1:
            raise ValueError(f'Optically open aperture missing/clipped: {(x,y)} at {threshold}')
        measured.append((np.array([x-r+a.mean(),y-r+b.mean()]), [int(np.ptp(a)+1),int(np.ptp(b)+1)]))
    centres=np.asarray([p for p,_ in measured])
    centre=centres[1]
    drift=np.linalg.norm(centres-centre,axis=1).max()
    if drift>2 or np.linalg.norm(centre-p)>.06:
        raise ValueError(f'Aperture centre differs from prior optical registration at {(x,y)}')
    return dict(centreSourcePx=centre.round(3).tolist(),
                openPixelSpanAtRgb243Px=measured[1][1],
                thresholdCentreDriftPx=round(float(drift),3))


def check_shared_edges(sections):
    # Compare overlaps not used as anchors to fit the homography.
    def pts(k):
        return np.array([p for path in sections[k]['chainsSolderFramePx'] for p in path])
    checks=[]
    for front_key,rear_key in (
            ('front_right_bottom','bottom_left_before_connector'),
            ('front_left_bottom','bottom_right_beyond_connector')):
        f,r=pts(front_key),pts(rear_key)
        maxlow=max(f[:,0].min(),r[:,0].min())
        minhigh=min(f[:,0].max(),r[:,0].max())
        if minhigh-maxlow<35:
            raise ValueError('Insufficient optical edge overlap')
        xs=np.linspace(maxlow,minhigh,17)
        # Compare only X positions expressly supported by chains in both faces.
        def interpolate(k,x):
            for path in sections[k]['chainsSolderFramePx']:
                a=np.asarray(path)
                o=np.argsort(a[:,0]); a=a[o]
                if a[0,0] <= x <= a[-1,0]:
                    return np.interp(x,a[:,0],a[:,1])
            return None
        v=[]
        for x in xs:
            y1,y2=interpolate(front_key,x),interpolate(rear_key,x)
            if y1 is not None and y2 is not None:
                v.append(abs(y1-y2))
        if len(v)<11 or max(v)>18:
            raise ValueError(f'Mapped lower laminate edge inconsistent across faces: {v}')
        checks.append(dict(componentEdge=front_key,solderEdge=rear_key,sampleCount=len(v),
                           maxSolderFrameErrorPx=round(max(v),3),
                           rmsSolderFrameErrorPx=round(float(np.sqrt(np.mean(np.square(v)))),3)))
    return checks


def make(component,solder,registration):
    images={}
    for side,raw in [('component',component),('solder',solder)]:
        checked(raw,side)
        with Image.open(BytesIO(raw)) as im:
            if im.getexif().get(274,1)!=1:
                raise ValueError('Unexpected photograph orientation')
            images[side]=np.asarray(im.convert('RGB'),dtype=np.int16)
    checked(registration,'registration')
    reg=json.loads(registration)
    if [list(reversed(images[s['face']].shape[:2])) for s in reg['sources']] != [
            s['dimensions'] for s in reg['sources']]:
        raise ValueError('Input dimensions differ from donor datum')
    fit=next(f for f in reg['fits'] if f['minimumRgb']==243)
    matrix=np.asarray(fit['componentToSolderHomography'])
    if np.linalg.det(matrix)>=0:
        raise ValueError('Lost donor face reflection')
    sections,holes={},{}
    for spec in SPECS:
        name,side,*_=spec
        record=trace(images[side],spec)
        record['chainsSolderFramePx']=(record['chainsSourcePx'] if side=='solder' else [
            project(matrix,fit['inverseScale'],chain).round(3).tolist()
            for chain in record['chainsSourcePx']])
        sections[name]=record
    for p in fit['landmarks']:
        loc, basis=p['id'],p['role']
        holes[loc]=dict(registrationRole=basis,
                        scope='Opening through assembled layers; edge may be masked by connector flange' if loc in SHADOWED else 'Visible board aperture; fastener/standoff function not assigned',
                        component=aperture(images['component'],p['componentPixel']),
                        solder=aperture(images['solder'],p['solderPixel']))
    if len(holes)!=9 or len(sections)!=20:
        raise ValueError('Missing expected optical evidence')
    return dict(schemaVersion=1,board='Nintendo NES-CPU-07',sources=reg['sources'],
                registrationSha256=PINS['registration'],coordinateSystem='Unrotated original photo pixels; x right and y down. Rear and front paths use reflected frames.',
                scope='Open laminate boundary chains, not a fabrication outline. No guessed joins or standoffs, drill metrology, thickness, underside clearance or final case fit.',
                unknownBoundary='At corners and between disconnected runs, particularly RF-side occlusions and the cartridge/expansion connector overlap, an unsampled join is not established. Do not close these independent chains to make a fake board.',
                sections=sections,visibleApertures=holes,independentEdgeOverlapChecks=check_shared_edges(sections))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for n in ['component','solder','registration']:
        p.add_argument(n, type=Path)
    opts=p.parse_args()
    print(json.dumps(make(opts.component.read_bytes(), opts.solder.read_bytes(),opts.registration.read_bytes()),indent=2))
