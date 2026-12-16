"""Preserve edits in Astoria Street.blend. Export each object in game space."""
from pathlib import Path
import bpy,sys
out=Path(__file__).parent
glb=Path(sys.argv[sys.argv.index('--')+1]).resolve() if '--' in sys.argv else out/'street.glb'
objects=[o for o in bpy.context.scene.objects if o.type=='MESH']
assert {o.name for o in objects}=={'Roastery','Local','Piazza'}
offsets=[(o,o.location.copy()) for o in objects]
try:
    for o,_ in offsets:o.location=(0,0,0)
    bpy.context.view_layer.update()
    assert bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_extras=False,export_cameras=False,export_lights=False,export_apply=True,export_texcoords=False,export_normals=True,export_materials='EXPORT')=={'FINISHED'}
finally:
    for o,xyz in offsets:o.location=xyz
print('Street GLB',glb.stat().st_size)
