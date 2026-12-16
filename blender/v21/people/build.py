"""AEGIS | People 21 • local rest-pose modules authored in millimetres, Y up, face +Z.
Blender 4.5 in a fresh background session. Open the saved file for the lineup.
Export scenes are not embedded game code or animation samples."""
import bpy,bmesh,math,sys
from math import cos,sin,pi
from pathlib import Path
from mathutils import Vector,Matrix
root=Path(__file__).parent
if not bpy.app.background or bpy.data.filepath:raise RuntimeError('Use --background --factory-startup')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def load(s):
    f=root/(s+'.py');exec(compile(f.read_text(encoding='utf8'),str(f),'exec'),globals())

# A/B/C/D identify the four independently dyed fabrics on each mesh. F is a
# fixed material and E an HDR trim, respectively. Matching .blend materials
# are assigned *after* export so geometry can be shared across the wardrobe.
groups={}
def module(name):
    global current
    current=groups.setdefault(name,([],[],[],[]))
def surface(vertices,faces,col,smooth=True):
    points,indices,mats,shades=current;o=len(points)
    points.extend((x*.001,-z*.001,y*.001) for x,y,z in vertices)
    indices.extend(tuple(i+o for i in f) for f in faces)
    mats.extend(col if type(col)==list else [col]*len(faces))
    shades.extend(smooth if type(smooth)==list else [smooth]*len(faces))
    assert len(indices)==len(mats)==len(shades)
def skin(c,rings,smooth=True):
    n=len(rings[0]);f=[];m=[];s=[]
    assert all(len(r)==n for r in rings)
    for i in range(len(rings)-1):
        for j in range(n):
            a=n*i+j;b=n*i+(j+1)%n
            f.append((a,b,b+n,a+n))
            m.append(c[i] if isinstance(c,list) else c)
            s.append(smooth[i] if isinstance(smooth,list) else smooth)
    f.extend([tuple(range(n)),tuple(range(n*(len(rings)-1),n*len(rings)))])
    surface(sum(rings,[]),f,m+[m[0],m[-1]],s+[False,False])
def power(q,e):return math.copysign(abs(q)**e,q)
def loom(c,rows,n=12,e=1,fn=None,smooth=True):
    rings=[]
    for i,row in enumerate(rows):
        y,w,d,z,x=(list(row)+[0,0])[:5];ring=[]
        for j in range(n):
            a=2*pi*j/n
            u,v=power(sin(a),e),power(cos(a),e)
            p=(x+u*w,y,z+v*d)
            ring.append(fn(*p,u,v,i) if fn else p)
        rings.append(ring)
    skin(c,rings,smooth)
def oval(c,x,y,z,w,h,d,n=10,l=5,tilt=0,roll=0):
    rings=[]
    for k in range(l):
        a=(k/(l-1)-.5)*2.71
        ring=[]
        for j in range(n):
            b=2*pi*j/n
            X,Y,Z=w*sin(b)*cos(a),h*sin(a),d*cos(b)*cos(a)
            Y,Z=Y*cos(tilt)-Z*sin(tilt),Z*cos(tilt)+Y*sin(tilt)
            ring.append((x+X*cos(roll)-Y*sin(roll),y+Y*cos(roll)+X*sin(roll),z+Z))
        rings.append(ring)
    skin(c,rings)
def panel(c,p,depth=(0,0,-6),edge=None,inset=2,side=None):
    v=[Vector(a) for a in p];N=len(v)
    center=sum(v,Vector())/N
    d=Vector(depth)
    u=[p+(center-p).normalized()*min(inset*1.35,(center-p).length*.4) for p in v]
    t=[p+d.normalized()*min(inset,d.length*.43) for p in v]
    faces=[tuple(range(N)),tuple(range(2*N,3*N))]
    for j in [0,N]:faces.extend((j+i,j+(i+1)%N,j+N+(i+1)%N,j+i+N) for i in range(N))
    surface(u+t+[p+d for p in v],faces,[c,side or c]+[edge or c]*N+[side or c]*N,False)
def badge(c,p,z,d=5,slope=0,edge=None,inset=1.2,side=None):
    panel(c,[(x,y,z-abs(x)*slope) for x,y in p],(0,0,-d),edge,inset,side)
def flank(c,p,x,d=5,edge=None,inset=1.2):
    panel(c,[(x,y,z) for z,y in p],(-d,0,0),edge,inset)
def rod(c,a,b,r,r2=None,n=7):
    u=Vector(a);v=Vector(b);t=(v-u).normalized()
    x=t.orthogonal().normalized();y=t.cross(x)
    skin(c,[[p+(x*sin(2*pi*j/n)+y*cos(2*pi*j/n))*w for j in range(n)] for p,w in [(u,r),(v,r if r2 is None else r2)]])
def disc(c,a,axis,rings,n=12):
    t=Vector(axis).normalized();x=t.orthogonal().normalized();y=t.cross(x);u=Vector(a)
    skin(c,[[u+t*d+(x*sin(2*pi*j/n)+y*cos(2*pi*j/n))*w for j in range(n)] for d,w in rings])
A='Affffff';B='Bffffff';C='Cffffff';D='Dffffff'
a='Aacadb3';b='Badabb1';c='Cabacb3';d='Da9aaaa'
av='A696a73';bv='B676774';cv='C686971';dv='D676973'
F='F282b35';L='Fafb3b9';W='Ff4eee0';O='F10121d';Z='F535667'
load('citizens')
load('patrol')
load('assemble')
