#!/usr/bin/env python3
"""Build two appearance-only copper PNGs from Gekkio's pinned CC BY artwork."""
import argparse
from hashlib import sha256
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from PIL import Image

DIGEST = "527d2cc66b8b3bf4deea930e731985b27c2767ebc3f3d66facf33c7b7dc7040c"

def build(source, target):
    raw = source.read_bytes()
    if sha256(raw).hexdigest() != DIGEST:
        raise ValueError("Not the pinned Gekkio DMG-CPU-06 traced SVG")
    root = ET.fromstring(raw)
    for item in tuple(root):
        if item.attrib.get("id") not in {"g5046", "g5051"}:
            root.remove(item)
        else:
            item.attrib.pop("style", None)
    palette = {"#0000ff":"#425937", "#ff0000":"#80733f", "#800000":"#a38a52",
               "#00ff00":"#b79d5e", "#ffff00":"#d2af63", "#ffffff":"#9a844f"}
    for item in root.iter():
        if "style" in item.attrib:
            value = item.attrib["style"]
            for old, new in palette.items():
                value = value.replace("fill:"+old, "fill:"+new)
            item.attrib["style"] = value
    with TemporaryDirectory() as tmp:
        vec = Path(tmp)/"art.svg"
        png = Path(tmp)/"art.png"
        ET.ElementTree(root).write(vec, encoding="utf-8")
        run(["inkscape", str(vec), "--export-width=1560", f"--export-filename={png}"], check=True)
        with Image.open(png) as combined:
            for name, crop in [("component",(17,20,766,751)),("solder",(798,19,1546,754))]:
                face = combined.crop(crop)
                if name == "solder":
                    face = face.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                face.quantize(colors=128).save(target/f"dmg-cpu06-{name}-copper.png", optimize=True)

if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("source",type=Path)
    ap.add_argument("output", type=Path)
    args = ap.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    build(args.source, args.output)
