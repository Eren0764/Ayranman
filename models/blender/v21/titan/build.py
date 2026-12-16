"""Blender 4.5: --background --factory-startup --python-exit-code 1 --python build.py [-- work-helmet].
Partial work directories only use the previous fittings for previewing a single part."""
from pathlib import Path
import sys
folder=Path(__file__).parent
arg=sys.argv[sys.argv.index('--')+1] if '--' in sys.argv else 'export'
assert '/' not in arg and '\\' not in arg and '..' not in arg
work=folder/arg
out=work/'assets19'
out.mkdir(parents=True,exist_ok=True)
def load(name,env):
    p=folder/(name+'.py')
    exec(compile(p.read_text(encoding="utf-8"),str(p),'exec'),env)
load('shared',globals())
rig=json.loads((folder/'original.json').read_text(encoding='utf-8'))
sets={'helmet':{'head'},'chest':{'spine','collarLeft','collarRight'},'legs':{'hip','thigh','knee','boot'},'arms':{'arm','guard','elbow','wrist','knuckles','tips','distal','thumb','thumbTip','hatch','scoop'}}
single=arg.replace('work-','') if arg.startswith('work-') else None
if single:
    assert single in sets
    load('previous',globals().copy())
for module,owned in sets.items():
    if single and single!=module: continue
    for part in list(batches):
        if part[0] in owned: del batches[part]
    load(module,globals().copy())
    present={k[0] for k in batches}
    if not single: assert not owned-present-{'collarLeft','collarRight'},owned-present
base=collection('01  |  Primary armour')
detail=collection('02  |  Inspection details')
mirror=collection('03  |  Mirrored port fittings')
body=collection('04  |  Pose guides')
export=[]
for (joint,track,tier),data in batches.items():
    if not data[0]:continue
    obj=object_mesh(f'{joint}__{track}__{tier}',*data)
    (detail if tier else base).objects.link(obj)
    obj.select_set(True)
    export.append((joint,obj))
bpy.ops.export_scene.gltf(filepath=str(out/'titan.glb'),export_format='GLB',use_selection=True,
    export_yup=True,export_animations=False,export_cameras=False,export_lights=False,
    export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
basis=Matrix.Rotation(pi/2,4,'X')
def pose(name):
    a=rig['transforms'][name]
    m=Matrix([a[i:i+4] for i in range(0,16,4)]).transposed()
    return basis @ m @ basis.inverted()
for joint,obj in export:
    obj.select_set(False)
    collar=joint in ('collarLeft','collarRight')
    center=joint in ['head','spine','hip']
    obj.matrix_world=pose('spine' if collar else joint if center else joint+'1')
    obj['anchor']=joint
    obj['export_panel']=True
    if not collar and joint!='head':
        clone=obj.copy()
        mirror.objects.link(clone)
        clone.matrix_world=pose(joint if center else joint+'-1') @ Matrix.Diagonal((-1,1,1,1))
        clone.name='Port '+obj.name
        clone['export_panel']=False
        if joint=='hatch': clone.hide_viewport=clone.hide_render=True
    if joint=='hatch':obj.hide_viewport=obj.hide_render=True
if single:
    for source in rig['context']:
        key=source['key'].rstrip('1-')
        if any(joint==key for joint,_ in export) and not (key=='spine' and single!='chest' or key=='knuckles' and single!='arms'):continue
        a=source['position'];idx=source['index']
        pts=[(x,-z,y) for x,y,z in zip(a[0::3],a[1::3],a[2::3])]
        polys=list(zip(idx[::3],idx[1::3],idx[2::3]))
        o=object_mesh('Body '+source['key'],pts,polys,[source['paint'][i] for i in idx[::3]],[True]*len(polys),False)
        o.matrix_world=pose(source['key'])
        body.objects.link(o)
scene=bpy.context.scene
rig=collection('Studio • front row')
def place(data,pos,aim):
    obj=bpy.data.objects.new(data.name,data)
    rig.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return obj
camera=bpy.data.cameras.new('Titan')
camera.lens=54
scene.camera=place(camera,(-1.32, 5.85,1.26),(0,0,1.02))
for name,power,color,size,pos in [
 ('Silk',670,(.86,.92,1),4.4,(3,4,4.7)),
 ('Bounce',410,(1,.82,.60),3.7,(-3.7,2.5,2.4)),
 ('Edge',810,(.64,.77,1),3.2,(0,-1.5,4.2))]:
    lamp=bpy.data.lights.new(name,'AREA')
    lamp.energy=power
    lamp.color=color
    lamp.shape='RECTANGLE'
    lamp.size=size
    lamp.size_y=.7
    place(lamp,pos,(0,0,1))
scene.world=bpy.data.worlds.new('Slate')
scene.world.color=(.075,.1,.15)
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            view=area.spaces.active
            view.overlay.show_overlays=False
            view.shading.color_type='MATERIAL'
            view.shading.show_cavity=True
            view.region_3d.view_distance=2.85
            view.region_3d.view_location=(0,0,1.05)
            view.region_3d.view_rotation=Vector((.4,-1,-.16)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(work/'Titan.blend'),compress=True)
print('Titan 21',len(export),'modules,',(out/'titan.glb').stat().st_size,'bytes')
