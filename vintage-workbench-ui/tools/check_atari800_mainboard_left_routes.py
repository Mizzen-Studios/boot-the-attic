"""Check visually traced foil fragments against the pinned Atari 800 donor."""
from pathlib import Path
import argparse
import hashlib
import json

from PIL import Image
import numpy as np
from scipy.ndimage import map_coordinates


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('donor',type=Path)
    parser.add_argument('module',type=Path)
    args = parser.parse_args()
    if hashlib.sha256(args.donor.read_bytes()).hexdigest() != 'a68cf44e2ee1d88da2080b2a6c209d3f9b4f084d944a0a1b73106a3d3adabce4':
        parser.error('expected original Evan-Amos Atari 800 motherboard donor')
    points = json.loads(args.module.read_text().split('atariLeftFrags=',1)[1].split(';',1)[0])
    img = Image.open(args.donor).convert('RGB').resize((1000,1342),Image.Resampling.LANCZOS)
    gray = np.asarray(img,dtype=float)[:,:,1:3].mean(axis=2)
    scores = []
    for line in points:
        samples = []
        for a,b in zip(line,line[1:]):
            start,finish = np.array(a),np.array(b)
            direction = finish-start
            normal = np.array([-direction[1],direction[0]])/np.linalg.norm(direction)
            centers = start[:,None]+direction[:,None]*np.linspace(.08,.92,12)
            def value(offset):
                return map_coordinates(gray,(centers+offset*normal[:,None])[::-1],order=1)
            contrast = value(0)-.5*(value(2)+value(-2))
            samples.extend(contrast.tolist())
        scores.append(round(float(np.median(samples)),2))
    if len(scores)!=7 or min(scores)<10:
        raise SystemExit(f'expected seven bright ridge fragments but measured {scores}')
    print(scores)


if __name__ == '__main__':
    main()
