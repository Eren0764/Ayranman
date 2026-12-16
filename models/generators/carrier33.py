"""Meridian deck modules and lift drive, Blender 4.5. Pass output path after --.
The browser assembles mesh profiles by damage section. Run carrier33preview.py
with the same arguments to audit the complete airframe in Blender.
"""
import bpy, bmesh, sys, json, math
from math import sin, cos, tau, pi
from pathlib import Path
out=Path(sys.argv[sys.argv.index('--')+1]);out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.world=bpy.data.worlds.new("Sky room")
sc.world.color=(.13,.17,.22)
sc.render.engine="CYCLES"
sc.cycles.samples=6
sc.render.resolution_x=900;sc.render.resolution_y=650;sc.render.resolution_percentage=100
sc.frame_start=1;sc.frame_end=120;sc.render.fps=30
palette=[
  ("Tungsten",0x212933),("Gunmetal",0x45535e),("Titanium",0x8e999f),
  ("Brushed alloy",0xcbd0cf),("Brass",0xd3994e),("Signal",0x9bdcff),
  ("Blue steel",0x303f50),("Glass",0x172b3b),("Graphite",0x101921),
  ("Heat shield",0x726656),("Light nickel",0xb2b7b9),("Deck",0x606d79),
  ("Amber",0xff9941),("Red",0xff3439)]
materials=[]
for i,(name,col) in enumerate(palette):
  m=bpy.data.materials.new(name)
  m.use_nodes=True
  m.diffuse_color=tuple((((col>>j)&255)/255)**2.2 for j in (16,8,0))+(1,)
  props=m.node_tree.nodes.get('Principled BSDF').inputs
  props['Base Color'].default_value=m.diffuse_color
  props['Metallic'].default_value=.84 if i not in (5,7,12,13) else .16
  props['Roughness'].default_value=.19 if i in (3,7,9,10) else .30
  props['Coat Weight'].default_value=.36
  if i in (5,12,13):
    props['Emission Color'].default_value=m.diffuse_color
    props['Emission Strength'].default_value=2.2
  materials.append(m)
rotor=bpy.data.objects.new('Lift drive',None)
sc.collection.objects.link(rotor)
data={}
def export(name,repeat=1,parent=None):
  mesh=bpy.data.meshes.new(name)
  mesh.from_pydata(verts,[],[f for f,c in faces])
  for m in materials:mesh.materials.append(m)
  for p,(_,col) in zip(mesh.polygons,faces):p.material_index=col
  bm=bmesh.new();bm.from_mesh(mesh)
  bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
  mesh.update()
  if name=='blade':
    for p in mesh.polygons:p.use_smooth=True
    mesh.set_sharp_from_angle(angle=math.radians(42))
  for i in range(repeat):
    ob=bpy.data.objects.new('%s %02d'%(name,i),mesh)
    sc.collection.objects.link(ob)
    ob.parent=parent
    if name not in ('blade','duct','hub'):
      ob.hide_render=True
      ob.hide_set(True)
    ob.rotation_euler.z=i*tau/repeat
  data[name]=[repeat,[[round(v.co.x,4),round(v.co.z,4),round(-v.co.y,4)] for v in mesh.vertices],
    [[p.material_index,*p.vertices] for p in mesh.polygons]]
  if name=='blade':
    data[name].append([[round(k,4) for k in n.vector] for n in mesh.corner_normals])
  verts.clear();faces.clear()
def polar(a,r,z):return cos(a)*r,sin(a)*r,z
verts=[];faces=[]
def sweep(sections,colors,ends=1,wrap=False):
  start=len(verts);k=len(sections[0])
  for row in sections:verts.extend(row)
  for i in range(len(sections) if wrap else len(sections)-1):
    for j in range(k):
      a=start+i*k;b=start+((i+1)%len(sections))*k;q=(j+1)%k
      c=colors[j%len(colors)]
      if c is not None:faces.append(([a+j,a+q,b+q,b+j],c))
  if not wrap:
    faces.extend([(list(range(start,start+k)),ends),(list(range(len(verts)-k,len(verts))),ends)])
def arc(lo,hi,n,profile,colors,ends=1):
  sweep([[polar(lo+(hi-lo)*i/n,r,z) for r,z in profile] for i in range(n+1)],colors,ends)
# Six-sided swept airfoil with a pitched root and nearly flat outer tip.
def blade(rows,colors,ends):
  sweep([[polar(a+w*k,r,z+p*k+h) for k,h in [(-1,0),(-.83,.21),(.68,.27),(1,.006),(.76,-.17),(-.71,-.25)]] for r,a,w,p,z in rows],colors,ends)
blade([(3.7,-.02,.16,1.08,-.32),(7.5,-.05,.126,1.24,0),(13,-.032,.121,1.27,.12),(17.2,.001,.119,1.12,.15),(20.74,.061,.113,.84,.21),(23.32,.132,.104,.57,.29)],[2,1,2,0,1,0],4)
blade([(23.345,.132,.104,.57,.29),(24.12,.154,.096,.55,.31)],[11,10,3,9,9,1],1)
export('blade',16,rotor)
# The rotor plane is at y=-3 in the browser. Eight maintenance hatches.

# Machined rim, double inner lip and bronze stator collar. Arc lengths differ to
# put the gaps in the longitudinal and transverse seams out of phase.
arc(-.1961,.1961,3,[(24.8,2.1),(25.2,3.8),(26.2,4.4),(30.4,4.4),(32.4,2.9),(32.9,1.1),(32.9,-4.5),(30.1,-7),(26.4,-7),(24.8,-5.7)],[0,10,11,2,10,0,1,11,0,8],0)
arc(-.194,.194,3,[(24.69,2.1),(24.61,1.82),(24.98,1.82),(24.98,2.1)],[2,5,0,0],5)
arc(-.14,.14,2,[(32.73,.8),(33.22,.58),(33.22,-2.8),(32.7,-3.3)],[10,1,9,0])
arc(-.18,.18,3,[(26.5,4.37),(26.65,4.58),(27.1,4.58),(27.4,4.37)],[0,9,0])
arc(-.113,.113,2,[(27.8,4.3),(28.3,4.72),(29.7,4.72),(30.1,4.29)],[2,8,2,0])
for a in (-.086,-.043,0,.043,.086):
  arc(a-.014,a+.014,1,[(28.2,4.58),(28.33,4.81),(29.72,4.96),(29.75,4.56)],[0,2,1,0])
arc(-.18,-.147,1,[(25.1,3.8),(26.2,4.6),(30.55,4.58),(32.61,2.9),(33.24,1),(33.24,-4.56),(30.1,-7.16),(26.4,-7.16),(25,-6.4)],[1,3,2,3,2,10,9,1,0])
arc(-.119,.119,2,[(25.4,-7.12),(25.98,-7.12),(25.98,-6.78),(25.5,-6.32)],[5,11,0,0],1)
export('duct',16)
# Eight identical facets around the gearbox.
arc(-pi/8,pi/8,2,[(.03,4.6),(1.6,4.6),(2.62,4),(3.8,2.5),(4.34,2),(4.34,1.48),(4.22,1.44),(4.22,-2),(3.1,-3.3),(2.6,-4.8),(.03,-4.8)],[2,10,3,9,5,1,0,2,1,9,1],0)
arc(-.36,.36,2,[(.02,4.62),(.81,4.62),(.72,4.97),(.03,5.08)],[1,9,1,0],1)
export('hub',8,rotor)

# Variable-section castings. Sections describe height, width, length, corner
# cutback and optional x/y offsets. Capped profiles retain clean flat normals.
def cast(rows,cols,top=2,bottom=0):
  def shape(z,w,d,b,x=0,y=0):
    a=w/2;c=d/2
    pts=[(-a+b,-c),(a-b,-c),(a,-c+b),(a,c-b),(a-b,c),(-a+b,c),(-a,c-b),(-a,-c+b)]
    return [(x+u,y+v,z) for u,v in pts]
  rings=[shape(*row) for row in rows]
  base=len(verts)
  for ring in rings:verts.extend(ring)
  for i,col in enumerate(cols):
    for j in range(8):
      n=base+i*8;u=n+j;v=n+(j+1)%8
      faces.append(([u,v,v+8,u+8],col[j%len(col)] if isinstance(col,list) else col))
  if bottom!=None:faces.append((list(range(base,base+8))[::-1],bottom))
  if top!=None:faces.append((list(range(len(verts)-8,len(verts))),top))
def cap(x,y,z,w,d,h,col,w2=None,d2=None,dx=0,dy=0):
  a=w/2;b=d/2;c=(w2 or w)/2;e=(d2 or d)/2
  sweep([[(x+i*A+X,y+j*B+Y,Z) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]]
    for A,B,X,Y,Z in [(a,b,0,0,z),(c,e,dx,dy,z+h)]],[col],col)
def dome(x,y,rows,cols,n=12):
  sweep([[(x+r*cos(a*tau/n),y+r*sin(a*tau/n),z) for a in range(n)] for z,r in rows],[cols[0]],cols[-1])
  for k in range(len(rows)-1):
    for j in range(n):
      i=-2-(len(rows)-1-k)*n+j
      faces[i]=(faces[i][0],cols[k])
# Island silhouette, built into the long-range deck batch.
cast([(0,14.8,22,3),(1.4,14.6,21.8,3),(7.7,10,15.2,2,0,1.4),(8.3,10.3,15.6,2,0,1.4),
      (10,16.9,25.9,3),(10.36,17.4,26.4,3),(10.87,15.65,24.65,2.7),
      (14.2,17.86,26.86,3),(14.41,18.75,27.75,3.3),(14.85,18.75,27.75,3.3),
      (15.83,16.1,25.1,3.2)],[1,11,0,1,10,1,7,0,10,2],1,None)
cast([(15.77,12,16,2,0,3.4),(17.65,9.5,13,1.4,0,3.5),(18,9.3,12.7,1.4,0,3.5),
      (20.6,7.2,8.2,1.2,0,4),(20.95,6.6,7.6,1.1,0,4)],[11,8,2,10],1,None)
cast([(20.8,4,4,.85,0,4),(23,3.9,3.9,.8,0,4),(26.6,1.4,1.4,.4,0,4)],[1,11],2,None)
export('island')
# Stepped radar pedestal with offset antenna, radomes, window posts and
# armoured shutters. All details below hitch to the same destructible tile.
for s in (-1,1):
  for j in range(-4,5):
    cap(s*7.84,j*2.15,10.83,.24,.21,3.45,11,.27,.25,s*1.14,j*.18)
    cap(s*8.01,j*2.15,11.38,.26,.26,.21,3)
  for j in range(-2,3):cap(j*2.35,s*12.33,10.85,.24,.22,3.45,2,.25,.23,j*.18,s*1.16)
  for j in (-1,1):
    cap(s*6.35,j*6.7,.1,1.65,2.84,8.15,1,1.15,1.95,-s*1.7,-j*1.5+1.4)
    cap(s*7.11,j*6.7,1.1,.38,1.93,6.4,10,.48,1.25,-s*1.77,-j*1.24+1.23)
    cap(s*4.1,j*10.54,15.58,.74,.74,.62,1)
    cap(s*4.1,j*10.54,16.2,.23,.23,1.85,2)
    cap(s*4.1,j*10.54,18.05,.26,.26,.28,13)
  cap(s*6.71,.32,1.65,.94,7.3,4.87,8,.78,6.8,-s*1.8,1.02)
  for i in range(8):cap(s*(7.22-.21*i),.32+.12*i,1.74+.58*i,.35,6.87,.17,2,.35,6.87,-s*.2)
  cap(s*4.63,3.91,18.06,.22,5.63,1.64,1,.22,5.63,-s*.72)
  for i in range(3):cap(s*(4.68-.23*i),3.91,18.16+i*.52,.24,5.28,.118,10,.24,5.28,-s*.045)
  cap(s*3.4,4,21,.58,.58,5.22,1,.16,.16)
  cap(s*3.4,4,26.22,.19,.19,.33,13)
  cap(s*3.4,4,23.21,2.75,.28,.31,2)
  dome(s*4.42,-4.76,[(15.7,1.5),(16.4,1.36),(16.59,1.33),(17.48,1.27),
     (18.12,.92),(18.46,.51),(18.53,.1)],[1,0,10,3,3,3],12)
cap(0,4,26.4,.6,.6,5.62,2,.16,.16)
cap(0,4,32,.24,.24,.43,13)
for i in range(3):cap(0,4,26.87+i,4-i,.42,.18,2)
cap(0,4,22,7.47,1.15,.42,2)
cap(0,4,24,5.69,.86,.37,11)
for s in (-1,1):
  cap(0,4+2*s,21.27,3.04,.12,1.37,7,2.77,.12,0,-.17*s)
  for i in range(4):cap(-1.28+.86*i,4+2.09*s,21.28,.11,.14,1.37,2,.09,.13,0,-.17*s)
dome(0,-6,[(15.8,1.66),(16.5,1.43),(16.8,1),(18.35,.93),(18.53,.66),(21,.6)],[0,2,1,10,1],10)
cast([(21,9.88,1.45,.31,0,-6),(21.2,10,1.57,.32,0,-6),
      (22.75,10,1.57,.32,0,-6),(23,9.81,1.41,.3,0,-6)],[2,1,10],2)
for i in range(-5,6):cap(i*.82,-6.8,21.37,.68,.07,1.18,7)
# Offset access vestibules on both ends of the bridge, with sunshades.
for s in (-1,1):
  # A sealed, near vertical lock: its back reaches through the tapered
  # support on both sides, so the narrow windows stay flush with the door.
  cap(0,9.45*s,.11,5.79,4.52,4.5,1,5.35,4.52,0,-.52*s)
  cap(0,11.72*s,.15,4.38,.22,4.42,0,4.16,.22,0,-.51*s)
  for t in (-1,1):
    cap(t*.9,11.89*s,.21,1.67,.19,3.54,11,1.62,.19,0,-.41*s)
    cap(t*.88,11.765*s,2.25,1.12,.13,.71,7,1.11,.13,0,-.08*s)
    cap(t*.76,11.99*s,.22,1.38,.43,.19,2)
    cap(t*2.35,11.78*s,.24,.31,.32,4.12,2,.29,.31,0,-.47*s)
    cap(t*2.35,11.84*s,1.07,.35,.21,.56,4,.34,.21,0,-.07*s)
  cap(0,11.49*s,4.05,5.24,1.41,.29,2)
  cap(0,12.17*s,4.08,2.92,.13,.09,5)
  for j in range(3):cap(0,((9.08+j*.38)*s+.88),6.86-.53*j,4.4,.51,.21,10)
  cap(0,13.38*s,14.47,13.81,1.14,.11,1)
  for j in range(-2,3):cap(2.56*j,13.92*s,14.47,1.71,.12,.08,5)
  for j in range(-5,6):cap(s*9.39,j*1.72,14.55,.09,1.43,.095,1)
export('bridge')
# Stacked pressure-lock cargo units with a separate lipped gasket, inset
# service door and three cooled lateral ribs per side.
cast([(.025,4.65,7.12,.48),(.26,5.1,7.6,.57),(2.32,5.1,7.6,.57),(2.64,4.58,7.08,.42)],
  [1,[0,2,1,2],11],1,0)
export('locker')
cast([(2.63,3.77,6.21,.49),(2.71,3.48,5.92,.43)],[0],11,None)
for s in (-1,1):
  cap(0,s*3.81,.36,3.67,.09,1.83,1)
  cap(0,s*3.87,.72,3.11,.07,.85,8)
  cap(-1.22,s*3.93,1.83,.68,.05,.14,4)
  for i in range(-1,2):
    cap(s*2.56,i*1.92,.27,.18,.46,2.1,2,.18,.25,0,.24)
export('coupler')
# Raked exhaust deflector. Top louvers stand proud of a dark ceramic insert.
cast([(0,8.89,3.73,.41),(1.48,7.92,3.39,.4),(1.76,7.6,3,.32)],[1,2],8,None)
export('baffle')
for i in range(-3,4):
  cap(i*.95,0,1.74,.4,2.43,.18,9,.42,2.43,.36)
for s in (-1,1):cap(0,s*1.34,1.74,5.65,.12,.08,2)
export('shutters')
# A pair of outrigger gearboxes terminate each wing in two raked clamps.
cast([(-5.3,29,9,1.44),(-2.22,33.2,11,1.61),(.89,33.25,10,1.71),(1.83,30.4,8.5,1.49),
      (2.07,29.3,8.12,1.3)],[1,11,2,10],1)
export('outrigger')
for i in (-1,1):
  cast([(2.06,9.4,6.2,.58,6.6*i),(2.26,9,6,.45,6.6*i)],[2],8,None)
  for j in range(-3,4):cap(6.6*i+j*1.13,0,2.22,.56,5.1,.33,11,.66,5.07,.27)
  for j in range(-1,2):
    dome(13.04*i,2.26*j,[(1.94,.74),(2.24,.71),(2.36,.51),(2.38,.29)],[0,2,1],8)
export('intake')
# Pinned fan mounts bridge the gap between each outer deck and its ring.
# Mount axis points along local +X. The end pin is buried in the stator band.
cast([(-7.8,11.4,8.2,1.4),(-6.34,13.5,10.3,1.55),(-2.51,13.8,10.4,1.7),
      (-1.71,12.96,9.26,1.37)],[2,1,11],0)
export('yoke')
for s in (-1,1):
  cap(.03,3.56*s,-1.78,12.64,1.77,.67,2,11.86,1.11)
  cap(.03,3.56*s,-1.16,7.44,.37,.11,9)
for j in range(-3,4):cap(j*1.13,0,-1.75,.73,5.27,.61,11,.51,5.21,.43)
for s in (-1,1):dome(4.79*s,0,[(-1.78,1.22),(-1.11,1.19),(-.86,.89),(-.81,.57)],[1,2,0],8)
export('yokeCap')
# Recessed underslung service hatch, exposed actuator and ballast slats.
cast([(-1.24,6.59,9.13,.73),(-.88,7.12,9.87,.93),(.18,7.37,10.19,.82)],[2,1],None,8)
for i in range(-2,3):cap(0,i*1.63,-1.63,5.32,.56,.45,11,5.32,.72,0,.24)
export('bilge')
for f,a in [(1,0),(121,tau*3)]:
  rotor.rotation_euler.z=a
  rotor.keyframe_insert(data_path='rotation_euler',index=2,frame=f)
for curve in rotor.animation_data.action.fcurves:
  for k in curve.keyframe_points:k.interpolation='LINEAR'
sc.frame_set(1)
def aim(o):o.rotation_euler=(-o.location).to_track_quat('-Z','Y').to_euler()
for angle,power,tint in [((30,22,44),65000,(.73,.88,1)),((-15,-55,30),34500,(1,.84,.64))]:
  bpy.ops.object.light_add(type='AREA',location=angle);ob=bpy.context.object
  ob.data.energy=power;ob.data.size=38;ob.data.color=tint;aim(ob)
bpy.ops.object.camera_add(location=(53,-67,60));sc.camera=bpy.context.object;aim(sc.camera);sc.camera.data.lens=48
text='// Meridian deck, bridge, mounts and lift modules. Rebuild with carrier33.py\nexport default '+json.dumps({'colors':[c for _,c in palette],**data},separators=(',',':'))+'\n'
(Path(__file__).resolve().parents[1] / 'generated' / 'carrier33data.js').write_text(text,encoding='utf-8')
sc.render.filepath=str(out/'Meridian.png')
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Meridian.blend'))
bpy.ops.render.render(write_still=True)
