"""AEGIS · relay and breach mechanics. Blender 4.5, run in background.
blender -b --factory-startup --threads 2 --python-exit-code 1 --python portal33.py -- OUTDIR
One sector of each moving part is saved from the actual mesh for the runtime.
The editable scene has linked sectors and separate pivots for each rotor.
"""
import bpy,bmesh,json,sys
from math import sin,cos,tau,pi,radians
from pathlib import Path
from mathutils import Vector

out=Path(sys.argv[sys.argv.index('--')+1]);out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine="CYCLES"
sc.cycles.samples=6
sc.cycles.use_denoising=True
sc.cycles.max_bounces=3
sc.render.resolution_x=1440; sc.render.resolution_y=1000; sc.render.resolution_percentage=100
sc.frame_start=1; sc.frame_end=241; sc.render.fps=30
sc.world=bpy.data.worlds.new("Nightfall"); sc.world.color=(.21,.27,.39)
sc.view_settings.view_transform="AgX"
sc.view_settings.look="AgX - Medium High Contrast"
black,dark,steel,pale,gold,edge,arc,ion,hot,copper,tin,rubber,trim,alarm=range(14)
# Export the metallic response per finish, alongside the linked geometry.
palette=[
 ("Oxidised recess",0x18202b,.56,.52,0),("Blued tungsten",0x414c5b,.83,.29,0),
 ("Cast titanium",0x818994,.86,.27,0),("Polished Inconel",0xc4c9cf,.93,.19,0),
 ("Burnished bronze",0x9f6842,.84,.29,0),("Cut brass",0xd3a16d,.89,.205,0),
 ("Plasma jacket",0x639de6,.17,.22,1.4),("Reactor ion",0x805cec,.14,.245,2.1),
 ("Discharge",0xbadfff,.09,.19,3.8),("Annealed copper",0xaf573a,.84,.24,0),
 ("Silicon carbide",0x637084,.72,.345,0),("Composite",0x10141b,.11,.52,0),
 ("Anodized titanium",0x626678,.85,.21,0),("Signal",0xff6a28,.1,.29,2.2)]
materials=[]
for i,(name,col,metal,rough,light) in enumerate(palette):
  m=bpy.data.materials.new(name);m.use_nodes=True
  m.diffuse_color=tuple((((col>>j)&255)/255)**2.2 for j in (16,8,0))+(1,)
  props=m.node_tree.nodes.get('Principled BSDF').inputs
  props['Base Color'].default_value=m.diffuse_color
  props['Metallic'].default_value=metal;props['Roughness'].default_value=rough
  props['Coat Weight'].default_value=.4*metal;props['Coat Roughness'].default_value=.16
  if light:
    props['Emission Color'].default_value=m.diffuse_color
    props['Emission Strength'].default_value=light
  materials.append(m)
data=dict(colors=[list(r[1:]) for r in palette])
import struct,base64
def export(me):
  # Preserve hardened corners but share coplanar vertices. Each sector has
  # its own index range, speed and axis, so repeated meshes cost bytes once.
  buf=bytearray();lookup={};idx=[]
  for triangle in me.loop_triangles:
    for vert,loop in zip(triangle.vertices,triangle.loops):
      co=me.vertices[vert].co; normal=me.corner_normals[loop].vector
      k=(*[round(c*256) for c in co],*[round(n*127) for n in normal],triangle.material_index)
      if k not in lookup:
        lookup[k]=len(lookup)
        buf.extend(struct.pack('<hhhbbbB',*k))
      idx.append(lookup[k])
  buf.extend(struct.pack('<%dH'%len(idx),*idx))
  return len(lookup),base64.b64encode(buf).decode()

v=[];faces=[];colors=[]
def assembly(key,name,pos,scale,tilt=0):
  global parent,coll,group
  coll=bpy.data.collections.new(name);sc.collection.children.link(coll)
  parent=bpy.data.objects.new(name,None);coll.objects.link(parent)
  parent.location=pos;parent.scale=(scale,)*3;parent.rotation_euler.x=tilt
  group=[];data[key]=group
def commit(name,repeat=1,speed=0,detail=False):
  me=bpy.data.meshes.new(name)
  me.from_pydata(v,[],faces)
  for m in materials:me.materials.append(m)
  for f,c in zip(me.polygons,colors): f.material_index=c
  bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.normal_update()
  for f in bm.faces:f.smooth=True
  for e in bm.edges:e.smooth=e.is_manifold and e.calc_face_angle()<.66 and len({f.material_index for f in e.link_faces})==1
  bm.to_mesh(me);bm.free()
  me.update();me.calc_loop_triangles()
  count,packed=export(me)
  group.append([repeat,speed,int(detail),count,3*len(me.loop_triangles),packed])
  root=bpy.data.objects.new(name+" axis",None);coll.objects.link(root);root.parent=parent
  if speed:
    for frame,angle in [(1,0),(241,8*speed)]:
      root.rotation_euler.z=angle;root.keyframe_insert(data_path='rotation_euler',index=2,frame=frame)
    for fc in root.animation_data.action.fcurves:
      for k in fc.keyframe_points:k.interpolation='LINEAR'
  for i in range(repeat):
    ob=bpy.data.objects.new(name,me);coll.objects.link(ob)
    ob.parent=root;ob.rotation_euler.z=i*tau/repeat
  v.clear();faces.clear();colors.clear()
def face(row,c):
  faces.append(row);colors.append(c)
def skin(rows,c,trim=None):
  i=len(v);n=len(rows[0]);face(list(range(i,i+n))[::-1],c)
  for k,row in enumerate(rows):
    v.extend(row)
    if k:
      for j in range(n):
        a,b=i+j,i+(j+1)%n
        t=trim if trim is not None and j%2 else c
        face([a,b,b+n,a+n],t)
      i+=n
  face(list(range(i,i+n)),c)
def crown(c,*rings,n=12,theta=0):
  skin([[(r*cos(tau*j/n+theta),r*sin(tau*j/n+theta),z) for j in range(n)] for z,r in rings],c)
def fin(c,*levels,offset=0,trim=None):
  rows=[]
  for z,r,w,d,*drift in levels:
    a=offset+(drift[0] if drift else 0)
    rows.append([((r+x*d*.5)*cos(a)-sin(a)*y*w*.5,(r+x*d*.5)*sin(a)+cos(a)*y*w*.5,z)
      for x,y in [(-1,-.53),(-.58,-1),(.58,-1),(1,-.53),(1,.53),(.58,1),(-.58,1),(-1,.53)]])
  skin(rows,c,trim)
def arcplate(c,r,z,w,h,angle,length,n=4,trim=None):
  rows=[]
  for j in range(n+1):
    a=angle+length*(j/n-.5)
    rows.append([((r+x*w*.5)*cos(a),(r+x*w*.5)*sin(a),z+y*h*.5)
      for x,y in [(-1,-.6),(-.78,-1),(.78,-1),(1,-.6),(1,.6),(.78,1),(-.78,1),(-1,.6)]])
  skin(rows,c,trim)
def pad(c,r,y,z,d,w,h,ang=0):
  p=len(v)
  for zz in [-.5,.5]:
    for x,s in [(-.5,-.5),(.5,-.5),(.5,.5),(-.5,.5)]:
      x=r+x*d;s=y+s*w
      v.append((cos(ang)*x-sin(ang)*s,sin(ang)*x+cos(ang)*s,z+zz*h))
  for q in [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]:
    face([p+j for j in q],c)
def bolt(c,r,y,z,d,w,ang=0):
  # Radial cylindrical bosses for pivots, lock rings and sockets.
  skin([[((r+x)*cos(ang)-sin(ang)*(y+w*cos(a*pi/3)),(r+x)*sin(ang)+cos(ang)*(y+w*cos(a*pi/3)),z+w*sin(a*pi/3))
          for a in range(6)] for x in [-d*.5,d*.5]],c)
def band(c,z,r,h,n=16):
  crown(c,(z-h*.5,r-.075),(z-h*.5+.065,r),(z+h*.5-.065,r),(z+h*.5,r-.075),n=n)
def spiral(c,z,dz,r,a,b,width,h,segments=16):
  # Arched rectangular section follows an ascending bus rail.
  rows=[]
  for j in range(segments+1):
    p=j/segments;t=a+p*b
    rows.append([((r+x*width)*cos(t),(r+x*width)*sin(t),z+dz*p+y*h)
                 for x,y in [(-.5,-.5),(.27,-.5),(.5,-.23),(.5,.23),(.27,.5),(-.5,.5)]])
  skin(rows,c)
def detail(core,n,step):
  # Axiom has broad, split outer shells. Thistle exposes more of the windings.
  if core:
    off=step*.5
    fin(black,(7,3.8,.47,.3),(11,4.27,1.35,1.09),(14,4.54,1.89,1.07),
        (18,4.55,1.4,.85),(22,4.73,2.14,.91),(26,4.71,2.5,1.03),(30.4,4.29,1.71,.9),offset=off,trim=dark)
    fin(trim,(7.4,4.07,.23,.23),(11.3,4.8,1.02,.37),(13.91,5,1.37,.39),(18,4.93,.89,.24),
        (22,5.09,1.27,.31),(24.8,5.13,1.58,.27),offset=off,trim=steel)
    fin(dark,(11.5,4.98,.49,.21),(14.2,5.19,.73,.23),(18,5.04,.47,.31),(23,5.34,.83,.31),offset=off)
    fin(arc,(12,5.12,.12,.08),(14.3,5.33,.16,.09),(18,5.2,.12,.08),(23.1,5.51,.19,.09),offset=off)
    for s in [-1,1]:
      fin(gold,(11,4.42,.19,.48),(13.8,4.75,.39,.45,s*.04),(18,4.71,.31,.4),
          (23.3,4.95,.43,.65,s*.07),(25.9,4.90,.47,.63,s*.075),(28.79,4.67,.24,.31),offset=off+s*.115,trim=edge)
    fin(steel,(23.15,5.14,1.85,.89),(24.2,5.22,2.32,1),(25.7,5.2,1.78,1.03),(27.3,4.99,.91,.72),offset=off,trim=trim)
    bolt(dark,5.64,0,24.6,.38,.63,off)
    bolt(edge,5.84,0,24.6,.12,.42,off)
    bolt(black,5.91,0,24.6,.15,.32,off)
    bolt(ion,6,0,24.6,.08,.19,off)
    commit("Split shoulder cowl",n)
    for z in [19.9,20.44,20.98,21.52]:
      for s in [-1,1]:
        pad(black,5.08+(z-20)*.076,s*.46,z,.45,.37,.31,off)
        pad(pale,5.31+(z-20)*.076,s*.46,z+.17,.15,.46,.085,off)
    for z in [12.42,14.53,16,17.42]:
      for s in [-1,1]:bolt(edge,5.07,s*.46,z,.19,.078,off)
    commit("Inset heat traps and rivets",n,0,True)
  else:
    # Split, tapered ceramic vanes frame a vertical recessed slit.
    off=step*.5
    for s in [-1,1]:
      fin(steel,(7.42,3.71,.41,.38),(10.73,4.12,.65,.82,s*.035),(15.2,4.11,.82,.83,s*.078),
          (21.5,4.03,.82,.75,s*.062),(24.12,4.09,.61,.66),(26.87,4.24,.43,.34,-s*.048),offset=off+s*.074,trim=pale)
      fin(gold,(10.12,4.31,.16,.23),(14.81,4.55,.18,.28,s*.054),(20.3,4.46,.21,.23,s*.048),
          (24.52,4.42,.15,.16,-s*.035),offset=off+s*.12,trim=edge)
    fin(black,(9.54,4.02,.55,.49),(14.33,4.08,1.15,.42),(22.3,3.99,.92,.44),(24.31,4.17,.54,.27),offset=off)
    fin(arc,(10.55,4.32,.075,.09),(14.35,4.32,.12,.08),(21.89,4.25,.085,.11),offset=off)
    commit("Paired ceramic field guides",n)
    for z in [13.71,14.07,14.43,14.79,15.15,15.51,20.37,20.73,21.09]:
      pad(trim,4.37,0,z,.14,.76,.14,off)
      pad(pale,4.45,0,z+.055,.02,.71,.043,off)
    for s in [-1,1]:
      for z in [14.43,15.51,20.37]:bolt(black,4.5,s*.51,z,.15,.112,off)
    commit("Vent stack",n,0,True)

  # Three phase induction. A ring of deep radial ports above the sliding sleeve.
  for z in ([13.52,17.1,20.66] if core else [14.15,18.16]):
    spiral(dark,z,3.25,4.15,0,step*1.03,.52,.52,9)
    spiral(copper,z+.055,3.23,4.456,0,step*1.03,.137,.25,9)
  commit("Stationary bus windings",n)
  for z,r in [(40.05,1.91),(52.72,1.59)]:
    arcplate(dark,r,z,.39,.89,.0,.68,4,trim)
    arcplate(black,r+.18,z,.14,.53,.0,.55,3)
    arcplate(arc,r+.26,z,.08,.125,.0,.35,2)
  commit("Recessed field vents",8,.77,True)
  # Crown. Coupled coils orbit between the solid pylons and the inner cylinder.
  for j in range(2 if core else 1):
    z=41.72+j*4.68
    spiral(trim,z,4.5,2.75,.0,step*1.01,.36,.48,11)
    spiral(copper,z,4.5,2.974,.0,step*1.01,.124,.34,11)
    spiral(ion if core else arc,z+.04,4.42,3.047,.015,step*.94,.072,.126,11)
  for z in ([41.72,46.24,50.89] if core else [41.72,46.24]):
    fin(dark,(z-.36,2.1,.24,1.43),(z,2.19,.53,1.43),(z+.36,2.09,.29,1.4),trim=steel)
    bolt(edge,3.012,0,z,.16,.216)
    bolt(black,3.099,0,z,.06,.113)
  commit("Coupled flux rails",n,1.03)
  # Split collector fins around the upper throat, contacting the metal rim.
  fin(dark,(50.63,1.94,.37,.33),(51.44,2.26,.57,.45),(52.86,2.22,.42,.28),
       (53.68,1.88,.36,.22),(54.14,1.7,.26,.13),trim=steel)
  fin(gold,(51.24,2.42,.36,.19),(51.82,2.53,.39,.19),(52.92,2.37,.33,.13),(53.57,2.1,.24,.14),trim=edge)
  fin(hot,(53.46,2,.084,.11),(54.16,1.7,.129,.15))
  commit("Discharge aperture vanes",2*n,.77)
  for z in [41.39,42.09,47.26,48.01,48.76,49.51]:
    for s in [-1,1]:
      a=.039+.0098*(z-41.39)
      bolt(black,4.76-.075*max(z-45,0),s*.57,z,.47,.116,a)
      bolt(edge,5.008-.075*max(z-45,0),s*.57,z,.087,.07,a)
  for z in [52.79,53.08,53.37,53.66]:
    pad(black,4.12-(z-52.79)*.446,0,z,.43,.63,.163,.161)
    pad(edge,4.335-(z-52.79)*.446,0,z+.099,.06,.65,.061,.161)
  commit("Ceramic screw caps and crown vents",n,0,True)
  # Grounded base ladders and feet follow each main post.
  fin(steel,(.11,4.6,1.67,1.29),(.4,4.57,1.68,1.3),(1.24,4.61,.91,1.12),(2.14,4.58,.62,.65),trim=dark)
  for z in [.54,.73,.92,1.11]:pad(tin,5.15,0,z,.21,1.06,.091)
  for y in [-.48,.48]:bolt(gold,5.22,y,.48,.12,.16)
  commit("Ground jacks",2*n,0,True)
def tower(core):
  n=4 if core else 3
  step=tau/n
  assembly('hub' if core else 'relay','Heart / Axiom' if core else 'Relay / Thistle',(-15,0,0) if core else (15,1,0),1 if core else .71)
  crown(black,(0,4.7),(.42,4.7),(.78,4.32),(2.3,4.32),(4,3.7),(7,2.85),(12,2.5),(24,2.3),(29,2.86),(36,2.2),n=18)
  for z,r,h,c in [(.65,4.67,.24,steel),(2.14,4.39,.38,tin),(3.3,4.04,.3,gold),(7,3.1,.64,tin),(10,2.83,.24,steel),(25,2.8,.47,steel),(28.8,3.2,.56,dark),(31.3,3.02,.58,steel),(34.8,2.78,1,gold)]:
    band(c,z,r,h)
  crown(dark,(30.5,2.7),(32,2.96),(37,2.45),(38.6,1.67),(41.1,1.26),n=18)
  crown(black,(38.12,1.78),(38.55,1.86),(39,1.76),(41.1,1.7),(41.4,1.85),n=18)
  band(steel,38.67,1.99,.43,18)
  band(arc,39.17,1.88,.27,18)
  band(gold,40.9,1.86,.42,18)
  commit("Reactor housing")
  # Long segmented sliding covers, with a deeper reveal between adjacent panels.
  fin(dark,(.08,4,2.83,1.97),(2.43,4,2.79,1.93),(6.1,3.45,2.16,1.62),(10,3.12,1.72,1.28),(18,2.7,1.58,1.15),(25,3,1.9,1.45),(30,3.55,2.17,1.36),trim=trim)
  fin(gold,(.6,4.94,1.55,.18),(2.3,4.94,1.55,.18),(5.5,4.34,.75,.22),(6.4,4.22,.5,.18))
  fin(steel,(5.86,4.15,1.28,.45),(7.7,3.95,1.52,.48),(10.2,3.7,1.22,.39),(11.64,3.67,.86,.31),trim=trim)
  for j,(z,z1,r,r1) in enumerate([(11.81,15.2,3.63,3.45),(15.32,18.3,3.45,3.34),(18.42,22.4,3.34,3.57),(22.55,25.9,3.58,3.91)]):
    fin([steel,tin,steel,trim][j],(z,r,1.07,.26),(z+.18,r+.04,1.24,.39),(z1-.18,r1+.04,1.27,.39),(z1,r1,.92,.26),trim=dark)
  fin(black,(8,4.21,.43,.135),(18,3.62,.37,.14),(25.8,4.15,.42,.16))
  fin(arc,(8.47,4.3,.09,.12),(18,3.71,.12,.1),(25.6,4.25,.1,.12))
  fin(dark,(5,3.2,.95,1.1),(26,2.85,.85,.95),(31,3.35,1.3,1.12),offset=step*.25)
  fin(copper,(4.6,3.7,.26,.23),(25.76,3.32,.24,.25),(29,3.8,.3,.28),offset=step*.25)
  commit("Segmented leg armor",n*2)
  # Recessed ladders, brackets and heat sinks, omitted in the horizon pass.
  for y in [-.87,.87]:
    pad(black,3.76,y,8.35,.33,.23,3.45)
    pad(edge,3.96,y,8.39,.14,.12,3.23)
    for z in [1.32,1.98]:bolt(pale,4.985,y,z,.1,.13)
  for z in [7.6,8.15,8.7,9.25,9.8]:
    pad(black,4.2-.098*(z-7.6),.425,z,.14,.47,.23)
    pad(pale,4.26-.098*(z-7.6),.43,z+.12,.09,.5,.06)
  for z,r in [(12.3,3.64),(15.15,3.47),(18.38,3.35),(22.5,3.53),(25.1,3.83)]:
    for y in [-.38,.38]:bolt(pale,r+.28,y,z,.18,.088)
    pad(dark,r-.18,0,z,.82,1.68,.17)
    pad(tin,3.61-(z-12)*.017,0,z,.54,1.17,.23,step*.25)
  fin(pale,(6.4,3.44,.15,.15),(23.73,2.98,.15,.15),(29,3.4,.15,.15),offset=step*.195)
  fin(tin,(6.4,3.44,.35,.28),(23.73,3.1,.32,.28),(29,3.4,.28,.18),offset=step*.305)
  for z,r in [(19.42,3.64),(19.65,3.65),(19.88,3.67)]:pad(gold,r,0,z,.11,1.22,.1)
  commit("Coolant runs and service panels",n*2,detail=True)
  # Raised neck with staggered actuators. Both models have different crowns.
  fin(dark,(24,3.1,1.6,1.36),(27,3.52,2.41,1.82),(31,3.97,2.64,1.72),(36,4,1.84,1.26),(40,3.55,1.23,.9),trim=steel)
  fin(gold,(25.7,4.08,1.11,.42),(27.5,4.42,1.93,.55),(31.8,4.78,1.82,.52),(33.72,4.68,1.1,.47),trim=edge)
  fin(black,(26.4,4.43,.44,.28),(30.75,4.94,.76,.32),(33.25,4.9,.56,.36))
  fin(ion,(27.5,4.7,.11,.15),(30.9,5.08,.18,.15),(33,5.04,.11,.13))
  fin(steel,(23.7,3,1.15,1),(32,3.55,2.22,1.28),(35,3.84,1.84,1.43),(39,3.12,1.25,1.02),offset=pi/n,trim=dark)
  fin(black,(33.8,3.65,1.05,1),(39,4.23,1.74,1.38),(45,4.21,1.73,1.4,.09),(51,3.73,1.52,1.04,.15),(54.7,3.12,1.03,1,.17),(55.5,2.69,.67,.67,.2),trim=steel)
  fin(gold,(38.2,4.7,1.23,.44),(43,4.85,1.26,.48,.06),(49.55,4.48,1.26,.33,.13),(52.2,4.09,.74,.27,.15),trim=edge)
  fin(trim,(39.14,4.97,.59,.22),(44,5.05,.82,.22,.07),(49.3,4.67,.73,.23,.13),(52,4.21,.21,.18,.15))
  fin(arc,(39.65,5.1,.145,.16),(44,5.18,.19,.16,.07),(49.14,4.81,.12,.16,.13))
  fin(steel,(51.12,3.77,1.73,1.18,.15),(53.72,3.45,1.41,1.17,.17),(55.3,2.97,.87,.94,.18),(55.5,2.78,.71,.87,.19),trim=pale)
  if core:
    fin(black,(3.54,4.13,1.08,.99),(10,3.52,1.5,1.14),(20,3.3,.83,.7),(28,3.99,2.12,1.2),(32,4,1.24,1.06),offset=step*.25,trim=steel)
    fin(gold,(4.3,4.61,.39,.45),(10,4.12,.46,.39),(20,3.71,.21,.31),(27,4.49,.79,.38),(30,4.42,.51,.28),offset=step*.25)
    fin(steel,(29,3.42,1.51,1.74),(34.75,4.36,2.02,1.84),(38.4,4.27,1.34,1.63),(42.4,3.61,.66,1.05),offset=pi/n,trim=tin)
  commit("Emitter pylons",n)
  for z,r,a in [(29,4.85,0),(41.1,4.91,.042),(48.1,4.68,.108),(52.87,4,.162)]:
    for y in [-.37,.37]:
      bolt(black,r,y,z,.68,.19,a)
      bolt(pale,r+.35,y,z,.08,.117,a)
  for j in range(6):
    pad(dark,4.06+.082*j,0,31.42+.41*j,.63,1.73,.19,pi/n)
  bolt(black,4.88,0,30,.33,.79)
  bolt(steel,5.04,0,30,.28,.58)
  bolt(rubber,5.19,0,30,.13,.43)
  bolt(alarm,5.27,0,30,.07,.17)
  commit("Bosses and standoffs",n,detail=True)
  # The old floating crystal is now a rotating induction cylinder.
  crown(black,(39,1),(41,1.44),(43,1.95),(49,1.95),(51,1.53),(53,.65),n=18)
  for z,r,h,c in [(41.85,1.88,.8,tin),(43.2,2.1,.6,steel),(44.12,2.19,.47,gold),(46.55,2.22,1.53,dark),(46.57,2.27,.29,hot),(48.77,2.22,.5,edge),(50.06,2.11,.66,steel),(51.12,1.72,.38,tin)]:
    band(c,z,r,h)
  crown(dark,(51.15,1.6),(51.87,1.47),(52.41,1.57),(53.31,1.47),(53.49,1.33),n=18)
  band(steel,52.07,1.61,.39,18)
  band(gold,53.35,1.59,.43,18)
  crown(ion,(53.4,1.19),(53.78,.99),(53.93,.89),n=18)
  crown(hot,(53.89,.71),(54.28,.45))
  commit("Induction cylinder",1,.77)
  for z in [43.5,47.79]:
    fin(trim,(z,2,.61,.41),(z+1.23,2.16,.83,.51),(z+2,2,.51,.31),trim=steel)
    pad(ion,2.08,0,z+1,.32,.157,2,pi/8)
  commit("Charging vanes",8,.77)
  for i,z in enumerate([36,46.6] if core else [36]):
    speed=(-1 if i else 1)*.52
    arcplate(dark,5.22,z,.83,1.32,0,step*.987,9,steel)
    arcplate(arc,5.65,z,.1,.19,0,step*.92,9)
    fin(tin,(z-1.42,5.18,.91,.74),(z-.91,5.36,1.78,1.09),(z+.85,5.36,1.78,1.09),(z+1.56,5.18,.64,.73),trim=gold)
    commit(["Gyroscope","Seal ring"][i],n,speed)
    for a in [-.19,.19]:
      arcplate(gold,5.39,z+.64,.69,.19,a*step,.187*step,4)
      arcplate(rubber,5.36,z-.36,.69,.24,a*step,.19*step,4)
    bolt(steel,5.95,0,z,.23,.42)
    bolt(black,6.1,0,z,.13,.24)
    bolt(arc,6.18,0,z,.11,.13)
    commit("Bearing trims",n,speed,True)
  detail(core,n,step)
tower(False)
tower(True)

assembly('gate','Breach / Occulus',(10,8,66),.20,radians(61))
# Linked turbine cassettes. The underside is exposed to the city.
arcplate(black,76.8,0,10.52,4.14,0,.517,6)
arcplate(tin,72.11,0,2.52,5.65,0,.488,5,steel)
arcplate(gold,70.99,0,.88,2.42,0,.485,5)
arcplate(ion,70.47,0,.27,1.43,0,.422,5)
arcplate(dark,81.89,0,2.32,5.12,0,.492,5,steel)
arcplate(copper,83.37,0,.85,1.21,0,.493,5)
for s in [-1,1]:
  arcplate(trim,77.46,s*2.08,6.65,2.35,.03,.421,5,steel)
  arcplate(black,75.71,s*3.23,1.32,.37,.03,.398,5)
  arcplate(arc,75.71,s*3.46,.57,.17,.03,.369,5)
  # Canted cowl, narrow clamping yoke at each end of cassette
  fin(dark,(s*1.6,78.1,10.62,13,.131),(s*4.44,78.8,9.3,11.02,.148),(s*5.24,79.7,6.45,7.93,.155),trim=steel)
  fin(gold,(s*2.43,77.4,2.51,13.61,-.223),(s*4.3,77,2.26,12.12,-.223),(s*4.81,76.4,1.55,9.02,-.223),trim=edge)
commit("Twelve stator cassettes",12,.092)
for s in [-1,1]:
  for j in range(5):
    pad(black,79.8,1.92-j*.98,s*5.2,4.21,.82,.22,.155)
    pad(steel,79.8,2.31-j*.98,s*5.44,4.22,.19,.38,.155)
  for r in [73.8,79.07]:
    pad(black,r,0,s*4.73,1.27,1.35,.27,-.223)
    pad(pale,r,0,s*4.9,.85,.77,.24,-.223)
  for a in [-.087,-.032,.023]:
    pad(dark,79.25,0,s*3.36,2.14,3.98,.43,a)
    pad(tin,79.5,0,s*3.58,.81,3.72,.24,a)
  pad(alarm,79.44,0,s*3.72,.47,.86,.12,-.032)
bolt(black,83.1,0,0,2.5,2.12,.14)
bolt(gold,84.43,0,0,.44,1.82,.14)
bolt(rubber,84.7,0,0,.27,1.35,.14)
bolt(arc,84.88,0,0,.12,.87,.14)
commit("Heat exchangers and flux ports",12,.092,True)
arcplate(dark,68.3,0,2.66,3.1,0,.253,3,steel)
arcplate(hot,66.84,0,.5,1.71,0,.193,3)
for s in [-1,1]:
  arcplate(gold,68.25,s*1.75,1.91,.56,0,.213,3,edge)
  arcplate(arc,67.26,s*1.65,.42,.41,0,.201,3)
commit("Focus",24,-.202)
arcplate(black,89.41,0,3.55,2.97,0,1.04,12,steel)
arcplate(steel,91.42,0,1.21,2.31,0,1.036,12)
arcplate(ion,92.12,0,.37,.64,0,1,12)
for s in [-1,1]:
  arcplate(gold,89.63,s*1.58,1.54,.38,0,1,12)
  fin(dark,(s*-.13,91,9.3,11.51),(s*3.17,91,8.1,10.32),(s*4.6,92,5.7,7.84),trim=steel)
  fin(trim,(s*4.44,91.9,4.2,6.33),(s*5.18,91.8,3.72,5.66),trim=gold)
  pad(black,92,0,s*5.14,3.42,1.54,.28)
  pad(arc,92,0,s*5.35,2.93,.82,.22)
commit("Collector",6,-.128)
for a in [-.43,-.23,.23,.43]:
  arcplate(tin,89.74,0,6.58,4.22,a,.046,1,steel)
  arcplate(black,89.74,0,5.57,4.72,a,.022,1)
  arcplate(gold,89.74,0,3.28,5.28,a,.019,1)
commit("Rail insulators",6,-.128,True)

blob='// Generated from the Blender meshes by portal33.py\nexport default '+json.dumps(data,separators=(',',':'))+'\n'
(out/'portal33-data.js').write_text(blob,encoding='utf-8')
for key in ('gate','relay','hub'):
  print(key,sum(n*k//3 for n,s,d,v,k,f in data[key]),'triangles')
print(len(blob),'bytes')
# Keep the preview lights and floor out of the web export.
def faceat(ob,pt):
  ob.rotation_euler=(Vector(pt)-ob.location).to_track_quat('-Z','Y').to_euler()
def lamp(name,loc,at,color,power,size):
  la=bpy.data.lights.new(name,'AREA');la.energy=power;la.color=color;la.shape='DISK';la.size=size
  ob=bpy.data.objects.new(name,la);sc.collection.objects.link(ob);ob.location=loc;faceat(ob,at)
lamp("Rim",(0,26,64),(0,0,34),(.38,.57,1),77000,28)
lamp("Key",(-26,-28,75),(0,0,31),(1,.81,.56),125000,25)
lamp("Fill",(21,-22,27),(0,0,28),(.67,.81,1),34000,19)
lamp("Crown",(31,-20,68),(0,10,65),(.44,.8,1),24000,20)
bpy.ops.mesh.primitive_plane_add(size=900,location=(0,0,-.02))
bpy.context.object.data.materials.append(materials[1])
bpy.ops.object.camera_add(location=(42,-132,82))
cam=bpy.context.object;sc.camera=cam;cam.data.type="ORTHO";cam.data.ortho_scale=98
faceat(cam,(0,3,42));sc.render.resolution_x=1024;sc.render.resolution_y=1440;cam.data.ortho_scale=104
sc.render.filepath=str(out/'Breach.png')
sc.frame_set(1)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Breach.blend'),compress=True)
bpy.ops.render.render(write_still=True)

cam.location=(26,-39,47);faceat(cam,(15,1,30))
cam.data.ortho_scale=21;sc.render.resolution_y=1180
sc.render.filepath=str(out/'Relay.png')
bpy.ops.render.render(write_still=True)
cam.location=(1,-69,45);faceat(cam,(-15,0,33));cam.data.ortho_scale=44
sc.render.filepath=str(out/'Axiom.png')
bpy.ops.render.render(write_still=True)
for part in sc.collection.children:
  if part!=coll:part.hide_render=True
cam.location=(-2,-45,78);faceat(cam,(10,8,66));cam.data.ortho_scale=41
sc.render.resolution_y=1024
sc.render.filepath=str(out/'Gate.png')
bpy.ops.render.render(write_still=True)
