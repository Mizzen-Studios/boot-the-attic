"""Export and optionally render the three optical C64 axial capacitor bodies.

Blender usage:
  blender -b -t 4 -P render_c64_250407_power_study.py -- evidence.json output.glb [output.png]

XY and projected package sizes come from the pinned WG A 47284 photograph.
The body support height and rounded end geometry are visual proxies, not measurements.
"""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
if len(args) not in (2, 3):
    raise SystemExit(__doc__)
file, glb, *render = map(Path, args)
study = json.loads(file.read_text())
parts = {p["ref"]: p for p in study["parts"]}
if (study.get("schemaVersion") != 1 or not study.get("specimen", "").startswith("WG A 47284,")
        or len(study["parts"]) != 3 or set(parts) != {"C19", "C88", "C90"}
        or parts["C88"]["capacitanceUf"] != 470 or parts["C88"]["voltageV"] != 50):
    raise ValueError("Expected the WG A 47284 fitted axial capacitor study")
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
center = (350., 158.)


def make_material(name, rgb, metal, roughness):
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*rgb, 1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*rgb, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = roughness
    return material


silver = make_material("Silver sleeve", (.64, .62, .56), .38, .38)
black = make_material("Black sleeve", (.024, .024, .026), .03, .32)
tin = make_material("Terminal-location tags", (.48, .49, .48), .75, .37)
carrier = make_material("Neutral render-only datum", (.07, .16, .125), .02, .72)


def point(xy, z_mm):
    return Vector(((xy[0]-center[0])*.001, (center[1]-xy[1])*.001, z_mm*.001))


def cylinder(name, loc, axis, radius, length, m, bevel=0.):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=radius*.001,
                                       depth=length*.001, location=loc)
    ob = bpy.context.object
    ob.name = name
    ob.rotation_euler = Vector(axis).to_track_quat("Z", "Y").to_euler()
    ob.data.materials.append(m)
    if bevel:
        modifier = ob.modifiers.new("Illustrative rolled sleeve", "BEVEL")
        modifier.width = bevel*.001
        modifier.segments = 3
        bpy.ops.object.modifier_apply(modifier=modifier.name)
    for polygon in ob.data.polygons:
        polygon.use_smooth = len(polygon.vertices) == 4
    return ob


for ref, p in parts.items():
    radius = p["projectedDiameterMm"]/2
    a,b = [point(xy, radius+.35) for xy in p["bodyAxisMm"]]
    length = (b-a).length * 1000
    if not math.isclose(length, p["jacketLengthMm"], abs_tol=.02):
        raise ValueError(f"Inconsistent jacket length at {ref}")
    ob = cylinder(f"{ref} sleeve", (a+b)/2, b-a, radius, length,
                  black if ref == "C19" else silver, .45)
    ob["source"] = "WG A 47284 component face"
    ob["lengthProjectedMm"] = length
    ob["diameterProjectedMm"] = p["projectedDiameterMm"]
    ob["capacitanceUf"] = p["capacitanceUf"]
    ob["voltageV"] = p["voltageV"]
    ob["scope"] = "Optical projected dimensions; generic standoff and end profile."
    for t in p["joints"]:
        mark = cylinder(f'{ref} {t["polarity"]} terminal centre marker',
                        point(t["opticalMm"], .16), (0,0,1), .65, .32, tin)
        mark["scope"] = "Optical lead centre only; marker diameter not measured."
        mark["polarity"] = t["polarity"]
        mark["sourcePhotoPx"] = list(t["photoPx"])
bpy.ops.export_scene.gltf(filepath=str(glb.resolve()), export_format="GLB", export_extras=True)

if render:
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0,0,-.0004))
    carrier_object = bpy.context.object
    carrier_object.dimensions = (.105,.088,.0008)
    carrier_object.data.materials.append(carrier)
    def aim(ob):
        ob.rotation_euler = (-ob.location).to_track_quat("-Z","Y").to_euler()
    bpy.ops.object.camera_add(location=(.047,-.068,.153))
    camera = bpy.context.object
    aim(camera)
    camera.data.type = "ORTHO"
    camera.data.ortho_scale = .124
    scene.camera = camera
    for pos, watts in [((-.052,-.085,.151),1.5),((.059,.081,.10),.8)]:
        bpy.ops.object.light_add(type="AREA", location=pos)
        light = bpy.context.object
        aim(light)
        light.data.energy = watts
        light.data.size = .12
    scene.world = bpy.data.worlds.new("Neutral")
    scene.world.color = (.2,.2,.2)
    scene.render.engine = "CYCLES"
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 780
    scene.render.resolution_percentage = 100
    scene.render.filepath = str(render[0].resolve())
    bpy.ops.render.render(write_still=True)
