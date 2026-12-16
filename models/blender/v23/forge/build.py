from pathlib import Path
src=Path(__file__).resolve().parent
def run(file):
    p=src/file
    exec(compile(p.read_text(encoding='utf-8-sig'),str(p),'exec'),globals())
run('shared.py')
run('profile.py')
manta();citadel();comet()
parts=[]
for (tag,_,tier),data in batches.items():
    o=object_mesh(tag,*data)
    scene.collection.objects.link(o)
    o.select_set(True)
    parts.append(o)
    print(tag,len(o.data.vertices))
bpy.ops.export_scene.gltf(filepath=str(src/'rig23.glb'),export_format='GLB',use_selection=True,
    export_yup=True,export_animations=False,export_cameras=False,export_lights=False,
    export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
print('GLB written',(src/'rig23.glb').stat().st_size)
if (src/'stage.py').is_file():run('stage.py')
