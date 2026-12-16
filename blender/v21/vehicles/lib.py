"""AEGIS / Motor pool. Blender 4.5.17, game coordinates metres XYZ, Y up, nose +Z."""
import bpy,math,json,sys
from pathlib import Path
from mathutils import Vector as V, Matrix, Euler
from math import pi,cos,sin,sqrt,atan2
out=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def srgb(a):
    x=a/255
    return x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def color(hex):
    if not isinstance(hex,int): return hex
    return tuple(srgb((hex>>q)&0xff) for q in (16,8,0))+(1.,)
def lerp(a,b,t):return a+(b-a)*t
def clip(x,a=0,b=1):return min(b,max(a,x))
def mix(a,b,t):return tuple(lerp(x,y,t) for x,y in zip(a,b))
def grid(a,b,n):return [lerp(a,b,t/n) for t in range(n+1)]
def between(a,b,x):return clip((x-a)/(b-a))
def calc(table,x):
    if x<=table[0][0]:return table[0][1:]
    for lo,hi in zip(table,table[1:]):
        if x<=hi[0]:return mix(lo[1:],hi[1:],(x-lo[0])/(hi[0]-lo[0]))
    return table[-1][1:]
def rgb(n):return (n,n,n,1.)
X=V((1,0,0));Y=V((0,1,0));Z=V((0,0,1))
paint='paint';glass='glass';trim='trim';wheels='wheels';lamps='lamps'
dark=0x141619;vent=0x080a0c;black=0x20232b;carbon=0x373c43;steel=0x737b81;alloy=0xcad3da;bright=0xf8faf9
rubber=0x202225;tread=0x131619;bronze=0xba8763
window=0x163346;amber=0xfba83d;rear=0xcd1a19;red=0xfd2515;white=0xe6faff
data={};sym=False;warp=None
def part(key):
    global active
    active=key
def put(c,verts,faces,smooth=False,flip=False):
    points,polys,colors,smooths=data.setdefault(active,([],[],[],[]))
    n=len(points)
    if warp:verts=[warp(*v) for v in verts]
    vs=[(x,-z,y) for x,y,z in verts]
    points.extend(vs)
    fs=[tuple(n+i for i in (f[::-1] if flip else f)) for f in faces]
    polys.extend(fs)
    smooths.extend([smooth]*len(fs) if isinstance(smooth,bool) else smooth)
    cl=[color(c)]*len(vs) if not isinstance(c,list) else [color(t) for t in c]
    colors.extend(cl)
    if sym:
        points.extend([(-x,y,z) for x,y,z in vs])
        polys.extend(tuple(len(vs)+j for j in reversed(f)) for f in fs)
        colors.extend(cl)
        smooths.extend(smooths[-len(fs):])
def skin(c,lines,flip=False,smooth=True,closed=False):
    n=len(lines[0])
    assert n>1 and len(lines)>1 and all(len(r)==n for r in lines)
    faces=[]
    for i in range(len(lines)-1):
        for j in range(n-(not closed)):
            a=i*n+j;b=i*n+(j+1)%n
            faces.append((a,b,b+n,a+n))
    put(c,sum(lines,[]),faces,smooth,flip)
def poly(c,points,d):
    v=[V(p) for p in points];n=len(v)
    back=[p+V(d) for p in v]
    fs=[tuple(range(n)),tuple(range(n*2-1,n-1,-1))]
    for j in range(n):
        k=(j+1)%n
        fs.append((k,j,j+n,k+n))
    put(c,v+back,fs,False,(v[1]-v[0]).cross(v[2]-v[0]).dot(V(d))>0)
def box(c,x,y,z,w,h,d,rx=0,ry=0,rz=0):
    a=V((x,y,z));u=X*(w*.5);v=Y*(h*.5);s=Z*(d*.5)
    if rx or ry or rz:
        q=Euler((rx,ry,rz)).to_matrix()
        u=q@u;v=q@v;s=q@s
    quad(c,a,u,v,s)
def quad(c,a,u,v,s):
    put(c,[a+i*u+j*v+k*s for k in (-1,1) for j in (-1,1) for i in (-1,1)],
        [(0,2,3,1),(4,5,7,6),(0,1,5,4),(2,6,7,3),(0,4,6,2),(1,3,7,5)])
def bar(c,a,b,w,h=None):
    a=V(a);b=V(b);s=(b-a)*.5
    if s.length<1.e-6:return
    q=s.to_track_quat('Z','Y')
    quad(c,(a+b)*.5,q@X*(w*.5),q@Y*((w if h==None else h)*.5),s)
def line(c,points,w,h=None):
    for a,b in zip(points,points[1:]):bar(c,a,b,w,h)
def tube(c,a,b,r,n=10,r2=None,caps=True):
    a=V(a);b=V(b);q=(b-a).to_track_quat('Z','Y')
    u=q@X;v=q@Y
    rv=[u*cos(2*pi*i/n)+v*sin(2*pi*i/n) for i in range(n)]
    points=[a+r*d for d in rv]+[b+(r if r2==None else r2)*d for d in rv]
    fs=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]
    sm=[True]*n
    if caps:
        fs.extend([tuple(range(n-1,-1,-1)),tuple(range(n,n*2))]);sm+=[False,False]
    put(c,points,fs,sm)
def oval(c,x,y,z,w,h,d,n=10,m=6):
    pts=[];fs=[]
    for j in range(m+1):
        ang=pi*(j/m-.5);k=cos(ang)
        for i in range(n):
            t=2*pi*i/n
            pts.append((x+w*.5*k*cos(t),y+h*.5*sin(ang),z+d*.5*k*sin(t)))
            if j:
                a=(j-1)*n+i;b=(j-1)*n+(i+1)%n
                fs.append((a,a+n,b+n) if j==1 else (a,b+n,b) if j==m else (a,a+n,b+n,b))
    put(c,pts,fs,True)
def rim(c,path,r,n=8):
    for a,b in zip(path,path[1:]):tube(c,a,b,r,n)
def bevel(c,x,y,z,w,h,d,r=.02):
    # chamfered rectangle parallel to XY, extruded along z
    a=w*.5;b=h*.5;r=min(a*.92,b*.92,r)
    poly(c,[(x+i,y+j,z+d*.5) for i,j in [(-a,-b+r),(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r)]],(0,0,-d))
def bevel_side(c,x,y,z,w,h,d,r=.02):
    a=d*.5;b=h*.5;r=min(a*.92,b*.92,r)
    poly(c,[(x+w*.5,y+j,z+i) for i,j in [(-a,-b+r),(-a+r,-b),(a-r,-b),(a,-b+r),(a,b-r),(a-r,b),(-a+r,b),(-a,b-r)]],(-w,0,0))

