"""AEGIS • 0.20 launch tower. Local Blender 4.5 / Python, no other dependencies.
Run with: blender --background --factory-startup --python-exit-code 1 --python tower.py
Units are metres, gameplay axes X right, Y up, Z inland.
"""
import bpy, bmesh, json, shutil, math
from math import sin, cos, radians, pi
from pathlib import Path
out=Path(__file__).parent
game=Path(__file__).resolve().parents[3]
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.name='AEGIS – East launch tower'
sc.unit_settings.system='METRIC'
palette={
 'Shadow':'0b1520', 'Carbon':'142333', 'Marine':'1c334d', 'Anodised':'394d67',
 'Glass':'284960','Pearl':'9bafbd','Edge':'dce4e4','Titanium':'667889',
 'Copper':'985623','Honey':'d28f44','LED.Ice':'7cd4ff','LED.Amber':'ff8e1c',
 'LED.Ivory':'ffbb52','LED.Flush':'ff2720','LED.Cool':'469ccd'
}
def linear(x): return x/12.92 if x<.04045 else ((x+.055)/1.055)**2.4
mats={}
for k,h in palette.items():
    c=[linear(v/255.) for v in bytes.fromhex(h)]+[1.]
    m=bpy.data.materials.new(k)
    m.diffuse_color=c;m.use_nodes=True
    node=m.node_tree.nodes.get('Principled BSDF')
    node.inputs['Base Color'].default_value=c
    node.inputs['Metallic'].default_value=.65 if k in ['Titanium','Pearl','Edge','Copper','Honey'] else .34
    node.inputs['Roughness'].default_value=.17 if k=='Glass' else .31
    if k.startswith('LED.'):
        node.inputs['Emission Color'].default_value=c
        node.inputs['Emission Strength'].default_value=4.9
    mats[k]=m
verts=[];polys=[];paints=[];turn=0
def hull(rings,paint,edge=None):
    """Join matching planar sections. Individual hulls stay editable in edit mode."""
    def rotate(x,y,z):
        x,z=[(x,z),(z,-x),(-x,-z),(-z,x)][turn%4]
        return (x,-z,y)
    base=len(verts);n=len(rings[0])
    def face(indices,p):
        polys.append(indices);paints.append(p)
    for j,r in enumerate(rings):
        assert len(r)==n
        verts.extend(rotate(*v) for v in r)
        a=base+(j-1)*n
        if j:
            for i in range(n):
                b=a+(i+1)%n
                face([a+i,b,b+n,a+i+n],edge or paint)
    face(list(range(base+n-1,base-1,-1)),paint)
    face(list(range(len(verts)-n,len(verts))),paint)
def loft(profile,c):
    rings=[]
    for y,x,z,w,d,r in profile:
        l=x-w/2;h=x+w/2;f=z-d/2;b=z+d/2
        ring=[(l+r,f),(h-r,f),(h,f+r),(h,b-r),(h-r,b),(l+r,b),(l,b-r),(l,f+r)]
        if not r:ring=ring[::2]
        rings.append([(i,y,k) for i,k in ring])
    hull(rings,c)
def box(x,y,z,w,h,d,c,r=0):
    loft([(a,x,z,w,d,r) for a in (y,y+h)],c)
def plate(points,z,d,c,edge=None):
    hull([[(x,y,j) for x,y in points] for j in (z,z+d)],c,edge)
def rod(a,b,w,z,d,c):
    x,y=a;u,v=b
    p=math.hypot(u-x,v-y)
    dx,dy=(v-y)*w*.5/p,(x-u)*w*.5/p
    plate([(x-dx,y-dy),(u-dx,v-dy),(u+dx,v+dy),(x+dx,y+dy)],z,d,c)
def arc(r,thickness,z,d,a,b,c,n=8):
    rings=[]
    for i in range(n+1):
        angle=radians(a+(b-a)*i/n)
        rings.append([(k*cos(angle),18+k*sin(angle),v) for k,v in
            [(r,z),(r-thickness,z),(r-thickness,z+d),(r,z+d)]])
    hull(rings,c)
def finish(name):
    global turn
    me=bpy.data.meshes.new(name)
    me.from_pydata(verts,[],polys)
    used=list(dict.fromkeys(paints))
    for k in used: me.materials.append(mats[k])
    for f,k in zip(me.polygons,paints):f.material_index=used.index(k)
    bm=bmesh.new();bm.from_mesh(me);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(me);bm.free()
    me.update()
    assert not me.validate(verbose=True),name
    ob=bpy.data.objects.new(name,me);sc.collection.objects.link(ob)
    print(name,len(verts),'vertices',len(polys),'polygons')
    verts.clear();polys.clear();paints.clear();turn=0

# Shoulder pods at either side of the through passage.
loft([(0,0,0,16,52,1.05),(.7,0,0,16,52,1.05),(1.6,0,0,15.2,51,1.3),
      (10,0,0,15.2,51,1.3),(12.5,-.4,0,15.15,51.9,1.25)],'Carbon')
for y in (.16,1.14,10.7,11.86):box(0,y,0,15.91,.37,51.91,'Titanium',1.25)
for turn in (0,2):
    box(0,2,25.48,12.85,8.35,.4,'Glass')
    for s in (-1,1):
        rod((s*5.7,1.32),(s*3.43,10.85),1.26,25.6,.47,'Pearl')
        rod((s*4.78,1.32),(s*2.51,10.85),.23,25.67,.33,'Honey')
        rod((s*5.7,2.1),(s*3.75,10),.12,26.06,.04,'LED.Ice')
    box(0,2.12,25.68,6.1,7.89,.2,'Shadow')
    for i in range(10): box(0,2.37+i*.72,25.85,5.75-i*.17,.25,.23,'Titanium')
    box(0,9.52,25.89,3.8,.22,.11,'LED.Amber')
turn=1
for i in range(6):
    x=(i-2.5)*7.91
    box(x,2,7.54,7.65,8.5,.18,'Glass')
    for y in (3.3,5.6,7.9):box(x,y,7.72,7.6,.22,.15,'Anodised')
    box(x,10.16,7.72,7.1,.19,.22,'LED.Cool')
    rod((x-3.85,1.5),(x+3.85,10.94),.67,7.82,.33,'Pearl')
    box(x-3.79,1.5,7.78,.41,9.15,.42,'Anodised')
finish('Pier')

# The crown is a chamfered prism with terraced belt courses, radial dials
# and a relief A adapted from our game's vector wordmark (including its skew).
loft([(0,0,0,47.5,51.75,4.2),(1,0,0,48,52,4.4),(3.3,0,0,44.5,48.5,4.4),
      (31.7,0,0,44.5,48.5,4.4),(34.5,0,0,47.89,51.89,4.4),(36,0,0,44,48,4.4)],'Marine')
for y,h,w,c in [(.15,.55,48.17,'Pearl'),(.78,.15,48.18,'LED.Amber'),
        (1.34,.33,47.83,'Titanium'),(32,.54,46.6,'Titanium'),
        (33,.25,47.3,'LED.Cool'),(34.15,.68,48,'Pearl'),(35.4,.31,46.15,'Honey')]:
    box(0,y,0,w,h,w+4,c,4.4)
for turn in range(4):
    z0=24.25 if turn%2==0 else 22.25
    # Deep, layered corner fairings and sawtooth vents.
    for s in (-1,1):
        side=[(s*x,y) for x,y in [(14.4,1.9),(17.65,1.9),(20.37,12.6),(20.37,24.3),(17.65,33.4),(14.4,33.4),(17.46,22),(17.46,13)]]
        plate(side,z0-.83,1.86,'Pearl','Titanium')
        for a,b in [((16.29,2.2),(18.93,13)),((18.93,13),(18.93,23)),((18.93,23),(16.29,33.4))]:
            rod((s*a[0],a[1]),(s*b[0],b[1]),.6,z0+1.02,.08,'Carbon')
            rod((s*a[0],a[1]),(s*b[0],b[1]),.21,z0+1.09,.06,'LED.Cool')
        for i in range(4):
            for high in (0,1):
                y=4.2+i*.71
                rod((s*10.4,36-y if high else y),(s*14.1,36-y if high else y),.26,z0,.3,'Titanium')
    # Matte backing, double bezel, four floating sections and twelve ticks.
    for a in range(0,360,90):
        arc(16.81,5.9,z0-.54,.74,a,a+90,'Carbon',20)
        arc(16.73,.79,z0+.15,.66,a+2,a+88,'Pearl',20)
        arc(16.31,.16,z0+.8,.08,a+4,a+71,'LED.Ice',18)
        arc(16.31,.16,z0+.8,.08,a+73,a+86,'LED.Amber',4)
        arc(15.45,.29,z0+.18,.53,a+3,a+87,'Honey',20)
        arc(14.86,1.31,z0+.16,.49,a+4,a+86,'Anodised',19)
        arc(13.71,.19,z0+.63,.07,a+4,a+86,'LED.Cool',19)
        for t in (a+10,a+45,a+80):
            arc(14.7,.67,z0+.64,.18,t-1.42,t+1.42,'Pearl',1)
        arc(17.06,2.05,z0+.17,.96,a-1.5,a+1.5,'Titanium',2)
        arc(16.75,1.21,z0+1.13,.14,a-.87,a+.87,'LED.Amber',1)
    # Three interlocked bars. Slightly narrower luminous top than amber-gold bevel.
    box(0,7,z0-.01,20,22,.17,'Carbon')
    for f,z,d,c in [(1.088,.18,.89,'Copper'),(1.043,1.07,.42,'Honey'),(1,1.49,.18,'LED.Ivory')]:
        def A(p):
            x,y=p
            return ((x-36.5+(43-y)*.12278)*.238*f,18.3+(43-y)*.24*f)
        for part in [[(0,86),(23,0),(55,0),(39,19),(31,51),(27,69),(23,86)],
                     [(55,0),(73,86),(50,86),(47,69),(44,51),(39,19)],
                     [(27,69),(31,51),(44,51),(47,69)]]:
            plate([A(v) for v in part],z0+z,d,c)
turn=0
# Roof hatches and louvred heat exchangers frame the central antenna.
box(0,36,0,24,.12,31,'Carbon',3.3)
for s in (-1,1):
    for i in range(5):box(s*7,36.1,(i-2)*5.5,8.5,.16,4.7,'Anodised',.62)
    for i in range(16):box(s*7,36.24,(i-7.5)*1.58,7.4,.19,.28,'Titanium')
finish('Vault')

# Crown fins: sloped silhouettes rather than a squared roofline.
loft([(0,0,0,5,24,.87),(2,0,0,4.2,23,.64),(10,.65,0,3.54,16,.47),
      (21,1.65,0,1.38,4,.34)],'Titanium')
for turn in (0,2):
    s=1 if turn==0 else -1
    for x0,y,z,w,c in [(0,2,11.5,.4,'LED.Ice')]:
        hull([[(s*xi+u,yi,zi+v) for u,v in [(-w,0),(w,0),(w,.18),(-w,.18)]]
              for xi,yi,zi in [(x0,y,z),(.65,10,8),(1.63,20.86,2.1)]],c)
turn=0
box(1.65,20.95,0,.54,.42,1.4,'LED.Flush')
turn=1
for i in range(7):
    y=2+i*1.6
    box(0,y,2.21,17-i*1.43,.33,.41,'Pearl')
finish('Fin')
loft([(0,0,0,3.8,3.8,.73),(3,0,0,3.2,3.2,.59),(17,0,0,.81,.81,.18)],'Titanium')
for i in range(9):box(0,1.13+i*1.74,0,3.92-i*.33,.19,3.92-i*.33,'Honey' if i%2 else 'Pearl',.28)
box(0,17,0,.42,10,.42,'Anodised')
box(0,27,0,.21,4,.21,'Pearl')
for y in (16.71,21.82,26.85,30.6):box(0,y,0,.54,.41,.54,'LED.Flush')
finish('Mast')

# Open landing pad at the back. Its chevrons point into the actual tunnel.
loft([(0,0,0,19,17,1.2),(.84,0,0,21,18,1.05),(1.17,0,0,21,18,1.05)],'Carbon')
for s in (-1,1):
    for i in range(8):
        z=-7.875+i*2.25
        box(s*3.86,1.168,z,7.63,.011,2.19,'Marine',.23)
        box(s*8.46,1.167,z,1.43,.024,2.16,'Titanium')
        box(s*8.46,1.191,z,1.18,.01,.17,'LED.Amber')
        for k in range(3):box(s*4.73,1.182,z+(k-1)*.52,.23,.012,.33,'Pearl')
    for x,w,c in [(.42,.142,'Pearl'),(2.56,.23,'Titanium'),(2.86,.074,'LED.Cool'),(7.21,.18,'Honey'),(9.78,.26,'LED.Ice')]:
        box(s*x,1.185,0,w,.018,16.3,c)
    for z in (-5.85,-1.84,2.17,6.18):
        for d,c in [(0,'Honey'),(.31,'LED.Amber')]:
            hull([[(s*x,y,t+z+d) for x,t in [(1.04,-.54),(2.18,.31),(2.18,.44),(1.04,-.41)]] for y in (1.19,1.206)],c)
    box(s*9.52,.34,0,2.01,.36,16,'Pearl')
    box(s*8.71,.21,0,.67,.67,17.4,'Honey')
    for z in (-6.2,-2.16,2.16,6.2):box(s*10.48,.79,z,.094,.17,2.58,'LED.Amber')
for y,c in [(.37,'Titanium'),(.73,'Pearl')]:box(0,y,9,18.55,.18,.07,c)
finish('Apron')

# Reusable 4 m service bays, attached to floor cells at runtime.
box(0,0,.14,4,4,.28,'Carbon')
box(0,0,.47,1.86,4,.56,'Titanium',.16)
for s in (-1,1):
    box(s*1.54,0,.31,.49,4,.26,'Pearl')
    box(s*.72,0,.75,.22,4,.11,'Pearl')
box(0,0,.755,.57,4,.05,'Anodised')
box(0,0,.79,.084,3.94,.04,'LED.Cool')
finish('Rib')
box(0,.1,.18,4,3.66,.25,'Glass')
for s in (-1,1):
    box(s*1.89,0,.24,.21,4,.45,'Titanium')
    box(s*.62,.14,.32,.073,3.5,.05,'Anodised')
    box(s*1.39,3.16,.33,.63,.096,.06,'LED.Ivory')
box(0,0,.21,4,.17,.42,'Shadow')
box(0,3.59,.23,4,.41,.46,'Carbon')
box(0,3.64,.48,4,.10,.08,'Honey')
finish('Lobby')

# Export a kit at local origins. Save the editable source assembled for inspection.
glb=out/'tower.glb'
bpy.ops.export_scene.gltf(filepath=str(glb),export_format='GLB',export_yup=True,export_texcoords=False,
                          export_normals=True,export_materials='EXPORT',export_animations=False,export_cameras=False)
def place(name,coords,rot=0,duplicate=False):
    a=bpy.data.objects[name]
    if duplicate:
        a=a.copy();sc.collection.objects.link(a)
    x,y,z=coords
    a.location=(x,-z,y);a.rotation_euler.z=rot
    return a
place('Pier',(16,176,0));place('Pier',(-16,176,0),pi,True)
place('Vault',(0,188.5,0))
place('Fin',(17,224.5,0));place('Fin',(-17,224.5,0),pi,True)
place('Mast',(0,224.5,0));place('Apron',(0,175,39))
place('Rib',(22,0,26));place('Lobby',(18,0,26))
box(0,0,0,48,176,52,'Glass')
box(0,176,0,11,.17,60,'Carbon')
for s in (-1,1):box(5.91*s,176,0,.82,8.35,60,'Carbon')
box(0,184.35,0,12.64,.72,60,'Anodised')
finish('Guide • body and runway built by game')
for f in range(4):
    a=f*pi/2
    for s in (-1,1):
        for i in range(44):
            if f==0 and s==1 and i==0: continue
            u=(22 if f%2==0 else 24)*s;v=26 if f%2==0 else 24
            place('Rib',(u*cos(a)+v*sin(a),4*i,v*cos(a)-u*sin(a)),a,True)
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        space=area.spaces.active
        space.shading.color_type='MATERIAL'
        space.region_3d.view_distance=131
        space.region_3d.view_location=(0,0,172)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'tower.blend'),compress=True)
shutil.copyfile(glb,game/'assets19'/'tower.glb')
print('AEGIS tower export:',glb.stat().st_size,'bytes')

