"""Verify placement, hierarchy, source pin and noninteractive scope in the GLB."""
import hashlib
import json
from math import isclose
from pathlib import Path
import struct
import sys

evidence_path, glb_path = map(Path,sys.argv[1:])
source=evidence_path.read_bytes()
e=json.loads(source)
b=glb_path.read_bytes()
magic,ver,total,chunk,kind=struct.unpack_from("<4sIIII",b)
if (magic,ver,total,kind)!=(b"glTF",2,len(b),0x4e4f534a):
    raise ValueError("Not a GLB 2 scene")
g=json.loads(b[20:20+chunk])
nodes=g["nodes"]
root=next(node for node in nodes if node["name"]=="Atari 800 socket placement study")
data=root["extras"]
if data["sourceEvidenceSha256"] != hashlib.sha256(source).hexdigest() or data["interactive"] is not False:
    raise ValueError("Missing or invalid source scope")
groups=sorted((nodes[i] for i in root["children"] if "rearToFrontIndex" in nodes[i].get("extras",{})),
              key=lambda group:group["extras"]["rearToFrontIndex"])
if len(groups)!=5:
    raise ValueError("Expected every socket housing")
cornx,corny,*_=e["cropBoxPx"]
count=0
for row,group in zip(e["rowsRearToFront"],groups):
    leaf=[nodes[i] for i in group["children"]]
    housing=next(n for n in leaf if n["name"].endswith("photographed housing"))
    if "mesh" not in housing:
        raise ValueError("Housing has no geometry")
    targets=row["photographedHousingScrewEarCentresPx"]
    if [housing["extras"][f"ear{i}SourcePx"] for i in (1,2)]!=targets:
        raise ValueError("Lost observed ear anchors")
    lookup={n["name"]:n for n in leaf if " / optical spring " in n["name"]}
    centres=row["visibleSpringCentresPx"]
    if len(lookup)!=len(centres) or len(leaf)!=len(centres)+1:
        raise ValueError("Extra or missing connector marker")
    for i,(x,y) in enumerate(centres,1):
        marker=lookup[f'{group["name"]} / optical spring {i:02d}']
        move=marker.get("translation",[0,0,0])
        if (marker["extras"]["sourceNativePx"]!=[x,y]
            or marker["extras"]["interactive"] is not False
            or not isclose(move[0],(x-cornx-365)*.001,abs_tol=3e-8)
            or not isclose(move[2],(y-corny-214)*.001,abs_tol=3e-8)):
            raise ValueError("Placement or scope changed in export")
        count+=1
if count!=116:
    raise ValueError("All 116 measured positions are required")
print("PASS: 5 separately grouped manifold socket proxies, 10 ear anchors and all 116 measured marker translations; noninteractive metadata retained")
