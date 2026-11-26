"""Extract nine visible central trace runs from the official PD donor photo.

Usage: python pack_zx_issue4b_photo_trunk.py donor-full-pd.jpg spectrum.webp
Routes are clipped before bends, solder, vias and ambiguous joins.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np
from PIL import Image

NATIVE_SHA="7353106cd19f60e50dcca532f4932a610405ca0784690b32934fa382b2fad378"
FRAME_BLOB="93b991a08965d22842f28617ef19e2cc3aaee3a4"
PHOTO="https://commons.wikimedia.org/wiki/File:Sinclair_ZX_Spectrum_Issue_4B_Motherboard.jpg"
ROWS=(269.55,271.93,274.31,276.63,279.14,281.52,284.06,286.36,288.79)
X_LIMITS=(506,543)


def pack(native, frame):
    ref,target=native.read_bytes(),frame.read_bytes()
    if hashlib.sha256(ref).hexdigest()!=NATIVE_SHA:
        raise ValueError("Not the pinned 5393×3248 donor")
    if hashlib.sha1(f"blob {len(target)}\0".encode()+target).hexdigest()!=FRAME_BLOB:
        raise ValueError("Not the pinned converted study frame")
    src=Image.open(native).convert('RGB')
    dst=Image.open(frame).convert('RGB')
    if src.size!=(5393,3248) or dst.size!=(960,578):
        raise ValueError("Unexpected donor image size")
    # High and low resolutions are the exact same exposure; ensure the
    # central geometric region agrees rather than assume equivalent crops.
    resized=src.resize(dst.size,Image.Resampling.LANCZOS)
    a,b=[np.asarray(i.crop((400,260,620,298))).astype(float) for i in (resized,dst)]
    registration=float(np.corrcoef(a.ravel(),b.ravel())[0,1])
    if registration<.90: raise ValueError(f"Photo crop disagreement: {registration:.2f}")
    gray=np.asarray(src.convert("L"),dtype=float)
    sx,sy=src.width/960,src.height/578
    xx=range(round(X_LIMITS[0]*sx),round(X_LIMITS[1]*sx),3)
    shapes=[]
    for index,expected in enumerate(ROWS,1):
        peaks=[]
        profiles=[]
        for thresholds in (.55,.64,.73):
            top=[];bottom=[]
            for x in xx:
                y=round(expected*sy)
                series=np.median(gray[:,x-2:x+3],axis=1)
                best=int(y-3+np.argmax(series[y-3:y+4]))
                base=max(np.median(series[best-7:best-4]),np.median(series[best+4:best+7]))
                rise=series[best]-base
                if rise<20:raise ValueError(f"Trace {index} lacks local contrast at x={x}")
                cut=base+thresholds*rise
                lo=best
                hi=best
                while lo>best-5 and series[lo-1]>=cut:lo-=1
                while hi<best+5 and series[hi+1]>=cut:hi+=1
                top.append([round(x/sx,5),round((lo-.5)/sy,5)])
                bottom.append([round(x/sx,5),round((hi+.5)/sy,5)])
                peaks.append(best)
            profiles.append((top,bottom))
        if max(peaks)-min(peaks)>6:raise ValueError(f"Unstable trace centre {index}")
        top,bottom=profiles[1]
        if shapes and any(y<=by+.5 for (_,y),(_,by) in zip(top,shapes[-1][2])):
            raise ValueError("Trace silhouettes touch")
        shapes.append((f"pd-trunk-{index:02}",top,bottom))
    rings=[[name,top+list(reversed(bottom))] for name,top,bottom in shapes]
    return dict(previewFramePx=[960,578], previewGitBlob=FRAME_BLOB,
                sourcePhoto=PHOTO, sourcePhotoSha256=NATIVE_SHA,
                previewComparisonPixelCorrelation=round(registration,3), segmentsPx=rings)


if __name__=="__main__":
    data=pack(*[Path(x) for x in sys.argv[1:]])
    print("// Generated original PD visible-only outline evidence.")
    print("export const spectrumPhotoTrunk = "+json.dumps(data,separators=(",",":"))+";")
