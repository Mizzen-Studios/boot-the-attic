"""Render the isolated Atari Rev 16 axial capacitor layout in Blender.

blender -b -t 4 -P render_atari2600_rev16_axials.py -- optical.json study.png study.glb
GLB coordinates are expressed in board-width units; use no fabricated scale.
"""
import json
import math
from pathlib import Path
import sys

import bpy
from mathutils import Vector

source, png, glb = (Path(p).resolve() for p in sys.argv[sys.argv.index("--")+1:])
data = json.loads(source.read_text())
if data.get("target") != "Atari C015519 Rev 16, domestic four-switch component side":
    raise ValueError("Expected pinned Rev 16 placement evidence")

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

def material(name, colour, metallic=0.):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*colour, 1.)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*colour, 1.)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = .39
    return m

board = material('Carrier (no asserted artwork)', (.024,.22,.154))
yellow = material('Pale yellow donor body', (.59,.54,.19))
pink = material('Pink donor body', (.55,.16,.17))
tinned = material('Tinned leads', (.39,.37,.3), .75)
silverish = material('Pale bands, optical colour only', (.28,.27,.2), .75)
red = material('Red band, optical colour only', (.36,.028,.014))
black = material('Dark band, optical colour only', (.016,.013,.012))
brown = material('Brown band, optical colour only', (.14,.064,.025))
grey = material('Grey band, optical colour only', (.17,.16,.19))

# Nominal visual body diameter as depth is a rendering approximation. Ring boundaries
# are positions on the visible bodies, not markings used to infer electrical value.
def rounded_body(part, a, b, radius):
    reference = part['ref']
    length = (b-a).length
    bands = ((.12,.15,grey),(.375,.405,black),(.48,.527,red),(.632,.666,black),(.80,.833,brown)) if reference == 'C244' else (
             (.08,.145,silverish),(.25,.316,silverish),(.47,.53,red),(.655,.704,black),(.815,.86,brown))
    rings = sorted(set((0.,.025,.052,.07,.93,.95,.975,1.) + tuple(x for span in bands for x in span[:2])))
    body_material = pink if reference == 'C244' else yellow
    materials = [body_material, silverish, red, black, brown, grey]
    vertices, faces, indices = [], [], []
    steps = 24
    for t in rings:
        profile = min(1., math.sqrt(max(0., 1. - (max(0.,.07-min(t,1.-t))/.093)**2)))
        for j in range(steps):
            angle = 2.*math.pi*j/steps
            vertices.append(((t-.5)*length, radius*profile*math.cos(angle), radius*profile*math.sin(angle)))
    faces.append(tuple(range(steps-1,-1,-1)))
    indices.append(0)
    for i in range(len(rings)-1):
        mid = (rings[i]+rings[i+1])*.5
        index = next((materials.index(m) for lo,hi,m in bands if lo<=mid<hi),0)
        for j in range(steps):
            k = (j+1)%steps
            faces.append((i*steps+j,i*steps+k,(i+1)*steps+k,(i+1)*steps+j))
            indices.append(index)
    faces.append(tuple((len(rings)-1)*steps+j for j in range(steps)))
    indices.append(0)
    mesh = bpy.data.meshes.new(reference + ' rounded axial package')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    for mat in materials:
        mesh.materials.append(mat)
    for poly, index in zip(mesh.polygons,indices):
        poly.material_index = index
        poly.use_smooth = len(poly.vertices)==4
    body = bpy.data.objects.new(reference + ' axial capacitor',mesh)
    scene.collection.objects.link(body)
    body.location = (a+b)*.5
    body.rotation_euler.z = math.atan2((b-a).y,(b-a).x)
    body['ref'] = reference
    body['capacitanceNf'] = part['capacitanceNf']
    body['bodyAxisAtNativePx'] = [v for xy in part['bodyAxisAtNativePx'] for v in xy]
    body['scope'] = 'XY and projected diameter optical; package depth/height and leads are visualization only.'
    return body

def add_lead(name, a, b, width, body):
    segment = b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=12,radius=width,depth=segment.length,location=(a+b)*.5)
    obj=bpy.context.object
    obj.rotation_euler=segment.to_track_quat('Z','Y').to_euler()
    obj.name=name
    obj.data.materials.append(tinned)
    bpy.context.view_layer.update()
    world = obj.matrix_world.copy()
    obj.parent=body
    obj.matrix_world=world

x0,y0,x1,y1=data['datum']['cornerPx1250']
height=(y1-y0)/(x1-x0)
bpy.ops.mesh.primitive_cube_add(size=1.,location=(0.,0.,-.003))
base=bpy.context.object
base.name='Nominal carrier: no traces, holes or final outline'
base.dimensions=(1.,height,.006)
base.data.materials.append(board)
base['donorSha256']=data['donor']['sha256']
base['scope']='Normalized to donor width. Carrier outline/thickness are visualization only.'
measured=[p for p in data['parts'] if p['meshed']]
if len(measured)!=13 or {p['ref'] for p in data['parts'] if not p['meshed']}!={'C226'}:
    raise ValueError('Expected 13 visible bodies and one occluded C226 evidence entry')
for part in measured:
    def loc(xy,z):
        return Vector((xy[0]-.5,height/2-xy[1],z))
    r=part['projectedDiameterInBoardWidths']*.5
    centre_height=r+.0015
    pads=[loc(xy,.00025) for xy in part['padCentresInBoardWidths']]
    a,b=[loc(xy,centre_height) for xy in part['bodyAxisInBoardWidths']]
    obj=rounded_body(part,a,b,r)
    bpy.context.view_layer.update()
    for i,(pad,top) in enumerate(zip(pads,(a,b)),1):
        # The surface endpoints are observed; lead bend radius and height are not.
        outer=Vector((pad.x+(top.x-pad.x)*.32,pad.y+(top.y-pad.y)*.32,centre_height))
        add_lead(f"{part['ref']} lead {i} visible-span proxy",outer,top,r*.15,obj)
        add_lead(f"{part['ref']} lead {i} height proxy",pad,outer,r*.15,obj)
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_extras=True)

def aim(obj, xyz):
    obj.rotation_euler=(Vector(xyz)-obj.location).to_track_quat('-Z','Y').to_euler()

focus=(0.,.012,0.)
bpy.ops.object.camera_add(location=(.045,-.38,1.18))
camera=bpy.context.object
aim(camera,focus)
camera.data.type='ORTHO'
camera.data.ortho_scale=1.16
scene.camera=camera
for point,energy,size in [((-.16,-.28,.75),45,.64),((.29,.16,.64),37,.57)]:
    bpy.ops.object.light_add(type='AREA',location=point)
    light=bpy.context.object
    light.data.energy=energy
    light.data.size=size
    aim(light,focus)
scene.world=bpy.data.worlds.new('Neutral')
scene.world.color=(.13,.13,.13)
scene.view_settings.exposure = -1.1
scene.render.engine='CYCLES'
scene.cycles.samples=28
scene.cycles.use_denoising=False
scene.render.resolution_x=1250
scene.render.resolution_y=700
scene.render.resolution_percentage=100
scene.render.filepath=str(png)
bpy.ops.render.render(write_still=True)
