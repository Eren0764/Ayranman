def export():
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Meridian.blend'))
    offsets=[(o,o.location.copy()) for o in bpy.context.scene.objects]
    for o,_ in offsets:o.location=(0,0,0)
    bpy.context.view_layer.update()
    try:
        bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_extras=False,export_cameras=False,export_lights=False,export_apply=True,export_texcoords=False,export_normals=True,export_materials='EXPORT')
    finally:
        for o,xyz in offsets:o.location=xyz
    print('AEGIS export OK',glb.stat().st_size)
export()
