import bpy
from mathutils import Vector
from pathlib import Path
import sys

source,target = [Path(a).resolve() for a in sys.argv[sys.argv.index("--")+1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(source))
scene=bpy.context.scene
pts=[o.matrix_world @ Vector(p) for o in scene.objects if o.type=='MESH' for p in o.bound_box]
f=Vector(tuple((min(p[i] for p in pts)+max(p[i] for p in pts))/2 for i in range(3)))
def aim(o): o.rotation_euler=(f-o.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=f+Vector((0.,0.,.075)))
cam=bpy.context.object; cam.rotation_euler=(0.,0.,0.)
cam.data.type='ORTHO';cam.data.ortho_scale=.018;cam.data.clip_start=.001;scene.camera=cam
for vec,e in [((-.007,-.005,.012),.04),((.005,.005,.009),.025)]:
 bpy.ops.object.light_add(type='AREA',location=f+Vector(vec))
 o=bpy.context.object;o.data.energy=e;o.data.size=.02;aim(o)
scene.world=bpy.data.worlds.new('Neutral');scene.world.color=(.16,.16,.16)
scene.render.engine='CYCLES';scene.cycles.samples=40;scene.cycles.use_denoising=False
scene.render.resolution_x=1000;scene.render.resolution_y=850;scene.render.resolution_percentage=100
scene.render.filepath=str(target)
bpy.ops.render.render(write_still=True)
