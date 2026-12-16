"""Rebuild the editable street kit and the game's metre-scale indexed meshes.
blender -b --factory-startup --python-exit-code 1 -P paving29.py -- <output directory>
"""
import bpy, math, sys, json
from pathlib import Path
from mathutils import Vector
out=Path(sys.argv[-1])
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
palette={'granite':'9b9891','edge':'b8b6a9','iron':'3c454b','slot':'1e2529','bronze':'d08b37','catseye':'ffe498','glass':'f8faf2','bitumen':'45494d'}
mats={}
for k,h in palette.items():
    m=bpy.data.materials.new(k)
    m.diffuse_color=tuple((int(h[i:i+2],16)/255)**2.2 for i in [0,2,4])+(1,)
    m.metallic=.59 if k in ['iron','bronze'] else .05
    mats[k]=m
kit={}
def box(name,x,y,z,w,d,h,mat,bevel=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x,y,z))
    o=bpy.context.object
    o.name=name
    o.dimensions=(w,d,h)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    o.data.materials.append(mats[mat])
    if bevel:
        b=o.modifiers.new('Machined edge','BEVEL')
        b.width=bevel
        b.segments=1
def export(name,origin):
    data=[[],[],[]]
    group=bpy.data.collections.new(name)
    sc.collection.children.link(group)
    graph=bpy.context.evaluated_depsgraph_get()
    for o in list(sc.collection.objects):
        if o.type!='MESH':continue
        mesh=o.evaluated_get(graph).data
        mesh.calc_loop_triangles()
        offset=len(data[0])//3
        for v in mesh.vertices:
            x,y,z=o.matrix_world@v.co
            data[0].extend(round(10000*f) for f in (x,z,-y))
        for tri in mesh.loop_triangles:
            data[1].extend(i+offset for i in tri.vertices)
            data[2].append(int(palette[o.data.materials[0].name],16))
        group.objects.link(o)
        sc.collection.objects.unlink(o)
        o.location+=Vector(origin)
    kit[name]=data
for i in [-1,1]:
    box('Kerbstone',i,0,.043,1.98,.32,.14,'granite' if i<0 else 'edge',.022)
    box('Gutter',i,.29,.003,1.98,.25,.014,'iron',.005)
export('curb',(0,0,0))
box('Catch basin',0,0,.008,1.05,.59,.026,'slot',.012)
for i in [-1,1]:
    box('Cast frame',0,i*.271,.023,1.035,.05,.035,'iron',.009)
    box('End plate',i*.49,0,.021,.05,.5,.031,'iron')
    for j in [-1,1]:
        box('Pin',i*.49,j*.19,.039,.037,.037,.011,'edge',.004)
for i in range(-7,8):
    box('Crossbar',.063*i,0,.02,.025,.5,.029,'iron')
box('Spline',0,0,.024,.98,.036,.03,'iron')
export('drain',(0,.79,0))
box('Warning tile',0,0,.01,1.38,.49,.027,'bronze',.012)
for i in range(13):
    for j in range(4):
        bpy.ops.mesh.primitive_cylinder_add(vertices=6,radius=.026,depth=.014,location=((i-6)*.103,(j-1.5)*.11,.03))
        bpy.context.object.data.materials.append(mats['catseye'])
export('tactile',(1.92,-.55,0))
box('Road stud',0,0,.013,.162,.126,.041,'iron',.019)
for i in [-1,1]:
    box('Reflector',i*.068,0,.022,.021,.09,.019,'catseye')
export('marker',(0,2.1,0))
for i in [-1,1]:
    box('Joint strip',0,.065*i,.01,3.8,.038,.023,'iron',.006)
for i in range(19):
    box('Finger',i*.2-1.8,.011*(-1)**i,.009,.126,.087,.018,'iron')
export('joint',(0,1.55,0))
# A full city block. The asphalt falls to a narrow drainage channel.
# Border samples sit on grade so an excavated neighbour still shares edges.
ticks=[0,2,4,7.75,8.07,8.84,9.05,9.24,10.05,14,16,52]
ticks+= [104-u for u in ticks[-2::-1]]
verts=[];faces=[];slots=[]
def grade(x,z):
    x,z=min(x,104-x),min(z,104-z)
    t=min(x,z)
    if t<7.75:return -.0017*t
    if t<8.84:return -.026
    if t<9.05:return -.013
    if t<9.24:return .007
    if t<14:return .014
    return 0
for j,z in enumerate(ticks):
    for i,x in enumerate(ticks):
        k=len(verts)
        verts.append((x-52,52-z,grade(x,z)))
        if i and j:
            faces.append((k-len(ticks)-1,k-1,k,k-len(ticks)))
            d=min(x,z,104-ticks[i-1],104-ticks[j-1])
            slots.append(0 if d<8 else 1 if d<=9.05 else 2 if d<16 else 3)
road=bpy.data.meshes.new('104m block profile')
road.from_pydata(verts,[],faces)
street=bpy.data.objects.new('Avenue, gutter and plaza',road)
sc.collection.objects.link(street)
for m in ['bitumen','iron','edge','granite']:road.materials.append(mats[m])
for f,i in zip(road.polygons,slots):f.material_index=i
road.calc_loop_triangles()
kit['block']=[[round(10000*f) for x,y,z in verts for f in (x,z,-y)],[i for tri in road.loop_triangles for i in tri.vertices]]
street.location=(0,64,0)
(Path(__file__).resolve().parents[1] / 'generated' / 'paving29-data.js').write_text('// Blender mesh data in 0.1 mm units. Rebuild with paving29.py.\nexport default '+json.dumps(kit,separators=(',',':'))+'\n')
bpy.ops.object.camera_add(location=(3,-4.8,4.2))
cam=sc.camera=bpy.context.object
cam.rotation_euler=(Vector((0,.6,0))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO'
cam.data.ortho_scale=5.75
bpy.ops.object.light_add(type='AREA',location=(1,-1,4))
bpy.context.object.data.energy=360
sc.world=bpy.data.worlds.new('Studio')
sc.world.color=(.065,.083,.12)
sc.render.engine='CYCLES'
sc.cycles.samples=6
sc.render.resolution_x=960
sc.render.resolution_y=620
sc.render.image_settings.file_format='JPEG'
sc.render.filepath=str(out/'paving.jpg')
sc.render.resolution_percentage=100
bpy.ops.wm.save_as_mainfile(filepath=str(out/'AEGIS-Streets.blend'))
bpy.ops.render.render(write_still=True)

cam.location=(82,-42,118)
cam.rotation_euler=(Vector((0,64,0))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.ortho_scale=225
bpy.ops.object.light_add(type='SUN')
bpy.context.object.data.energy=2.3
sc.render.filepath=str(out/'block.jpg')
bpy.ops.render.render(write_still=True)
