"""Sample and export eight visible rear paths on the original NES-CPU-07.

python export_nes_cpu07_rear_window.py original.jpg paths.json study-contours.json
Requires NumPy, Pillow and Shapely. Both outputs are optical evidence, not
fabrication geometry. The silhouette in the GLB input is a display window,
not the perimeter of the original board. No drill or net identification.
"""
import argparse
import hashlib
from io import BytesIO
import json
from pathlib import Path
import statistics

import numpy as np
from PIL import Image
from shapely.geometry import LineString, box
from shapely.geometry.polygon import orient

SOURCE_SHA = '64d52d1dbedfd123a56780def11821ef4157694e4d88d701924d567e2cb1ae10'
SOURCE_PAGE = 'https://commons.wikimedia.org/wiki/File:Nintendo-NES-Mk1-Motherboard-Bottom.jpg'
# Local coordinates relative to this window in the unresampled source.
X0, Y0 = 3150, 2225
IMAGE_SIZE = (5280, 3690)
# Eight individually visible pad-to-pad runs. Centreline vertices and solder
# body centres are hand-picked from this image; the clearance on both sides
# of each long segment is checked from the original RGB samples below.
PATHS = {
    'A': [(58,122),(109,72),(375,71),(399,46)],
    'B': [(122,122),(158,84),(413,83),(449,46)],
    'C': [(501,46),(527,71),(958,70),(982,44)],
    'D': [(172,122),(196,97),(423,96),(437,83),(982,82),(1022,44),(1058,44)],
    'E': [(704,46),(843,44)],
    'F': [(652,45),(677,20),(855,19),(880,44),(904,43)],
    'G': [(601,46),(643,6),(866,6),(880,19),(944,18)],
    'H': [(-5,148),(183,147),(222,109),(442,109),(455,97),(1007,96),(1034,69),(1085,69),(1109,44)],
}
# Approximate visual scale from the observed pitch of the adjacent DIP row.
# 2.54 mm pitch assumed; image is not a calibrated scan of a bare board.
PIXELS_PER_MM = statistics.median([50.5, 50.5, 50.5, 50.5, 51, 50.5, 51]) / 2.54
MC = np.arange(-8,9)
# Unverified geometry only used as a local viewing carrier (not board thickness).
STUDY_THICKNESS_NM = 1_600_000


def read_pinned(raw):
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA:
        raise ValueError('Expected the pinned Evan-Amos NES-CPU-07 solder-side photograph')
    with Image.open(BytesIO(raw)) as im:
        if im.size != IMAGE_SIZE:
            raise ValueError('Photo dimensions changed')
        return np.asarray(im.convert('RGB'))


def pad_score(rgb, point):
    x,y = np.array(point) + (X0,Y0)
    v = rgb[y-6:y+7,x-6:x+7].astype(np.int16)
    # Solder highlight rather than the saturated green surrounding laminate.
    return np.mean((v[:,:,0] > 125) & (abs(v[:,:,1]-v[:,:,0]) < 42)
                   & (abs(v[:,:,2]-v[:,:,0]) < 60))


def measure(rgb, points):
    audit, widths, contrasts = [], [], []
    for a,b in zip(points, points[1:]):
        p = np.array(a, dtype=float) + (X0,Y0)
        q = np.array(b, dtype=float) + (X0,Y0)
        d = q-p
        length = float(np.linalg.norm(d))
        normal = np.array((-d[1],d[0]))/length
        advance = 12 if a == points[0] else 5
        retreat = 12 if b == points[-1] else 5
        t = np.linspace(advance/length,1-retreat/length,int(length)-advance-retreat+1)
        xy = np.rint(p[None,None,:]+t[:,None,None]*d[None,None,:]
                     +MC[None,:,None]*normal[None,None,:]).astype(int)
        red = rgb[xy[:,:,1],xy[:,:,0],0].astype(float)
        flank = np.median(red[:,[0,1,15,16]],axis=1)
        centre = np.max(red[:,6:11],axis=1)
        delta = centre-flank
        positive = float(np.mean(delta > 27))
        med = np.median(red,axis=0)
        low = np.median(med[[0,1,15,16]])
        half = low + (max(med[6:11])-low)/2
        width = int(np.sum(med[3:14] >= half))
        if positive < .65 or not 3 <= width <= 9:
            raise ValueError(f'No separated optical ridge from {a} to {b}: {positive:.3f}, {width}px')
        widths.extend([width] * len(t))
        contrasts.extend(delta.tolist())
        audit.append(dict(lengthPx=round(length,2), sampleCount=len(t),
                          positiveFraction=round(positive,3),
                          medianContrastRed=round(float(np.median(delta)),2),
                          apparentWidthPx=width))
    if not contrasts or np.mean(np.asarray(contrasts)>27) < .94:
        raise ValueError('Optical path acceptance failed')
    return audit, float(statistics.median(widths)), round(float(np.mean(np.asarray(contrasts)>27)),3)


def make(raw):
    rgb = read_pinned(raw)
    meshes, routes, regions = [], {}, []
    for name, pts in PATHS.items():
        samples, width, positive = measure(rgb, pts)
        pads = [round(float(pad_score(rgb,p)),3) for p in (pts[0],pts[-1])]
        if min(pads) < .14:
            raise ValueError(f'{name}: weak evidence for a solder endpoint {pads}')
        region = LineString(pts).buffer(width/2, cap_style='round', join_style='mitre', quad_segs=6)
        if not region.is_valid or any(region.intersects(previous) for previous in regions):
            raise ValueError(f'{name}: intersecting or invalid copper study geometry')
        regions.append(region)
        def output_point(p):
            return [round((p[0]-8)*1e6/PIXELS_PER_MM), round((p[1]-8)*1e6/PIXELS_PER_MM)]
        routes[name] = dict(rearSourcePixels=[[x+X0,y+Y0] for x,y in pts],
                            thresholdedOpticalWidthPx=width, ridgeAcceptanceFraction=positive,
                            solderEndpointHighlightFractions=pads, segmentSamples=samples)
        meshes.append([[output_point(p) for p in list(orient(region, sign=1).exterior.coords)[:-1]]])
    carrier = box(-35,-30,1190,170)
    if not all(carrier.contains(g) for g in regions):
        raise ValueError('Route extends past display carrier')
    slab = [[output_point(p) for p in list(orient(carrier, sign=1).exterior.coords)[:-1]]]
    evidence = dict(schemaVersion=1, board='Nintendo NES-CPU-07', source=SOURCE_PAGE,
                    sourceSha256=SOURCE_SHA, sourceDimensions=IMAGE_SIZE,
                    licence='Public domain', author='Evan-Amos',
                    coordinateSystem='Unresampled source pixels, solder-side-facing, x right y down.',
                    scope='Eight visibly continuous copper-mask ridges, not electrical continuity measurements or exact width/registration. No signal names are assigned.',
                    location='Window just above the cartridge-connector housing, middle/right in the solder-side photograph.',
                    approximatePxPerMm=round(PIXELS_PER_MM,5), routes=routes)
    contour = dict(schema='pcb-optical-contours-v1', coordinateUnit='nm', sourceSha256=SOURCE_SHA,
                   thicknessNm=STUDY_THICKNESS_NM, curveToleranceNm=25_000,
                   opticalScope='NES-CPU-07 solder face: eight optically observed paths on a rectangular display carrier; not a full board, fabrication data, or proven names/continuity.',
                   opticalCredit='Original photograph by Evan-Amos (public domain). Optical vectors by Boot the Attic.',
                   opticalSource=SOURCE_PAGE, opticalLicense='https://creativecommons.org/publicdomain/mark/1.0/',
                   surfaces={'body':[slab], 'backCopper':meshes})
    return evidence,contour


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('photo', type=Path)
    cli.add_argument('evidence', type=Path)
    cli.add_argument('contours', type=Path)
    args = cli.parse_args()
    for target, output in zip((args.evidence, args.contours),make(args.photo.read_bytes())):
        target.write_text(json.dumps(output, indent=2) + '\n')
