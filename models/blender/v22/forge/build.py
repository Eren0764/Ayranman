"""AEGIS 0.22 | Seven exosuits. Run in Blender 4.5 in background mode.
Authoring coordinates: local millimetres Y up. Export in GLB rig pivots.
The previous wardrobe is kept as a literal binary prefix; only the 28 new
articulated half-shells are authored and exported during this operation.
"""
from pathlib import Path
src=Path(__file__).resolve().parent
def run(file):
    p=src/file
    exec(compile(p.read_text(encoding='utf-8-sig'),str(p),'exec'),globals())
run('shared.py')
import hashlib,struct
from mathutils.bvhtree import BVHTree
from functools import lru_cache
catalog=json.loads((src/'models.json').read_text(encoding='utf-8-sig'))[-7:]
roster='Manta Citadel Comet Warden Prism Halcyon Eclipse'.split()
assert [item['name'] for item in catalog]==roster
transforms=json.loads((src/'pose.json').read_text(encoding='utf-8'))
basis=Matrix.Rotation(pi/2,4,'X')
def pose(name):
    a=transforms[name]
    return basis @ Matrix([a[i:i+4] for i in range(0,16,4)]).transposed() @ basis.inverted()
with bpy.data.libraries.load(str(src.parent.parent/'v21/titan/export/Titan.blend'),link=False) as (available,assets):
    assets.objects=available.objects
originals=[o for o in assets.objects if o and o.type=='MESH']
# Cast against the actual scanned surfaces of Titan at the resting pose.
# Recess each return lip into the backing so it remains supported.
def surface(joint):
    verts=[];faces=[]
    for o in originals:
        if not (o.name.startswith(joint+'__') or (joint=='spine' and o.name.startswith('collarRight__'))) or o.name.endswith('__1'):continue
        n=len(verts)
        for v in o.data.vertices:
            x,z,y=v.co
            verts.append((x*1000,y*1000,-z*1000))
        faces.extend([n+i for i in poly.vertices] for poly in o.data.polygons)
    return BVHTree.FromPolygons(verts,faces)
skull=surface('head');torso=surface('spine')
@lru_cache(maxsize=4000)
def zsurf(part,x,y):
    side=1 if part in ('head','spine') else -1
    tree=skull if part in ('head','mask') else torso
    hit=tree.ray_cast((max(.2,x),y,side*320),(0,0,-side),330)[0]
    if hit is None:
        for inset in (3,6,9,12,16,19,24):
            h=tree.ray_cast((max(.2,x-inset),y,side*320),(0,0,-side),330)[0]
            if h is not None:
                print('Outboard lip',part,x,y,inset,round(h.z,2))
                return h.z
        raise ValueError(f'Off shell {part} {x} {y}')
    return hit.z
def mount(module):
    global joint
    joint=module
    bind(f'{index}_{joint}')
def skin(m,grid,rise=5,lip=E,roll=.68,depth=None):
    """Grid of (x,y[,additional relief]) projected onto the local armour."""
    side=1 if joint in ('head','spine') else -1
    pts=[[(x,y,zsurf(joint,x,y)+side*(rise+(k[0] if k else 0))) for x,y,*k in row] for row in grid]
    plate(m,pts,(0,0,-side*(depth if depth else rise+5)),lip,roll,D)
def blade(m,contour,offset,lip=E,roll=.81):
    """Convex panel with hard perimeter and bevel."""
    pts=list(map(Vector,contour))
    n=len(pts)
    c=sum(pts,Vector())/n
    v=Vector(offset);u=v.normalized()
    cap=[p+(c-p).normalized()*min(roll,(p-c).length*.18) for p in pts]
    wall=[p+u*roll for p in pts]
    liner=[p+v for p in pts]
    faces=[tuple(range(n)),tuple(range(2*n,3*n))]
    mats=[m,D]
    for k,j in [(0,lip),(n,C)]:
        for i in range(n):
            a=i+k;b=(i+1)%n+k
            faces.append((a,b,b+n,a+n));mats.append(j)
    put(cap+wall+liner,faces,mats,False)
def cheek(m,g,rise=6,lip=E,roll=.65):
    side=1 if joint in ('head','spine') else -1
    blade(m,[(x,y,zsurf(joint,x,y)+side*(rise+(k[0] if k else 0))) for x,y,*k in g],(0,0,-side*(rise+6)),lip,roll)
def fin(m,x,pts,depth=12,lip=E,roll=.75):
    """Side view, pairs are longitudinal z followed by height y."""
    blade(m,[(x+(k[0] if k else 0),y,z) for z,y,*k in pts],(-depth,0,0),lip,roll)
def dial(x,y,z,r,n=10,rim=A):
    disc('x',(x,y,z),[(-15,r*.91),(-6,r),(-3,r*.96),(-2,r*.81),(-1,r*.69),(-1,r*.47),(2,r*.37),(3,r*.18)], [D,E,rim,T,V,B,H],n)
def halo(m,r,w,a,b,n,dist,center=(0,369),stretch=1):
    """Open sectors around sternum. Angular zero points up."""
    cx,cy=center
    plate(m,[[(cx+rho*sin(a+(b-a)*j/n),cy+rho*cos(a+(b-a)*j/n)*stretch,-dist+rho*.07*sin(a+(b-a)*j/n)**2)
           for j in range(n+1)] for rho in [r,r-w]],(0,0,24),T,.56,D)
def gill(m,x,y,z,run,rise,drop=6,off=0):
    blade(m,[(x,y,z),(x+run,y+rise,z+off),(x+run-1,y+rise-drop,z+off),(x+1,y-drop,z)],(0,0,14),E,.45)
def contour(m,xgrid,ygrid,depth,lip,roll=.67):
    plate(m,[xgrid,ygrid],depth,lip,roll,C)
def dorsal(m,outer,inner,rise=8,lip=E,roll=1.1):
    skin(m,[outer,inner],rise,lip,roll)
def nape(width,ridge,colors):
    mount('head')
    skin(colors[0],[[(1,178),(29,172),(64,161)],[(1,147,ridge*.4),(31,146,ridge*.3),(77,127)],
                    [(1,100,ridge),(29,103,ridge*.53),(67,91)],[(1,77),(24,81),(54,74)]],5,colors[1],1)
    for i,m in enumerate(colors[2:]):
        y=128-i*10
        skin(m,[[(3,y),(width*.61,y+3),(width,y+8)],[(3,y-5),(width*.61,y-2),(width-2,y+2)]],ridge+8,colors[1],.32)
def face(m,edge,brow,lower,accent,thick=7):
    mount('mask')
    skin(m,brow,thick,edge,1)
    skin(accent,lower,thick,edge,.88)
def rails(material,rows,shift=(0,-12,0),lip=E,roll=.8):
    plate(material,rows,shift,lip,roll,D)

run('armour.py')
layers={};attachments=[]
for n,name in enumerate(roster):
    index=18+n
    layers[index]=collection(f'{index+1:02d}  |  {name}')
    batches.clear()
    globals()[name.lower()]()
    assert len(batches)==4
    for (tag,_,tier),data in batches.items():
        o=object_mesh(tag,*data)
        layers[index].objects.link(o)
        o.select_set(True)
        attachments.append((o,index,tag.split('_')[-1]))
        print('Part',o.name,len(o.data.vertices),'verts')
bpy.ops.export_scene.gltf(filepath=str(src/'seven.glb'),export_format='GLB',use_selection=True,
    export_yup=True,export_animations=False,export_cameras=False,export_lights=False,
    export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
run('merge.py')
if '--fittings-only' not in sys.argv:run('stage.py')

