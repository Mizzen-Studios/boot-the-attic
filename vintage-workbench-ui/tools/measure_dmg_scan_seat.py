"""Measure JACK 03 seat features on Wesk's external reference scan files.

python measure_dmg_scan_seat.py BackScan.obj FrontScan.obj fitted-study.json
Requires NumPy. Records measured scan-space datums, not new model geometry.
The raw scan frames have not been registered to each other or to Unit #1.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

ARCHIVE_URL = "https://bitbuilt.net/wesk/3D%20Scans/DMG.7z"
ARCHIVE_SHA = "0909ab1af88744f1e5007dd7964a9fdd3277932784590f4c306d17261fe99c1d"
SOURCE = "https://bitbuilt.net/forums/threads/dmg-gameboy-scan.4479/"
FRONT_SHA = "cbdab896a15d17d7c3756fdd67b198c219f799d5cda31e15284bf295c6fe76da"
BACK_SHA = "ef2c790c28633165d0a726418a697f11dde2154d08efbdaa236e33ba1442ee95"
FITTED_PHOTO_SHA = "239ba3f28f709c9a7b17b2f9720bf4b14f0e26b8c0607c11d623cf92549d4157"


def scan(path, expected_sha, expected_vertices):
    with path.open("rb") as f:
        if hashlib.file_digest(f, "sha256").hexdigest() != expected_sha:
            raise ValueError(f"Wrong pinned scan for {path.name}")
    with path.open("rb") as f:
        rows = np.fromiter((float(t) for l in f if l.startswith(b"v ") for t in l.split()[1:]),
                           dtype=np.float32, count=3*expected_vertices).reshape(-1,3)
    span = np.ptp(rows,axis=0)
    # Check published console envelope, but do not silently rescale anything.
    if not np.allclose(span[[0,2]], (90,148), atol=.4,rtol=0):
        raise ValueError("Unexpected scan-unit convention")
    return rows


def circle(points):
    shift = points.mean(axis=0)
    q = points-shift
    x,y,offset = np.linalg.lstsq(np.column_stack([2*q,np.ones(len(q))]),np.sum(q*q,axis=1),rcond=None)[0]
    return shift+[x,y],float(np.sqrt(offset+x*x+y*y))


def fit_check(points):
    center,r = circle(points[::2])
    return center,r,float(np.abs(np.linalg.norm(points[1::2]-center,axis=1)-r).max())


def rounded(v):
    return np.round(np.array(v,dtype=float),4).tolist()


def audio_boss(mesh, anchor):
    seat = mesh[(np.max(np.abs(mesh[:,[0,2]]-anchor),axis=1)<2.7)
                &(mesh[:,1]>=-6.71)&(mesh[:,1]<-6.51)]
    summaries = []
    for cut in (-6.60,-6.55,-6.51):
        face = seat[seat[:,1]<cut][:,[0,2]]
        offsets = face-anchor
        angle = np.arctan2(offsets[:,1],offsets[:,0])
        lengths = np.linalg.norm(offsets,axis=1)
        points = []
        for lo in np.linspace(-np.pi,np.pi,25)[:-1]:
            where = np.flatnonzero((angle>=lo)&(angle<lo+np.pi/12))
            if not len(where):
                raise ValueError("Missing boss arc sector")
            points.append(face[where[np.argmax(lengths[where])]])
        center,r,max_err = fit_check(np.array(points,float))
        if max_err > .1:
            raise ValueError("Holdout does not match a mounting-ring edge")
        summaries.append(dict(cutY=cut,centerXZ=rounded(center),outerRadius=r,maxHoldout=max_err))
    standard = summaries[1]
    # Low scan face contains the annulus, not a certified machined seat plane.
    y_range = np.quantile(seat[:,1],[.01,.5,.99])
    return dict(centerXZ=standard["centerXZ"],sampledFaceYQuantiles=rounded(y_range),
                outerRadiusScanUnits=round(standard["outerRadius"],4),
                maxHeldOutRadialError=round(max(s["maxHoldout"] for s in summaries),4),
                radialFitsByFaceCut=summaries)


def front_notch(mesh):
    trials = []
    for end in (73.,73.5,74.):
        band = mesh[mesh[:,2]>=end]
        profile = []
        for x in np.linspace(-4.4,1.2,29):
            y = band[np.abs(band[:,0]-x)<.1,1]
            if len(y)<10:
                raise ValueError("Insufficient sampled end-wall edge")
            profile.append((x,np.quantile(y,.02)))
        center,r,heldout = fit_check(np.array(profile))
        if heldout > .16:
            raise ValueError("End-wall notch does not have a stable sampled arc")
        trials.append(dict(endZLowerLimit=end,arcCenterXY=rounded(center),radius=r,maxHoldout=heldout,
                           profile=[[round(x,3),round(float(y),4)] for x,y in profile]))
    band = mesh[mesh[:,2]>=73.5]
    lips = [float(np.quantile(band[(band[:,0]>a)&(band[:,0]<b),1],.02))
            for a,b in [(-15.,-8.),(4.,9.)]]
    baseline = trials[1]
    return dict(arcCenterXY=baseline["arcCenterXY"],arcRadiusScanUnits=round(baseline["radius"],4),
                maxHeldOutRadialError=round(max(t["maxHoldout"] for t in trials),4),
                visibleFlankingLipYSamples=rounded(lips),
                centerTowardFrontOfLip=round(baseline["arcCenterXY"][1]-np.mean(lips),4),
                nominalDirection="End wall cutout exists on front housing; measured arc is shell clearance, not actual jack bore.",
                fitsByEndWallSlice=trials)


def construct(back,front,fitted):
    if fitted.get("schema")!="dmg-jack-03-fitted-optical-study-v2" or fitted.get("photoSha256")!=FITTED_PHOTO_SHA:
        raise ValueError("Expected the original fitted JACK 03 optical study")
    cross = [audio_boss(back,np.array(c)) for c in [[-10.7,-63.62],[5.36,-63.62]]]
    span = float(np.linalg.norm(np.subtract(cross[1]["centerXZ"],cross[0]["centerXZ"])))
    optical_span = float(np.linalg.norm(np.subtract(*fitted["jack"]["mountingBoreCentersNm"]))*1e-6)
    deviation = abs(span-optical_span)
    if not (15.5<span<17 and .5<deviation<1.1):
        raise ValueError("Unexpected mounting-ring gap or comparison; recheck source identities")

    extent = lambda mesh: rounded(np.ptp(mesh,axis=0))
    return dict(schemaVersion=1,source=SOURCE,author="Wesk",archiveUrl=ARCHIVE_URL,
                archiveSha256=ARCHIVE_SHA,
                sourceUsage="Reference only per source author; no scan mesh used in render or redistributed. Occluded-region artifacts possible.",
                scanUnits="Consistent with nominal millimetres in both plan axes. Raw scan coordinates, not an OEM dimensional drawing.",
                back=dict(sha256=BACK_SHA,vertices=len(back),envelopeXYZ=extent(back),
                          viewFrame="Bottom edge near Z=-72; inward seating faces toward negative Y; x is right looking at opened rear shell.",
                          ringCandidates=cross,centerSpacingScanUnits=round(span,4)),
                front=dict(sha256=FRONT_SHA,vertices=len(front),envelopeXYZ=extent(front),
                           foot="Bottom edge near Z=+75; front/rear coordinate frames not yet registered.",
                           headphoneNotch=front_notch(front)),
                registeredUnit1Fit=False,
                separatelyEstimatedUnit1JackBodyBoreSpacingMm=round(optical_span,4),
                discrepancyAgainstUnit1OpticalStudyMm=round(deviation,4),
                admission="Do not infer a mounted transform: the scan has no donor mould identity or calibrated front-to-back datum in these measurements, and the paired boss spacing does not match the optical study. Known true contour landmarks can correct the wall once scan registration/rights are resolved; no component depth, pin clearance or model quality inferred.")


if __name__=="__main__":
    if len(sys.argv)!=4:
        raise SystemExit(__doc__)
    back,front,fitted=map(Path,sys.argv[1:])
    report=construct(scan(back,BACK_SHA,1249992),scan(front,FRONT_SHA,1249987),json.loads(fitted.read_text()))
    print(json.dumps(report,indent=2))
