"""Assemble the same gear as the runtime and give the visor, chest doors
and core editable local animation channels matching the hangar action."""
def empty(name,col,transform):
    o=bpy.data.objects.new(name,None)
    col.objects.link(o)
    o.empty_display_type='PLAIN_AXES';o.empty_display_size=.06
    o.matrix_world=transform
    return o

def paint_set(item):
    palette=[]
    for j,h in enumerate(item['palette']):
        m=paint[j].copy()
        m.name=item['name']+' / '+str(j)
        m.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(h))+(1,)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=m.diffuse_color
        if j in (H,L): p.inputs['Emission Color'].default_value=m.diffuse_color
        palette.append(m)
    return palette

def finish(o,col,palette,master,matrix):
    for j,m in enumerate(palette):
        o.material_slots[j].link='OBJECT';o.material_slots[j].material=m
    if not o.users_collection:col.objects.link(o)
    o.parent=master
    o.matrix_parent_inverse=Matrix.Identity(4)
    o.matrix_basis=matrix

def control(master,track,sign):
    name=master.name+' / '+track+(' L' if sign<0 else ' R' if sign>0 else '')
    anchor=empty(name,master.users_collection[0],Matrix.Identity(4))
    anchor.parent=master
    anchor.rotation_mode='QUATERNION'
    anchor['actuator']=track
    head=track=='Visor'
    base=pose('head' if head else 'spine')
    start,end=(1.57,1.98) if head else (.96,1.38) if track=='Gorget' else (1.23,1.56)
    frames=sorted(set([1,75]+list(range(1,14))+list(range(int(start*30),int((end+.15)*30+2)))))
    for f in frames:
        t=(f-1)/30
        a=min(1,t/.38);u=max(0,min(1,(t-start)/(end-start)))
        k=a*a*(3-2*a)*(1-u*u*(2.25-1.25*u))+.024*sin(min(1,max(0,(t-end)/.085))*pi)
        if head:
            theta=.93*k
            pos=(0,.146*(1-cos(theta))-.068*sin(theta)+.069*k,-.068*(1-cos(theta))-.146*sin(theta)-.043*k-.096*k*(1-k))
            rot=Matrix.Rotation(theta,4,'X')
        else:
            if track=='Gorget':
                pos=(.26*sign*k,.019*k,-.26*k)
                rot=Matrix.Rotation(-.45*sign*k,4,'Y')@Matrix.Rotation(.17*k,4,'X')@Matrix.Rotation(-.24*sign*k,4,'Z')
            else:
                pos=(0,-.015*k,-.24*k)
                rot=Matrix.Rotation(.03*k,4,'X')
        anchor.matrix_basis=base@basis@Matrix.Translation(pos)@rot@basis.inverted()@base.inverted()
        anchor.keyframe_insert('location',frame=f)
        anchor.keyframe_insert('rotation_quaternion',frame=f)
    return anchor

colors={};controllers={}
width=1.46
for i,item in enumerate(catalog,18):
    col=layers[i]
    name=item['name']
    palette=colors[i]=paint_set(item)
    master=empty(name,col,Matrix.Translation(((i-21)*width,0,0))@Matrix.Rotation(pi,4,'Z'))
    master['id']=i
    drivers=controllers[i]={'root':master,'mask':control(master,'Visor',0),'core':control(master,'Core',0),
                        'right':control(master,'Gorget',1),'left':control(master,'Gorget',-1)}
    for proto in originals:
        copy=proto.copy()
        copy.name=name+' · '+proto.name
        port=proto.name.startswith('Port ')
        key='root'
        if proto.name.startswith(('head__eyes__','head__mask__')):key='mask'
        if '__core__' in proto.name:key='core'
        if '__chest__' in proto.name:key='left' if port else 'right'
        finish(copy,col,palette,drivers[key],proto.matrix_basis)
    for j,gear in enumerate(item['gear']):
        p=gear['points'];t=gear['triangles']
        pts=[(x,-z,y) for x,y,z in zip(p[0::3],p[1::3],p[2::3])]
        faces=list(zip(t[0::3],t[1::3],t[2::3]))
        o=object_mesh(name+f' / Drive {j+1}',pts,faces,gear['finish'],[False]*len(faces),False)
        finish(o,col,palette,master,Matrix.Identity(4))
for o,i,tag in attachments:
    o.select_set(False)
    o['runtime_tag']=o.name
    base=pose('head' if tag in ('head','mask') else 'spine')
    drivers=controllers[i]
    finish(o,layers[i],colors[i],drivers['mask' if tag=='mask' else 'right' if tag=='chest' else 'root'],base)
    clone=o.copy()
    clone.name='Port '+o.name
    finish(clone,layers[i],colors[i],drivers['mask' if tag=='mask' else 'left' if tag=='chest' else 'root'],base@Matrix.Diagonal((-1,1,1,1)))
scene.frame_start=1;scene.frame_end=75;scene.render.fps=30
scene.frame_set(1)
scene.timeline_markers.new('Open',frame=12)
scene.timeline_markers.new('Chest',frame=42)
scene.timeline_markers.new('Core',frame=48)
scene.timeline_markers.new('Visor',frame=60)
scene.timeline_markers.new('Lock',frame=64)
rig=collection('Studio')
def place(data,pos,aim):
    obj=bpy.data.objects.new(data.name,data)
    rig.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return obj
camera=bpy.data.cameras.new('AEGIS 22')
camera.lens=65
scene.camera=place(camera,(0,-19.6,1.54),(0,0,1.01))
def light(name,watts,tint,pos,aim,w,h):
    lamp=bpy.data.lights.new(name,'AREA')
    lamp.energy=watts*.53
    lamp.color=tint
    lamp.shape='RECTANGLE';lamp.size=w;lamp.size_y=h
    place(lamp,pos,aim)
light('Silk',1230,(.91,.96,1),(-1,-3,4.2),(0,0,1.1),11.5,.9)
light('Rim',980,(.55,.7,1),(0,1.3,3.8),(0,0,.79),12,.58)
light('Fill',220,(.83,.9,1),(.1,-3.3,1.3),(0,0,1.1),10,1.2)
light('Reflector',230,(.87,.74,.51),(0,-1.7,.12),(0,0,1.1),10,.36)
for j,x in enumerate([-5.45,-2.14,.36,3.85,5.45]):
    light('Softbox '+str(j),135,(.55,.76,1) if j%2==0 else (1,.81,.56),(x,-1.3,1.57),(x,0,1.18),.18,2.38)
scene.world=bpy.data.worlds.new('Slate')
scene.world.color=(.043,.062,.1)
scene.render.resolution_x=3520;scene.render.resolution_y=920
scene.render.resolution_percentage=100
scene.render.engine='CYCLES'
scene.cycles.samples=12;scene.cycles.use_denoising=True
scene.cycles.max_bounces=4
scene.view_settings.view_transform='AgX';scene.view_settings.look='AgX - Medium High Contrast'
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.region_3d.view_distance=9.14
            space.region_3d.view_location=(0,0,1.02)
            space.region_3d.view_rotation=Vector((.04,1,-.05)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(src/'Aegis-22.blend'),compress=True)
print('Aegis 22',len(attachments),'fittings',len(originals),'parent meshes',(src/'wardrobe.glb').stat().st_size)

