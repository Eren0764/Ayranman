"""ASTORIA / AEGIS 0.19
Run in Blender 4.5: blender -b --factory-startup --python-exit-code 1 --python astoria.py
Each mesh is a 4 m kit part. Local drafting axes: x right, y upwards, z toward street.
The GLB contains the assembled coordinate frames. The editable file is an exploded kit.
"""
from pathlib import Path
from math import sin, cos, pi
from mathutils import Vector
import bpy

ROOT = Path(__file__).resolve().parent
OUTPUT = ROOT / 'astoria.glb'
OUTPUT.parent.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
M = {}
for k,hexcode in dict(
    Ashlar='d6bd94', Buff='b69972', Cap='f5dfb9', Vein='856853', Grout='584942',
    Lacquer='113d40', Enamel='1f6159', Copper='b88243', Brass='ffc771',
    Iron='313238', Black='201f25', Zinc='69676a', Satin='989c99',
    Coral='a14237', Wine='632932', Wool='e5cda6', Patina='337568',
    Edison='fda036', Glass='637983', Rebar='6d4230', Cast='85796a',
).items():
    mat = bpy.data.materials.new(k)
    srgb=[i / 255 for i in bytes.fromhex(hexcode)]
    mat.diffuse_color=(*[x / 12.92 if x<.04045 else ((x+.055)/1.055)**2.4 for x in srgb],1)
    mat.metallic=.69 if k in ('Copper','Brass','Zinc','Satin','Iron') else .035
    mat.roughness=.28 if mat.metallic>.4 else .61
    M[k]=mat

kit=[]
def part(label):
    global vertices, polys, slots, palette, name
    name=label
    vertices, polys, slots, palette=[],[],[],[]
def finish():
    data=bpy.data.meshes.new(name)
    data.from_pydata([(x,-z,y) for x,y,z in vertices],[],polys)
    for k in palette: data.materials.append(M[k])
    for p,s in zip(data.polygons,slots):
        p.material_index=s
    assert not data.validate(verbose=True), name
    data.update()
    obj=bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    kit.append(obj)
def face(k,pts):
    if k not in palette:palette.append(k)
    first=len(vertices)
    vertices.extend(pts)
    polys.append(tuple(range(first,len(vertices))))
    slots.append(palette.index(k))

# Mouldings. Skip backs embedded in the masonry, and hidden end caps.
def profile(k,x0,x1,yz,ends=False):
    for (y,z),(Y,Z) in zip(yz,yz[1:]):
        face(k,[(x0,y,z),(x1,y,z),(x1,Y,Z),(x0,Y,Z)])
    if ends:
        face(k,[(x0,y,z) for y,z in yz])
        face(k,[(x1,y,z) for y,z in yz[::-1]])
def block(k,x,y,z,w,h,d,close=True):
    # y is the lower edge, z the front surface.
    yz=[(y,z-d),(y,z),(y+h,z),(y+h,z-d)]
    profile(k,x-w/2,x+w/2,yz,close)
    if close:face(k,[(x-w/2,y,z-d),(x-w/2,y+h,z-d),(x+w/2,y+h,z-d),(x+w/2,y,z-d)])
def front(k,x,y,z,w,h):
    face(k,[(x-w/2,y,z),(x+w/2,y,z),(x+w/2,y+h,z),(x-w/2,y+h,z)])
def upright(k,x,y,z,w,h,d):
    for a,b in [((-w/2,-d),(-w/2,0)),((-w/2,0),(w/2,0)),((w/2,0),(w/2,-d))]:
        face(k,[(x+a[0],y,z+a[1]),(x+b[0],y,z+b[1]),(x+b[0],y+h,z+b[1]),(x+a[0],y+h,z+a[1])])
def ring(k,a,b,r,R=None,n=8):
    a=Vector(a);b=Vector(b); axis=(b-a).normalized()
    u=axis.orthogonal().normalized();v=axis.cross(u)
    R = r if R is None else R
    dirs=[u*cos(2*pi*i/n)+v*sin(2*pi*i/n) for i in range(n)]
    for p,q in zip(dirs,dirs[1:]+dirs[:1]):
        face(k,[a+r*p,a+r*q,b+R*q,b+R*p])
def rod(k,a,b,r=.028,n=5):
    ring(k,a,b,r,r,n)
def burst(x,y,z,r,steps=9):
    # Alternating polished and aged blades, in relief, with a folded ridge.
    for i in range(steps):
        a,b=(pi*i/steps,pi*(i+1)/steps);c=(a+b)*.5
        p=(x,y,z);q=(x+cos(c)*r*1.08,y+sin(c)*r,z+.066)
        face('Brass',[p,(x+cos(a)*r,y+sin(a)*r*.77,z),q])
        face('Copper',[p,q,(x+cos(b)*r,y+sin(b)*r*.77,z)])
def flute(x,y,z,h,w=.40):
    upright('Buff',x,y,z,w,h,z)
    upright('Cap',x,y,z+.10,w*.66,h,.11)
    front('Vein',x,y,z+.109,.068,h)

# Leaded triple lights and overhanging transom. Reveal is .43 m deep.
part('Window')
front('Black',0,0,.017,4,4)
for s in (-1,1):
    upright('Buff',s*1.84,0,.42,.32,4,.43)
    upright('Cap',s*1.905,0,.51,.19,4,.11)
    upright('Copper',s*1.62,.45,.19,.076,2.95,.18)
    upright('Iron',s*.79,.42,.162,.09,3,.13)
    front('Brass',s*.79,.42,.168,.026,3)
block('Iron',0,2.65,.17,3.3,.085,.12,False)
block('Buff',0,3.38,.29,3.4,.62,.31,False)
profile('Ashlar',-2,2,[(.19,-.02),(.19,.42),(.31,.60),(.44,.60),(.48,.04)])
block('Grout',0,0,.34,4,.19,.36,False)
front('Lacquer',0,3.42,.3,3.32,.56)
front('Copper',0,3.48,.309,3.32,.047)
finish()

part('Crest')
burst(0,3.54,.317,.406,7)
for s in (-1,1):
    for j in range(3):
        front('Copper',s*(.87+.05*j),3.64+.086*j,.318,.88-.15*j,.042)
    upright('Patina',s*1.45,3.48,.338,.15,.47,.029)
finish()

part('Balcony')
profile('Cap',-1.71,1.71,[(.18,.06),(.18,.67),(.31,.98),(.46,.98),(.46,.06)],True)
for y in (.53,1.26):block('Iron',0,y,.955,3.37,.07,.07)
for x in (-1.63,1.63):
    block('Iron',x,1.26,.94,.068,.07,.74)
    block('Iron',x,.46,.54,.065,.8,.075)
for i in range(-7,8):
    x=i*.233
    block('Iron' if i%2 else 'Copper',x,.46,.93,.039,.81,.043)
for i in range(-3,4):
    x=i*.466
    for s in (-1,1):
        for j in (0,1):
            face('Brass',[(x,.59+.65*j,.96),(x+s*.21,.92,.96),(x+s*.18,.95,.96),(x,.66+.54*j,.96)][::s*(1-2*j)])
finish()

part('Parapet')
profile('Ashlar',-2,2,[(3.14,.02),(3.14,.48),(3.31,.81),(3.4,.81),(3.47,.56),(3.66,.56),(3.85,1.07),(4,1.07),(4,.01)])
block('Copper',0,3.88,1.116,4,.068,.08,False)
block('Lacquer',0,4,.57,4,.46,.73)
profile('Patina',-2,2,[(4.46,-.21),(4.46,.65),(4.58,.65),(4.66,-.21)],True)
for x in [-1.6,-.8,0,.8,1.6]:
    profile('Cap',x-.15,x+.15,[(3.37,.48),(3.37,.82),(3.76,.94),(3.76,.48)],True)
finish()

part('Crown')
for i in range(-3,4):
    x=i*.47;h=2.37-.49*abs(i)
    block('Buff',x,4,.717,.476,h,.81)
    block('Patina',x,4+h,.764,.476,.135,.95)
    block('Cap',x,3.13,.91,.257,h+.82,.43)
    front('Brass',x,3.38,.923,.062,h+.32)
    block('Edison',x,3.43,.957,.053,.29,.08)
finish()

part('Corner')
flute(-2,0,.66,4,.78)
flute(-1.54,0,.515,4,.18)
ring('Copper',(-2.27,0,.66),(-2.27,4,.66),.083,n=7)
ring('Grout',(-2.27,1.68,.66),(-2.27,1.83,.66),.1,n=7)
block('Copper',-2.27,1.7,.656,.134,.09,.19)
finish()

part('Lobby')
front('Black',0,0,.02,4,4)
for s in (-1,1):
    x=1.77*s
    upright('Grout',x,0,.51,.46,3.98,.52)
    upright('Lacquer',x,0,.595,.39,3.9,.092)
    upright('Brass',x+s*.157,.46,.61,.039,2.7,.07)
    block('Black',x,0,.68,.464,.5,.7)
    block('Copper',x,.48,.69,.492,.074,.72)
    block('Cap',x,3.05,.674,.465,.17,.644)
    upright('Iron',s*.91,.15,.365,.095,3.15,.22)
    front('Brass',s*.91,.15,.373,.051,3.15)
    for h in [.23,.37]:
        front('Copper',s*1.77,h,.691,.34,.026)
block('Copper',0,2.58,.36,3.16,.11,.27)
block('Lacquer',0,0,.41,3.16,.24,.42)
front('Brass',0,.17,.425,3.16,.03)
finish()

part('Sconce')
x=0
for i in [1.71,2.73]:
    block('Copper',x,i,.88,.36,.078,.32)
ring('Edison',(x,1.8,.73),(x,2.74,.73),.135,n=6)
ring('Brass',(x,1.55,.73),(x,1.72,.73),.05,.194,6)
ring('Brass',(x,2.81,.73),(x,2.98,.73),.187,.04,6)
for a in [-1,0,1]:
    rod('Iron',(x+.106*a,1.76,.848),(x+.106*a,2.74,.848),.016,4)
finish()

part('Portal')
block('Copper',0,.155,.39,.146,2.45,.29)
for s in (-1,1):
    for y in (.78,1.48):
        rod('Brass',(s*.21,y,.11),(s*.21,y,.51),.038)
    rod('Brass',(s*.21,.695,.51),(s*.21,1.573,.51),.043)
    block('Brass',s*.495,.185,.26,.061,2.43,.17)
block('Ashlar',0,.01,1.18,3.31,.11,1.18)
block('Wine',0,.12,1.14,3.14,.026,1.14)
for s in (-1,1):block('Brass',s*1.455,.151,1.12,.025,.004,1.12)
burst(0,2.69,.303,.58)
finish()

part('Marquee')
block('Lacquer',0,3.37,3.21,4,1.23,3.215)
for y,z,w,h,k in [(3.29,3.36,.22,.11,'Copper'),(3.43,3.31,.16,.047,'Edison'),(4.47,3.36,.17,.085,'Brass'),(4.56,3.28,3.27,.1,'Patina'),(4.66,3.33,3.36,.08,'Copper')]:
    block(k,0,y,z,4,h,w,False)
for j in range(10):
    x=-1.8+j*.4
    ring('Edison',(x,3.30,2.984),(x,3.37,2.984),.046,.101,6)
    face('Edison',[(x+cos(i*pi/3)*.046,3.30,2.984+sin(i*pi/3)*.046) for i in range(6)])
for z in [1.35,2.41]:
    block('Copper',0,3.34,z+.09,3.6,.074,.34)
    block('Edison',0,3.33,z,3.49,.082,.16)
for s in (-1,1):
    rod('Iron',(1.72*s,4.646,3.04),(1.72*s,6.42,.23),.039,6)
    rod('Copper',(1.72*s,5.888,1.076),(1.72*s,6.17,.63),.072,6)
    block('Copper',s*1.72,6.23,.54,.18,.36,.55)
finish()

part('Post')
for y,h,r1,r2,k in [(0,.12,.244,.244,'Iron'),(.12,.48,.194,.182,'Copper'),(.6,.11,.20,.12,'Brass'),(.71,2.13,.103,.096,'Lacquer'),(2.84,.12,.11,.185,'Brass'),(2.96,.28,.14,.247,'Copper'),(3.24,.14,.25,.25,'Brass')]:
    ring(k,(0,y,2.71),(0,y+h,2.71),r1,r2)
for s in (-1,1):
    rod('Brass',(0,2.45,2.71),(s*.68,3.36,2.71),.038)
finish()

part('Awning')
profile('Lacquer',-2,2,[(3.12,.01),(3.12,1.13),(3.75,1.13),(3.86,.02)],True)
for y in [3.12,3.76]:block('Copper',0,y,1.17,4,.063,1.182,False)
for x in [-1.66,1.66]:
    rod('Brass',(x,2.68,.56),(x,3.13,1.056),.033)
    block('Iron',x,3.04,1.13,.084,.085,.67)
for x in [-.95,.95]:block('Edison',x,3.094,.97,.72,.041,.19)
finish()

part('Beacon')
for y in [.34,3.47]:
    block('Iron',-.34,y,-1.06,1.21,.2,.17)
    rod('Brass',(-1.06,y+.1,-1.07),(.1,y+.1,-1.89),.061)
for s in (-1,1):
    block('Copper',-1.62+1.285*s,.005,-.84,.113,3.99,.67)
    block('Edison',-1.62+1.285*s,.072,-.82,.05,3.855,.17)
    block('Copper',-1.62+1.4*s,.012,-1.01,.071,3.976,.34)
block('Coral',-1.62,0,-.92,2.57,4,.52)
finish()

# Neighbour: older terracotta lofts. Deep reveal, zinc piping and external stairs.
part('Loft')
for s in (-1,1):
    upright('Vein',s*1.81,0,.301,.38,4,.32)
    upright('Grout',s*.65,.58,.161,.093,2.87,.11)
block('Buff',0,.4,.405,3.54,.18,.42,False)
block('Grout',0,2.57,.156,3.27,.126,.14,False)
block('Vein',0,3.41,.379,3.41,.27,.39,False)
finish()

part('Gutter')
ring('Zinc',(-1.85,0,.393),(-1.85,4,.393),.092,n=7)
ring('Iron',(-1.85,1.22,.393),(-1.85,1.35,.393),.109,n=7)
block('Iron',-1.85,1.24,.42,.134,.09,.19)
finish()

part('Stair')
# Deck with stair opening. Alternating split stairs fold back every storey.
for z in [1.09,2.06]:
    block('Iron',0,.24,z,4,.18,.119)
    block('Black',0,1.39,z,4,.071,.071)
    for i in range(11):
        upright('Iron',-1.96+i*.392,.42,z,.05,.98,.043)
block('Iron',0,.315,1.04,4,.095,.99)
for s in (-1,1):
    block('Iron',1.72*s,.348,2.03,.56,.054,.96)
    rod('Iron',(1.79*s,-.62,.01),(1.79*s,.32,1.92),.064)
    for y in [.34,1.39]:block('Iron',1.96*s,y,2.05,.07,.07,2.07)
for z in [1.18,1.93]:
    rod('Iron',(-1.43,.332,z),(1.43,4.332,z),.095,4)
    rod('Iron',(-1.43,1.339,z),(1.43,5.339,z),.045,4)
    for i in range(1,8):
        x=-1.43+2.86*i/8
        rod('Zinc',(x,.332+.5*i,z),(x,1.339+.5*i,z),.024,4)
for i in range(16):
    block('Zinc',-1.43+2.86*i/16,.332+i*.25,1.96,.252,.051,.825)
finish()

# A compact service-house kit. Panels scale to the plant footprint. The
# louvre layout corresponds to the game's four broken housing sectors.
part('Plant')
for s in [-1,1]:
    for j in [-1,1]:
        z=6.56*j
        x=5.96*s
        block('Iron',x,1.47,z+4.83,.24,4.14,9.66)
        for q in range(9):block('Zinc' if q%2 else 'Grout',x,1.63+q*.427,z+4.72,.47,.147,9.44)
        for off in [-4.97,0,4.97]:block('Buff',x,1.34,z+off+.09,.63,4.42,.18)
        block('Iron',2.55*j,1.47,13.12*s+.155,4.47,4.14,.31)
        for q in range(9):block('Zinc',2.55*j,1.63+q*.427,13.12*s+.223,4.39,.113,.44)
    block('Grout',s*5.89,6.12,13.31,.41,.224,26.62)
    block('Patina',0,6.18,13.12*s+.163,11.98,.17,.356)
    block('Zinc',s*.34,.18,13.58,.089,6.95,.09)
    for h in [.28,2.54,4.88,6.47]:
        block('Iron',s*.34,h,13.556,.07,.07,.48)
    for j in [-1,1]:
        z=6.56*j
        block('Grout',2.4*s,6.73,z+4.07,3.54,.12,8.14)
        block('Zinc',2.4*s,6.85,z+4,3.46,.11,8)
        block('Iron',2.4*s,6.96,z+3.89,3.31,.07,7.78)
        for i in range(13):block('Satin',2.4*s,7.0,z+3.72-.609*i,3.21,.087,.19,False)
for i in range(18):block('Zinc',0,.23+.392*i,13.588,.654,.044,.066)
finish()

part('RoofUnit')
for x in [-1.65,1.65]:
    for z in [-1.65,1.65]:block('Iron',x,0,z+.13,.23,.47,.23)
    block('Zinc',x,.275,2,.19,.132,4)
    rod('Zinc',(x,.066,-1.65),(x,.411,-.85),.055,4)
block('Zinc',0,.399,1.97,3.93,.89,3.94)
for s in (-1,1):
    for x in [-.92,.92]:
        block('Black',x,.54,1.99*s+.02,1.57,.65,.051)
        for i in range(5):block('Satin',x,.538+.127*i,2*s+.048,1.63,.042,.087)
    x=s*1.948
    block('Grout',x,.54,1.84,.066,.65,3.68)
    for i in range(7):
        block('Satin',x,.547+.092*i,1.79,.16,.03,3.58)
    for z in [-.92,.92]:
        x=s*.96
        block('Black',x,1.28,z+.808,1.64,.049,1.64)
        ring('Satin',(x,1.316,z),(x,1.47,z),.789,.736,12)
        ring('Zinc',(x,1.316,z),(x,1.491,z),.178,.175,8)
        for i in range(-3,4):
            profile('Zinc',x+i*.215-.031,x+i*.215+.031,[(1.475,-.776+z),(1.475,z+.776),(1.519,z+.776),(1.519,z-.776)])
finish()

# Ruined sill and bent reinforcement, reused by hinged facade debris.
part('Rupture')
pts=[(-2,1.84),(-1.67,1.65),(-1.53,.81),(-1.04,.99),(-.54,.62),(-.18,.92),(.42,.64),(1.19,.87),(1.56,1.33),(1.74,2.67),(2,2.41)]
for (x,y),(X,Y) in zip(pts,pts[1:]):
    face('Cast',[(x,.12,.03),(X,.12,.03),(X,Y,.03),(x,y,.03)])
    face('Grout',[(x,.12,-.33),(x,y,-.33),(X,Y,-.33),(X,.12,-.33)])
    face('Buff',[(x,y,.03),(X,Y,.03),(X,Y,-.33),(x,y,-.33)])
for x,y,s in [(-1.74,1.46,1),(-1.59,1.08,-1),(.41,.6,1),(1.86,2.28,-1)]:
    rod('Rebar',(x,y,-.162),(x,y+.54,-.068),.042)
    rod('Rebar',(x,y+.54,-.068),(x+s*.266,y+.92,.19),.04)
rod('Iron',(-.79,.45,.121),(-.79,1.22,.121),.082,4)
rod('Iron',(-.79,1.22,.121),(-.27,1.46,.292),.08,4)
block('Ashlar',0,.21,.537,4,.236,.53)
block('Copper',0,.145,.384,4,.054,.32)
for x in [-1.85,1.85]:
    block('Cap',x,0,.455,.25,1.42,.46)
finish()

bpy.context.view_layer.update()
bpy.ops.export_scene.gltf(filepath=str(OUTPUT),export_format='GLB',export_texcoords=False,export_normals=True,export_yup=True,export_materials='EXPORT',export_extras=False,export_cameras=False,export_lights=False)
for i,obj in enumerate(kit):
    obj.location=(35,0,9) if obj.name=='Plant' else (6*(i%5),0,7*(i//5))
    obj['storey_m']=4
    obj['pitch_m']=4
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='MATERIAL'
        space.overlay.show_overlays=False
        space.region_3d.view_distance=39
        space.region_3d.view_location=(19,0,12)
        space.region_3d.view_rotation=Vector((.37,1,-.38)).to_track_quat('-Z','Y')
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'astoria.blend'),compress=True)
print('ASTORIA',OUTPUT,OUTPUT.stat().st_size,[(o.name,len(o.data.loop_triangles)) for o in kit])
