def compact_colors(path):
    # Blender emits floating point RGB for byte-color input. Repack in glTF's
    # native normalized UNSIGNED_SHORT RGBA with less than 1/65535 linear error.
    # Shared views can point to the same aligned byte range in the binary chunk.
    import struct
    blob=path.read_bytes()
    n=struct.unpack_from('<I',blob,12)[0]
    doc=json.loads(blob[20:20+n])
    data=blob[28+n:]
    packed=bytearray()
    remap={}
    color_ids={p['attributes']['COLOR_0'] for m in doc['meshes'] for p in m['primitives']}
    colors={doc['accessors'][i]['bufferView']:doc['accessors'][i] for i in color_ids}
    for key,view in enumerate(doc['bufferViews']):
        offset=view.get('byteOffset',0)
        raw=data[offset:offset+view['byteLength']]
        if key in colors:
            acc=colors[key]
            assert acc['type']=='VEC3' and acc['componentType']==5126 and len(raw)==12*acc['count']
            flat=(struct.pack('<HHHH',round(r*65535),round(g*65535),round(b*65535),65535)
                  for r,g,b in struct.iter_unpack('<fff',raw))
            raw=b''.join(flat)
            acc.update(type='VEC4',componentType=5123,normalized=True)
            assert not ({'min','max'}&set(acc))
            view['byteLength']=len(raw)
        if raw not in remap:
            remap[raw]=len(packed)
            packed+=raw+bytes((-len(raw))%4)
        view['byteOffset']=remap[raw]
    doc['buffers'][0]['byteLength']=len(packed)
    meta=json.dumps(doc,separators=(',',':'),ensure_ascii=False).encode()
    meta+=b' '*((-len(meta))%4)
    header=struct.pack('<4sIIII',b'glTF',2,28+len(meta)+len(packed),len(meta),0x4e4f534a)
    path.write_bytes(header+meta+struct.pack('<II',len(packed),0x004e4942)+packed)

def material(key):
    m=bpy.data.materials.new(name=key)
    m.use_nodes=True
    lit=key==lamps
    bs=m.node_tree.nodes['Principled BSDF']
    bs.inputs['Metallic'].default_value=.48 if key==paint else .24
    bs.inputs['Roughness'].default_value=.14 if key==glass else .25 if key==paint else .41
    vc=m.node_tree.nodes.new('ShaderNodeVertexColor');vc.layer_name='Color'
    m.node_tree.links.new(vc.outputs['Color'],bs.inputs['Base Color'])
    if lit:
        m.node_tree.links.new(vc.outputs['Color'],bs.inputs['Emission Color'])
        bs.inputs['Emission Strength'].default_value=1.5
    return m
materials={}
def objectFor(name,key,chunk):
    points,polys,colors,smooth=chunk
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(points,[],polys)
    geo.polygons.foreach_set('use_smooth',smooth)
    colorLayer=geo.color_attributes.new(name='Color',type='BYTE_COLOR',domain='POINT')
    colorLayer.data.foreach_set('color',[x for p in colors for x in p])
    geo.color_attributes.active_color_index=0
    if key not in materials:materials[key]=material(key)
    geo.materials.append(materials[key])
    geo.update()
    assert len(geo.polygons)>0 and all(all(math.isfinite(x) for x in pt.co) for pt in geo.vertices)
    return bpy.data.objects.new(name,geo)
def build():
    global sym
    poses=[];seq=['sedan','sable','atlas','rescue','skyline']
    recorded={}
    for i,name in enumerate(seq):
        if i>=3 and not 'aircraft' in globals():continue
        layer=bpy.data.collections.new(name)
        scene.collection.children.link(layer)
        for level in range(3 if i<3 else 2):
            data.clear();sym=False
            if i>=3:aircraft(name,level)
            else:car(name,level)
            for key,source in data.items():
                tag=f'{name}__{level}__{key}'
                obj=objectFor(tag,key,source)
                layer.objects.link(obj)
                recorded[tag]=sum(len(p.vertices)-2 for p in obj.data.polygons)
                poses.append((i,name,level,key,obj,layer))
                obj.select_set(True)
    target=out/'vehicles21.glb'
    bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',use_selection=True,
        export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=False,
        export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT',
        export_vertex_color='MATERIAL')
    compact_colors(target)
    for i,name,level,key,obj,layer in poses:
        at=[(-5,-6,0),(.1,-6,0),(5,-6,0),(-6,4,1.67),(7,4,1.49)][i]
        obj.location=at
        if key=='rotor':obj.location+=V((0,-.013,1.85))
        if key=='fan':obj.location+=V((.298,7.413 if i==3 else 6.37,1.364 if i==3 else 1.216))
        if key==paint:
            tone=color([0xffb519,0x0e8fa7,0xf56822][i])
            for px in obj.data.color_attributes['Color'].data:px.color=tone
        if key==wheels:
            second=obj.copy()
            second.location.y-=2.88
            second.name='Front axle '+obj.name
            layer.objects.link(second)
            if level:second.hide_viewport=second.hide_render=True
        obj.select_set(False)
        if level:obj.hide_viewport=obj.hide_render=True
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type=='VIEW_3D':
                space=area.spaces.active
                space.overlay.show_overlays=False
                space.shading.color_type='VERTEX'
                space.shading.show_cavity=True
                space.region_3d.view_distance=26
                space.region_3d.view_location=(0,0,1.08)
                space.region_3d.view_rotation=V((.38,-1,-.41)).to_track_quat('-Z','Y')
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Vehicles.blend'),compress=True)
    (out/'budget.json').write_text(json.dumps(recorded,indent=2))
    print(len(poses),'templates',sum(recorded.values()),'triangles',target.stat().st_size,'bytes')
build()

