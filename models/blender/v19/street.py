"""AEGIS | Astoria street furniture. Coordinates in metres, game +Z is the front."""
import bpy, math
from math import cos,sin,pi
from mathutils import Vector
from pathlib import Path
out=Path(__file__).parent
glb=out/'street.glb'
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
# RIVET • two-axle pushcart, fluted enamel skirting, scalloped cloth awning
box(0,.655,0,3.04,.84,1.51,dark)
for x in [-1.17,1.17]:
    for s in [-1,1]:
        rod((x,.235,.63*s),(x,.235,.8*s),.47,rubber,16)
        rod((x,.235,.8*s),(x,.235,.817*s),.346,gold,16)
        rod((x,.235,.817*s),(x,.235,.825*s),.277,black,16)
        rod((x,.235,.825*s),(x,.235,.84*s),.126,steel,8)
for i in range(-18,19):box(.079*i,.697,.765,.068,.646,.028,mint)
for s in [-1,1]:
    box(s*1.521,.701,0,.041,.644,1.415,mint)
    for z in [-.677,.677]:
        box(s*1.453,1.74,z,.082,1.41,.082,dark)
        box(s*1.453,1.151,z,.123,.14,.123,gold)
        bar((s*1.453,1.94,z),(s*1.077,2.351,z),.055,.052,gold)
    if s>0:
        for y in [.365,1.028]:
            box(0,y,0,3.159,.045,1.609,gold)
    if s>0: box(0,1.08,0,3.25,.078,1.723,teak)
    box(0,1.029,.834*s,3.218,.044,.058,walnut)
    box(0,2.38,.729*s,3.202,.14,.06,dark)
    for i in range(9):cyl((i-4)*.325,2.267,.718*s,.082,.107,frost,7,.74)
box(0,.708,.8,1.46,.546,.076,gold)
box(0,.708,.843,1.421,.505,.023,dark)
box(0,2.494,-.055,3.5,.165,2.14,dark)
for i in range(17):
    x=(i-8)*.206; c=red if i%2==0 else off
    bar((x,2.66,-1.132),(x,2.475,1.097),.206,.073,c)
    box(x,2.401,1.093,.206,.175,.064,c)
    rod((x,2.31,1.064),(x,2.31,1.125),.205,c,12)
# Copper espresso boiler, gauges, cups and coffee tins
box(-.669,1.323,.09,.856,.412,.522,steel)
box(-.669,1.363,.352,.746,.244,.04,black)
for x in [-.91,-.671,-.435]:
    rod((x,1.406,.372),(x,1.406,.396),.085,off)
    bar((x,1.251,.376),(x+.065,1.251,.537),.033,.036,walnut)
    cyl(x,1.596,.033,.116,.128,off)
for x in [.531,.779,.991]:
    cyl(x,1.253,.34,.154,.264,off,9,1.2)
    for y in [1.32,1.356,1.396]:cyl(x,y,.34,.208,.018,red)
cyl(-1.26,1.407,.024,.219,.565,gold)
cyl(-1.26,1.704,.024,.244,.056,black)
box(.622,1.846,-.641,1.023,.958,.08,teak)
box(.622,1.846,-.596,.938,.878,.025,rubber)
box(0,2.849,-.18,2.46,.55,.13,gold)
box(0,2.849,-.099,2.38,.487,.068,dark)
mesh('Roastery',0)
# Small terrace module. Radial panels bend across two rings.
cyl(0,.066,0,.53,.105,black,12,.73)
cyl(0,1.309,0,.061,2.597,teak)
cyl(0,.772,0,.912,.056,walnut,20)
cyl(0,.808,0,.924,.038,off,20)
cyl(0,2.753,0,.109,.2,gold,9,.64)
for i in range(16):
    a=i*2*pi/16;b=a+2*pi/16
    def point(r,y,t):return (r*cos(t),y,r*sin(t))
    coords=[point(r,y,t) for r,y in [(0.01,2.76),(.69,2.615),(1.327,2.26),(1.327,2.119)] for t in (a,b)]
    faces=[(0,1,3,2),(2,3,5,4),(4,5,7,6)]
    add(coords,faces,bright if i%2 else off)
    if i%2==0:rod((0,2.08,0),point(1.307,2.249,a),.022,black,5)
for s in [-1,1]:
    for z in [-.188,.188]:
        bar((s*.52,.012,z),(s*.941,.543,z),.032,.04,dark)
        bar((s*.941,.012,z),(s*.493,.521,z),.032,.04,dark)
        bar((s*.824,.348,z),(s*1.013,1.032,z),.041,.033,dark)
    for i in range(4):box(s*(.55+i*.105),.532,0,.092,.053,.492,teak)
    for i in range(3):box(s*(.934+i*.035),.785+i*.107,0,.038,.085,.477,teak)
    cyl(.293*s,.89,.053,.087,.135,off,8,1.13)
mesh('Piazza',5)
# Riverside local bus stop • rolled canopy, slatted seat, backlit trip planner
box(0,.077,0,6.481,.154,2.249,black)
for x in [-3.02,-1,1,3.02]:
    box(x,1.643,-.877,.146,3.11,.168,dark)
    box(x,.285,-.877,.218,.348,.237,steel)
    bar((x,2.385,-.849),(x,3.041,.758),.101,.086,black)
    box(x,3.068,0,.139,.136,2.305,dark)
for x in [-2.014,0,2.014]:
    box(x,.417,-.421,.125,.506,.633,dark)
    box(x,.767,-.337,.068,.064,.589,black)
    box(x,.678,-.086,.066,.234,.073,black)
for i in range(6):
    box(0,.587,-.194-.095*i,4.511,.079,.081,teak)
    box(0,.749+i*.102,-.746,4.511,.085,.058,teak)
for s in [-1,1]:
    box(3.045*s,1.597,0,.162,2.89,1.939,dark)
    box(3.045*s,1.688,0,.219,2.54,1.677,gold)
    if s>0: box(0,.969,-.873,6.229,.097,.083,steel)
    if s>0: box(0,2.906,-.87,6.229,.171,.111,dark)
    box(0,3.13,1.09*s,6.691,.269,.151,blue)
    box(0,2.961,.621*s,6.358,.049,.104,frost)
    box(0,3.275,1.099*s,6.691,.059,.168,off)
for i in range(-5,5):
    x=i*.225
    bar((0,3.452-x*x*.17,x),(0,3.452-(x+.225)**2*.17,x+.225),6.699,.095,azure if i%2 else blue)
box(-1.811,2.923,1.163,2.739,.524,.105,black)
mesh('Local',11)
def export():
    bpy.ops.wm.save_as_mainfile(filepath=str(out/'Astoria Street.blend'))
    offsets=[(o,o.location.copy()) for o in bpy.context.scene.objects]
    for o,_ in offsets:o.location=(0,0,0)
    bpy.context.view_layer.update()
    try:
        bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_extras=False,export_cameras=False,export_lights=False,export_apply=True,export_texcoords=False,export_normals=True,export_materials='EXPORT')
    finally:
        for o,xyz in offsets:o.location=xyz
    print('AEGIS export OK',glb.stat().st_size)
export()
