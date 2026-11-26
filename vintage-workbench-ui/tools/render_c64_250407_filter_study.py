"""Export photographed filter/rectifier component body silhouettes in 3D.

blender -b -P render_c64_250407_filter_study.py -- evidence.json study.glb [study.png]
Object heights, coatings and unobserved surfaces are visual proxies.
"""
import json
from pathlib import Path
import sys

import bmesh
import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--")+1:]
if len(args) not in (2,3):
    raise SystemExit(__doc__)
data_path, glb, *png = [Path(a).resolve() for a in args]
data = json.loads(data_path.read_text())
if data.get("schemaVersion") != 1 or data.get("specimen") != "WG A 47284 250407/251137 Rev. B":
    raise ValueError("Unexpected specimen")
if len(data["polygons"]) != 10 or len(data["visibleAxials"]) != 3:
    raise ValueError("Missing or unexpected original appearance features")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# Shared with the axial-capacitor study, so the assets can be co-registered.
ORIGIN = (350., 158.)

def xy(point,z):
    return ((point[0]-ORIGIN[0])*.001,(ORIGIN[1]-point[1])*.001,z*.001)

def mat(name,color,metal=0.,rough=.4):
    m = bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    shader=m.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value=(*color,1)
    shader.inputs["Metallic"].default_value=metal
    shader.inputs["Roughness"].default_value=rough
    return m

cream=mat("Cream body",(.77,.72,.61))
dark=mat("Dark moulded body",(.045,.041,.034))
recess=mat("Dark opening marker",(.001,.001,.001))
red=mat("Red axial bodies",(.32,.018,.012))
glass=mat("Visible fuse glass (appearance proxy)",(.30,.39,.36),.2,.19)
metal=mat("Metal clips and terminal markers",(.60,.54,.42),.8,.35)
carrier=mat("Neutral render-only carrier",(.085,.16,.125))

def prism(name, outline, low, high, material):
    n=len(outline)
    vertices=[xy(p,z) for z in [low,high] for p in outline]
    faces=[list(reversed(range(n))),list(range(n,2*n))]
    faces += [[i,(i+1)%n,(i+1)%n+n,i+n] for i in range(n)]
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    ob=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(ob)
    ob.data.materials.append(material)
    ob["scope"]="Projected optical silhouette; height is not measured."
    ob["sampleCount"]=n
    return ob

def cylinder(name,a,b,r,material):
    a,b=Vector(a),Vector(b)
    d=b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=r*.001,
        depth=d.length,location=(a+b)/2)
    c=bpy.context.object
    c.name=name
    c.rotation_euler=d.to_track_quat("Z","Y").to_euler()
    c.data.materials.append(material)
    for polygon in c.data.polygons:
        polygon.use_smooth=len(polygon.vertices)==4
    c["scope"]="Optical XY extent only; Z is a visual proxy."
    return c

for name,item in data["polygons"].items():
    if name.startswith("L4 white ceramic"):
        a,b,m=3.,12.,cream
    elif name.startswith("L4 white"):
        a,b,m=1.9,9.,cream
    elif name.startswith("L4"):
        a,b,m=.4,2.5,dark
    elif name.startswith("F1"):
        a,b,m=.35,4.,metal
    else:
        a,b,m=.55,5.5,dark
    prism(name,item["boundaryMm"],a,b,m)

for name,item in data["visibleAxials"].items():
    is_glass=name.startswith("F1")
    diameter=item["projectedWidthMm"]
    a,b=[xy(p,diameter/2+(.9 if is_glass else .55)) for p in item["axisMm"]]
    ob=cylinder(name,a,b,diameter/2,glass if is_glass else red)
    ob["visibleAxisMm"]=item["visibleAxisMm"]
    ob["projectedWidthMm"]=diameter

for ref,terminals in data["observedTerminals"].items():
    for i,t in enumerate(terminals,1):
        p=t["opticalMm"]
        ob=cylinder(f"{ref} observed terminal {i} (marker)",xy(p,0),xy(p,.28),.65,metal)
        ob["scope"]="Marker only; does not specify hole or solder shape."

# Mark the observed opening's projected outline; do not drill an unknown hole.
open_=data["observedCR4DarkOpening"]
p=open_["centerMm"]
ob=cylinder("CR4 dark opening (plan-view marker)",xy(p,5.495),xy(p,5.507),
            open_["projectedRadiusMm"],recess)
ob["scope"]=open_["scope"]
bpy.ops.export_scene.gltf(filepath=str(glb),export_format="GLB",export_extras=True)

if png:
    bpy.ops.mesh.primitive_cube_add(size=1,location=(.023,.027,-.00045))
    bpy.context.object.dimensions=(.077,.080,.0009)
    bpy.context.object.data.materials.append(carrier)
    focus=Vector((.021,.043,.003))
    def aim(o):
        o.rotation_euler=(focus-o.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(.036,-.022,.134))
    cam=bpy.context.object
    aim(cam)
    cam.data.type="ORTHO"
    cam.data.ortho_scale=.075
    scene.camera=cam
    for p,w in [((-.085,-.025,.133),1.2),((.080,.080,.10),.62)]:
        bpy.ops.object.light_add(type="AREA",location=p)
        light=bpy.context.object
        light.data.energy=w
        light.data.size=.13
        aim(light)
    scene.world=bpy.data.worlds.new("Neutral")
    scene.world.color=(.1,.1,.1)
    scene.view_settings.exposure=-.65
    scene.render.engine="CYCLES"
    scene.cycles.samples=32
    scene.cycles.use_denoising=False
    scene.render.resolution_x=1024
    scene.render.resolution_y=810
    scene.render.resolution_percentage=100
    scene.render.filepath=str(png[0])
    bpy.ops.render.render(write_still=True)
