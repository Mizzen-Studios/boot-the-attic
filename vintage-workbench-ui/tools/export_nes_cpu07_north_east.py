"""Additional optical path windows on the pinned, original NES-CPU-07 rear.

Usage: python export_nes_cpu07_north_east.py original.jpg output-dir
Requires the first-pass exporter beside this script (NumPy, Pillow, Shapely 2).
"""
import argparse
import json
from pathlib import Path
import statistics

from shapely.geometry import LineString, box
from shapely.geometry.polygon import orient

from export_nes_cpu07_rear_window import (
    X0, Y0, IMAGE_SIZE, SOURCE_SHA, SOURCE_PAGE, STUDY_THICKNESS_NM, measure, pad_score, read_pinned,
)

WINDOWS = {
    'north': {
        'originPx': (1610, 655),
        'bounds': (120, -22, 1260, 269),
        'pitchX': [668, 721, 771, 821, 873, 923, 973, 1024, 1075, 1125, 1176, 1226],
        'paths': {
            'N1': [(165,53),(203,13),(505,13),(556,63),(1161,62),(1225,127),(1227,149)],
            'N2': [(366,52),(391,28),(493,27),(543,77),(1125,76),(1176,127),(1176,149)],
            'N3': [(721,153),(789,222),(807,227)],
            'N4': [(772,153),(789,171),(829,207),(846,216)],
        },
    },
    'east': {
        'originPx': (3900, 980),
        'bounds': (70, 236, 389, 493),
        'pitchX': [52, 103, 153, 203, 253, 304, 355],
        'paths': {
            'E1': [(103,277),(117,263),(320,263),(335,277),(355,277)],
            'E2': [(179,416),(216,416),(254,378)],
            'E3': [(226,454),(304,378)],
        },
    },
}


def window(rgb, label, data):
    ox, oy = data['originPx']
    pitch = statistics.median(b-a for a,b in zip(data['pitchX'], data['pitchX'][1:]))
    scale = pitch / 2.54  # display scale, not a calibrated dimensional survey
    if not 19.0 < scale < 21.0:
        raise ValueError('DIP pitch inconsistent with optical registration')

    def relative(path):
        return [(x+ox-X0,y+oy-Y0) for x,y in path]

    def polygon(shape):
        return [[[round(x*1e6/scale),round(y*1e6/scale)]
                 for x,y in list(orient(shape, sign=1).exterior.coords)[:-1]]]

    carrier = box(*data['bounds'])
    routes, regions = {}, []
    for name,path in data['paths'].items():
        coords = relative(path)
        samples, width, positive = measure(rgb, coords)
        highlights = [round(float(pad_score(rgb,p)),3) for p in [coords[0],coords[-1]]]
        if min(highlights) < .14:
            raise ValueError(f'{name}: weak solder highlight')
        shape = LineString(path).buffer(width/2, cap_style='round',
                                        join_style='mitre', quad_segs=6)
        if not shape.is_valid or not carrier.contains(shape) or any(
                shape.intersects(previous) for previous in regions):
            raise ValueError(f'{name}: intersecting or invalid window geometry')
        regions.append(shape)
        routes[name] = dict(rearSourcePixels=[[x+ox,y+oy] for x,y in path],
                            widthPx=width, ridgeAcceptanceFraction=positive,
                            solderEndpointHighlightFractions=highlights, segmentSamples=samples)

    min_clearance = min(a.distance(b) for i,a in enumerate(regions) for b in regions[:i])
    if min_clearance < 1:
        raise ValueError('Less than 1 px optical-study separation')
    ev = dict(originPx=[ox,oy], windowBoundsOffsetPx=data['bounds'],
              adjacentRowPitchPx=pitch, approximateScalePxPerMm=round(scale,5),
              sampledMinimumOpticalPolygonClearancePx=round(min_clearance,3), routes=routes)
    glb_input = dict(schema='pcb-optical-contours-v1', coordinateUnit='nm',
                     sourceSha256=SOURCE_SHA, thicknessNm=STUDY_THICKNESS_NM,
                     curveToleranceNm=25_000,
                     opticalScope=f'Original NES-CPU-07 {label} rear window, optical centreline study only. Not proof of net identity, pad or drill geometry, case fit or the full board.',
                     opticalCredit='Evan-Amos solder-side photograph (public domain); local optical tracing by Boot the Attic.',
                     opticalSource=SOURCE_PAGE, opticalLicense='https://creativecommons.org/publicdomain/mark/1.0/',
                     surfaces={'body':[polygon(carrier)], 'backCopper':[polygon(g) for g in regions]})
    return ev,glb_input


def make(raw):
    rgb = read_pinned(raw)
    ev = dict(schemaVersion=1, board='Nintendo NES-CPU-07', source=SOURCE_PAGE,
              sourceSha256=SOURCE_SHA, sourceDimensionsPx=IMAGE_SIZE,
              scope='Additional visible solder-side copper paths, distinct from the first-pass window. Masked copper optical ridges only, not measured electrical continuity, physical widths, drilled-pad geometry or chassis fit.',
              sourceFrame='Unscaled original solder-side photograph; x right, y down.',
              windows={})
    window_geometries = {}
    for label,data in WINDOWS.items():
        ev['windows'][label],window_geometries[label]=window(rgb, label, data)
    return ev,window_geometries


if __name__ == '__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('photo', type=Path)
    cli.add_argument('output', type=Path)
    args=cli.parse_args()
    evidence,windows=make(args.photo.read_bytes())
    args.output.mkdir(parents=True,exist_ok=True)
    for name, data in [('nes-cpu07-north-east.json', evidence),
                       *((f'nes-cpu07-{label}-contours.json', data) for label,data in windows.items())]:
        (args.output/name).write_text(json.dumps(data, indent=2)+'\n')
