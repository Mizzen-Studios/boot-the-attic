"""Verify the optical evidence and glTF geometry for the exact WG donor.

Usage: python verify_c64_250407_filter_study.py wg.jpg 250407_.kicad_pcb evidence.json study.glb
"""
import json
from pathlib import Path
import struct
import sys

import numpy as np

from export_c64_250407_filter_study import generate


def verify(photo,cad,evidence,asset):
    raw, ca = photo.read_bytes(),cad.read_bytes()
    data = generate(raw,ca)
    if evidence.read_text() != json.dumps(data,indent=2,ensure_ascii=False)+"\n":
        raise ValueError("Evidence did not regenerate byte-for-byte")
    for p,c in [(raw+b"x",ca),(raw,ca+b"x"),(ca,raw)]:
        try:
            generate(p,c)
        except ValueError as e:
            if not str(e).startswith("Input is not the pinned source:"):
                raise
        else:
            raise ValueError("Unpinned or swapped data accepted")

    binary=asset.read_bytes()
    magic,version,total,size,tag=struct.unpack_from("<4sIII4s",binary)
    if (magic,version,total,tag)!=(b"glTF",2,len(binary),b"JSON"):
        raise ValueError("Invalid GLB")
    gltf=json.loads(binary[20:20+size])
    nodes={n["name"]:n for n in gltf["nodes"]}
    if len(nodes)!=18 or len(gltf["nodes"])!=18:
        raise ValueError("Expected 10 outlines, 3 axial bodies, 4 terminals, 1 opening marker")
    def expect_xy(name,point):
        if not np.allclose(np.array(nodes[name]["translation"])[[0,2]],
                           (np.array(point)-[350,158])*.001,atol=1e-7,rtol=0):
            raise ValueError(f"Unexpected GLB XY at {name}")
    for name,feature in data["polygons"].items():
        node=nodes[name]
        indices=gltf["meshes"][node["mesh"]]["primitives"][0]["attributes"]
        position=gltf["accessors"][indices["POSITION"]]
        xy=(np.array(feature["boundaryMm"])-[350,158])*.001
        if node["extras"]["sampleCount"]!=len(xy) or not np.allclose(
                [np.array(position[k])[[0,2]] for k in ["min","max"]],
                [xy.min(axis=0),xy.max(axis=0)],atol=1e-7,rtol=0):
            raise ValueError(f"Unexpected GLB outline at {name}")
    for name,feat in data["visibleAxials"].items():
        expect_xy(name,np.mean(feat["axisMm"],axis=0))
        for key in ["projectedWidthMm","visibleAxisMm"]:
            if nodes[name]["extras"][key] != feat[key]:
                raise ValueError(f"Unexpected axial body metadata at {name}")
    for ref,points in data["observedTerminals"].items():
        for i,p in enumerate(points,1):
            expect_xy(f"{ref} observed terminal {i} (marker)",p["opticalMm"])
    expect_xy("CR4 dark opening (plan-view marker)",data["observedCR4DarkOpening"]["centerMm"])


if __name__=="__main__":
    verify(*map(Path,sys.argv[1:]))
    print("PASS: 5 original parts, 18 GLB nodes, pinned inputs and deterministic evidence.")
