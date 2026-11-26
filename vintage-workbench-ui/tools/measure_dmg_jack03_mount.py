"""Optical install comparison for Game Boy DMG JACK 03.

Usage: python measure_dmg_jack03_mount.py case-open-9923.jpg logic-in-stock-case.jpg fitted.json
Requires NumPy. Photos are external inputs, not redistributed. The output
supports an in-plane projection estimate only; it is not a verified 3D mount.
"""
import hashlib
import json
from pathlib import Path
import sys

import numpy as np

CASE = "https://commons.wikimedia.org/wiki/File:Nintendo_Game_Boy_DMG-01_-_case_opened-9923.jpg"
CASE_SHA = "b643870322d779b3593366796b1f922df7d49ba786dfe3ee5aeec673668f5a2a"
STOCK = "https://b13rg.icecdn.tech/images/GBDMG/originals/Logic_Board_In_Case.jpg"
STOCK_SHA = "2fa2b7bdfdcabdc8e391265a56a87d7cad78b44bd1a352f7add27ed67fe2b449"
MANUAL = "https://markfixesstuff.com/wp-content/uploads/2026/11/Nintendo-Game-Boy-Technical-Manual-World-Class-Service.pdf"
NINTENDO_SIZE = "https://www.nintendo.com/en-za/Hardware/Nintendo-History/Game-Boy/Game-Boy-627031.html"
FITTED_PHOTO = "239ba3f28f709c9a7b17b2f9720bf4b14f0e26b8c0607c11d623cf92549d4157"
COPPER = "2064da2a734cb52ede6f0c6de3dc5296f1abc5fd28558db51da139b0c8e91e3f"

# Isotropic thumbnail grids (resizer may round final y by 0.32 px).
# Crop: image origin and end corners in original photograph pixels.
MOUNT_CROP = (2520, 3250, 4100, 3810)
MOUNT_PX = (1200, 425)
CASE_CROP = (2510, 150, 4750, 3820)
CASE_PX = (977, 1600)
STOCK_PX = (950, 648)
NOMINAL_MM = (90, 148)
# Inherited provisional bare-board scale, not an OEM board dimension.
BARE_ORIGIN_PX = (14, 18)
BARE_PX_PER_MM = 25.20
# Approximate unbroken silhouette bounds in the near-normal CASE working view.
CASE_EDGES = ((31, 17), (966, 1567))

# (component-oriented stripped-photo px on its 1000 px grid, MOUNT px).
# The installed view exposes the solder face; x reflection is required.
FIT = {
    "outerChamfer": ((17,62),(1054,69)),
    "topChamfer": ((66,18),(1030,42)),
    "topCapEnd": ((974,18),(332,50)),
    "terminalStepOuter": ((980,216),(329,203)),
    "terminalStepInner": ((930,219),(365,204)),
    "bottomCapEnd": ((927,389),(368,339)),
    "bottomJackEnd": ((18,388),(1062,328)),
}
HOLDOUTS = {
    "J1.1": ((454,55),(728,83)),
    "J1.2": ((514,57),(680,80)),
    "J1.3": ((578,55),(628,80)),
    "J1.4": ((640,55),(584,79)),
    "upperFreeRoundHole": ((269,178),(869,167)),
    "lowerFreeRoundHole": ((268,316),(871,274)),
    "caseScrewLeftThroughBoardOpening": ((481,266),(706,231)),
    "caseScrewRightThroughBoardNotch": ((91,251.5),(1010,231)),
}
# Used for screw and socket cross-check, not used for mesh formation.
MOUNT = {"leftScrew": (706,231), "rightScrew": (1010,231), "socketNoseProjected": (853,369)}
STOCK_QUAD = ((76,63),(886,69),(922,582),(11,563))
CASE_QUAD = ((90,0),(90,148),(0,148),(0,0)) # lower shell, viewed from inside
STOCK_POINTS = {"leftScrew": (873,363), "rightScrew": (865,264),
                "socketNoseProjected": (915,315)}


def projectivity(a,b):
    rows, target = [], []
    for (x,y),(u,v) in zip(a,b,strict=True):
        rows.extend([[x,y,1,0,0,0,-x*u,-y*u],[0,0,0,x,y,1,-x*v,-y*v]])
        target.extend([u,v])
    return np.append(np.linalg.solve(rows,target),1).reshape(3,3)


def construct(mount_bytes, stock_bytes, fitted):
    if hashlib.sha256(mount_bytes).hexdigest() != CASE_SHA:
        raise ValueError("Expected pinned mounted/cutaway Game Boy donor")
    if hashlib.sha256(stock_bytes).hexdigest() != STOCK_SHA:
        raise ValueError("Expected pinned stock case comparison")
    if (fitted.get("schema") != "dmg-jack-03-fitted-optical-study-v2"
        or fitted.get("photoSha256") != FITTED_PHOTO or fitted.get("tracedBoardSha256") != COPPER):
        raise ValueError("Expected the Unit #1 fitted JACK 03 study")

    a,b = zip(*FIT.values())
    fit,_,rank,_ = np.linalg.lstsq([(*p,1) for p in a],b,rcond=None)
    if rank != 3 or np.linalg.det(fit[:2,:]) >= 0:
        raise ValueError("JACK 03 solder-side fit must reflect the component photo")
    test = {}
    for name,(p,q) in HOLDOUTS.items():
        mapped = np.array((*p,1)) @ fit
        test[name] = round(float(np.linalg.norm(mapped-q)),3)
    if max(test.values()) > 12:
        raise ValueError(f"Installed solder-face registration failed: {test}")
    stock_map = projectivity(STOCK_QUAD, CASE_QUAD)

    def case_px(p):
        origin = np.array(MOUNT_CROP[:2])
        full = np.array(MOUNT_CROP[2:])-origin
        native = np.array(p) * full / MOUNT_PX + origin
        case_origin = np.array(CASE_CROP[:2])
        return (native-case_origin)*CASE_PX/(CASE_CROP[2:]-case_origin)

    def case_mm(p):
        lo,hi = np.array(CASE_EDGES)
        return (case_px(p)-lo)/(hi-lo)*NOMINAL_MM

    def stock_mm(p):
        r = stock_map @ [*p,1]
        return r[:2]/r[2]
    distances = []
    landmarks = {}
    med = {}
    for key in MOUNT:
        measured = case_mm(MOUNT[key])
        stock = stock_mm(STOCK_POINTS[key])
        distances.append(float(np.linalg.norm(measured-stock)))
        med[key] = (measured+stock)/2
        landmarks[key] = dict(
            cutawayProjectionMm=measured.round(3).tolist(),
            stockProjectionMm=stock.round(3).tolist(),
            disagreementMm=round(distances[-1],3),
        )
    if max(distances) > 3:
        raise ValueError(f"Case-projected landmarks do not reproduce within 3 mm: {distances}")

    nominal = np.linalg.norm(
        np.subtract(*fitted["jack"]["mountingBoreCentersNm"])) * 1e-6
    pair = med["rightScrew"] - med["leftScrew"]
    separations = [float(np.linalg.norm(r-l)) for r,l in (
        (case_mm(MOUNT["rightScrew"]),case_mm(MOUNT["leftScrew"])),
        (stock_mm(STOCK_POINTS["rightScrew"]),stock_mm(STOCK_POINTS["leftScrew"])),
    )]
    if max(abs(x-nominal) for x in separations) > 1.0:
        raise ValueError("Fitted assembly mounting spacing disagrees with independent comparison")
    # A 2D map useful for comparison with a room scene. It is intentionally
    # not a model matrix: independent rigid seating depths were not measured.
    cad_origin = np.array(fitted["cadOriginNm"]) * 1e-6
    def from_study_local_mm(point):
        a = (cad_origin + point) * BARE_PX_PER_MM + BARE_ORIGIN_PX
        return case_mm(np.array((*a,1)) @ fit)
    glb_spot = from_study_local_mm([0,0])
    local_dx = from_study_local_mm([1,0])-glb_spot
    local_dz = from_study_local_mm([0,1])-glb_spot
    return dict(
        schemaVersion=1,
        title="DMG JACK 03 planar optical assembly seat; not a full 3D fit",
        sources=[
            dict(url=CASE, sha256=CASE_SHA, license="CC BY-SA 4.0",
                 photographer="Raimond Spekking", model="Opened original shell with cutaway; not Unit #1."),
            dict(url=STOCK,sha256=STOCK_SHA, model="Uncut shell comparison, CPU-03, matching visible JACK 03 routing; screws absent; not Unit #1."),
            dict(url=MANUAL,printedPages=["2-12","2-15","2-22"],
                 use="Route around battery rib and between post/wall; CPU solder-side entry; screwed audio assembly."),
            dict(url=NINTENDO_SIZE,nominalExteriorMm=[90,148,32]),
        ],
        coordinateSystem="Projected onto nominal rear case top-down extent, viewed from inside: x right, y toward bottom in millimetres. Never convert directly into clearance or Z.",
        mountCropPx=MOUNT_CROP,mountWorkingPx=MOUNT_PX,
        caseCropPx=CASE_CROP,caseWorkingPx=CASE_PX,
        caseEdgesPx=CASE_EDGES,
        stockWorkingPx=STOCK_PX,stockQuadPx=STOCK_QUAD,
        fitAnchors=FIT,heldOutAnchors=HOLDOUTS,solderSideFit=fit.round(9).tolist(),
        solderSideHeldOutPx=test,
        solderSideRmsPx=round(float(np.sqrt(np.mean(np.square(list(test.values()))))),3),
        matchedLandmarks=landmarks,
        opticalGlbProjection=dict(
            input="GLB local x and z in mm, positive y faces the component side (away from case-view camera); y is not mapped.",
            caseOriginMm=glb_spot.round(6).tolist(),
            localXBasis=local_dx.round(9).tolist(),
            localZBasis=local_dz.round(9).tolist(),
            scope="Use projected map for study only; no rigid depth/collision/clearance assertions.",
        ),
        mountAndStockScrewSeparationsMm=[round(x,3) for x in separations],
        fittedBodyScrewSeparationMm=round(float(nominal),3),
        roughScrewMidpointMm=((med["leftScrew"]+med["rightScrew"])/2).round(3).tolist(),
        screwLineTiltDeg=round(float(np.degrees(np.arctan2(pair[1],pair[0]))),3),
        acceptance={
            "rearOpticalRegistration": "pass: eight independently picked holdouts at most 12 working pixels",
            "casePlanarComparison": "pass: all three landmarks agree within 3 mm projected; bore separation agrees with fitted study within 1 mm",
            "fullyVerifiedThreeDimensionalSeat": "not verified: no same-unit side view or physical datums for boss seat Z, jack-axis depth, cap clearance or part tolerance",
        })


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    case, stock, fitted = map(Path,sys.argv[1:])
    print(json.dumps(construct(case.read_bytes(),stock.read_bytes(),json.loads(fitted.read_text())),
                     indent=2))
