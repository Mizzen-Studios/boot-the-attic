"""Encode hand-marked visible passive bodies in the current 960x578 PD donor.

Usage: python pack_zx_issue4b_photo_passives.py spectrum.webp > diagram.mjs
Synthetic IDs are observations, not reference designators or net names.
"""
import hashlib
import json
from pathlib import Path
import sys

from PIL import Image

PHOTO_BLOB = "93b991a08965d22842f28617ef19e2cc3aaee3a4"
PHOTO_URL = "https://commons.wikimedia.org/wiki/File:Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg"

# x/y/width/depth describe each body, excluding leads. Superseded labels
# aren't inferred from an unlicensed recreation. Rotation is encoded by
# the measured long/short envelope axes, not an electrical polarity claim.
ROWS = [
    ("axial", 129, 19, 6,[196,204,214,224,251,262,271,280,290,299,310,319,329,339,349]),
    ("axial", 227, 22, 6,[166,176,185,196,205,215,222,233,252,262,272,280,291,301,346,355,366]),
    ("axial", 286, 19, 6,[262,271,282,291,300,357]),
    ("ceramic", 286, 13, 7,[309,317,325,334,344]),
    ("axial", 417, 21, 6,[300,310,319,329,339,349,359,368,377,387]),
    ("axial", 478, 17, 6,[305,314,324,334,343,353]),
    ("axial", 452, 24, 7,[412,422,432,441]),
    ("axial-cap", None, 21, 7,[(108,165),(108,395),(187,395),(264,395),(343,395),
     (480,389),(540,389),(600,390),(660,391),(147,497),(225,498),(303,499),
     (382,500),(507,500),(568,502),(626,502)]),
    ("axial", None, 18, 6,[(163,166),(288,220),(725,240),(725,250),(725,260),(725,271),
     (786,252),(787,273),(790,326),(846,243),(847,253),(847,273),(847,282),(847,290),
     (728,414),(728,423),(789,417)]),
    ("diode", 726, 15, 5,[279,289,299,309,319,328,338,347]),
    ("diode", None, 14, 5,[(787,281),(789,289),(728,433)]),
    ("ceramic", None, 14, 8,[(104,177),(848,262)]),
    ("electrolytic", None, None, None,[(89,260,21,46),(90,348,21,48),(405,235,17,44),
     (447,454,56,23),(445,479,57,23),(677,444,16,45),(688,336,18,46),
     (802,199,47,18),(802,221,47,18),(806,307,47,20),(806,340,48,19)]),
]


MEMORY = {
    "lowram": [(104,446),(143,447),(182,447),(221,447),(259,448),(298,448),(336,449),(375,449)],
    "highram": [(510,448),(549,448),(588,448),(629,449),(529,339),(568,340),(607,341),(647,341)],
}


def extract(path):
    data=path.read_bytes()
    if hashlib.sha1(f"blob {len(data)}\0".encode()+data).hexdigest()!=PHOTO_BLOB:
        raise ValueError("Wrong original preview photo")
    img=Image.open(path).convert('RGB')
    if img.size!=(960,578): raise ValueError("Unexpected donor frame")
    out=[]
    for family,column,width,depth,points in ROWS:
        for point in points:
            x,y,w,d=(column,point,width,depth) if column else (*point,width,depth) if len(point)==2 else point
            if not (70<x<880 and 155<=y<=503 and w>0 and d>0): raise ValueError("Bad observed body")
            # The center-plus-neighborhood median serves as a rejection guard
            # for mistaken black voids / optical contamination, not OCR.
            p=list(img.crop((x-3,y-2,x+4,y+3)).get_flattened_data())
            saturation=max(max(c)-min(c) for c in p)
            if family=="electrolytic" and sum(b>r+45 and g>r+30 for r,g,b in p)<12:
                raise ValueError(f"No blue electrolytic at ({x},{y})")
            if family!="electrolytic" and saturation<12:
                raise ValueError(f"No chromatic body evidence at ({x},{y})")
            out.append([f"opt-{len(out)+1:03}",family,x,y,w,d])
    if len({(x,y) for _,_,x,y,_,_ in out})!=len(out):
        raise ValueError("Duplicate body centres")
    for x,y in [q for centres in MEMORY.values() for q in centres]:
        p=img.crop((x-3,y-3,x+4,y+4)).get_flattened_data()
        if sum(max(r,g,b)<135 for r,g,b in p)<25:
            raise ValueError(f"Missing memory body at {(x,y)}")
    return dict(photoBlob=PHOTO_BLOB,source=PHOTO_URL,license="Public Domain Mark, Wikimedia Commons",
                author="Fernando Sáenz / AUIC Oficial",framePx=[960,578], population=out,
                memoryBodies={bank:[
                    [f"IC{(13 if bank=='lowram' else 18)-i}" if i<4 or bank=='lowram' else f"IC{26-i}",
                     x,y,22,74] for i,(x,y) in enumerate(centres)
                ] for bank,centres in MEMORY.items()})


if __name__=="__main__":
    print("// Original optical landmarks; no replica CAD input.")
    print("export const spectrumObservedPassives = "+json.dumps(extract(Path(sys.argv[1])),separators=(',',':'))+";")
