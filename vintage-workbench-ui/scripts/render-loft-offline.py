"""Offline Three geometry composition diagnostic. NOT browser/WebGL verification.
Run with Blender: blender -b --python scripts/render-loft-offline.py -- <export dir>
"""
import bpy, json, sys, math
from pathlib import Path
from mathutils import Matrix, Vector
root=Path(sys.argv[sys.argv.index('--')+1]).resolve()
data=json.loads((root/'scene.json').read_text())
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
scene=bpy.context.scene
scene.render.engine='CYCLES';scene.cycles.samples=48;scene.cycles.use_denoising=False
viewport=data.get('viewport',{'width':1680,'height':960});oversample=2 if viewport['width']<800 else 1
scene.render.resolution_x=viewport['width']*oversample;scene.render.resolution_y=viewport['height']*oversample;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(root/'restoration-loft-offline.png')
scene.world.color=(.23,.25,.23) if data.get('stats',{}).get('decorations',{}).get('lamp',True) else (.018,.025,.04)
scene.view_settings.view_transform='AgX'
convert=Matrix(((1,0,0,0),(0,0,-1,0),(0,1,0,0),(0,0,0,1)))
def matrix(values):return Matrix([values[i::4] for i in range(4)])
materials=[]
for info in data['materials']:
 m=bpy.data.materials.new('material-'+str(info['id']));m.use_nodes=True
 bsdf=m.node_tree.nodes.get('Principled BSDF');bsdf.inputs['Base Color'].default_value=(*info['color'],1)
 bsdf.inputs['Roughness'].default_value=info['roughness'];bsdf.inputs['Metallic'].default_value=info['metalness']
 bsdf.inputs['Emission Color'].default_value=(*info['emission'],1);bsdf.inputs['Emission Strength'].default_value=info['emissionStrength']
 bsdf.inputs['Alpha'].default_value=info['opacity']
 if info['texture']:
  tex=m.node_tree.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(root/info['texture']),check_existing=True)
  multiply=m.node_tree.nodes.new('ShaderNodeMixRGB');multiply.blend_type='MULTIPLY';multiply.inputs[0].default_value=1;multiply.inputs[2].default_value=(*info['color'],1)
  m.node_tree.links.new(tex.outputs['Color'],multiply.inputs[1]);m.node_tree.links.new(multiply.outputs[0],bsdf.inputs['Base Color'])
  alpha=m.node_tree.nodes.new('ShaderNodeMath');alpha.operation='MULTIPLY';alpha.inputs[1].default_value=info['opacity'];m.node_tree.links.new(tex.outputs['Alpha'],alpha.inputs[0]);m.node_tree.links.new(alpha.outputs[0],bsdf.inputs['Alpha'])
  if info.get('unlit',False):
   m.node_tree.links.new(multiply.outputs[0],bsdf.inputs['Emission Color']);bsdf.inputs['Emission Strength'].default_value=.7
  if info['bump']:
   bump=m.node_tree.nodes.new('ShaderNodeBump');bump.inputs['Strength'].default_value=.16;bump.inputs['Distance'].default_value=.025
   m.node_tree.links.new(tex.outputs['Color'],bump.inputs['Height']);m.node_tree.links.new(bump.outputs['Normal'],bsdf.inputs['Normal'])
 materials.append(m)
for i,info in enumerate(data['meshes']):
 points=list(zip(*[iter(info['positions'])]*3));indices=info['indices'] or list(range(len(points)));faces=list(zip(*[iter(indices)]*3))
 mesh=bpy.data.meshes.new(info['name']+str(i));mesh.from_pydata(points,[],faces);mesh.update()
 uv=mesh.uv_layers.new(name='UVMap')
 for loop in mesh.loops:
  index=loop.vertex_index*2
  if index+1<len(info['uv']):uv.data[loop.index].uv=info['uv'][index:index+2]
 try:
  normals=list(zip(*[iter(info['normals'])]*3));mesh.normals_split_custom_set_from_vertices(normals)
 except Exception:pass
 for poly in mesh.polygons:poly.use_smooth=True
 obj=bpy.data.objects.new(info['name'],mesh);bpy.context.collection.objects.link(obj);obj.matrix_world=convert@matrix(info['matrix']);obj.data.materials.append(materials[info['material']])
for i,info in enumerate(data['lights']):
 if info['type']=='HemisphereLight':continue
 kind='SUN' if info['type']=='DirectionalLight' else 'POINT'
 lamp=bpy.data.lights.new('light-'+str(i),kind);lamp.color=info['color']
 lamp.energy=info['intensity']*(1 if kind=='SUN' else 20)
 if kind=='SUN':lamp.angle=.14
 else:lamp.shadow_soft_size=.14
 obj=bpy.data.objects.new(lamp.name,lamp);bpy.context.collection.objects.link(obj);obj.location=convert@Vector(info['position']);obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('camera');obj=bpy.data.objects.new('camera',cam);bpy.context.collection.objects.link(obj);scene.camera=obj
obj.matrix_world=convert@matrix(data['camera']['matrix']);cam.type='PERSP';cam.sensor_fit='HORIZONTAL';cam.lens_unit='FOV';cam.angle=2*math.atan(math.tan(math.radians(data['camera']['fov']/2))*data['camera']['aspect'])
cam.clip_end=60
bpy.ops.wm.save_as_mainfile(filepath=str(root/'restoration-loft-offline.blend'))
bpy.ops.render.render(write_still=True)
