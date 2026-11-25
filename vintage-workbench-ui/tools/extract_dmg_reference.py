"""Extract the pinned DMG-CPU-06 trace drawing for offline registration.

The output is a pixel-space research reference, not a netlist, fabrication
dataset, verified assembly, or asset for the in-app teardown.
"""

import argparse
import hashlib
import re
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Literal

SVG = "{http://www.w3.org/2000/svg}"
LABEL = "{http://www.inkscape.org/namespaces/inkscape}label"
SOURCE_SHA256 = "527d2cc66b8b3bf4deea930e731985b27c2767ebc3f3d66facf33c7b7dc7040c"
SOURCE = (
    "https://github.com/Gekkio/gb-schematics/blob/"
    "032eb9c2578125b157ab88048113b2d52663b819/DMG-CPU-06/DMG-CPU-06.svg"
)
DESCRIPTION = (
    f"DMG-CPU-06 trace drawing by Gekkio, from scans by ArcadeTV; CC BY 4.0 "
    f"(https://creativecommons.org/licenses/by/4.0/). Original: {SOURCE}. "
    "Changes: extracted vector groups only; removed raster background and "
    "editor metadata. Unregistered reference, not validated copper or a netlist."
)
View = Literal["both", "component", "solder"]
VIEW_BOXES: dict[View, str] = {
    "both": "0 0 3900 1950",
    "component": "0 0 1950 1950",
    "solder": "1950 0 1950 1950",
}
# Only properties used by the reviewed source. Keep paint, order and local
# transforms; never copy arbitrary style, URLs, external references or elements.
PAINT = {
    "display", "fill", "opacity", "stroke", "stroke-dasharray",
    "stroke-linecap", "stroke-linejoin", "stroke-miterlimit",
    "stroke-opacity", "stroke-width",
}


def copy_geometry(node: ET.Element, ids: set[str]) -> ET.Element:
    if node.tag not in {SVG + "g", SVG + "path"}:
        raise ValueError(f"Unexpected geometry element: {node.tag}")
    tag = node.tag.removeprefix(SVG)
    key, label = node.get("id"), node.get(LABEL)
    if not key or not label or key in ids:
        raise ValueError("Geometry must have a unique ID and a source label")
    ids.add(key)
    dst = ET.Element(tag, {"id": key, "data-label": label})
    for part in node.get("style", "").split(";"):
        if not part:
            continue
        prop, sep, value = part.partition(":")
        if not sep or prop not in PAINT or not re.fullmatch(r"[# a-zA-Z0-9.%-]+", value):
            raise ValueError(f"Unsupported style: {part}")
        dst.set(prop, value)
    transform = node.get("transform")
    if transform is not None:
        if not re.fullmatch(r"translate\(-?[\d.]+,-?[\d.]+\)", transform):
            raise ValueError(f"Unsupported transform: {transform}")
        dst.set("transform", transform)
    if tag == "path":
        path = node.get("d")
        if len(node) or not path or not re.fullmatch(r"[MmLlHhVvCcAaZzEe0-9.\s,+-]+", path):
            raise ValueError(f"Unsupported path: {key}")
        dst.set("d", path)
    else:
        for child in node:
            dst.append(copy_geometry(child, ids))
    return dst


def extract(raw: bytes, view: View = "both") -> bytes:
    if hashlib.sha256(raw).hexdigest() != SOURCE_SHA256:
        raise ValueError("Source does not match the pinned Gekkio board drawing")
    source = ET.fromstring(raw)
    if source.tag != SVG + "svg" or source.get("viewBox") != "0 0 3900 1950":
        raise ValueError("Unexpected source artwork canvas")
    vector_groups = [node for node in source if node.tag == SVG + "g" and node.get(LABEL) != "Background"]
    if [node.get(LABEL) for node in vector_groups] != ["Supply", "Traces"]:
        raise ValueError("Expected Supply and Traces groups")
    output = ET.Element("svg", {"xmlns": SVG[1:-1], "viewBox": VIEW_BOXES[view]})
    ET.SubElement(output, "title").text = "Game Boy DMG-CPU-06 unregistered trace reference"
    description = ET.SubElement(output, "desc")
    description.text = DESCRIPTION
    if view != "both":
        # Clip after fill/stroke and inherited transforms. A single source
        # path can include disconnected contours on both faces.
        output.set("overflow", "hidden")
        output.set("data-board-face", view)
        description.text = DESCRIPTION + (
            f" Isolated {view}-side view in the original handedness; "
            "not mirrored or registered to physical dimensions."
        )
    ids: set[str] = set()
    for group in vector_groups:
        output.append(copy_geometry(group, ids))
    if sum(1 for _ in output.iter("path")) != 102:
        raise ValueError("Source artwork contour inventory changed")
    ET.indent(output)
    return ET.tostring(output, encoding="utf-8", xml_declaration=True) + b"\n"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path, help="unmodified pinned upstream SVG")
    parser.add_argument("destination", type=Path, help="new offline SVG output (must not exist)")
    parser.add_argument("--view", choices=tuple(VIEW_BOXES), default="both",
                        help="clip to one photographed face without changing geometry")
    args = parser.parse_args()
    try:
        if args.source.stat().st_size > 300_000:
            raise ValueError("Source exceeds the permitted file size")
        result = extract(args.source.read_bytes(), args.view)
        with args.destination.open("xb") as output:
            output.write(result)
    except (OSError, ET.ParseError, ValueError) as exc:
        parser.exit(1, f"Reference extraction failed: {exc}\n")


if __name__ == "__main__":
    main()
