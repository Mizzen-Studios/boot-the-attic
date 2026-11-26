"""Build an offline 3D layout study from IBM 5150 body footprints and package centres.

blender -b -P render_ibm5150_cap_study.py -- dimensions.json study.png study.glb
Height and carrier thickness are visualization proxies. No traces or leads.
"""
import json
from pathlib import Path
import sys

import bpy
from mathutils import Vector

source, png, glb = [Path(p).resolve() for p in sys.argv[sys.argv.index("--") + 1:]]
data = json.loads(source.read_text())
if data.get("schemaVersion") != 1 or len(data["parts"]) != 17:
    raise ValueError("Expected 17 optically measured capacitor bodies")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
mm = .001
width, length = data["nominalBoardMm"]
board_z = 1.6 * mm  # proxy only
body_z = 5.0 * mm  # common display height; not a measurement

def material(name, srgb, roughness):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*srgb, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*srgb, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    return m

green = material("Neutral PCB carrier", (.029,.10,.07), .70)
blue = material("Blue donor capacitor body", (.017,.16,.39), .33)

def mesh(name, m):
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(m)
    return obj

bpy.ops.mesh.primitive_cube_add(size=1, location=(0,0,-board_z/2))
board = mesh("Nominal IBM 5150 board outline — no copper", green)
board.dimensions = (width*mm, length*mm, board_z)
board["scope"] = "Nominal PCB extents; detailed perimeter, holes and copper not modelled in this study."
board["donorGitBlob"] = data["donorGitBlob"]
seen = set()
for i, part in enumerate(data["parts"], start=1):
    x,y = part["bodyCenterMm"]
    dx,dy = part["projectedExtentsMm"]
    if not (0 < x < width and 0 < y < length and 2 < dx < 12 and 2 < dy < 12) or (x,y) in seen:
        raise ValueError(f"Out-of-bounds or duplicate projected body {i}")
    seen.add((x,y))
    rail = part["railV"]
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=.5,
        location=((x-width/2)*mm, (length/2-y)*mm, body_z/2))
    body = mesh(f"Tantalum {i:02d} · {rail:+} V comparison", blue)
    body.dimensions = (dx*mm, dy*mm, body_z)
    for p in body.data.polygons:
        p.use_smooth = True
    body["railV"] = rail
    body["scope"] = "Optical XY; comparison rail; height proxy; no lead model."
    body["bodyCenterPx"] = list(part["bodyCenterPx"])


def box(name, m, x, y, z, dx, dy, dz):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(
        (x-width/2)*mm, (length/2-y)*mm, z*mm))
    obj = mesh(name, m)
    obj.dimensions = (dx*mm, dy*mm, dz*mm)
    return obj

def join(objects, name, metadata):
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.select_set(True)
    main = objects[0]
    bpy.context.view_layer.objects.active = main
    if len(objects) > 1:
        bpy.ops.object.join()
    main.name = name
    for key, value in metadata.items():
        main[key] = value
    return main

def dual_row(name, center, body_mm, pitch, contacts, fitted, socket, metadata):
    x,y = center
    size, body_width, height = body_mm
    objects = []
    if socket:
        # Open recess for the unpopulated ROM, not a black package hiding it.
        for sy in (-1,1):
            objects.append(box(name, socket_mat, x,y+body_width*.40*sy,
                               1.2, size+1.1,body_width*.20,2.4))
        for sx in (-1,1):
            objects.append(box(name, socket_mat, x+size*.49*sx,y,1.2,1.0,body_width,2.4))
    rise = 2.4 if socket else 0
    if fitted:
        objects.append(box(name, ic_mat, x,y,rise+height*.57,size,body_width,height))
    for side in (-1,1):
        for i in range(contacts//2):
            offset = (i-(contacts//2-1)/2)*pitch
            objects.append(box(name, pin_mat, x+offset,y+side*(body_width/2+.16),
                               rise+.52,.57,1.58,1.04))
    return join(objects, name, metadata)

if "packages" in data:
    packages = data["packages"]
    if tuple(len(packages[k]) for k in ("ram","rom","isa")) != (36,6,5):
        raise ValueError("Expected 36 memory bodies, six ROM sockets and five expansion slots")
    ic_mat = material("Nominal moulded IC package", (.035,.031,.024), .6)
    socket_mat = material("Dark socket polymer", (.018,.019,.019), .67)
    pin_mat = material("Tin contact proxy", (.35,.33,.25), .32)
    gold = material("Card-edge contact proxy", (.36,.20,.068), .35)
    for p in packages["ram"]:
        n = f"4116 DRAM · bank {p['bank']} · {p['role']}"
        dual_row(n,p["centerMm"],(19.8,6.35,3.2),2.54,16,True,
                 p["mount"]=="socketed",{"family":"DRAM", "bank":p["bank"],
                 "role":p["role"],"mount":p["mount"],"scope":"Optical center, nominal package"})
    for i,p in enumerate(packages["rom"]):
        n = "U28 empty ROM socket" if not p["fitted"] else f"Fitted ROM {i}"
        dual_row(n,p["centerMm"],(31.6,13.4,4.2),2.54,24,p["fitted"],
                 True,{"family":"ROM socket","fitted":p["fitted"],"scope":"Optical center, nominal package"})
    for i,p in enumerate(packages["isa"],1):
        n = f"Expansion socket {i} · 62 contacts"
        x,y=p["centerMm"]
        objects = [box(n,socket_mat,x,y,1.9,81,9.2,3.8)]
        for sy in (-1,1):
            objects.append(box(n,socket_mat,x,y+3.38*sy,5.0,81,2.44,6.2))
        for sx in (-1,1):
            objects.append(box(n,socket_mat,x+39.6*sx,y,5.0,1.8,9.2,6.2))
        for side in (-1,1):
            for contact in range(31):
                objects.append(box(n,gold,x+(contact-15)*2.54,y+2.10*side,5.56,.73,1.39,1.3))
        join(objects,n,{"family":"expansion socket","contacts":62,
                        "scope":"Optical center and IBM documented count; nominal contact form."})

# Export the geometry only; inspection lights and camera are render-only.
bpy.ops.export_scene.gltf(filepath=str(glb), export_format="GLB", export_extras=True)

def aim(obj):
    obj.rotation_euler = (-obj.location).to_track_quat("-Z","Y").to_euler()

bpy.ops.object.camera_add(location=(.02,-.22,.61))
camera = bpy.context.object
aim(camera)
camera.data.type = "ORTHO"
camera.data.ortho_scale = .318
scene.camera = camera
for loc, energy, size in [((-.12,-.14,.31),8,.33),((.18,.12,.23),5,.26)]:
    bpy.ops.object.light_add(type="AREA", location=loc)
    light = bpy.context.object
    light.data.energy = energy
    light.data.size = size
    aim(light)
scene.world = bpy.data.worlds.new("Neutral")
scene.world.color = (.18,.18,.18)
scene.render.engine = "CYCLES"
scene.cycles.samples = 36
scene.cycles.use_denoising = False
scene.render.resolution_x = 1200
scene.render.resolution_y = 950
scene.render.resolution_percentage = 100
scene.render.filepath = str(png)
bpy.ops.render.render(write_still=True)
