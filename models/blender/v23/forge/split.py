"""Create self-contained editable product files from the verified assembly."""
from pathlib import Path
import bpy,json,hashlib
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
src=Path(__file__).parent
out=src/'suits'
out.mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
records={}
for i,name in enumerate(['Manta','Citadel','Comet'],18):
    bpy.ops.wm.open_mainfile(filepath=str(src/'Aegis-23.blend'),load_ui=True,use_scripts=False)
    s=bpy.context.scene
    for col in list(s.collection.children):
        if col.name in ('Studio',f'{i+1:02d}  |  '+name):continue
        for o in list(col.objects):bpy.data.objects.remove(o,do_unlink=True)
        bpy.data.collections.remove(col)
    s.name='AEGIS • '+name
    s.objects[name].location=(0,0,0)
    s.camera.location=(1.68,-5.7,1.55)
    s.camera.data.lens=57 if i==18 else 72
    s.camera.rotation_euler=(Vector((0,0,1.02))-s.camera.location).to_track_quat('-Z','Y').to_euler()
    s.render.resolution_x=1440;s.render.resolution_y=1700
    for o in list(s.objects):
        if o.type=='LIGHT' and abs(o.location.x)>4:bpy.data.objects.remove(o,do_unlink=True)
    for screen in bpy.data.screens:
        for a in screen.areas:
            if a.type!='VIEW_3D':continue
            region=a.spaces.active.region_3d
            region.view_distance=2.63
            region.view_rotation=Vector((-.38,1,-.11)).to_track_quat('-Z','Y')
    bpy.context.view_layer.update()
    dest=out/(name+'.blend')
    bpy.ops.wm.save_as_mainfile(filepath=str(dest),compress=True)
    bpy.ops.wm.open_mainfile(filepath=str(dest),load_ui=True,use_scripts=False)
    s=bpy.context.scene
    parts=[o for o in s.objects if o.type=='MESH']
    addons=[o for o in parts if 'attachment' in o]
    assert len(addons)==(8 if i==18 else 6) and not bpy.data.libraries
    for o in addons:
        assert o.parent.name==name and o.animation_data
        assert all(m.material and m.material.name.startswith(name+' / ') for m in o.material_slots)
    s.frame_set(96)
    spans=[(o.matrix_world@v.co).x for o in addons for v in o.data.vertices]
    assert max(spans)-min(spans)>(2.42 if i==18 else .8 if i==19 else .47)
    if i==18:
        s.frame_set(146)
        folded=[(o.matrix_world@v.co).x for o in addons for v in o.data.vertices]
        assert max(folded)-min(folded)<.9
    for frame in [1,17,75,96,114,146]:
        s.frame_set(frame)
        bpy.context.view_layer.update()
        for o in parts:
            if not o.visible_get():continue
            for v in o.bound_box:
                p=world_to_camera_view(s,s.camera,o.matrix_world@Vector(v))
                assert min(p)>0 and p.x<1 and p.y<1,(name,frame,o.name,p[:])
    records[name]={'objects':len(parts),'sha256':hashlib.sha256(dest.read_bytes()).hexdigest()}
    print('Verified',name,len(parts))
(out/'manifest.json').write_text(json.dumps(records,indent=2))
print('PASS | Three separate Blender scenes')

