"""Render the optical tracks from the solder side of the GLB; no source photo."""
from pathlib import Path
import sys
import bpy
from mathutils import Vector

source, output = [str(Path(v).resolve()) for v in sys.argv[sys.argv.index('--')+1:]]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=source)
copper=bpy.data.objects['backCopper']
# Give the display-only carrier a neutral green finish for readable contrast.
carrier=bpy.data.objects['body']
carrier.data.materials[0].node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value=(.018,.08,.044,1)
pts=[copper.matrix_world@v.co for v in copper.data.vertices]
# Centre the camera on the whole copper bounding box, not the vertices' mean.
centre=Vector(tuple((min(v[i] for v in pts)+max(v[i] for v in pts))/2 for i in range(3)))
scene=bpy.context.scene
def aim(obj):
    obj.rotation_euler=(centre-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=centre+Vector((.001,-.025,-.070)))
cam=bpy.context.object
aim(cam)
cam.data.type='ORTHO'
cam.data.clip_start=.001
cam.data.ortho_scale=.066
scene.camera=cam
for xyz, energy, size in [((.015,-.022,-.048),.22,.045), ((-.028,.018,-.072),.18,.048)]:
    bpy.ops.object.light_add(type='AREA', location=centre+Vector(xyz))
    light=bpy.context.object
    light.data.energy=energy
    light.data.size=size
    aim(light)
scene.world=bpy.data.worlds.new('Neutral')
scene.world.color=(.18,.18,.18)
scene.render.engine='CYCLES'
scene.cycles.samples=40
scene.cycles.use_denoising=False
scene.render.resolution_x=1500
scene.render.resolution_y=540
scene.render.resolution_percentage=100
scene.render.filepath=output
bpy.ops.render.render(write_still=True)
