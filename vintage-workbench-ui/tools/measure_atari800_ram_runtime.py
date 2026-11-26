"""Project the populated Rev F RAM-card study into the app's donor-photo frame."""
import argparse
import hashlib
import json
from math import cos, hypot, radians, sin
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

SOURCE = '4c3ba097f7d4f970b42517323a6c63b2e035c14cef1c92522f9d65f9e7d84083'
# All geometry originates in the 1120 px resized and 20.5°-aligned original
# photograph; axes and widths are hand-marked silhouettes, not package drawings.
IC_STUDIES = (
    ('Z512',(269,394),(259,493),42,16), ('Z511',(364,393),(351,491),43,16),
    ('Z510',(458,388),(444,490),44,16), ('Z509',(557,386),(543,488),44,16),
    ('Z508',(652,384),(638,487),43,16), ('Z507',(751,383),(740,485),43,16),
    ('Z506',(853,382),(845,483),43,16), ('Z505',(961,382),(952,483),44,16),
    ('Z502',(227,663),(368,662),41,20), ('Z504',(398,661),(507,663),41,16),
    ('Z503',(562,661),(660,663),41,16), ('Z501',(696,659),(798,657),41,14),
)
# These six route fragments are visible around the right side of Z505; the
# obscured or ambiguous approaches and their electrical destinations are omitted.
CROPS = (
    [(996,421),(1002,422),(1063,480),(1058,577),(1013,618)],
    [(995,435),(1001,436),(1055,488),(1050,574),(1005,617)],
    [(995,449),(1001,451),(1047,495),(1043,571),(998,613)],
    [(994,459),(1000,461),(1038,499),(1035,532),(1018,550),(1003,551)],
    [(994,475),(1000,477),(1029,506),(1027,533),(1016,543),(1003,543)],
    [(994,488),(1000,490),(1021,513),(1020,532),(1012,540),(1002,540)],
)

def create(photo_path, passives_path, faces_path):
    original=photo_path.read_bytes()
    if hashlib.sha256(original).hexdigest()!=SOURCE:
        raise ValueError('Wrong Atari 800 Rev F RAM donor')
    passives=json.loads(passives_path.read_text())
    faces=json.loads(faces_path.read_text())['cards'][0]
    if passives.get('sourceSha256')!=SOURCE or faces.get('sha256')!=SOURCE or tuple(faces['alignedSizePx'])!=(1324,1128):
        raise ValueError('Evidence does not describe the same photographed RAM card')
    if len(passives['visibleParts'])!=23 or len(faces['visibleFingerCentroidsPx'])!=22:
        raise ValueError('Missing known reference groups')
    angle=radians(20.5); c,s=cos(angle),sin(angle)
    def project(point):
        x,y=point[0]-662,point[1]-564
        return [round((560+c*x-s*y)/1120,7),round((392+s*x+c*y)/784,7)]
    def axis(a,b,width):
        a,b=project(a),project(b)
        return [a,b,width]
    board=Image.open(photo_path).convert('RGB').resize((1120,784),Image.Resampling.BICUBIC)
    board=board.rotate(20.5,resample=Image.Resampling.BICUBIC,expand=True,fillcolor='white')
    rgb=np.asarray(board,dtype=np.int16)
    # Cross-section validation: the digitized centreline must stay adjacent
    # to a brighter masked trace on both sides of each unobscured long span.
    # This rejects manually shifted/borrowed paths, not a continuity guarantee.
    def nearby_contrast(poly):
        lum=rgb.mean(axis=2)
        samples=[]
        for a,b in zip(poly,poly[1:]):
            dx,dy=b[0]-a[0],b[1]-a[1]; length=hypot(dx,dy)
            if length<17:
                continue
            nx,ny=-dy/length,dx/length
            for f in (.25,.5,.75):
                x,y=a[0]+dx*f,a[1]+dy*f
                sample=lambda offset:lum[round(y+ny*offset),round(x+nx*offset)]
                samples.append(max(sample(i) for i in range(-2,3))-(sample(-5)+sample(5))/2)
        return round(float(np.median(samples)),2)
    contrast=[nearby_contrast(p) for p in CROPS]
    if min(contrast)<2:
        raise ValueError(f'Visible crop lacks corroborating local trace contrast: {contrast}')
    # Edge fingers are sequestered to an observed 53-pixel-fall along the
    # original face; values are approximate silhouette extents, not plating.
    gold=[[project((x,735)),project((x,785)),16] for x,_ in faces['visibleFingerCentroidsPx']]
    bodies=[dict(ref=p['ref'],finish=p['photographedAppearance'],
                 body=axis(*p['bodyAxisPx'],p['projectedWidthPx']),
                 fillets=[project(q) if q else None for q in p['visibleSolderLandmarksPx']])
            for p in passives['visibleParts']]
    ic=[dict(ref=ref,body=axis(a,b,width),pinCount=pins) for ref,a,b,width,pins in IC_STUDIES]
    fragment=dict(ref='C506',polygon=[project(q) for q in [(737,523),(748,516),(762,515),(774,516),(762,519),(751,522),(739,526)]])
    return dict(source='https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg',
                sourceCredit='Evan-Amos; photo released into public domain', sourceSha256=SOURCE,
                scope='Approximate projected geometry on observed component side only; proxy heights, no guessed hidden route or net identification.',
                ics=ic, passives=bodies, obscuredFragment=fragment,
                edgeFingers=gold, mountingBores=[[*project((x,y)),round(rad/1120,7)] for x,y,rad in passives['mountingBoresStudyPx']], traces=[dict(path=[project(q) for q in p],
                                              medianLocalContrast=cx)
                                          for p,cx in zip(CROPS,contrast)]), board

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('photo',type=Path)
    parser.add_argument('passives_evidence',type=Path)
    parser.add_argument('faces_evidence',type=Path)
    parser.add_argument('--overlay',type=Path)
    args=parser.parse_args()
    data,board=create(args.photo,args.passives_evidence,args.faces_evidence)
    if args.overlay:
        d=ImageDraw.Draw(board)
        for drag in CROPS:
            d.line(drag, fill='magenta',width=2)
        for _,a,b,_,_ in IC_STUDIES:
            d.line([a,b],fill='cyan',width=2)
        board.crop((181,321,1142,803)).save(args.overlay)
    print(json.dumps(data,ensure_ascii=False,indent=2))
