"""AEGIS | Titan 20. Run under Blender --background --factory-startup --python titan.py.
Local coordinates are millimetres, Y up. Save an editable assembled model.
Only starboard and axial modules are shipped. Port is reflected on the rig.
"""
import bpy, bmesh, json, math, sys
from pathlib import Path
from math import cos,sin,pi
from mathutils import Vector, Matrix
folder=Path(__file__).parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
palette=['08070b','363339','be0712','79767a','d9131c','6e0713','050408','7ae2ff','cdfaff','b59c6f','fce6a0','80683c']
R,D,S,E,A,C,V,H,L,B,G,T=range(12)
paint=[]
for i,col in enumerate(palette):
    m=bpy.data.materials.new(str(i))
    m.use_nodes=True
    m.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(col))+(1,)
    m.metallic=[.15,.82,.77,.89,.75,.73,.11,.32,.21,.79,.83,.88][i]
    m.roughness=[.6,.41,.26,.23,.21,.28,.66,.16,.17,.27,.25,.35][i]
    s=m.node_tree.nodes.get('Principled BSDF')
    s.inputs['Base Color'].default_value=m.diffuse_color
    s.inputs['Metallic'].default_value=m.metallic
    s.inputs['Roughness'].default_value=m.roughness
    if i in (H,L):
        s.inputs['Emission Color'].default_value=m.diffuse_color
        s.inputs['Emission Strength'].default_value=3
    paint.append(m)
batches={}
def bind(joint,track='fixed',tier=0):
    global part
    part=(joint,track,tier)

def put(verts,faces,mats,smooth=True):
    points,polys,ids,sm=batches.setdefault(part,([],[],[],[]))
    n=len(points)
    points.extend([(x*.001,-z*.001,y*.001) for x,y,z in verts])
    polys.extend(tuple(n+i for i in f) for f in faces)
    ids.extend([mats]*len(faces) if isinstance(mats,int) else mats)
    sm.extend([smooth]*len(faces) if isinstance(smooth,bool) else smooth)

def sleeve(mat,sections,n=18):
    # y, radius x, radius z, centre x, centre z
    rings=[]
    for row in sections:
        y,x,z,c,d=(list(row)+[0,0])[:5]
        rings.append([(c+x*cos(2*pi*i/n),y,d+z*sin(2*pi*i/n)) for i in range(n)])
    sweep(rings,mat)
def sweep(rings,mat):
    n=len(rings[0]); end=n*(len(rings)-1)
    faces=[];ms=[]
    for j in range(len(rings)-1):
        for i in range(n):
            a=j*n+i;b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
            ms.append(mat[j] if type(mat)==list else mat)
    faces.extend([tuple(range(n)),tuple(range(end,end+n))])
    put(sum(rings,[]),faces,ms+[ms[0],ms[-1]],[True]*len(ms)+[False,False])
def disc(axis,center,sections,mats,n=20):
    def ring(d,r):
        verts=[]
        for i in range(n):
            u,v=r*cos(2*pi*i/n),r*sin(2*pi*i/n)
            p=(d,u,v) if axis=='x' else (u,v,d)
            verts.append(tuple(a+b for a,b in zip(center,p)))
        return verts
    sweep([ring(*p) for p in sections],mats)

def plate(mat,grid,inset,rim=None,step=1.1,back=None):
    """Crowned hard-surface panel with a rolled perimeter and a sealed return."""
    grid=[[Vector(p) for p in row] for row in grid]
    h=len(grid);w=len(grid[0])
    assert all(len(r)==w for r in grid)
    points=sum(grid,[])
    n=len(points)
    border=(list(range(w))+list(range(w*2-1,n,w))+
            list(range(n-2,n-w-1,-1))+list(range(n-2*w,0,-w)))
    inner=Vector(inset)
    faces=[];ms=[];sm=[]
    def quad(face,m,smooth=True):
        faces.append(face);ms.append(m);sm.append(smooth)
    # Cap is a rectangular patch. Its edge folds onto a separate hard flank.
    points+= [p+inner for p in points]
    for j in range(h-1):
        for i in range(w-1):
            t=j*w+i
            q=[t,t+1,t+1+w,t+w]
            quad(q,mat)
            quad([v+n for v in q],back if back!=None else mat)
    if step>0:
        wall=inner.normalized()*step
        edge=[p for p in points[:n]]
        for k,t in enumerate(border):
            p=edge[t];a=edge[border[k-1]]-p;b=edge[border[(k+1)%len(border)]]-p
            tangent=(b.normalized()-a.normalized()).normalized()
            if a.normalized().dot(b.normalized())<-.7:
                t2=t+w if t<w else t-w if t>=n-w else t+1 if t%w==0 else t-1
                u=edge[t2]-p
                u=(u-tangent*tangent.dot(u)).normalized()
            else:
                u=(a.normalized()+b.normalized()).normalized()*1.25
            points[t]=p+u*step
            points.append(p+wall)
    for k,i in enumerate(border):
        l=(k+1)%len(border);j=border[l]
        if step:
            a=2*n+k;b=2*n+l
            quad([i,j,b,a],rim if rim!=None else mat,False)
        else:
            a=i;b=j
        quad([a,b,j+n,i+n],back if back!=None else mat,False)
    put(points,faces,ms,sm)
def flip(grid,sign):
    return [[(x*sign,y,z) for x,y,z in row] for row in grid]
def pair(grid):
    return [list(reversed(row[1:]))+r for row,r in zip(flip(grid,-1),grid)]
def ribbon(m,a,b,off,inside):
    plate(m,[a,b],inside,step=off)

def collection(name):
    col=bpy.data.collections.new(name)
    scene.collection.children.link(col)
    return col
def object_mesh(name,points,faces,ids,smoothing,reorient=True):
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(points,[],faces)
    for m in paint: geo.materials.append(m)
    geo.polygons.foreach_set('material_index',ids)
    geo.polygons.foreach_set('use_smooth',smoothing)
    if reorient:
        bm=bmesh.new()
        bm.from_mesh(geo)
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        if any(not e.is_manifold for e in bm.edges): raise ValueError('Open panel '+name)
        bm.to_mesh(geo)
        bm.free()
    geo.update()
    return bpy.data.objects.new(name,geo)
