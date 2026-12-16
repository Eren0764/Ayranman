"""Create local-space GLB followed by a posed editable collection for each style."""
scene=bpy.context.scene
def collection(name):
    c=bpy.data.collections.new(name)
    scene.collection.children.link(c)
    return c
source=collection('Local joint modules')
materials={}
def swatch(id):
    if id not in materials:
        m=bpy.data.materials.new(id)
        m.use_nodes=True
        m.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(id[-6:]))+(1,)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=m.diffuse_color
        p.inputs['Roughness'].default_value=.64
        materials[id]=m
    return materials[id]
modules={}
for key,(pts,faces,c,sm) in groups.items():
    geom=bpy.data.meshes.new(key);geom.from_pydata(pts,[],faces)
    palette=list(dict.fromkeys(c))
    for k in palette:geom.materials.append(swatch(k))
    geom.polygons.foreach_set('material_index',[palette.index(v) for v in c]);geom.polygons.foreach_set('use_smooth',sm)
    bm=bmesh.new();bm.from_mesh(geom);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    assert all(e.is_manifold for e in bm.edges),key
    bm.to_mesh(geom);bm.free();geom.update()
    obj=bpy.data.objects.new(key,geom)
    source.objects.link(obj)
    obj.select_set(True);modules[key]=obj
out=root/'people21.glb'
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',use_selection=True,export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
source.hide_viewport=source.hide_render=True
mats={}
def placed(key,dx,part,offset,layer,colors,mirror=False):
    obj=modules[key].copy()
    obj.name=layer.name+' · '+part
    layer.objects.link(obj)
    x,y,z=offset
    obj.location=(dx+x*.001,-z*.001,y*.001)
    if mirror:obj.scale.x=-1
    for slot in obj.material_slots:
        m=slot.material
        kind=m.name[0]
        if kind=='F':continue
        color=colors.get(kind,'ffffff')
        uid=m.name+color
        if uid not in mats:
            cc=tuple(x*y for x,y in zip(m.diffuse_color,swatch('F'+color).diffuse_color))
            mat=m.copy();mat.name=uid;mat.diffuse_color=cc
            node=mat.node_tree.nodes.get('Principled BSDF')
            node.inputs['Base Color'].default_value=cc
            if kind=='E':
                node.inputs['Emission Color'].default_value=cc;node.inputs['Emission Strength'].default_value=3.0
            mats[uid]=mat
        slot.link='OBJECT';slot.material=mats[uid]
    return obj
for i,role in enumerate(['raider','enforcer','wing','warden']):
    layer=collection('Patrol • '+role.title());dx=(i-1.5)*1.32
    colors=dict(A=['b7352d','505263','446488','714039'][i],B='31343d',C=['eee1cc','dc5527','ddddde','da7334'][i],D=['92584b','aeb7bd','558aba','c69758'][i],E='69dafa' if i==2 else 'ff3c24')
    span=235 if not i else 270
    for key in modules:
        tag,part=key.split('__')[:2]
        if tag not in ['unit',role,'frame' if i else 'unit']:continue
        center=part in ('hips','chest','head')
        for s in ([0] if center else [-1,1]):
            x=span if part in ('arm','elbow','fist') else 103
            y=dict(hips=930,chest=1045,head=1555,arm=1402,elbow=1092,fist=801,thigh=930,calf=523,foot=104)[part]
            o=placed(key,dx,part,(x*s,y,0),layer,colors,s<0)
            o.location[1]-=2
for i in range(8):
    layer=collection('City • '+str(i+1));dx=(i-3.5)*.81
    coat=['244e7a','a92c46','c47b36','6e5231','356c6e','bd9b74','4f5180','445166'][i]
    hair=['32231b','b17942','211714','63351e','281814','35231f','7e6653','482819'][i]
    skinTone=['daa180','ac6852','955e42','edb28a','79503b','e9b18f','75462e','c18762'][i]
    accent=['903327','28334f','364353','21635f','f19246','6b3440','ae463c','8d5fa4'][i]
    cloth='34445a' if i%2 else '31313c'
    for key in modules:
        tag,part,*mask=key.split('__')
        if tag!='street' or part=='proxy' or mask and not (int(mask[0]) & (1<<i)):continue
        colors=dict(A=coat,B=skinTone,C=cloth,D=cloth)
        if part=='wardrobe':colors['B']=accent
        if part=='hair':colors.update(A=hair,B=accent)
        if part=='face':colors.update(A=skinTone,B=hair)
        if part in ('thigh','calf'):colors.update(A=cloth)
        if part=='shoe':colors.update(A='323137',C='ccbea6')
        if part=='hand':colors.update(A=skinTone,B=cloth)
        pivots=dict(coat=[(0,916,0)],wardrobe=[(0,916,0)],hair=[(0,1571,29)],face=[(0,1571,29)],thigh=[(82,690,57)],calf=[(82,314,57)],shoe=[(82,89,0)],sleeve=[(207,1185,0),(236,923,19)],hand=[(247,750,31)])
        for k,(x,y,z) in enumerate(pivots[part]):
            for s in ([-1,1] if x else [0]):
                o=placed(key,dx,part,(x*s,y,z),layer,colors,s<0)
                if part=='sleeve':
                    o.rotation_euler.y=s*.105
                    if k==1:o.scale*=.8
                if part=='thigh':o.rotation_euler.x=-.26
                if part=='calf':o.rotation_euler.x=.26
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            v=area.spaces.active
            v.overlay.show_overlays=False
            v.shading.color_type='MATERIAL'
            v.shading.show_cavity=True
            v.region_3d.view_distance=9.0
            v.region_3d.view_location=(0,-1,.91)
            v.region_3d.view_rotation=Vector((.12,1,-.28)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(root/'People.blend'),compress=True)
print('People',len(modules),'modules',out.stat().st_size,'bytes')
