"""Recover the six visible CN3 tail fragments under the original solder mask.

python export_c64_250407_cassette_tails.py wg.jpg 250407_.kicad_pcb evidence.json runtime.mjs
Requires NumPy and Pillow. Original source and replica are digest-pinned, not embedded.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from export_c64_250407_power_study import CAD, FIT, HOLDOUT, WG, checked, homography, transform

# Photo-picked starts independent from CAD and observed solder joints. Numbering
# decreases left-to-right, from the 6 / 1 boundary silkscreen.
CENTRES = (1327,1371,1414,1456,1499,1541)
TRAIN = (198,202,206,210,214)
HOLD = (200,204,208,212)
# Pinned KiCad F.Cu track centerlines only for comparison; never used as vertices.
CAD_PATHS = [
    ((125.73,57.023),(125.73,65.405)),
    ((129.69,57.023),(129.54,63.1825),(130.81,65.405)),
    ((133.65,57.023),(133.6675,63.5),(134.62,65.405)),
    ((137.61,57.023),(137.4775,63.5),(138.43,65.405)),
    ((141.57,57.023),(141.605,62.5475),(142.24,65.405)),
    ((145.53,57.023),(145.7325,62.865),(146.05,65.405)),
]
JOINTS_PX = ((1326,230),(1380,232),(1420,232),(1461,232),(1501,233),(1545,233))


def generate(photo,cad):
    sources = {"original":checked(photo,WG),"replicaComparisonOnly":checked(cad,CAD)}
    width,height = WG[2]
    rgb = np.asarray(Image.open(io.BytesIO(photo)).convert("RGB"))[:235,:1575]
    chroma = rgb[:,:,1].astype(float)-rgb[:,:,0].astype(float)
    h = homography(FIT)
    independent = np.linalg.norm(transform(h,[a for a,b in HOLDOUT])-[b for a,b in HOLDOUT],
                                 axis=1).round(2)
    if max(independent[:2])>12 or independent[2]>24:
        raise ValueError("Registration failed")
    parts=[]
    for i, center in enumerate(CENTRES):
        # Allow the original trace jog but never search into a neighbouring pad.
        xmin,xmax=center-13,center+18

        def edge(y,fraction):
            span=chroma[y,xmin:xmax]
            # A three-pixel spatial median smooths specular salt noise. No
            # averaging across Y, so fit and holdout samples remain separate.
            s=np.median(np.stack((span[:-2],span[1:-1],span[2:])),axis=0)
            peak=int(np.argmax(s))
            base=float(np.percentile(s,10))
            high=float(np.percentile(s,85))
            if high-base<44:
                raise ValueError(f"Low separation at pin {6-i} y={y}")
            above=s >= base+fraction*(high-base)
            # Fill only a one/two-pixel dark interruption bounded by the
            # same tail; the trace below a glare streak remains contiguous.
            for j in range(1,len(above)-1):
                if above[j-1] and not above[j]:
                    if above[j+1]:
                        above[j]=True
                    elif j+2<len(above) and above[j+2]:
                        above[j:j+2]=True
            left=right=peak
            while left>0 and above[left-1]:
                left-=1
            while right+1<len(above) and above[right+1]:
                right+=1
            bounds=(left+xmin+1,right+xmin+1)
            if not 10<=bounds[1]-bounds[0]<=24 or left==0 or right==len(above)-1:
                raise ValueError(f"Uncertain edge at pin {6-i}, y={y}: {bounds} {base} {high}")
            return bounds

        e=np.array([edge(y,.50) for y in TRAIN])
        ext=np.array([[edge(y,f) for f in (.45,.55)] for y in TRAIN])
        sensitivity=float(np.max(abs(ext-e[:,None,:])))
        if sensitivity>3:
            raise ValueError(f"Threshold-sensitive pin {6-i}")

        holds=[]
        for y in HOLD:
            measured=edge(y,.50)
            predicted=[np.interp(y,TRAIN,e[:,n]) for n in range(2)]
            d=np.abs(measured-np.array(predicted))
            holds.append(dict(y=y,observedXPx=measured,residualPx=d.round(2).tolist()))
        if max(d for check in holds for d in check["residualPx"])>4:
            raise ValueError(f"Holdout edge mismatch: pin {6-i}: {holds}")

        projected=transform(h,CAD_PATHS[i])
        optical_center=e.mean(axis=1)
        cad_center=np.interp(TRAIN,projected[:,1],projected[:,0])
        cad_residual=abs(cad_center-optical_center).round(2)
        joint_residual=round(float(np.linalg.norm(projected[-1]-JOINTS_PX[i])),2)
        if max(cad_residual)>6 or joint_residual>10:
            raise ValueError(f"Candidate comparison disagrees at pin {6-i}")
        poly=[[int(x),y] for x,y in zip(e[:,0],TRAIN)]
        poly += [[int(x),y] for x,y in reversed(list(zip(e[:,1],TRAIN)))]
        if parts and min(p[0] for p in poly)-max(p[0] for p in parts[-1]["polygonPx"])<12:
            raise ValueError("Copper fragments must be separate")
        parts.append(dict(pin=6-i,polygonPx=poly,
                          polygonNormalized=(np.array(poly)/[width,height]).round(8).tolist(),
                          fitScanLinesY=TRAIN,thresholdEdgeVariationPx=sensitivity,
                          heldOutLines=holds,candidateCentersAtFitYPx=cad_center.round(2).tolist(),
                          candidateCenterResidualPx=cad_residual.tolist(),
                          visibleJointCenterPx=JOINTS_PX[i],candidateJointResidualPx=joint_residual))
    return dict(schemaVersion=1,specimen="WG A 47284 250407/251137 Rev. B",
                scope="Only visibly contrasting masked front-face CN3 trace fragments, terminating before plating/joints. No net or connectivity certification, hidden routing, rear copper or trace depth.",
                sources=sources,independentMountHoleResidualPx=independent.tolist(),fragments=parts)


def make_module(data):
    points=[[p["pin"],p["polygonNormalized"]] for p in data["fragments"]]
    return ("// Generated from original WG A 47284 CN3 front-face photo, not CAD.\n"
            "// Terminate both ends at visible crop bounds; no inferred continuity.\n"
            "export const c64ObservedCassetteTails = "+json.dumps(points,separators=(",",":"))+";\n")


if __name__=="__main__":
    cli=argparse.ArgumentParser(description=__doc__)
    for n in ["photo","cad","evidence","runtime"]:
        cli.add_argument(n,type=Path)
    a=cli.parse_args()
    d=generate(a.photo.read_bytes(),a.cad.read_bytes())
    a.evidence.write_text(json.dumps(d,indent=2,ensure_ascii=False)+"\n")
    a.runtime.write_text(make_module(d))
