"""Build an offline Atari 800 socket-bank placement GLB from pinned optical evidence.

blender -b -P build_atari800_socket_bank_study.py -- evidence.json study.glb study.png
The source is a projection, not dimensional CAD. Z, ear diameters and contact
marker shape are visibly labelled proxies, not fitted mechanical dimensions.
"""
import hashlib
import json
from math import sin, cos, tau
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

evidence, destination, preview = [Path(p).resolve() for p in sys.argv[sys.argv.index("--")+1:]]
SOURCE = "5ed3323bfd7ac5c006314ace65d88b0dd2f09043b43053d74b5cf3940dea2e1d"
raw = evidence.read_bytes()
if hashlib.sha256(raw).hexdigest() != SOURCE:
    raise ValueError("Expected the pinned Mahalko-based socket-bank evidence")
data = json.loads(raw)
rows = data["rowsRearToFront"]
if [len(s["visibleSpringCentresPx"]) for s in rows] != [28,22,22,22,22]:
    raise ValueError("Invalid socket rows")

# (housing visible perimeter, approximate visible mouth) in the 730×428 crop.
# No best-fit actual orthographic geometry is inferred from the oblique photo.
OUTLINES = (
    ([(49,52),(81,50),(81,34),(627,21),(634,35),(657,38),(659,81),(625,88),(52,98)],
     [(101,37),(610,26),(612,67),(100,78)]),
    ([(126,132),(158,130),(159,114),(595,107),(603,122),(632,122),(636,163),(608,177),(127,183)],
     [(180,120),(586,111),(590,146),(179,157)]),
    ([(128,202),(161,199),(163,184),(607,177),(615,192),(636,189),(644,233),(615,245),(131,252)],
     [(181,191),(591,180),(596,216),(181,229)]),
    ([(132,275),(169,270),(168,258),(609,248),(619,263),(643,260),(651,305),(624,318),(136,326)],
     [(181,263),(606,251),(610,290),(183,306)]),
    ([(134,346),(171,342),(171,328),(620,321),(628,333),(654,331),(659,377),(628,386),(137,400)],
     [(182,336),(610,322),(620,362),(185,375)]),
)
PX = .001  # scene units per photograph pixel, not a millimetre calibration.
ORIGIN = (365,214)
CROP_X, CROP_Y = data["cropBoxPx"][:2]
HEIGHT = .015
CONTACT_RADIUS = .0032
EAR_RADIUS = .007
CAVITY_Z = .003

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scope = ('Photographic XY placement study, not a fixture or fabrication model. '
         'Vertical geometry, ear radius, socket/marker shape, material and scale are visual proxies.')
def xy(point,z=0):
    x,y=point
    return Vector(((x-ORIGIN[0])*PX,(ORIGIN[1]-y)*PX,z))
def crop(point):
    return point[0]-CROP_X,point[1]-CROP_Y
def mat(name,color,metal=0):
    material=bpy.data.materials.new(name)
    material.diffuse_color=(*color,1)
    material.use_nodes=True
    node=material.node_tree.nodes.get("Principled BSDF")
    node.inputs["Base Color"].default_value=(*color,1)
    node.inputs["Metallic"].default_value=metal
    node.inputs["Roughness"].default_value=.35
    return material
housing=mat("Graphite housing estimate",(.029,.033,.037))
gold=mat("Observed bright spring face centre marker",(.82,.53,.12),.6)
board=mat("Neutral backdrop, not mainboard artwork",(.037,.14,.08))

def prism(name,points,z0,z1,material=None):
    n=len(points)
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata([xy(p,z) for z in (z0,z1) for p in points], [],
                    [tuple(range(n)),tuple(reversed(range(n,2*n))),
                     *[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]])
    mesh.update()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    if material is not None:
        obj.data.materials.append(material)
    return obj

def subtract(obj,cutter):
    mod=obj.modifiers.new("Optical feature", "BOOLEAN")
    mod.operation="DIFFERENCE"
    mod.solver="EXACT"
    mod.object=cutter
    bpy.context.view_layer.objects.active=obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)

def circle(point,radius,n=28):
    x,y=point
    return [(x+radius/PX*cos(tau*i/n),y+radius/PX*sin(tau*i/n)) for i in range(n)]

def in_polygon(point,polygon):
    x,y=point
    inside=False
    for (a,b),(c,d) in zip(polygon,polygon[1:]+polygon[:1]):
        if (b>y)!=(d>y) and x<(c-a)*(y-b)/(d-b)+a:
            inside=not inside
    return inside

root=bpy.data.objects.new("Atari 800 socket placement study",None)
scene.collection.objects.link(root)
root["scope"]=scope
root["sourcePhoto"]=data["source"]
root["photoLicense"]=data["photoLicense"]
root["photoCredit"]=data["originalPhotoCredit"]
root["sourceEvidenceSha256"]=SOURCE
root["interactive"]=False
backdrop=prism("Optical crop backdrop — not PCB artwork",
              [(0,0),(730,0),(730,428),(0,428)],-.0035,0,board)
backdrop.parent=root
backdrop["scope"]="Only shows the crop reference plane; not the mainboard perimeter or artwork"
for i,(row,(shell,mouth)) in enumerate(zip(rows,OUTLINES),1):
    name=f"Socket {i} · {row['role']}"
    group=bpy.data.objects.new(name,None)
    scene.collection.objects.link(group)
    group.parent=root
    group["rearToFrontIndex"]=i
    group["scope"]=scope
    obj=prism(name+" photographed housing",shell,0,HEIGHT,housing)
    obj.parent=group
    if any(not in_polygon(p,shell) for p in mouth):
        raise ValueError(f"Mouth corner is outside housing: {name}")
    subtract(obj,prism("Socket mouth cutter",mouth,CAVITY_Z,HEIGHT+.01))
    for j,point in enumerate(row["photographedHousingScrewEarCentresPx"],1):
        outline=circle(crop(point),EAR_RADIUS)
        if any(not in_polygon(p,shell) for p in outline):
            raise ValueError(f"Ear opening is outside housing: {name}")
        subtract(obj,prism("Ear hole cutter",outline,-.01,HEIGHT+.01))
        obj[f"ear{j}SourcePx"]=point
    bm=bmesh.new()
    bm.from_mesh(obj.data)
    if not all(edge.is_manifold for edge in bm.edges):
        raise ValueError(f"Non-manifold socket housing: {name}")
    bm.free()
    for j,pt in enumerate(row["visibleSpringCentresPx"],1):
        pos=crop(pt)
        if not in_polygon(pos,mouth):
            raise ValueError(f"Visible spring is outside own photographed mouth: {name} #{j}")
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=CONTACT_RADIUS, depth=.006,
                                            location=xy(pos,.006))
        contact=bpy.context.object
        contact.name=f"{name} / optical spring {j:02d}"
        contact.parent=group
        contact.data.materials.append(gold)
        contact["sourceNativePx"]=pt
        contact["scope"]="Observed XY centre only; dummy shape/height, no second contact face or pin number"
        contact["interactive"]=False

bpy.ops.export_scene.gltf(filepath=str(destination),export_format="GLB",export_extras=True)
def aim(obj):
    obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(.06,-.29,.815))
camera=bpy.context.object
aim(camera)
camera.data.type="ORTHO"
camera.data.ortho_scale=.81
scene.camera=camera
for xyz,power,size in [((.08,-.31,.54),28,.5),((-.34,.21,.42),12,.34)]:
    bpy.ops.object.light_add(type="AREA",location=xyz)
    light=bpy.context.object
    aim(light)
    light.data.energy=power
    light.data.size=size
scene.world=bpy.data.worlds.new("Neutral")
scene.world.color=(.15,.15,.15)
scene.render.engine="CYCLES"
scene.cycles.samples=24
scene.cycles.use_denoising=False
scene.render.resolution_x=1100
scene.render.resolution_y=670
scene.render.resolution_percentage=100
scene.render.filepath=str(preview)
bpy.ops.render.render(write_still=True)
