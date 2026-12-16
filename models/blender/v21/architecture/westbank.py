"""AEGIS | Manhattan service kit. Blender 4.5 / metres / +Z out, Y up after export."""
from pathlib import Path
import math
from math import sin,cos,pi
import bpy,bmesh
from mathutils import Vector
if not bpy.app.background or bpy.data.filepath:raise RuntimeError('Run in an empty Blender process')
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version=0
folder=Path(__file__).parent
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
palette={}
def material(name,col,metal=.12,rough=.52):
    m=bpy.data.materials.new(name)
    m.use_nodes=True;m.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(col))+(1,)
    m.metallic=metal;m.roughness=rough
    shader=m.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value=m.diffuse_color
    shader.inputs['Metallic'].default_value=metal
    shader.inputs['Roughness'].default_value=rough
    palette[name]=m
    return name
jet=material('Shadow','181b21')
steel=material('Parkerized','404954',.74)
zinc=material('Aluminium','9ba5a6',.72)
gal=material('Galvanized','bdbbb2',.66)
brass=material('Brass','b7915e',.67)
clay=material('Sandstone','d8c6b0')
stone=material('Mortar','958472')
trim=material('Graphite','666b6e',.59)
enamel=material('Enamel','e0ded3')
copper=material('Copper','496a68',.72)
cedar=[material('Cedar '+str(i),c) for i,c in enumerate(('6a4732','997357','885a42','74503e'))]
red=material('Signal','b24827')
glass=material('Mirror','365569',.69,.2)
light=material('Room','ffe2b7')
parts=[];points=[];faces=[];slots=[]
def geom(v,polys,c):
    k=len(points)
    points.extend([(x,-z,y) for x,y,z in v])
    faces.extend(tuple(k+j for j in i) for i in polys)
    if type(c)==str:slots.extend([c]*len(polys))
    else:slots.extend(c)
def member(a,b,w,d,color,cap=True):
    a=Vector(a);b=Vector(b);dy=(b-a).normalized()
    dx=(dy.cross(Vector((0,0,1))) if abs(dy.z)<.95 else Vector((0,1,0)).cross(dy)).normalized()
    dz=dx.cross(dy).normalized()
    pts=[p+dx*h*w*.5+dz*k*d*.5 for p in (a,b) for h,k in [(-1,-1),(-1,1),(1,1),(1,-1)]]
    geom(pts,[(j,(j+1)%4,(j+1)%4+4,j+4) for j in range(4)]+([(0,3,2,1),(4,5,6,7)] if cap else []),color)
def box(x,y,z,w,h,d,c):
    member((x,y,z),(x,y+h,z),w,d,c)
def barrel(x,z,rows,n,c,cap=True):
    a=2*pi/n
    v=[(x+r*cos(a*j),y,z+r*sin(a*j)) for y,r in rows for j in range(n)]
    faces=[];colors=[]
    for i in range(len(rows)-1):
        for j in range(n):
            l=i*n+j;m=i*n+(j+1)%n
            faces.append((l,m,m+n,l+n)); colors.append(c if type(c)==str else c[i] if type(c[i])==str else c[i][j%len(c[i])])
    if cap:
        faces+=[tuple(range(n)),tuple(range(len(v)-n,len(v)))]
        colors+=[colors[0],colors[-1]]
    geom(v,faces,colors)
def freeze(name,p):
    colors=list(dict.fromkeys(slots))
    geo=bpy.data.meshes.new(name)
    geo.from_pydata(points,[],faces)
    for c in colors:geo.materials.append(palette[c])
    geo.polygons.foreach_set('material_index',[colors.index(s) for s in slots])
    bm=bmesh.new();bm.from_mesh(geo);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(geo);bm.free()
    geo.update()
    obj=bpy.data.objects.new(name,geo)
    scene.collection.objects.link(obj)
    parts.append((obj,p));points.clear();faces.clear();slots.clear()
    print(name,sum(len(t.vertices)-2 for t in geo.polygons),'triangles')
# Hooped rooftop cistern with braced steel trestle, draw pipe, hoop bands and ladder.
for d in (-1,1):
    for e in (-1,1):
        box(1.38*d,0,1.38*e,.56,.24,.56,stone)
        member((1.38*d,.18,1.38*e),(1.24*d,2.4,1.24*e),.21,.21,steel)
        member((1.37*d,.42,1.38*e),(-1.25*d,2.24,1.25*e),.093,.084,trim)
        member((1.37*d,.42,1.38*e),(1.25*d,2.24,-1.25*e),.081,.095,steel)
    box(1.24*d,2.31,0,.26,.23,4.63,trim)
    box(0,2.54,1.24*d,4.65,.18,.23,steel)
barrel(0,0,[(2.54,2.15),(2.81,2.15),(2.81,2.03),(6.88,2.03),(6.98,2.21),(7.15,2.21),(7.94,.26),(8,.18)],28,[steel,trim,cedar,trim,steel,zinc,steel])
for y in [2.91,3.21,3.68,4.39,5.36,6.32,6.77]:
    barrel(0,0,[(y,2.051),(y+.075,2.051)],28,steel,False)
barrel(0,.61,[(0,.33),(2.56,.33)],8,trim)
for side in [-1,1]:box(side*.32,0,2.32,.05,7.88,.06,zinc)
for j in range(23):box(0,.29+j*.32,2.31,.65,.045,.053,steel)
for h in [1.32,3.32,4.92,6.71]:box(0,h,2.16,.54,.083,.46,trim)
freeze('Cistern',(-8,-3,0))
# Decagonal air intakes recessed between refrigerant pipes.
box(0,.04,0,3.9,.26,3.9,steel)
box(0,.3,0,3.67,.88,3.67,zinc)
for d in [-1,1]:
    box(d*1.86,.34,0,.074,.72,3.43,jet)
    box(0,.34,d*1.86,3.43,.72,.074,jet)
    for j in range(5):
        h=.36+j*.15
        box(d*1.926,h,0,.061,.083,3.41,trim)
        box(0,h,d*1.926,3.41,.083,.061,trim)
    for e in (-1,1):box(1.78*d,0,1.78*e,.26,1.27,.26,gal)
box(0,1.09,0,3.93,.16,3.93,gal)
barrel(0,0,[(1.22,1.6),(1.48,1.54),(1.48,1.43),(1.26,1.43)],20,[trim,gal,jet])
barrel(0,0,[(1.26,.39),(1.43,.31)],12,zinc)
for j in range(9):
    a=2*pi*j/9
    member((.25*cos(a),1.39,.25*sin(a)),(1.4*cos(a+.35),1.34,1.4*sin(a+.35)),.26,.13,trim)
for d in [-1,1]:box(0,1.44,.47*d,2.92,.048,.045,steel)
freeze('Condenser',(-2,-3,0))

# Lift machinery room on a 12 m-square plinth. Separate bank of air louvres.
box(0,0,0,12,3,12,trim)
for d in (-1,1):
    for axis in (0,1):
        def wall(x,y,z,w,h,a,c):
            if axis:box(d*z,y,x,a,h,w,c)
            else:box(x,y,d*z,w,h,a,c)
        wall(0,.27,6.04,11.63,2.52,.11,steel)
        wall(-1.57,.57,6.12,8.12,1.81,.1,jet)
        for j in range(7):wall(-1.57,.64+j*.245,6.22,8.14,.109,.13,trim)
        for j in range(5):wall(-5.71+2.06*j,.57,6.22,.1,1.91,.16,zinc)
        wall(3.92,.1,6.15,1.75,2.48,.13,gal)
        wall(3.92,.1,6.25,.04,2.49,.085,trim)
        wall(3.92,2.68,6.21,2.2,.12,.51,steel)
        wall(3.92,2.54,6.24,.82,.134,.21,light)
        wall(3.92,0,6.26,2.1,.14,.72,stone)
        wall(5.43,.1,6.13,.14,2.79,.16,brass)
box(0,2.81,0,12.41,.2,12.41,zinc)
box(0,3.01,0,11.87,.05,11.87,steel)
for d in (-1,1):
    for j in range(4):
        box(-3.3+j*2.15,3.06,4.21*d,1.87,.22,1.77,zinc)
        box(-3.3+j*2.15,3.28,4.21*d,1.68,.04,1.56,glass)
freeze('Mechanical',(8,-3,0))
# Steel fire escape. The stair attaches to this landing and meets the next.
box(0,0,.62,3.64,.15,1.26,steel)
for d in (-1,1):
    member((d*1.52,-.88,0),(d*1.52,-.06,1.14),.09,.1,steel)
    box(d*1.76,.14,1.19,.075,1.19,.08,steel)
    box(d*1.76,.14,.07,.075,1.19,.08,steel)
    for h in (.48,1.19):box(d*1.76,h,.63,.079,.077,1.21,trim)
for h in (.42,.87,1.19):box(0,h,1.198,3.58,.075,.069,trim)
for i in range(-4,5):box(i*.319,.08,1.198,.038,1.15,.048,steel)
for z in (.19,.87):
    member((-1.64,.13,z),(1.6,4.13,z),.11,.115,steel)
for i in range(16):box(-1.58+i*.2,.125+.25*i,.536,.242,.051,.77,trim)
member((-1.64,1.08,.94),(1.6,5.08,.94),.061,.066,steel)
for i in range(1,5):box(-1.64+i*.649,.125+i*.802,.94,.045,.96,.045,trim)
freeze('Escape',(-8,6,0))
# Steel-framed apartment terraces with brick infill and inset planter.
box(0,.029,.853,3.97,.18,1.69,clay)
box(0,.23,1.575,3.89,.8,.076,glass)
for d in (-1,1):
    box(d*1.876,.23,.816,.072,.8,1.54,glass)
    box(d*1.894,1.094,.824,.093,.104,1.61,steel)
    for z in (.054,.82,1.571):box(d*1.89,.185,z,.076,.95,.092,steel)
box(0,1.1,1.579,3.89,.096,.095,steel)
for j in range(-1,2):box(1.0*j,.186,1.573,.054,.955,.111,trim)
box(-1.38,.21,.51,.73,.68,.64,stone)
box(-1.38,.89,.51,.67,.22,.59,copper)
freeze('Balcony',(-2,6,0))
# Window AC unit with vents and weather hood.
box(0,.05,.287,1.1,.57,.53,gal)
box(-.121,.146,.561,.728,.377,.049,steel)
for j in range(5):box(-.116,.15+j*.077,.594,.732,.036,.035,zinc)
box(.345,.144,.576,.17,.19,.035,trim)
for d in (-1,1):member((d*.38,.065,.51),(d*.38,-.348,0),.058,.061,steel)
freeze('AirBox',(2,6,0))
# Long fluted pier and spandrel. Four-metre prefab, scaled onto each bay.
box(-1.81,0,.095,.34,4,.21,stone)
for x in (-1.936,-1.815,-1.694):box(x,.11,.214,.054,3.74,.095,clay)
box(0,.12,.137,4,.205,.28,stone)
box(0,.321,.167,4,.107,.342,clay)
box(0,3.58,.096,4,.146,.19,stone)
box(-1.81,3.726,.15,.41,.26,.301,clay)
freeze('Pier',(5,6,0))
# Art Deco stepped cap in brushed zinc and old copper.
box(0,0,0,4.72,3.93,4.72,copper)
box(0,3.92,0,3.81,1.24,3.81,zinc)
box(0,5.15,0,2.71,1.12,2.71,trim)
box(0,6.21,0,1.72,.79,1.72,brass)
for d in (-1,1):
    for axis in (0,1):
        for j in range(-3,4):
            x=j*.63; h=4.62-.21*abs(j)
            if axis:box(x,0,d*2.29,.194,h,.351,gal)
            else:box(d*2.29,0,x,.351,h,.194,gal)
for h in (.19,3.52,4.87):
    w=5.1 if h<4 else 4.23
    box(0,h,0,w,.23,w,brass)
freeze('Cupola',(11,6,0))
bpy.ops.export_scene.gltf(filepath=str(folder/'architecture21.glb'),export_format='GLB',export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
for obj,p in parts:obj.location=p
for scr in bpy.data.screens:
    for area in scr.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.region_3d.view_distance=36
            space.region_3d.view_location=(1,1.4,2.51)
            space.region_3d.view_rotation=Vector((.35,-1,-.61)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(folder/'Westbank.blend'),compress=True)
print('Westbank',len(parts),'modules',(folder/'architecture21.glb').stat().st_size,'bytes')
