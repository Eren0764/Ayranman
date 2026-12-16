"""Local art source for AEGIS. blender -b --factory-startup --python fleet33.py -- --render
Loft guide cages and animation samples come from fleet33-models.js. Rebuilds the
editable keyed collection and exports the same split normals and material slots
for every near and far object as a packed, network-free WebGL mesh bank.
"""
import bpy,bmesh,subprocess,sys,math,base64,json,struct
from pathlib import Path
from mathutils import Matrix,Vector
from math import sin,cos,pi

project=Path(__file__).resolve().parent
directory=project.parent/'blender/v33-refit/fleet'
directory.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.frame_end=96
scene.render.fps=24
scene.render.resolution_x=964
scene.render.resolution_y=602
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.cycles.use_denoising=True
scene.cycles.max_bounces=3
scene.world=bpy.data.worlds.new('Overcast')
scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.24,.301,.395,1)
scene.view_settings.look='AgX - Medium High Contrast'
scene.view_settings.exposure=.22
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.105,.129,.19,1)
scene.render.resolution_x=968
scene.render.resolution_y=664
bpy.context.preferences.filepaths.save_version=0
C=Matrix.Rotation(math.pi/2,4,'X')
Ci=C.inverted()
node="""
import * as T from 'three'
import {buildUnit,poseUnit,channelCount} from '../../src/fleet33-models.js'
const fleet={}
for(let kind of ['capital','bike','fighter','spear','blade','archer']){
  const u={kind,speed:0,seed:1.55,damage:0}
  const keys=[]
  for(let f=0;f<=96;f+=3){
    u.damage=f<36?0:f<54?.38:.66
    u.attack=f<15||f>=42?0:(f-15)/27
    u.speed=f>48?4:0
    const bones=Array.from({length:channelCount},()=>new T.Matrix4)
    poseUnit(bones,u,f/24,0,f*10/24)
    keys.push(bones.map(m=>m.elements))
  }
  fleet[kind]={detail:buildUnit(kind,true),distance:buildUnit(kind,false),keys}
}
console.log(JSON.stringify(fleet))
"""
source=json.loads(subprocess.check_output(['node','--input-type=module','-e',node],cwd=project))
import runpy
forge=runpy.run_path(str(project/'fleet33-forge.py'))
masters={}
materials={}
def material(rgb,l,m):
    if l:
        l=round(l*.76,3)
        m=.32
    else:
        lum=sum(rgb)/3
        rgb=[max(0,min(1,(c*.74+.26*lum)*(.68 if lum>.24 else .85))) for c in rgb]
    key=(*rgb,l,m)
    if key in materials:return materials[key]
    mat=bpy.data.materials.new(('Glow' if l else 'Alloy')+' '+''.join('%02x'%round(c*255) for c in rgb))
    mat.use_nodes=True
    mat.diffuse_color=(*rgb,1)
    mat['intensity']=l
    mat['polish']=m
    bs=mat.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=mat.diffuse_color
    bs.inputs['Roughness'].default_value=.62-.455*m
    bs.inputs['Metallic'].default_value=.06+.91*m
    bs.inputs['Coat Weight'].default_value=m*.43
    bs.inputs['Coat Roughness'].default_value=.16
    bs.inputs['Emission Color'].default_value=mat.diffuse_color
    bs.inputs['Emission Strength'].default_value=l
    materials[key]=mat
    return mat
def geo(g,kind,detail,col):
    # Weld the guide strips, retaining shell borders, separate pieces at each pivot.
    meshes={}
    for i in range(0,len(g['idx']),3):
        triangle=g['idx'][i:i+3]
        v=triangle[0]*3
        k,l,m=g['part'][v:v+3]
        pts,faces,tints=meshes.setdefault(k,({},[],[]))
        face=[]
        for j in triangle:
            x,y,z=g['pos'][3*j:3*j+3]
            q=(round(x,6),round(-z,6),round(y,6))
            face.append(pts.setdefault(q,len(pts)))
        if len(set(face))<3:continue
        faces.append(face)
        tints.append(material(g['tint'][v:v+3],l,m))
    if detail:forge['parts'](kind,meshes,material)
    ret=[]
    for k,(pts,faces,tints) in meshes.items():
        name=kind+' / '+str(k).zfill(2)
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(list(pts),[],faces)
        slots={}
        for poly,m in zip(mesh.polygons,tints):
            if m not in slots:
                slots[m]=len(slots);mesh.materials.append(m)
            poly.material_index=slots[m]
        bm=bmesh.new()
        bm.from_mesh(mesh)
        # Reconstruct quads from the loft cage, preserving facets on fluted edges.
        bmesh.ops.join_triangles(bm,faces=list(bm.faces),cmp_materials=True,angle_face_threshold=.415,angle_shape_threshold=.89)
        if detail:forge['bevel'](bm,kind)
        for f in bm.faces:f.smooth=True
        for e in bm.edges:
            e.smooth=e.is_manifold and e.calc_face_angle()<1.29 and len({f.material_index for f in e.link_faces})==1
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj=bpy.data.objects.new(name,mesh)
        col.objects.link(obj)
        obj['channel']=k
        ret.append(obj)
    if detail:forge['cavity'](ret,kind)
    return ret
def keyed(obj,keys):
    obj.rotation_mode='QUATERNION'
    for i,key in enumerate(keys):
        data=key[obj['channel']]
        m=Matrix([data[j:j+4] for j in range(0,16,4)]).transposed()
        obj.matrix_basis=C@m@Ci
        for path in ('location','rotation_quaternion','scale'):
            obj.keyframe_insert(data_path=path,frame=i*3+1)
def pack(objects):
    # 6 bytes position + 3 bytes normal + palette/pivot + unsigned 16-bit indices.
    points={};indices=[];palette={}
    for ob in objects:
        mesh=ob.data
        ao=mesh.color_attributes.get('Cavity')
        channel=ob['channel']
        mesh.calc_loop_triangles()
        for t in mesh.loop_triangles:
            mat=mesh.materials[t.material_index]
            tint=tuple(round(c*65535) for c in mat.diffuse_color[:3])
            dye=palette.setdefault((*tint,round(mat['intensity']*32),round(mat['polish']*255)),len(palette))
            for v,loop in zip(t.vertices,t.loops):
                p=mesh.vertices[v].co
                n=mesh.corner_normals[loop].vector
                row=(round(p.x*axis),round(p.z*axis),-round(p.y*axis),round(n.x*127),round(n.z*127),-round(n.y*127),dye,channel)
                if ao:row+=(round(255*ao.data[v].color[0]),)
                indices.append(points.setdefault(row,len(points)))
    wide=len(points)>=65535
    print(kind,lod,len(points),len(indices)//3,len(palette),flush=True)
    assert len(palette)<=256
    b=bytearray(struct.pack('<HHH',min(len(points),65535),len(palette),axis))
    if wide:b.extend(struct.pack('<I',len(points)))
    for p in palette:b.extend(struct.pack('<HHHBB',*p))
    for p in points:b.extend(struct.pack('<hhhbbbBB'+('B' if ao else ''),*p))
    b.extend(struct.pack(('<%dI' if wide else '<%dH')%len(indices),*indices))
    return base64.b64encode(b).decode()
result={}
for kind,info in source.items():
    axis=800 if kind=='capital' else 3800 if kind=='fighter' else 9200
    col=bpy.data.collections.new(kind.title())
    scene.collection.children.link(col)
    masters[kind]=col
    for lod in ['distance','detail','hero']:
        objects=geo(info['detail' if lod=='hero' else lod],kind,lod=='hero',col)
        result[kind+('_far' if lod=='distance' else '_hero' if lod=='hero' else '')]=pack(objects)
        for obj in objects:
            if lod!='hero':
                mesh=obj.data
                bpy.data.objects.remove(obj,do_unlink=True)
                bpy.data.meshes.remove(mesh)
            else:
                keyed(obj,info['keys'])
    col.hide_render=True
    col.hide_viewport=kind!='capital'
text='// Generated in local Blender. Rebuild with fleet33.py.\nexport const hulls='+json.dumps(result,indent=1)+'\n'
(directory/'fleet33-data.js').write_text(text,encoding='utf8')
bank=project.parent/'generated/fleet33-data.js'
if not bank.exists() or bank.read_text(encoding='utf8')!=text:
    bank.write_text(text,encoding='utf8')
cam=bpy.data.objects.new('Inspection',bpy.data.cameras.new('Studio'))
scene.collection.objects.link(cam);scene.camera=cam
cam.data.lens=55
def lamp(name,light,rot,color):
    l=bpy.data.lights.new(name,'SUN')
    l.energy=light;l.angle=.12;l.color=color
    obj=bpy.data.objects.new(name,l)
    scene.collection.objects.link(obj)
    obj.rotation_euler=rot
lamp('Warm sunlight',4.6,(.87,-.71,-.19),(1,.83,.62))
lamp('Blue edge',5.9,(-1,-.52,.62),(.56,.68,1))
lamp('Fill',2.4,(1,.86,.27),(.86,.95,1))
def view(kind,frame,name,eye,target):
    for k,c in masters.items():
        c.hide_render=k!=kind
        c.hide_viewport=k!=kind
    scene.frame_set(frame)
    scale={'capital':32,'fighter':5,'bike':1.7}.get(kind,1)
    for i,coords in enumerate([(-2.2,-2.5,4.2),(3.8,1.7,1.4),(-2.1,2.4,.15)]):
        lampName='Lightbox'+str(i)
        if lampName not in scene.objects:
            l=bpy.data.lights.new(lampName,'AREA');obj=bpy.data.objects.new(lampName,l);scene.collection.objects.link(obj)
        obj=scene.objects[lampName];l=obj.data
        obj.location=Vector(coords)*scale
        l.energy=(241,304,145)[i]*scale*scale
        l.shape='RECTANGLE';l.size=scale*3.1;l.size_y=scale*.548
        obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
    cam.location=C@Vector(eye)
    cam.rotation_euler=(C@Vector(target)-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(directory/(name+'.png'))
    if '--render' in sys.argv or name in sys.argv:bpy.ops.render.render(write_still=True)
view('spear',1,'Sentinel',(-4.53,2.52,-6.83),(0,1.477,-.19))
view('spear',29,'Strike',(5.6,2.1,-6.91),(0,1.33,-.91))
view('spear',67,'Stride',(6.28,1.9,-5.24),(0,1.388,-.19))
view('archer',28,'Quiver',(-4.53,2.52,-6.83),(0,1.477,-.19))
view('blade',28,'Talon',(-4.53,2.52,-6.83),(0,1.477,-.19))
view('bike',1,'Drift',(5.2,2.11,-5.56),(0,.03,0))
view('fighter',1,'Pursuit',(-15,8.7,-16.3),(0,.02,0))
view('capital',46,'Mask-shed-I',(31,5,-58),(0,0,-33))
view('capital',66,'Mask-shed-II',(31,5,-58),(0,0,-33))
view('capital',73,'Mask-off',(26,.74,-53),(0,-1.7,-33))
view('capital',1,'Mask-on',(26,.74,-53),(0,-1.7,-33))
view('capital',28,'Turn',(-43,143,-72),(0,0,-1.5))
view('capital',1,'Fleet',(84,36,-84),(0,0,-1.5))
bpy.ops.wm.save_as_mainfile(filepath=str(directory/'Fleet33.blend'),compress=True)
print('Exported packed mesh bank',len(text))
