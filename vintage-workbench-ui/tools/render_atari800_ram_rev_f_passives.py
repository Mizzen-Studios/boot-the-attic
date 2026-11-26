"""Offline optical layout study, not a runtime or dimensionally verified design.

blender -b -P render_atari800_ram_rev_f_passives.py -- evidence.json model.glb preview.png
Photo-space XY scale, package elevations and lead heights are cosmetic proxies.
"""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

args=sys.argv[sys.argv.index('--')+1:]
source, target, preview=map(Path,args)
data=json.loads(source.read_text())
if data.get('schema')!='atari800-ram-revf-optical-passives-v1':
    raise ValueError('Expected Atari 800 C014700 REV F optical passives')
if data.get('sourceSha256')!='4c3ba097f7d4f970b42517323a6c63b2e035c14cef1c92522f9d65f9e7d84083':
    raise ValueError('Unexpected donor photo digest')
parts=data['visibleParts']
if len(parts)!=23 or len({p['ref'] for p in parts})!=23:
    raise ValueError('Expected 23 separate visible component bodies')

bpy.ops.wm.read_factory_settings(use_empty=True)
scale=.001 # Blender scene units per photograph px. Not physical dimensions.
thickness=13*scale
origin=(664,566)

def xy(point, z=0):
    x,y=point
    return Vector(((x-origin[0])*scale,(origin[1]-y)*scale,z))

def mat(name,rgb,metal=0):
    result=bpy.data.materials.new(name)
    result.diffuse_color=(*rgb,1)
    result.use_nodes=True
    node=result.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=(*rgb,1)
    node.inputs['Metallic'].default_value=metal
    node.inputs['Roughness'].default_value=.54 if not metal else .34
    return result

colors={
    'ochre':mat('Ochre coating',(.70,.32,.019)),
    'tan':mat('Tan resistor body',(.42,.22,.11)),
    'green':mat('Green inductor body',(.27,.51,.02)),
    'banded':mat('Olive axial body',(.45,.43,.11)),
    'glass':mat('Amber glass package',(.54,.11,.025)),
}
pcb=mat('Substrate study material',(.026,.14,.054))
metal=mat('Observed lead endpoint marker',(.55,.56,.51),.67)

def finish(obj,name,material):
    obj.name=name
    obj.data.materials.append(material)
    return obj

def mesh(name,vertices,faces,material):
    m=bpy.data.meshes.new(name)
    m.from_pydata(vertices,[],faces)
    m.update()
    o=bpy.data.objects.new(name,m)
    bpy.context.scene.collection.objects.link(o)
    return finish(o,name,material)

# Visible perimeter (tiny edge nicks omitted). Through bores from observed XY.
pts=data['outlineStudyPx']
n=len(pts)
board=mesh('C014700 Rev F perimeter study',
           [xy(p,z) for z in (0,-thickness) for p in pts],
           [tuple(reversed(range(n))),tuple(range(n,2*n)),
            *[(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]],pcb)
board['sourcePhoto']=data['originalPhoto']
board['scope']='Photographic XY perimeter, simplified reliefs and proxy thickness only; no copper.'
for x,y,r in data['mountingBoresStudyPx']:
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=r*scale,depth=thickness*3,location=xy((x,y),-thickness/2))
    cutter=bpy.context.object
    modifier=board.modifiers.new('Photographed bore','BOOLEAN')
    modifier.operation='DIFFERENCE'
    modifier.object=cutter
    bpy.context.view_layer.objects.active=board
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter,do_unlink=True)

for p in parts:
    ref=p['ref']
    a,b=map(xy,p['bodyAxisPx'])
    delta=b-a
    w=p['projectedWidthPx']*scale
    z=w*.68
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=.5,
                                        location=(a+b)/2+Vector((0,0,z*.60)))
    body=finish(bpy.context.object,ref+' fitted body study',colors[p['photographedAppearance']])
    body.dimensions=(delta.length,w,z)
    body.rotation_euler.z=math.atan2(delta.y,delta.x)
    for face in body.data.polygons:
        face.use_smooth=True
    body['reference']=ref
    body['scope']='Manual optical XY axis and width; height and body profile are visual proxies.'
    # Mark observed fillets only. No inferred hidden fillet, lead geometry or pad assignment.
    for i,point in enumerate(p['visibleSolderLandmarksPx'],1):
        if point is None:
            continue
        bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=2.2*scale,depth=1.2*scale,
                                            location=xy(point,.6*scale))
        finish(bpy.context.object,f'{ref} visible solder landmark {i}',metal)
bpy.ops.export_scene.gltf(filepath=str(target.resolve()),export_format='GLB',export_extras=True)

scene=bpy.context.scene
def aim(obj):
    obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(.08,-.46,1.25))
cam=bpy.context.object
aim(cam)
cam.data.type='ORTHO'
cam.data.ortho_scale=1.02
scene.camera=cam
for pos,power,size in [((.0,-.36,.84),25,.7),((-.4,.42,.60),14,.55)]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    light=bpy.context.object
    light.data.energy=power
    light.data.size=size
    aim(light)
scene.world=bpy.data.worlds.new('Neutral')
scene.world.color=(.18,.18,.18)
scene.render.engine='CYCLES'
scene.cycles.samples=22
scene.cycles.use_denoising=False
scene.render.resolution_x=1150
scene.render.resolution_y=630
scene.render.resolution_percentage=100
scene.render.filepath=str(preview.resolve())
bpy.ops.render.render(write_still=True)
