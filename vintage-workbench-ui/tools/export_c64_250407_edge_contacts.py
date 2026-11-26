"""Extract visible portions of WG A 47284 CN2/CN3 contacts from the donor photo.

python export_c64_250407_edge_contacts.py wg.jpg 250407_.kicad_pcb evidence.json room-c64-edge-contacts-data.mjs
Requires NumPy and Pillow; the originals are digest-pinned, never embedded.
"""
import argparse
import io
import json
from pathlib import Path

import numpy as np
from PIL import Image

from export_c64_250407_power_study import CAD, FIT, HOLDOUT, WG, checked, homography, transform

# Visible silver/gold bodies, read independently from the source colour image.
# Pin numbers ascend from right to left on the component face, matching the
# donor boundary labels 12→1 (CN2) and 6→1 (CN3).
ROWS = {
    "CN2": {
        "seedsX": (402,445,488,531,574,617,660,703,746,789,832,875),
        "opticalCenterX": (402,445,488,531,573,617,660,703,746,789,832,875),
        "bodyCenterY": 142,
        "fitLinesY": (114,126,138,150,162,174,184),
        "holdoutLinesY": (120,155,178),
        "cadFirstMm": (40.259,56.9595),
        "finishAppearance": "gold-toned",
    },
    "CN3": {
        "seedsX": (1328,1370,1413,1456,1499,1541),
        "opticalCenterX": (1328,1370,1413,1456,1498,1541),
        "bodyCenterY": 147,
        "fitLinesY": (124,132,140,148,163,178,189),
        "holdoutLinesY": (128,154,182),
        "cadFirstMm": (125.73,57.023),
        "finishAppearance": "silver-toned",
    },
}


def generate(photo, cad):
    sources = {"exactDonor": checked(photo, WG), "replicaComparisonOnly": checked(cad, CAD)}
    w,h = WG[2]
    rgb=np.asarray(Image.open(io.BytesIO(photo)).convert("RGB"))
    # Process only the pictured region around the selected edge connectors.
    gray=np.asarray(rgb[:210,:1575],dtype=np.float64) @ [.2126,.7152,.0722]
    hmat=homography(FIT)
    h_inv=np.linalg.inv(hmat)
    mounting_checks=np.linalg.norm(
        transform(hmat,[x for x,p in HOLDOUT])-[p for x,p in HOLDOUT],axis=1).round(2)
    if mounting_checks[:2].max()>12 or mounting_checks[2]>24:
        raise ValueError("Independent mounting-hole checks failed")
    results = {}
    for row,s in ROWS.items():
        ys=s["fitLinesY"]
        hold=s["holdoutLinesY"]

        def detect(x,y):
            line=np.median(gray[y-2:y+3],axis=0)
            def grad(p):
                return line[p+2]-line[p-2]
            a=max(range(x-17,x-6),key=grad)
            b=min(range(x+7,x+18),key=grad)
            if min(grad(a),-grad(b)) < 48 or not 19<=b-a<=32:
                raise ValueError(f"Contact edge ambiguous: {row}, seed {x}, row {y}")
            return a,b

        fingers=[]
        for i, (x,center_x) in enumerate(zip(s["seedsX"],s["opticalCenterX"])):
            observed=np.array([detect(x,y) for y in ys])
            A=np.column_stack([ys,np.ones(len(ys))])
            slope=np.linalg.lstsq(A,observed,rcond=None)[0]
            def fitted(y):
                return np.array([y,1])@slope
            checks=[{"scanY":y,"observedXPx":detect(x,y),
                     "edgeResidualPx":abs(np.array(detect(x,y))-fitted(y)).round(2).tolist()}
                    for y in hold]
            if max(q for check in checks for q in check["edgeResidualPx"])>5.5:
                raise ValueError(f"Contact edge holdout failed: {row} at seed {x} {checks}")
            top=fitted(ys[0])
            bottom=fitted(ys[-1])
            poly=np.array([(top[0],ys[0]),(top[1],ys[0]),
                            (bottom[1],ys[-1]),(bottom[0],ys[-1])])
            if fingers and min(poly[:,0]) - max(p[0] for p in fingers[-1]["polygonPx"])<12:
                raise ValueError(f"Geometric contact separation failed in {row}")
            # CAD contacts are compared after the photo-only contour fit.
            cx,cy=s["cadFirstMm"]
            candidate=[cx+3.96*i,cy]
            body=[center_x,s["bodyCenterY"]]
            cad_residual=float(np.linalg.norm(transform(hmat,[candidate])[0]-body))
            if cad_residual>10:
                raise ValueError(f"Wrong variant or order: {row}, {x}")
            found_mm=transform(h_inv,poly)
            fingers.append(dict(number=len(s["seedsX"])-i,
                                photoBodyCenterPx=body,candidateCenterMm=candidate,
                                centerResidualPx=round(cad_residual,2),
                                polygonPx=poly.round(3).tolist(),
                                polygonNormalized=(poly/[w,h]).round(8).tolist(),
                                polygonMm=found_mm.round(3).tolist(),
                                widthMm=round(float(np.linalg.norm(found_mm[1]-found_mm[0])),3),
                                scanLines=[{"y":y,"observedXPx":[int(a),int(b)]} for y,(a,b) in zip(ys,observed)],
                                heldOutLines=checks))
        optical=transform(h_inv,[f["photoBodyCenterPx"] for f in fingers])
        pitch=np.linalg.norm(np.diff(optical,axis=0),axis=1)
        if not all(3.73<p<4.15 for p in pitch):
            raise ValueError(f"Optical pitch out of expected vicinity in {row}")
        results[row]=dict(finishAppearance=s["finishAppearance"],
                          observedPitchMm=pitch.round(3).tolist(),contacts=fingers)
    return dict(schemaVersion=1,specimen="WG A 47284 250407/251137 Rev. B",
                scope="Verified component-face interiors of exposed CN2/CN3 metal contacts. Portions toward the case lip/mask boundary are deliberately omitted; underside, plating composition, exact plate outline, unmapped copper and Z are not established.",
                sources=sources,independentMountHoleResidualPx=mounting_checks.tolist(),rows=results)


def make_module(data):
    rows = [[name,row["finishAppearance"],[[x["number"],x["polygonNormalized"]]
                                          for x in row["contacts"]]]
            for name,row in data["rows"].items()]
    return ("// Generated from the pinned WG A 47284 photo. Do not replace with replica CAD.\n"
            "// Interior regions only; no hidden routes, contact thickness or reverse geometry.\n"
            "export const c64ObservedTopContacts = "+json.dumps(rows,separators=(",",":"))+";\n")


if __name__ == "__main__":
    p=argparse.ArgumentParser(description=__doc__)
    for n in ["wg","cad","evidence","module"]:
        p.add_argument(n,type=Path)
    a=p.parse_args()
    result=generate(a.wg.read_bytes(),a.cad.read_bytes())
    a.evidence.write_text(json.dumps(result,indent=2,ensure_ascii=False)+"\n")
    a.module.write_text(make_module(result))
