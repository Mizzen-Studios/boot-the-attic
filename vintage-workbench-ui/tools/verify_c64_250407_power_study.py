"""Verify deterministic Rev. B donor evidence and its offline GLB placement.

Run: python verify_c64_250407_power_study.py wg.jpg pal.jpg 250407_.kicad_pcb evidence.json study.glb
"""
import json
from pathlib import Path
import struct
import sys

import numpy as np

from export_c64_250407_power_study import generate


def verify(wg, pal, cad, evidence_path, glb_path):
    raw = [f.read_bytes() for f in [wg, pal, cad]]
    data = generate(*raw)
    canonical = json.dumps(data, indent=2, ensure_ascii=False) + "\n"
    if canonical != evidence_path.read_text():
        raise ValueError("Committed evidence does not regenerate exactly")
    for bad in ([raw[1], raw[0], raw[2]], [raw[0], raw[1], raw[2] + b"\0"]):
        try:
            generate(*bad)
        except ValueError as e:
            if not str(e).startswith("Input is not the pinned source:"):
                raise
        else:
            raise ValueError("Unpinned fixture was unexpectedly accepted")

    glb = glb_path.read_bytes()
    kind, ver, total, length, chunk = struct.unpack_from("<4sIII4s", glb)
    if (kind, ver, total, chunk) != (b"glTF", 2, len(glb), b"JSON"):
        raise ValueError("Invalid GLB envelope")
    nodes = json.loads(glb[20:20 + length])["nodes"]
    by_name = {n["name"]: n for n in nodes}
    if len(nodes) != 9 or len(by_name) != 9:
        raise ValueError("Expected three sleeves and six separate terminal markers")
    for part in data["parts"]:
        ref = part["ref"]
        sleeve = by_name[f"{ref} sleeve"]
        x,y = np.mean(part["bodyAxisMm"],axis=0)
        if not np.allclose(np.array(sleeve["translation"])[[0,2]],
                           [(x-350)*.001,(y-158)*.001], rtol=0, atol=1e-7):
            raise ValueError(f"Sleeve misplaced: {ref}")
        if (sleeve["extras"]["capacitanceUf"], sleeve["extras"]["voltageV"]) != (
                part["capacitanceUf"], part["voltageV"]):
            raise ValueError(f"Sleeve variant mismatch: {ref}")
        for joint in part["joints"]:
            sign = joint["polarity"]
            terminal = by_name[f"{ref} {sign} terminal centre marker"]
            x,y = joint["opticalMm"]
            if not np.allclose(np.array(terminal["translation"])[[0,2]],
                               [(x-350)*.001,(y-158)*.001], rtol=0, atol=1e-7):
                raise ValueError(f"Terminal misplaced: {ref} {sign}")
            if terminal["extras"]["polarity"] != sign:
                raise ValueError(f"Terminal polarity mismatched: {ref} {sign}")


if __name__ == "__main__":
    verify(*map(Path, sys.argv[1:]))
    print("PASS: regenerated evidence; unpinned inputs rejected; 3 sleeves and 6 terminals verified.")
