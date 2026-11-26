"""Generate a pinned WG A 47284 filter/rectifier placement study.

Usage: python export_c64_250407_filter_study.py wg.jpg 250407_.kicad_pcb > optics.json
Uses the same mount-hole registration as the axial power study. No traces,
hidden lead paths, case fit, or measured package heights are inferred.
"""
import argparse
import json
from pathlib import Path

import numpy as np

from export_c64_250407_power_study import CAD, FIT, HOLDOUT, WG, checked, homography, transform

# Hand-marked boundaries/axes directly on the 4460×2332 WG donor photo.
POLYGONS = {
    "L4 dark upper left corner": [(3709,562),(3752,557),(3752,585),(3702,591)],
    "L4 dark upper right corner": [(3851,556),(3870,558),(3871,586),(3855,587)],
    "L4 dark lower left corner": [(3700,715),(3744,715),(3751,749),(3696,750)],
    "L4 dark lower right corner": [(3852,717),(3874,715),(3869,742),(3848,748)],
    "L4 white ceramic centre": [(3753,548),(3758,545),(3844,544),(3851,550),
        (3853,746),(3848,753),(3755,755),(3750,749)],
    "L4 white left shoulder": [(3690,595),(3701,587),(3753,586),(3753,719),
        (3743,715),(3695,716),(3690,708)],
    "L4 white right shoulder": [(3850,587),(3884,586),(3892,592),(3892,709),
        (3887,716),(3850,715)],
    "F1 left spring clip": [(3597,812),(3605,807),(3679,806),(3690,819),
        (3692,874),(3685,901),(3608,900),(3598,893)],
    "F1 right spring clip": [(3905,818),(3913,806),(3975,805),(3983,810),
        (3987,895),(3979,903),(3914,904),(3904,897)],
    "CR4 rectifier package": [(3858,919),(3866,912),(3931,907),(3973,909),
        (3978,916),(3980,1003),(3975,1012),(3966,1018),(3863,1021),(3858,1013)],
}
AXIALS = {
    "F1 visible glass section": ([(3700, 848), (3902, 849)], [(3801, 818), (3801, 882)]),
    "C21 red body": ([(3638, 610), (3642, 703)], [(3618, 656), (3666, 656)]),
    "C20 red body": ([(3953, 604), (3954, 696)], [(3934, 652), (3977, 652)]),
}
# PCB-emergence sites visible, not all nominal alternate replica pads.
JOINTS = {
    "C21": ([(3626,578),(3624,718)], [(341.63,97.155),(341.63,109.855)]),
    "C20": ([(3946,579),(3946,718)], [(372.11,97.155),(372.11,109.855)]),
}
CR4_RECESS_PX = (3913, 977, 15)


def generate(photo, cad):
    sources = {"original": checked(photo, WG), "replicaDatumOnly": checked(cad, CAD)}
    m = homography(FIT)
    inv = np.linalg.inv(m)
    def mm(points):
        return transform(inv, points).round(3).tolist()

    def point_close(projected, picked):
        return np.linalg.norm(np.asarray(projected)-picked, axis=1).round(2).tolist()

    released = point_close(transform(m,[a for a,b in HOLDOUT]), [b for a,b in HOLDOUT])
    if max(released[:2]) > 12 or released[2] > 24:
        raise ValueError("Unexpected registration residual")

    outlines = {}
    for name,p in POLYGONS.items():
        outline = np.array(mm(p))
        if np.min(np.ptp(outline, axis=0)) < 1.5:
            raise ValueError(f"Degenerate outline {name}")
        outlines[name] = {"boundaryPx":p, "boundaryMm":outline.tolist()}

    cylinders = {}
    for name,(ends, sides) in AXIALS.items():
        a,b = np.array(mm(ends))
        axis = b - a
        length = np.linalg.norm(axis)
        normal = np.array([-axis[1],axis[0]]) / length
        s,t = np.array(mm(sides))
        width = round(float(abs((t-s)@normal)),2)
        if not 3.5 < width < 7 or not 7 < length < 21:
            raise ValueError(f"Unexpected observed body extent {name}")
        cylinders[name] = {"axisPx":ends,"widthEndpointsPx":sides,"axisMm":mm(ends),
                           "visibleAxisMm":round(float(length),2),"projectedWidthMm":width}
    contacts = {}
    for ref,(picked,candidate) in JOINTS.items():
        residual = point_close(transform(m,candidate),picked)
        if max(residual) > 24:
            raise ValueError("Replica pad vicinity mismatch")
        contacts[ref] = [dict(pickedPx=p,opticalMm=q,neighboringReplicaPadMm=r,residualPx=d)
                         for p,q,r,d in zip(picked,mm(picked),candidate,residual)]
    x,y,r = CR4_RECESS_PX
    c,l,u = np.array(mm([(x,y),(x-r,y),(x,y-r)]))
    return dict(schemaVersion=1,specimen="WG A 47284 250407/251137 Rev. B",
                scope="Only projected component-side geometry. Unobserved fuse ends, foil, hidden terminals, values, pockets, seating and vertical dimensions are not established.",
                sources=sources, fit=FIT,
                holdoutDistancesPx=released, polygons=outlines, visibleAxials=cylinders,
                observedTerminals=contacts,
                observedCR4DarkOpening={"centerPx":[x,y],"centerMm":c.tolist(),
                    "projectedRadiusMm":round(float((np.linalg.norm(c-l)+np.linalg.norm(c-u))/2),2),
                    "scope":"Opening visibly present; depth and through-hole status not known."})


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("wg",type=Path)
    parser.add_argument("cad",type=Path)
    args = parser.parse_args()
    print(json.dumps(generate(args.wg.read_bytes(),args.cad.read_bytes()),indent=2,ensure_ascii=False))
