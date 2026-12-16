import bpy, math
from math import cos,sin,pi
from mathutils import Vector
from pathlib import Path
out=Path(__file__).parent
glb=out/'district20.glb'
# Work in a dedicated blank Blender instance only.
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
mats=[]
def mat(name,code,metal=0.0,rough=.48):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    srgb=[int(code[i:i+2],16)/255 for i in [0,2,4]]
    rgba=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in srgb]+[1]
    p.inputs['Base Color'].default_value=rgba
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    m.diffuse_color=rgba
    mats.append(m)
    return len(mats)-1
black=mat('Cast iron','202a31',.6)
rubber=mat('Graphite','141920')
gold=mat('Brushed brass','daa553',.6,.31)
mint=mat('Patina','217266',.18)
dark=mat('Bottle green','103d3b',.15)
off=mat('Linen','ffe9bf')
red=mat('Claret','a3252a')
bright=mat('Vermilion','df492b')
walnut=mat('Walnut','703729')
teak=mat('Teak','c57a45')
steel=mat('Inox','bcc9ca',.8,.22)
frost=mat('Opal','ffe6aa')
blue=mat('Midnight','173f66')
azure=mat('Skyline','4280a0')
v=[]; f=[]; colors=[]
def add(pts,faces,c):
    i=len(v)
    v.extend((x,-z,y) for x,y,z in pts)
    for face in faces:
        f.append([i+n for n in face]);colors.append(c)
def bar(a,b,width,dep,c,n=4,r2=1):
    a=Vector(a);b=Vector(b);t=(b-a).normalized()
    u=t.cross(Vector((0,0,1) if abs(t.z)<.92 else (0,1,0))).normalized()
    w=t.cross(u)
    axes=[(1,1),(-1,1),(-1,-1),(1,-1)] if n==4 else [(cos(i*2*pi/n),sin(i*2*pi/n)) for i in range(n)]
    pts=[p+r*(u*x*width/2+w*z*dep/2) for p,r in ((a,1),(b,r2)) for x,z in axes]
    add(pts,[list(reversed(range(n))),list(range(n,n*2))]+[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)],c)
def box(x,y,z,w,h,d,c):
    bar((x,y-h*.5,z),(x,y+h*.5,z),w,d,c)
def rod(a,b,d,c,n=8,r2=1):
    bar(a,b,d,d,c,n,r2)
def cyl(x,y,z,d,h,c,n=10,r2=1):
    rod((x,y-h/2,z),(x,y+h/2,z),d,c,n,r2)
def mesh(name,offset):
    geom=bpy.data.meshes.new(name)
    geom.from_pydata(v,[],f)
    for m in mats:geom.materials.append(m)
    for face,mid in zip(geom.polygons,colors):face.material_index=mid
    geom.update()
    obj=bpy.data.objects.new(name,geom)
    bpy.context.collection.objects.link(obj)
    obj.location.x=offset
    v.clear();f.clear();colors.clear()
    return obj
