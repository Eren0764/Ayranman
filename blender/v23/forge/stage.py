# Append collections, not a link, so each file remains self-contained.
from mathutils import Vector,Matrix
from math import sin,cos,pi
from pathlib import Path
src=Path(__file__).parent
import json,bpy
scene=bpy.context.scene
with bpy.data.libraries.load(str(src.parent.parent/'v22/forge/Aegis-22.blend'),link=False) as (available,assets):
    assets.collections=[c for c in available.collections if c.startswith(('19 ','20 ','21 ','Studio'))]
layers={}
for col in assets.collections:
    scene.collection.children.link(col)
    if col.name.startswith('Studio'):continue
    layers[col.name.split(' |  ')[-1]]=col
for o in scene.objects:
    if o.type=='CAMERA':scene.camera=o
scene.camera.location=(0,-11.25,1.58)
scene.camera.rotation_euler=(Vector((0,0,1.04))-scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.lens=64
scene.world=bpy.data.worlds.new('Slate')
scene.world.color=(.043,.062,.1)
scene.render.resolution_x=2464;scene.render.resolution_y=992
scene.render.resolution_percentage=100
scene.render.engine='CYCLES'
scene.cycles.samples=10;scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
scene.frame_start=1;scene.frame_end=150;scene.render.fps=30
scene.timeline_markers.new('Suit up',frame=1)
scene.timeline_markers.new('Power on',frame=68)
scene.timeline_markers.new('Open',frame=96)
scene.timeline_markers.new('Boost',frame=114)
scene.timeline_markers.new('Folded',frame=146)
transforms=json.loads((src/'pose.json').read_text(encoding='utf-8'))
basis=Matrix.Rotation(pi/2,4,'X')
def pose(name):
    a=transforms[name]
    return Matrix([a[i:i+4] for i in range(0,16,4)]).transposed()
mapping={'Ram':'elbow','Guard':'wrist','Knuckle':'knuckles','Baffle':'knee','Turbine':'knee','Heel':'boot'}
def track(item):
    return {'Spar':0,'Aileron':1,'Flap':2}.get(item,-1)
def matrix(key,s,deploy,boost):
    if key in mapping:
        local=pose(mapping[key]+str(s))
        move=Matrix.Translation((0,-.021*boost,.008*boost)) if key=='Turbine' else Matrix.Identity(4)
    else:
        local=pose('spine')
        j=track(key)
        move=Matrix.Translation((.139*s,.428,.291))
        if j>=0:
            rest=[-1.304,-1.36,-1.426][j]
            angle=rest+(1.46-j*.2)*deploy-(.24+j*.052)*boost
            move=move@Matrix.Rotation(-s*.033*deploy,4,'Y')@Matrix.Rotation(s*angle,4,'Z')
    return basis@local@move@Matrix.Diagonal((s,1,1,1))@basis.inverted()
for n,x in zip(['Manta','Citadel','Comet'],[-1.53,.61,2.01]):
    master=scene.objects[n]
    master.location.x=x
for proto in parts:
    proto.select_set(False)
    name=next(n for n in layers if proto.name.startswith(n))
    key=proto.name[len(name):]
    for s in [1,-1]:
        o=proto.copy()
        o.name=name+(' / R ' if s==1 else ' / L ')+key
        o['attachment']=key;o['side']=s
        layers[name].objects.link(o)
        for j in range(12):
            o.material_slots[j].link='OBJECT';o.material_slots[j].material=bpy.data.materials[name+' / '+str(j)]
        o.parent=scene.objects[name]
        o.matrix_parent_inverse=Matrix.Identity(4)
        o.rotation_mode='QUATERNION'
        i=max(0,track(key))
        for frame,value,boost in [(1,0,0),(68+2*i,0,0),(93+i,1,0),(101,1,0),(114,1,1),(127,1,.12),(146,0,0),(150,0,0)]:
            o.matrix_basis=matrix(key,s,value,boost)
            o.keyframe_insert('location',frame=frame)
            o.keyframe_insert('rotation_quaternion',frame=frame)
    bpy.data.objects.remove(proto,do_unlink=True)
scene.frame_set(96)
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.region_3d.view_distance=5.28
            space.region_3d.view_location=(0,0,1.02)
            space.region_3d.view_rotation=Vector((.04,1,-.05)).to_track_quat('-Z','Y')
bpy.context.view_layer.update()
for o in scene.objects:
    if o.type=='EMPTY' and 'id' in o:print('Rig:',o.name,o.location[:])
print('All',len(scene.objects),'objects')
bpy.ops.wm.save_as_mainfile(filepath=str(src/'Aegis-23.blend'),compress=True)
