"""Pack original Issue 4B optical front-copper contrast. Python + Pillow, NumPy, SciPy.

Run: python tools/pack_zx_issue4b_optical_front.py donor-full-pd.jpg > src/spectrum-issue4b-optical-front-data.mjs
"""
import base64
import hashlib
import json
from pathlib import Path
import sys

from PIL import Image
from scipy import ndimage as nd
import numpy as np

source = Path(sys.argv[1])
if hashlib.sha256(source.read_bytes()).hexdigest() != "7353106cd19f60e50dcca532f4932a610405ca0784690b32934fa382b2fad378":
    raise SystemExit("Input is not the pinned Fernando Sáenz / AUIC Oficial Issue 4B photograph")
a = Image.open(source).convert("RGB").resize((1920,1156),Image.Resampling.LANCZOS)
v = np.array(a).astype(np.float32)
g = v[:,:,1]
sat = np.max(v,axis=-1)-np.min(v,axis=-1)
loc = nd.gaussian_filter(g,6)
from PIL import ImageDraw
z=Image.new('1',(1920,1156)); d=ImageDraw.Draw(z)
def poly(points,fill=1):d.polygon([(x*2,y*2) for x,y in points],fill=fill)
poly([(84,145),(250,145),(254,116),(298,116),(298,165),(660,165),(660,119),(775,119),(775,186),(861,188),(868,355),(880,501),(879,514),(78,514),(71,496),(72,367)])
# bodies / deviations from track-shaped contrast
for x1,y1,x2,y2 in [(256,137,292,155),(268,159,315,197),(319,168,387,378),(426,184,469,259),(473,184,513,259),(524,184,573,264),(610,165,661,286),(691,120,753,232),(774,187,833,234),(696,357,817,385),(759,430,859,515),(700,484,753,514),(90,409,391,487),(490,409,655,493),(172,308,239,328),(166,205,199,283),(81,236,106,279),(77,322,105,375),(392,209,414,260),(675,317,697,363),(664,424,695,473),(769,296,833,352),(411,447,479,499),(516,301,666,381),(105,351,146,383)]:
 poly([(x1,y1),(x2,y1),(x2,y2),(x1,y2)],0)
mask=np.array(z,bool)
bs=(g-loc>18)&(g>105)&(sat<58)&mask
base=np.zeros(bs.shape,bool)
for x1,y1,x2,y2 in [(0,10,20,10),(10,0,10,20),(2,2,18,18),(2,18,18,2)]:
 k=Image.new('1',(21,21));ImageDraw.Draw(k).line((x1,y1,x2,y2),width=1,fill=1)
 core=nd.binary_opening(bs,np.array(k,bool));base|=core
b=nd.binary_dilation(base,iterations=2)&bs
labels,n=nd.label(b,np.ones((3,3)))
c=np.bincount(labels.ravel()); b&=(c[labels]>=16)

# Encode alternating runs as (length << 1) | copper, varints.
flat=b.ravel()
boundaries=np.flatnonzero(flat[:-1]!=flat[1:])+1
encoded=bytearray()
start=0
for stop in [*boundaries,len(flat)]:
    word=((int(stop)-start)<<1)|int(flat[start])
    while word>=128:
        encoded.append((word&127)|128)
        word>>=7
    encoded.append(word)
    start=int(stop)
obj={"width":1920,"height":1156,"regions":int(sum(c[1:]>=16)),"pixels":int(b.sum()),
 "rle":base64.b64encode(encoded).decode("ascii")}
print("// Public Domain Mark donor; see docs/pcb-evidence/SPECTRUM-OPTICAL-FRONT.md.")
print("export const spectrumIssue4bOpticalFront = "+json.dumps(obj,separators=(",",":"))+";")
