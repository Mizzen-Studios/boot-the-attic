"""Blender component placement study. Run with:
blender -b -t 4 -P render_dmg_jack_03_parts.py -- bare.glb fitted.json fitted.png
Only XY is optically registered. Package heights and lead bends are illustrative.
"""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

bare, fitted, target = sys.argv[sys.argv.index('--') + 1:]
data = json.loads(Path(fitted).read_text())
if data.get('schema') != 'dmg-jack-03-fitted-optical-study-v1':
    raise ValueError('Not a DMG JACK 03 placement study')

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(Path(bare).resolve()))
board = bpy.data.objects['body']
if abs(board.dimensions.z - .0016) > 1e-6:
    raise ValueError('Unexpected bare board orientation or thickness')
scene = bpy.context.scene
ox, oy = data['cadOriginNm']
TOP = .0016

def pos(point, z=TOP):
    x, y = point
    return Vector(((x - ox) * 1e-9, -(y - oy) * 1e-9, z))

def material(label, rgb, metal=0):
    m = bpy.data.materials.new(label)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Metallic'].default_value = metal
    bsdf.inputs['Roughness'].default_value = .44
    return m

amber = material('Phenolic component side', (.38, .19, .059))
board.data.materials[0] = amber
plastic = material('Black moulded jack', (.025, .027, .027))
can = material('Black electrolytic wrap', (.017, .023, .026))
ferrite = material('Green choke coat', (.17, .39, .24))
wire = material('Tinned leads', (.52, .49, .42), .75)
cap_end = material('Aluminium end', (.38, .4, .45), .66)
white = material('White harness insulation', (.74, .72, .63))

def finish(obj, name, mat):
    obj.name = name
    obj.data.materials.append(mat)
    return obj

def rod(a, b, radius, mat, name, vertices=24):
    delta = b - a
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius,
                                       depth=delta.length, location=(a+b)/2)
    obj = finish(bpy.context.object, name, mat)
    obj.rotation_euler = delta.to_track_quat('Z','Y').to_euler()
    for p in obj.data.polygons:
        p.use_smooth = len(p.vertices) == 4
    return obj

def path(points, radius, mat, name):
    curve = bpy.data.curves.new(name, 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = radius
    curve.bevel_resolution = 2
    curve.use_fill_caps = True
    line = curve.splines.new('POLY')
    line.points.add(len(points) - 1)
    for p, point in zip(line.points, points):
        p.co = (*point, 1)
    obj = bpy.data.objects.new(name, curve)
    scene.collection.objects.link(obj)
    return finish(obj, name, mat)

for ref, part in data['parts'].items():
    cap = part['kind'] == 'radial electrolytic'
    radius = part['opticalWidthNm'] * .5e-9
    height = TOP + radius + (.0005 if cap else .00035)
    a, b = [pos(p, height) for p in part['axisNm']]
    d = (b-a).normalized()
    rod(a, b, radius, can if cap else ferrite, f"{ref} · {part['value']}")
    if cap:
        rod(b - d*.00025, b + d*.000025, radius*.87, cap_end, f'{ref} end')
    for j, p in enumerate(part['leadLocationsNm']):
        base = pos(p, TOP - .0003)
        bend = pos(p, height)
        if cap:
            perp = Vector((-d.y, d.x, 0))
            sign = 1 if (bend-a).dot(perp) > 0 else -1
            end = a + perp * sign * radius*.43
        else:
            end = a if j == 0 else b
        path([base, bend, end], .00022, wire, f'{ref} lead {j+1}')

# Trace the visible jack silhouette; leave the recess, height and nose depth
# explicitly illustrative instead of inventing the hidden contact geometry.
poly = [pos(p) for p in data['jack']['silhouetteNm']]
n = len(poly)
face = [[p if isinstance(p, int) else min(range(n), key=lambda i:(poly[i]-p).length_squared) for p in tri]
        for tri in tessellate_polygon([poly])]
verts = poly + [p+Vector((0, 0, .0043)) for p in poly]
mesh = bpy.data.meshes.new('Small jack silhouette')
walls = [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
mesh.from_pydata(verts, [], [*walls, *face, *[[i+n for i in f[::-1]] for f in face]])
mesh.update()
jack = bpy.data.objects.new('18400 small jack · optical silhouette', mesh)
scene.collection.objects.link(jack)
finish(jack, jack.name, plastic)
bpy.context.view_layer.objects.active = jack
bpy.ops.object.select_all(action='DESELECT')
jack.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.mesh.normals_make_consistent(inside=False)
bpy.ops.object.mode_set(mode='OBJECT')
for p in data['jack']['mountingBoreCentersNm']:
    cutter = rod(pos(p, .0009), pos(p, TOP+.005), .00104, plastic, 'temporary bore')
    modifier = jack.modifiers.new('Bore at observed centre','BOOLEAN')
    modifier.object = cutter
    bpy.context.view_layer.objects.active = jack
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
a, b = map(pos,data['jack']['socketNoseNm'])
mid_x = (a.x+b.x)*.5
nose = rod(Vector((mid_x,a.y+.0005,TOP+.00185)),
           Vector((mid_x,b.y,TOP+.00185)), (b.x-a.x)*.43, plastic, '3.5 mm jack nose (study)')
cutter = rod(Vector((mid_x,b.y+.0018,TOP+.00185)),
             Vector((mid_x,b.y-.0005,TOP+.00185)), .00175, plastic, 'temporary recess')
bpy.context.view_layer.objects.active = nose
modifier = nose.modifiers.new('Socket opening', 'BOOLEAN')
modifier.object = cutter
bpy.ops.object.modifier_apply(modifier=modifier.name)
bpy.data.objects.remove(cutter, do_unlink=True)

for j, p in enumerate(data['harness']['boardTerminalsNm']):
    a = pos(p, TOP + .00015)
    b = a + Vector((.00005, .0005, .0026))
    c = b + Vector((.0003, .002, .002))
    path([a, b, c], .0006, white if j==0 else plastic, f'4C-64L wire {j+1} (stub)')

def aim(obj, target):
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat('-Z','Y').to_euler()

bpy.context.view_layer.update()
points = [o.matrix_world @ Vector(p) for o in scene.objects
          if o.type in {'MESH', 'CURVE'} for p in o.bound_box]
focus = Vector([(min(p[i] for p in points)+max(p[i] for p in points))/2 for i in range(3)])
bpy.ops.object.camera_add(location=focus + Vector((.006,-.025,.071)))
camera = bpy.context.object
aim(camera,focus)
camera.data.type = 'ORTHO'
camera.data.clip_start = .001
camera.data.ortho_scale = .061
scene.camera = camera
for p, power, size in [((.012,-.046,.065),1.05,.07),((.055,.016,.047),.65,.07)]:
    bpy.ops.object.light_add(type='AREA',location=focus + Vector(p))
    light = bpy.context.object
    light.data.energy = power
    light.data.size = size
    aim(light, focus)
scene.world = bpy.data.worlds.new('neutral')
scene.world.color = (.12,.12,.12)
scene.view_settings.exposure = -1
scene.render.engine = 'CYCLES'
scene.cycles.samples = 32
scene.cycles.use_denoising = False
scene.render.resolution_x = 1200
scene.render.resolution_y = 650
scene.render.resolution_percentage = 100
scene.render.filepath = str(Path(target).resolve())
bpy.ops.render.render(write_still=True)
