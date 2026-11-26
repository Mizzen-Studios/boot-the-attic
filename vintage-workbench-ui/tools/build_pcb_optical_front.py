"""Offline GLB utility for optically measured component-side surface outlines."""
from dataclasses import dataclass
from hashlib import sha256
import json
import math
from struct import iter_unpack, pack

from shapely import constrained_delaunay_triangles
from shapely.geometry import Polygon
from shapely.geometry.polygon import orient

@dataclass(frozen=True)
class FrontStudy:
    photo_sha: str
    size_px: tuple[int, int]
    px_per_mm: float
    datum_px: tuple[int, int]
    credit: str
    rights: str
    generator: str
    max_nodes: int = 32


def records(inputs, config):
    source = None
    seen = set()
    outlines = []
    for raw in inputs:
        evidence = json.loads(raw)
        if evidence.get("schemaVersion") != 1:
            raise ValueError("Wrong optical evidence schema")
        donor = evidence["donor"]
        if donor["sha256"] != config.photo_sha or donor["sizePx"] != list(config.size_px):
            raise ValueError("Wrong donor")
        if source is not None and donor["url"] != source:
            raise ValueError("Mixed photo source URLs")
        source = donor["url"]
        for segment in evidence["segments"]:
            key = segment["id"]
            if key in seen or len(seen) >= config.max_nodes:
                raise ValueError("Duplicate segment or too many preview nodes")
            seen.add(key)
            ring = segment["ringPx"]
            if len(ring) > 2048 or len(ring) < 4 or ring[0] != ring[-1]:
                raise ValueError("Invalid or unclosed optical ring")
            if any(not (math.isfinite(x) and math.isfinite(y) and 0 <= x < config.size_px[0] and 0 <= y < config.size_px[1])
                   for x,y in ring):
                raise ValueError("Optical ring outside recorded image")
            p = Polygon(ring)
            if not p.is_valid or p.area <= 0 or any(p.intersects(q) for _,q in outlines):
                raise ValueError("Invalid or intersecting optical polygons")
            outlines.append((key,p))
    if not outlines:
        raise ValueError("No observed copper polygons")
    return source,outlines


def binary_chunk(payload, tag, pad):
    payload += pad * ((-len(payload)) % 4)
    return pack("<II", len(payload),tag) + payload


def emit_front_study(inputs, config):
    if not math.isfinite(config.px_per_mm) or config.px_per_mm <= 0:
        raise ValueError("Invalid display scale")
    source, outlines = records(inputs, config)
    payload = bytearray()
    doc = dict(asset=dict(version="2.0",generator=config.generator),
               scenes=[dict(nodes=[])],scene=0,nodes=[],meshes=[],materials=[
                   dict(name="Observed component-side metal",
                        pbrMetallicRoughness=dict(baseColorFactor=[.68,.63,.52,1.0],
                                                  metallicFactor=.65,roughnessFactor=.48))],
               accessors=[],bufferViews=[],buffers=[],
               extras=dict(photoSource=source,sourcePhotoSha256=config.photo_sha,
                           opticalContourInputSHA256=[sha256(raw).hexdigest() for raw in inputs],
                           photoCredit=config.credit,photoRights=config.rights,
                           photoDatumPx=list(config.datum_px), localPxPerMm=config.px_per_mm,
                           frame="Photo x -> +X, photo y -> +Z, +Y component side; positioning unit metre",
                           scope="Only visible clipped metal. Optical XY scale; no thickness, "
                                 "electrical connectivity, pads, net name or board body inferred."))
    ox,oy = config.datum_px
    metres_per_px = .001 / config.px_per_mm
    def vector(x,y):
        return ((x-ox)*metres_per_px,0.,(y-oy)*metres_per_px)

    def accessor(blob, kind, count, component, target, bounds=None):
        index = len(doc["bufferViews"])
        doc["bufferViews"].append(dict(buffer=0,byteOffset=len(payload),byteLength=len(blob),target=target))
        payload.extend(blob)
        acc = dict(bufferView=index,componentType=component,count=count,type=kind)
        if bounds:
            acc.update(min=bounds[0],max=bounds[1])
        doc["accessors"].append(acc)
        return len(doc["accessors"])-1

    for key,p in outlines:
        triangles = constrained_delaunay_triangles(p).geoms
        if not triangles or abs(sum(t.area for t in triangles)-p.area)>1e-6:
            raise ValueError("Triangulation dropped optical area")
        lookup, vertices, faces = {}, [], []
        for triangle in triangles:
            for x,y in list(orient(triangle,sign=-1).exterior.coords)[:-1]:
                if (x,y) not in lookup:
                    lookup[x,y] = len(vertices)
                    vertices.append(vector(x,y))
                faces.append(lookup[x,y])
        vdata = b"".join(pack("<3f",*v) for v in vertices)
        # GLTF min/max correspond to actual float32 triangles, not double values.
        axes = list(zip(*iter_unpack("<3f",vdata)))
        pv = accessor(vdata,"VEC3",len(vertices),5126,34962,
                      (list(map(min,axes)),list(map(max,axes))))
        nv = accessor(pack("<3f",0,1,0)*len(vertices),"VEC3",len(vertices),5126,34962)
        ix = accessor(pack("<"+"I"*len(faces),*faces),"SCALAR",len(faces),5125,34963,
                      ([min(faces)],[max(faces)]))
        idx = len(doc["nodes"])
        doc["meshes"].append(dict(name=key, primitives=[
            dict(attributes=dict(POSITION=pv,NORMAL=nv),indices=ix, material=0,mode=4)]))
        doc["nodes"].append(dict(name=key,mesh=idx,
            extras=dict(opticalAreaPx2=p.area,copperLayer="observed component-side",
                        interactive=False)))
        doc["scenes"][0]["nodes"].append(idx)
    doc["buffers"].append(dict(byteLength=len(payload)))
    binary = (binary_chunk(json.dumps(doc,separators=(",",":"),ensure_ascii=True).encode(),0x4E4F534A,b" ") +
              binary_chunk(bytes(payload),0x004E4942,b"\0"))
    return pack("<4sII",b"glTF",2,12+len(binary))+binary

