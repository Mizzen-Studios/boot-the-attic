#!/usr/bin/env python3
"""Extract visible C014700 Rev F passive package placement from the pinned photograph.

Usage: python measure_atari800_ram_rev_f_passives.py original-ram.jpg > evidence.json
Requires Pillow, NumPy and SciPy. No metric scale, hidden pads or nets are inferred.
"""
import argparse
import hashlib
import json
from math import hypot
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import label

SOURCE = 'https://commons.wikimedia.org/wiki/File:Atari-800-Expansion-Board-16K-RAM.jpg'
SOURCE_SHA256 = '4c3ba097f7d4f970b42517323a6c63b2e035c14cef1c92522f9d65f9e7d84083'
SIZE = (4500, 3150)
# Reuses the established optical frame for the existing RAM-card IC/contact evidence.
WIDTH = 1120
ROTATION = 20.5
# Body axes, width, and two solder-fillet landmarks manually digitized on the
# populated image. Fillets are not drill centres. Heights are not represented.
# Capacitors' colored cores checked independently below; ink/shine may split cores.
PARTS = {
    'C517': ('ochre', (276,380), (317,379), 15, (258,381), (332,378)),
    'C515': ('ochre', (362,378), (406,377), 15, (344,377), (419,377)),
    'C513': ('ochre', (456,375), (497,372), 16, (445,378), (514,375)),
    'C511': ('ochre', (550,374), (596,371), 13, (539,375), (610,371)),
    'C509': ('ochre', (649,371), (690,367), 15, (638,374), (707,369)),
    'C507': ('ochre', (746,371), (792,367), 17, (729,373), (810,366)),
    'C505': ('ochre', (846,368), (891,365), 14, (832,369), (910,370)),
    'C503': ('ochre', (951,371), (997,369), 16, (934,372), (1016,369)),
    'C516': ('ochre', (253,528), (299,526), 15, (239,531), (315,529)),
    'C514': ('ochre', (344,524), (388,523), 16, (330,528), (403,527)),
    'C512': ('ochre', (443,523), (486,521), 16, (427,530), (504,530)),
    'C510': ('ochre', (540,525), (584,524), 16, (524,531), (601,530)),
    'C508': ('ochre', (638,524), (682,522), 16, (622,527), (701,530)),
    'C504': ('ochre', (847,522), (882,521), 15, None, (901,527)),
    'C502': ('ochre', (939,520), (990,521), 16, (916,524), (1006,526)),
    'C519': ('ochre', (537,646), (529,684), 13, (541,632), (533,699)),
    'C520': ('ochre', (832,645), (826,686), 15, (832,633), (827,697)),
    'R501': ('tan', (867,618), (912,616), 14, (853,621), (930,618)),
    'L501': ('green', (910,637), (970,637), 23, (899,637), (984,639)),
    'C518': ('banded', (1020,634), (1070,632), 23, (1004,640), (1085,634)),
    'C521': ('glass', (1030,659), (1057,660), 12, (1004,657), (1085,661)),
    'C522': ('glass', (1028,674), (1057,676), 13, (1004,676), (1085,679)),
    'C523': ('glass', (1031,695), (1059,695), 13, (1004,696), (1085,697)),
}
# Mechanical features visible on this specimen only. This perimeter omits the
# tiny edge nicks; it is an orientation guide, not fabrication geometry.
BOARD = ((264,355),(1113,338),(1136,441),(1124,744),(929,740),
         (926,795),(369,791),(370,738),(194,741),(230,438))
DRILLS = ((490,589,19),(974,587,20))


def source_frame(source):
    content = source.read_bytes()
    if hashlib.sha256(content).hexdigest() != SOURCE_SHA256:
        raise ValueError('Expected the pinned C014700 REV F/AJ163851 original image')
    with Image.open(source) as photo:
        if photo.size != SIZE:
            raise ValueError('Source dimensions changed')
        frame = photo.convert('RGB').resize((WIDTH, round(WIDTH * photo.height / photo.width)),
                                            Image.Resampling.BICUBIC)
        return frame.rotate(ROTATION, resample=Image.Resampling.BICUBIC, expand=True,
                            fillcolor='white')


def ochre_core(rgb, start, end, width, offset):
    x = round((start[0]+end[0])/2)
    y = round((start[1]+end[1])/2)
    dx, dy = (end[0]-start[0]), (end[1]-start[1])
    hw = max(12, round((abs(dx)+width)/2+5))
    hh = max(12, round((abs(dy)+width)/2+5))
    red, green, blue = np.moveaxis(rgb[y-hh:y+hh+1,x-hw:x+hw+1], -1, 0)
    images, _ = label((red>139+offset)&(red-green>31)&(green-blue>34+offset))
    counts = np.bincount(images.ravel())
    if len(counts)<2 or int(max(counts[1:]))<70:
        raise ValueError(f'Could not confirm ochre core at {(x,y)}')
    keep = int(np.argmax(counts[1:]))+1
    yy, xx = np.where(images == keep)
    return np.array([xx.mean()+x-hw, yy.mean()+y-hh])


def measure(frame):
    rgb = np.asarray(frame,dtype=np.int16)
    features = []
    for ref, (color,start,end,width,a,b) in PARTS.items():
        center = [(start[i]+end[i])/2 for i in (0,1)]
        dx,dy = (end[0]-start[0]), (end[1]-start[1])
        def along(point):
            return (point[0]-center[0])*dx+(point[1]-center[1])*dy
        half = (dx*dx+dy*dy)/2
        if not ((a is None or -along(a)>half) and (b is None or along(b)>half)
                and (a is None or b is None or hypot(a[0]-b[0],a[1]-b[1])<100)):
            raise ValueError(f'A lead landmark is not outside its own body: {ref}')
        item=dict(ref=ref, photographedAppearance=color, bodyAxisPx=[start,end],
                  projectedWidthPx=width, visibleSolderLandmarksPx=[a,b])
        if color=='ochre':
            trials=[ochre_core(rgb,start,end,width,offset) for offset in (-8,0,8)]
            drift=max(np.linalg.norm(p-trials[1]) for p in trials)
            if drift>2 or np.linalg.norm(trials[1]-center)>14:
                raise ValueError(f'Unstable or wrong ochre core: {ref}')
            item.update(ochreCorePx=trials[1].round(2).tolist(), maximumThresholdDriftPx=round(float(drift),3))
        features.append(item)
    return dict(schema='atari800-ram-revf-optical-passives-v1', originalPhoto=SOURCE,
                sourceCredit='Evan-Amos; public domain released by author', sourceLicense='LicenseRef-PD-author', sourceSha256=SOURCE_SHA256, sourceImagePx=SIZE,
                target='Atari 800 16 KiB RAM card C014700 REV F, specimen AJ163851',
                frame=dict(resizeWidthPx=WIDTH, counterclockwiseRotationDeg=ROTATION,
                           sizePx=frame.size, coordinates='x right, y down, top-left pixel origin'),
                visibleParts=features, outlineStudyPx=BOARD, mountingBoresStudyPx=DRILLS,
                omitted=[dict(ref='C506', reason='Serial sticker obscures body extents and one joint'),
                         dict(ref='C504 left joint', reason='Serial sticker obscures joint')],
                limits='Projected body lengths, widths and solder-fillet landmarks; not measured vertical geometry, through-hole diameters, capacitance, continuity, or reverse-side routes.')


def overlay(frame, results, target):
    draw = ImageDraw.Draw(frame)
    for item in results['visibleParts']:
        a,b=item['bodyAxisPx']
        draw.line((*a,*b),fill='magenta',width=2)
        for joint in item['visibleSolderLandmarksPx']:
            if joint is None:
                continue
            x,y=joint
            draw.ellipse((x-5,y-5,x+5,y+5),outline='cyan',width=1)
        draw.text((a[0],a[1]-21),item['ref'], fill='white',stroke_width=1,stroke_fill='black')
    frame.crop((182,320,1144,807)).save(target)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source',type=Path)
    parser.add_argument('--overlay',type=Path)
    args=parser.parse_args()
    frame=source_frame(args.source)
    results=measure(frame)
    if args.overlay is not None:
        overlay(frame,results,args.overlay)
    print(json.dumps(results,indent=2))
