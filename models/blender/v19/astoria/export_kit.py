"""Export edits without baking the kit's exploded workbench layout.
Run Blender --background --factory-startup astoria.blend --python-exit-code 1 --python export_kit.py
An optional '-- path/to/export.glb' overrides the game output.
"""
from pathlib import Path
import sys
import bpy

ROOT = Path(__file__).resolve().parent
destination = ROOT / 'astoria.glb'
if '--' in sys.argv:
    destination = Path(sys.argv[sys.argv.index('--') + 1]).resolve()
objects = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH' and ob.get('pitch_m') == 4]
required = set('Window Crest Balcony Parapet Crown Corner Lobby Sconce Portal Marquee Post Awning Beacon Loft Gutter Stair Plant RoofUnit Rupture'.split())
if set(ob.name for ob in objects) != required:
    raise RuntimeError('Check the names and pitch_m keys on the 19 kit objects.')
positions = [(obj,obj.location.copy(),obj.select_get()) for obj in bpy.context.scene.objects]
try:
    bpy.ops.object.select_all(action='DESELECT')
    for obj in objects:
        obj.location = (0,0,0)
        obj.select_set(True)
    bpy.context.view_layer.update()
    result = bpy.ops.export_scene.gltf(
        filepath=str(destination), use_selection=True, export_format='GLB', export_texcoords=False,
        export_normals=True, export_yup=True, export_materials='EXPORT', export_extras=False,
        export_cameras=False, export_lights=False)
    if 'FINISHED' not in result:
        raise RuntimeError('Failed to export the Astoria kit')
finally:
    for obj, loc, selected in positions:
        obj.location=loc
        obj.select_set(selected)
    bpy.context.view_layer.update()
print('ASTORIA',destination,destination.stat().st_size)
