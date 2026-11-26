#!/usr/bin/env python3
"""Reproduce an appearance-only mask of exposed front PCB markers and dark traces."""
import argparse
import hashlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import label

DIGEST="8944809a9e8d8cf291f885c590bb19c21114b5e98af485b88dbc587ad3509679"
# Only regions visibly exposing a board surface. Excludes screen, connector
# hardware and the exterior. Runtime cuts up to the actual board outline.
ROUTING = [
 [(29,327),(78,328),(81,374),(109,377),(104,433),(76,458),(38,493),(28,477)],
 [(32,410),(118,407),(141,432),(124,455),(91,479),(48,504),(33,499)],
 [(129,435),(179,445),(207,451),(203,472),(198,516),(125,567),(42,566),(35,540),(41,518),(85,508)],
 [(150,452),(204,453),(220,476),(215,518),(188,552),(200,594),(137,604),(110,561)],
 [(242,456),(322,454),(344,429),(360,397),(380,399),(379,555),(337,551),(305,558),(256,585),(208,597),(196,562),(214,510)],
 [(355,251),(381,252),(380,328),(354,324)],[(357,365),(380,365),(378,445),(350,446)],
]
def image(source, target):
    if hashlib.sha256(source.read_bytes()).hexdigest()!=DIGEST:
        raise ValueError("not the pinned G24364283 mounting photo")
    # 2x the approximate annotation view, preserve native trace spacing.
    with Image.open(source) as raw:
        p=raw.convert("RGB").resize((814,1440),Image.Resampling.LANCZOS)
    g = p.getchannel("G")
    local=np.asarray(g.filter(ImageFilter.GaussianBlur(7)),dtype=np.int16)-np.asarray(g,dtype=np.int16)
    a=np.asarray(p,dtype=np.int16)
    roi=Image.new("L",p.size)
    draw=ImageDraw.Draw(roi)
    for polygon in ROUTING:
        draw.polygon([(x*2,y*2) for x,y in polygon],fill=255)
    green=(a[:,:,1]>a[:,:,0]+17)&(a[:,:,1]>a[:,:,2]+5)
    observed=(local>6)&green&(np.asarray(roi)>0)
    labels,n=label(observed,np.ones((3,3)))
    sizes=np.bincount(labels.ravel(),minlength=n+1)
    keep=sizes>=10
    keep[0]=False
    observed=keep[labels]
    out=Image.new("RGBA",p.size,(154,129,81,0))
    out.putalpha(Image.fromarray(observed.astype("uint8")*220))
    crop=out.crop((46,190,766,1246))
    crop.quantize(colors=64).save(target,optimize=True)
if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("source",type=Path)
    p.add_argument("target",type=Path)
    args=p.parse_args()
    image(args.source,args.target)
