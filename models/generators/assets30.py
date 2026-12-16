"""Rebuild the editable street kit and the game's metre-scale indexed meshes.
blender -b --factory-startup --python-exit-code 1 -P assets30.py -- <output directory>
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

palette.update()
def blade(points,y,width,mat):
    m=bpy.data.meshes.new("Forged")
    n=len(points)
    vs=[(x,y+dy,z) for dy in [0,width] for x,z in points]
    faces=[tuple(range(n)),tuple(reversed(range(n,n*2)))]+[(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    m.from_pydata(vs,[],faces)
    o=bpy.data.objects.new("Blade",m)
    sc.collection.objects.link(o)
    m.materials.append(mats[mat])
    b=o.modifiers.new('Chamfer','BEVEL');b.width=.006;b.segments=2
for i in range(3):
    blade([(0,0),(.18,.09),(.64,.068),(1.4,.15),(1.19,.018),(.25,-.11),(.07,-.07)],0,.044,'edge')
    blade([(.05,.01),(.18,.085),(.74,.057),(1.12,.112),(.52,.008),(.15,-.052)],-.013,.013,'bronze')
    blade([(.19,.012),(.38,.063),(1.07,.088),(.31,.006)],-.022,.01,'glass')
    for j in range(4):box('Vent',.21+j*.038,-.023,.035,.014,.006,.034,'iron',.002)
    export('plume'+str(i),(0,0,.26*i))
blade([(-.04,-.05),(.04,.1),(.38,.31),(.95,.39),(1.45,.29),(.96,.25),(.43,.17),(.17,-.07)],0,.13,'iron')
blade([(0,0),(.37,.28),(.97,.36),(1.34,.3),(.46,.22)],-.03,.19,'bronze')
for j in range(7):
    box('Scale',.41+.115*j,-.05,.246+.06*math.sin(j*.52),.104,.038,.076,'edge',.014)
export('spar',(0,0,.96))
for j in range(3):
    box('Pauldron',0,0,.035*j,.29-.018*j,.36-.017*j,.08,'iron' if j!=1 else 'bronze',.026)
for j in range(6):box('Radiator',0,.042*j-.122,.121,.18,.018,.02,'edge',.005)
export('shell',(-.34,0,.61))
for j in range(7):
    a=j*2*math.pi/7
    box('Channel',.078*math.sin(a),.02,.078*math.cos(a),.052,.59,.049,'iron',.012)
    box('Node',.078*math.sin(a),.322,.078*math.cos(a),.042,.016,.039,'catseye',.006)
for y in [-.18,.16,.24]:
    bpy.ops.mesh.primitive_torus_add(major_radius=.102,minor_radius=.017,major_segments=16,minor_segments=6,location=(0,y,0),rotation=(math.pi/2,0,0))
    bpy.context.object.data.materials.append(mats['bronze'])
export('cascade',(-.34,0,.24))
box('Bracer',0,0,0,.126,.133,.28,'iron',.024)
for j in range(4):box('Band',0,0,-.091+.054*j,.133,.143,.019,'bronze' if j==0 else 'edge',.006)
export('bracer',(-.34,0,.99))
(Path(__file__).resolve().parents[1] / 'generated' / 'assets30-data.js').write_text('export default '+json.dumps(kit,separators=(',',':'))+'\n')
bpy.ops.object.camera_add(location=(1,-5,2))
cam=sc.camera=bpy.context.object
cam.rotation_euler=(Vector((.47,0,.65))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.type='ORTHO';cam.data.ortho_scale=2.6
bpy.ops.object.light_add(type='AREA',location=(1,-2,3))
bpy.context.object.data.energy=120
sc.world=bpy.data.worlds.new('Studio');sc.world.color=(.09,.12,.19)
sc.render.engine='CYCLES';sc.cycles.samples=6
sc.render.resolution_x=960;sc.render.resolution_y=640
sc.render.image_settings.file_format='JPEG'
sc.render.filepath=str(out/'forge.jpg')
sc.render.resolution_percentage=100
bpy.ops.wm.save_as_mainfile(filepath=str(out/'AEGIS-30.blend'))
bpy.ops.render.render(write_still=True)
