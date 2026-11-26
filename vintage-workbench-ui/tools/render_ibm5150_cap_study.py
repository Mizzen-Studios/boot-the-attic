"""Build an offline 3D layout study from measured IBM 5150 body footprints.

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
