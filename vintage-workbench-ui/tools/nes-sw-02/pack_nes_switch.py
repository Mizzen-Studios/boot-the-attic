"""Emit compact signed 16-bit PCB rings from the in-tree optical reconstruction."""
import argparse
import base64
import json
import struct
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("contours", type=Path)
args = parser.parse_args()
data = json.loads(args.contours.read_text())
surfaces = data["surfaces"]
body, copper = surfaces["body"][0], surfaces["backCopper"]
assert len(body) == 16 and len(copper) == 7
trace_keys = data["backCopperTraceKeys"]
assert set(trace_keys) == {*(f"net-p6-{i}" for i in range(1, 6)), "net-shield-left", "net-shield-right"}
assert len(trace_keys) == len(copper)
rings = [*body, *(ring for island in copper for ring in island)]
xmin = min(x for x, z in body[0])
ymin = min(z for x, z in body[0])
counts = []
values = []
for ring in rings:
    pts = [(round((x-xmin) / 5000), round((z-ymin) / 5000)) for x, z in ring]
    pts = [p for i,p in enumerate(pts) if p != pts[i - 1]]
    assert len(pts) >= 3 and all(0 <= v <= 32767 for pt in pts for v in pt)
    counts.append(len(pts))
    values.extend(v for pt in pts for v in pt)
packed = base64.b64encode(struct.pack("<" + "h" * len(values), *values)).decode()
print("// SPDX-License-Identifier: GPL-3.0-only")
print("// Optical NES-SW-02 contours, derived from deiol/NES-PCB scans. See docs/NES-SW-02-ASSET.md.")
print("export const ringLengths = " + json.dumps(counts) + ";")
print("export const ringsPerIsland = " + json.dumps([len(p) for p in copper]) + ";")
print("export const traceKeys = " + json.dumps(trace_keys) + ";")
print("export const packed =")
print(" +\n".join("  " + json.dumps(packed[i:i+120]) for i in range(0,len(packed),120))+";")
