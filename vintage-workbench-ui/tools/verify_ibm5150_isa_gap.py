"""Check the optical IBM mesh from pinned donor, generated evidence, and GLB.

Usage: python verify_ibm5150_isa_gap.py original.jpg evidence.json mesh.glb
"""
import json
from pathlib import Path
from struct import iter_unpack, unpack_from
import sys

import numpy as np

from build_ibm5150_isa_gap_mesh import CONFIG
from build_pcb_optical_front import emit_front_study
import trace_ibm5150_isa_gap as tracer


def verify(photo, evidence, mesh):
    data = tracer.extract(photo)
    assert json.loads(json.dumps(data)) == json.loads(evidence)
    assert sum(s["crossSections"] for s in data["segments"]) == 975
    assert len(data["segments"]) == 13
    assert emit_front_study([evidence], CONFIG) == mesh
    magic, version, size, header = unpack_from("<4sIII", mesh)
    assert (magic,version,size) == (b"glTF",2,len(mesh))
    doc = json.loads(mesh[20:20+header])
    bin_start = 28+header

    def unpack(index, fmt):
        access = doc["accessors"][index]
        view = doc["bufferViews"][access["bufferView"]]
        start = bin_start+view["byteOffset"]
        return list(iter_unpack(fmt, mesh[start:start+view["byteLength"]]))

    assert len(doc["nodes"]) == 13 and "images" not in doc
    assert doc["extras"]["sourcePhotoSha256"] == tracer.PIN
    for node in doc["nodes"]:
        assert node["extras"]["interactive"] is False
        primitive = doc["meshes"][node["mesh"]]["primitives"][0]
        verts = np.array(unpack(primitive["attributes"]["POSITION"], "<3f"))
        normals = unpack(primitive["attributes"]["NORMAL"], "<3f")
        triangles = unpack(primitive["indices"], "<3I")
        for a,b,c in triangles:
            assert np.cross(verts[b]-verts[a],verts[c]-verts[a])[1] > 0
        assert all(v==(0,1,0) for v in normals)

    try:
        tracer.extract(photo+b" ")
    except ValueError:
        pass
    else:
        raise AssertionError("Ungrounded donor accepted")
    seeds = tracer.STARTS
    try:
        tracer.STARTS = (659,*seeds[1:])  # measured clearance, not a trace
        try:
            tracer.extract(photo)
        except ValueError:
            pass
        else:
            raise AssertionError("False path through a clearance gap accepted")
    finally:
        tracer.STARTS = seeds


if __name__ == "__main__":
    verify(*(Path(p).read_bytes() for p in sys.argv[1:]))
    print("PASS: 13 surfaces, 975 source sections, winding, normals and negative controls")
