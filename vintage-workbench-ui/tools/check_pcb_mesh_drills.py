"""Check exported PCB mesh drill centres against independent KiCad Excellon files.

Probe centres only, not hole diameters, slots' complete extent, copper plating,
or whether the manufacturing data covers the actual hardware specimen.
Requires NumPy. Only the exporter-generated GLB and KiCad decimal absolute
Excellon dialect with circular hits and straight routed slots are supported.
"""
import argparse
from dataclasses import dataclass
import json
from pathlib import Path
import re
import struct
from typing import Literal

import numpy as np
from numpy.typing import NDArray

Point = tuple[float, float]
Feature = Literal["hole", "slot"]
MeshArrays = tuple[NDArray[np.float64], NDArray[np.float64], NDArray[np.float64], NDArray[np.float64]]
COORD = re.compile(r"(?:(G00|G01))?X(-?\d+(?:\.\d+)?)Y(-?\d+(?:\.\d+)?)")


@dataclass(frozen=True)
class Probe:
    feature: Feature
    mm: Point


def drill_centres(text: str) -> list[Probe]:
    lines = [line.strip() for line in text.splitlines()]
    formats = [line for line in lines if line.startswith("; FORMAT=")]
    units = [line for line in lines if line in ("INCH", "METRIC")]
    if (len(formats) != 1 or not re.fullmatch(r"; FORMAT=\{[^/]+/ absolute / (inch|metric) / decimal\}", formats[0])
        or len(units) != 1 or units[0].lower() not in formats[0] or "G90" not in lines):
        raise ValueError("Expected KiCad absolute decimal drill units")
    scale = 25.4 if units[0] == "INCH" else 1.0
    out = []
    start: Point | None = None
    routing = False
    routed = False
    for line in lines:
        if line == "M15":
            if start is None or routing or routed:
                raise ValueError("Invalid slot start state")
            routing = True
        elif line == "M16":
            if not routing or not routed:
                raise ValueError("Slot does not have a single straight segment")
            routing = routed = False
            start = None
        elif match := COORD.fullmatch(line):
            g, x, y = match.groups()
            pos: Point = (float(x) * scale, -float(y) * scale)
            if any(not -1000 <= c <= 1000 for c in pos):
                raise ValueError("Invalid or out-of-range drill coordinate")
            if g == "G00" and start is None and not routing:
                start = pos
            elif g == "G01" and start is not None and routing and not routed:
                out.append(Probe("slot", ((pos[0] + start[0]) / 2, (pos[1] + start[1]) / 2)))
                routed = True
            elif g is None and start is None and not routing:
                out.append(Probe("hole", pos))
            else:
                raise ValueError("Unsupported drill motion")
        elif not (not line or line.startswith(";") or line in ("M48", "FMAT,2", "INCH", "METRIC", "%", "G90", "G05", "M30")
                  or re.fullmatch(r"T\d+(?:C\d+(?:\.\d+)?)?", line)):
            raise ValueError(f"Unsupported Excellon command: {line}")
    if start is not None or not out:
        raise ValueError("Incomplete or empty drill file")
    return out


def body_mesh(data: bytes) -> MeshArrays:
    magic, version, size, json_size, json_kind = struct.unpack_from("<4s4I", data)
    if (magic, version, size, json_kind) != (b"glTF", 2, len(data), 0x4E4F534A):
        raise ValueError("Unsupported GLB header")
    root = json.loads(data[20:20 + json_size])
    binary_size, binary_type = struct.unpack_from("<2I", data, 20 + json_size)
    offset = 28 + json_size
    if binary_type != 0x004E4942 or offset + binary_size != len(data):
        raise ValueError("Invalid GLB binary section")
    origin = np.asarray(root["extras"]["cadOriginNm"], dtype=np.float64)
    if origin.shape != (2,) or not np.isfinite(origin).all():
        raise ValueError("Invalid CAD origin")
    mesh, = (m for m in root["meshes"] if m["name"] == "body")
    primitive, = mesh["primitives"]
    if primitive["mode"] != 4:
        raise ValueError("Expected a triangle mesh")

    def get(index: int, dtype: str, width: int, component: int, label: str) -> NDArray:
        source = root["accessors"][index]
        view = root["bufferViews"][source["bufferView"]]
        count = source["count"] * width
        lo = view["byteOffset"]
        if (source["componentType"] != component or source["type"] != label or view["buffer"] != 0
            or source.get("byteOffset", 0) != 0 or "byteStride" in view or count <= 0 or lo < 0
            or count * 4 != view["byteLength"] or lo + count * 4 > binary_size):
            raise ValueError("Unexpected GLB accessor")
        return np.frombuffer(data, dtype=dtype, count=count, offset=offset + lo)

    vertices = get(primitive["attributes"]["POSITION"], "<f4", 3, 5126, "VEC3").reshape(-1, 3)
    indices = get(primitive["indices"], "<u4", 1, 5125, "SCALAR").reshape(-1, 3)
    if indices.max() >= len(vertices) or not np.isfinite(vertices).all():
        raise ValueError("Invalid GLB vertices or indices")
    xyz = vertices[indices]
    top = xyz[:, :, 1].min(axis=1) == vertices[:, 1].max()
    xy = xyz[top][:, :, [0, 2]].astype(np.float64) * 1000 + origin / 1e6
    if not len(xy):
        raise ValueError("No top triangles found")
    a = xy[:, 0]
    d1, d2 = xy[:, 1] - a, xy[:, 2] - a
    det = d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]
    return a, d1, d2, det


def obstructed(mesh: MeshArrays, point: Point) -> bool:
    a, d1, d2, det = mesh
    d = point - a
    u = d[:, 0] * d2[:, 1] - d[:, 1] * d2[:, 0]
    v = d1[:, 0] * d[:, 1] - d1[:, 1] * d[:, 0]
    return bool(np.any(((det > 0) & (u >= 0) & (v >= 0) & (u + v <= det))
                       | ((det < 0) & (u <= 0) & (v <= 0) & (u + v >= det))))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("mesh", type=Path)
    parser.add_argument("drills", type=Path, nargs="+")
    args = parser.parse_args()
    try:
        if args.mesh.stat().st_size > 40_000_000 or sum(p.stat().st_size for p in args.drills) > 1_000_000:
            raise ValueError("Evidence exceeds size limits")
        mesh = body_mesh(args.mesh.read_bytes())
        files = {}
        for p in args.drills:
            probes = drill_centres(p.read_text())
            if len(probes) > 10000:
                raise ValueError("Too many drill probes")
            blocked = [{"feature": hit.feature, "mm": hit.mm} for hit in probes if obstructed(mesh, hit.mm)]
            files[str(p)] = {"centres": len(probes), "obstructed": blocked}
    except (OSError, ValueError, KeyError, IndexError, TypeError, struct.error) as exc:
        parser.exit(2, f"Drill audit failed: {exc}\n")
    print(json.dumps(files, indent=2))
    if any(f["obstructed"] for f in files.values()):
        parser.exit(1)


if __name__ == "__main__":
    main()
