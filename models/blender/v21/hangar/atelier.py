"""AEGIS | fitted Titan body and 17 upgrades. The source is in mm, local Y up.
Each fitting is closed. Export positive X. Bind each to a matching actuator.
The editable scene includes the 18 suits and the matching mechanical kit."""
from pathlib import Path
src=Path(__file__).parent
common=src.parent/'titan'/'shared.py'
exec(compile(common.read_text(encoding="utf-8"),str(common),'exec'),globals())
catalog=json.loads((src/'models.json').read_text(encoding='utf-8'))
rig=json.loads((src.parent/'titan'/'original.json').read_text(encoding='utf-8'))['transforms']
assert len(catalog)==18
basis=Matrix.Rotation(pi/2,4,'X')
def pose(name):
    a=rig[name]
    return basis @ Matrix([a[i:i+4] for i in range(0,16,4)]).transposed() @ basis.inverted()
def mount(joint):bind(f'{index}_{joint}')
def shell(c,grid,depth=7,edge=E,step=.83):
    plate(c,grid,(0,0,depth),edge,step,D)
def flank(c,grid,depth=9,edge=E,step=.78):
    plate(c,grid,(-depth,0,0),edge,step,D)
def blade(c,pts,off,edge=E,b=1):
    m=len(pts)
    n=Vector(off).normalized()
    ctr=sum(map(Vector,pts),Vector())/m
    top=[Vector(p)+(ctr-Vector(p)).normalized()*b for p in pts]
    wall=[Vector(p)+n*b for p in pts]
    inner=[Vector(p)+Vector(off) for p in pts]
    faces=[tuple(range(m)),tuple(range(m*2,m*3))]
    for a in [0,m]:
        faces.extend([(a+i,a+(i+1)%m,a+m+(i+1)%m,a+m+i) for i in range(m)])
    put(top+wall+inner,faces,[c,C]+[edge]*m+[D]*m,False)
def arc(c,x,y,z,r,w,start,end,thick=8,n=10):
    wall=[]
    for rad in [r,r-w]:
        wall.append([(x,y+rad*math.cos(start+(end-start)*i/n),z+rad*math.sin(start+(end-start)*i/n)) for i in range(n+1)])
    flank(c,wall,thick,c,.42)
def disc_stack(center,r,code,n):
    disc('x',center,[(i,s*r) for i,s in [(-9,1),(-1,1),(0,.93),(1,.85),(.3,.73),(1,.61),(2,.45),(2,.27)]],
         [C,D,code,T,V,code,D],n)
def crown():
    # A shallow cheek groove below the original sockets. Both eyes, the
    # bridge and the V of the brow remain exactly as modelled on Titan.
    mount('mask')
    if variant in [0,2,4]:
        shell(T,[[(69,109,-117),(75,111,-107),(80,114,-99)],
                 [(60,77,-119),(69,87,-108),(75,98,-99)],
                 [(43,35,-127),(55,48,-111),(61,63,-106)]],7,E,.69)
        shell(trim,[[(66,95,-120),(69,101,-116)],[(48,42,-126),(53,49,-119)]],7,T,.53)
    if variant in [1,3,5]:
        shell(trim,[[(73,164,-112),(86,165,-94)],
                    [(70,143,-122),(86,143,-92)],
                    [(69,133,-121),(85,132,-93)]],9,E,.76)
        shell(C,[[(71,137,-120),(84,136,-99)],[(69,133,-120),(85,132,-99)]],5,T,.58)
    if variant==0:
        shell(C,[[(0,221,-136),(14,227,-129),(33,232,-111)],
                 [(0,191,-152),(12,201,-147),(23,214,-133)],
                 [(0,160,-159),(5,167,-157),(13,185,-153)]],9,trim,.7)
        shell(trim,[[(4,216,-143),(9,218,-142)],[(1,178,-159),(4,181,-159)]],8,B,.55)
    if variant==1:
        shell(D,[[(2,214,-139),(31,227,-116),(54,216,-112)],
                 [(2,186,-155),(28,208,-137),(49,204,-121)],
                 [(2,157,-158),(22,187,-151),(41,201,-134)]],11,E,.88)
        shell(trim,[[(2,188,-156),(46,207,-129)],[(2,175,-159),(39,203,-134)]],6,T,.7)
    if variant==2:
        shell(trim,[[(2,205,-147),(21,220,-137),(48,218,-116)],
                    [(2,151,-161),(15,172,-155),(28,198,-141)]],12,T,.85)
        shell(A,[[(1,211,-145),(7,214,-145)],[(0,167,-161),(4,174,-160)]],8,E,.57)
    if variant==3:
        shell(S,[[(37,216,-131),(55,216,-115),(69,203,-109)],
                 [(43,201,-132),(61,197,-118),(75,180,-105)],
                 [(53,172,-132),(66,180,-119),(79,165,-105)]],9,B,.87)
        shell(trim,[[(49,209,-129),(61,201,-119)],[(52,176,-134),(63,182,-124)]],8,E,.63)
    if variant==4:
        shell(D,[[(0,210,-146),(25,222,-135)],[(0,174,-158),(19,199,-147)]],9,trim,.6)
        for k in range(3):
            y=191+k*7
            shell(trim,[[(3,y,-156+k*2),(15,y+9,-151+k*3)],[(3,y-3,-157+k*2),(15,y+6,-152+k*3)]],6,E,.41)
    if variant==5:
        shell(trim,[[(0,205,-148),(32,221,-130),(51,214,-118)],
                    [(0,187,-155),(31,205,-140),(55,207,-119)],
                    [(0,178,-157),(22,198,-147),(48,198,-128)]],11,T,.85)
    if heavy:
        shell(D,[[(0,24,-155),(24,24,-146),(44,34,-128)],
                 [(0,8,-157),(24,8,-141),(37,15,-127)],
                 [(0,-9,-149),(15,-9,-142),(31,-6,-130)]],8,B,.9)
        for j in range(3):
            y=1+j*6
            shell(T,[[(1,y,-158),(17,y,-151)],[(1,y+2,-158),(16,y+2,-152)]],5,T,.42)

def temples():
    mount('head')
    x=115+3*int(heavy)
    y=124+3*(index%4)
    r=40+index%4*3+5*int(heavy)
    n=([8,12,22,10,6,18][variant])
    # Camera cheeks, upper shell and rear cooling lips never enter the visor.
    blade(S,[(96,169,-70),(102,174,-24),(100,87,1),(90,72,-59),(82,126,-77)],(-14,0,9),E,1.42)
    blade(trim,[(94,162,-71),(101,155,-57),(99,113,-57),(87,133,-79)],(-9,0,7),B,.7)
    disc_stack((x,y,-3),r,trim,n)
    for k in range(2+index%3):
        length=2*pi/(2+index%3)
        arc(H,x+3,y,-3,r*.695,2.4,length*k+.21,length*(k+1)-.14,5,7)
    disc('x',(x+1,y,-3),[(0,r*.26),(3,r*.23),(3,r*.13),(4,r*.10)],[V,T,H],8)
    if heavy:
        flank(S,[[(89,187,-49),(100,192,-7),(94,189,44)],
                 [(105,171,-46),(111,178,4),(109,158,56)],
                 [(110,155,-39),(115,166,7),(109,144,61)]],18,B,1.25)
    else:
        flank(A,[[(91,189,-33),(90,194,30)],[(101,180,-36),(99,184,30)],
                 [(103,163,-33),(103,166,43)]],10,E,1)
    blade(C,[(103,144,33),(104,124,68),(81,97,96),(76,51,83),(97,71,29)],(-13,0,-12),T,1.4)
    for k in range(3+index%4):
        z=49+k*3
        blade(trim if k==0 else E,[(104-k*2,134-7*k,z),(100-2*k,132-7*k,z+18),
              (100-2*k,129-7*k,z+18),(104-k*2,131-7*k,z)],(-9,0,-5),D,.49)
    if index in [3,6,9,13,15]:
        blade(S,[(99,164,1),(103,180,51),(106,193,101),(93,132,76)],(-15,0,-4),trim,1)
        blade(A,[(107,173,30),(109,190,97),(105,165,73)],(-13,0,-3),E,.55)
    if index in [2,8,16]:
        blade(S,[(99,90,16),(101,64,23),(79,10,-16),(81,46,-56),(97,85,-39)],(-12,0,0),D,1.2)
        for k in range(3):disc('x',(97,61+7*k,-21+5*k),[(0,3.8),(3,3.1)],T,7)
    if index in [5,11,17]:
        arc(B,x+5,y,-3,r*.96,5.6,-1.7,2.2,8,19)
        arc(H,x+6,y,-3,r*1.04,2,-1.62,1.63,6,17)
    shell(S,[[(0,132,121),(29,135,121),(64,121,102),(84,102,77)],
             [(0,113,124),(33,114,121),(64,101,99),(79,89,80)],
             [(0,73,118),(29,72,113),(58,67,97),(71,61,72)]],-15,E,1)
    w=6+index%6*2
    shell(trim,[[(1,131,125),(w,127,125),(46,129,117)],[(1,112,128),(w,118,127),(44,126,118)]],-9,D,.7)
    for k in range(2+variant%3):
        shell(H if not k else T,[[(5,99-6*k,125),(31,101-6*k,121)],[(5,96-6*k,125),(29,98-6*k,121)]],-10,T,.43)

def reactor():
    mount('chest')
    # Reactor frame. Step back from the luminous diamond to leave the core
    # and its moving assembly exposed on every variant.
    a=1 if heavy else 0
    if variant in [0,2,5]:
        shell(T,[[(4,455,-184),(58,411,-191),(95,368,-178),(59,326,-179),(3,286,-173)],
                 [(4,441,-190),(40,406,-194),(76,369,-190),(41,334,-187),(3,296,-182)]],19,E,.97)
        shell(trim,[[(5,450,-192),(55,411,-195),(87,369,-188),(57,330,-185),(5,291,-181)],
                    [(6,444,-193),(48,409,-196),(80,369,-191),(49,330,-187),(5,298,-183)]],11,E,.59)
    if variant in [1,3,4]:
        shell(D,[[(7,447,-187),(56,419,-184),(104,375,-177),(74,326,-169),(28,299,-173)],
                 [(6,443,-191),(43,411,-193),(78,369,-192),(46,331,-186),(18,308,-181)]],22,E,1.23)
        for k in range(3):
            y=350+k*16
            blade(H,[(83+k,y,-193),(93+k,y+6,-187),(92+k,y+11,-187),(81+k,y+6,-193)],(0,0,18),T,.39)
    if variant in [0,1,3]:
        # Arched clavicle crest and an outer return with a stepped paint break.
        shell(S,[[(6,474,-174),(69,501,-162),(118,524,-126),(162,503,-107)],
                 [(17,454,-186),(75,467,-179),(122,490,-151),(160,479,-119)],
                 [(31,432,-195),(75,451,-182),(120,461,-162),(163,464,-129)]],24,trim,1.65)
        shell(trim,[[(29,451,-191),(87,470,-176),(125,489,-151),(158,482,-124)],
                    [(32,436,-197),(79,459,-184),(121,475,-163),(157,471,-129)]],13,E,1.02)
        if variant==1:
            for j in range(3):
                x=70+j*12;z=-185+3*j
                blade(H,[(x,484+j*4,z),(x+5,487+j*4,z+1),(x+2,468+j*4,z-1),(x-3,466+j*4,z-2)],(0,0,16),E,.55)

    else:
        shell(C,[[(73,464,-181),(109,510,-145),(167,513,-101)],
                 [(71,426,-194),(112,470,-168),(183,488,-103)],
                 [(97,392,-183),(147,447,-155),(194,439,-105)]],24,T,1.6)
        for i in range(1+variant%3):
            y=420+i*22
            shell(trim if i==0 else S,[[(76-i*9,y,-194),(136-i*9,y+49,-160),(174-i*8,y+59,-116)],
                    [(92-i*9,y-14,-189),(145-i*9,y+32,-155),(180-i*8,y+47,-115)]],18,B,.94)
    blade(S,[(77,346,-186),(117,399,-177),(176,436,-132),(201,393,-78),(138,330,-143),(102,307,-158)],(-2,1,25),E,1.37)
    shell(trim if heavy else A,[[(77,350,-191),(117,388,-178),(180,432,-130),(203,394,-86)],
           [(89,340,-187),(133,373,-166),(183,416,-127),(200,385,-90)]],16,E,.84)
    for k in range(index%4+2):
        x=107+13*k;y=336+10*k;z=-175+7*k
        blade(H if k==1 else T,[(x,y,z),(x+11,y+9,z+5),(x+11,y+14,z+5),(x,y+5,z)],(0,0,20),T,.43)
    mount('spine')
    shell(C,[[(72,345,174),(138,387,149),(178,437,119)],[(78,261,175),(132,304,162),(183,371,109)]],-28,E,1.3)
    shell(trim,[[(79,336,181),(133,380,162),(176,418,126)],[(89,310,180),(131,367,169),(171,396,136)]],-19,B,.84)
    for k in range(2+variant%3):
        y=284+k*14
        shell(H if not k else T,[[(89,y,180),(119,y+21,170)],[(90,y-4,178),(120,y+16,169)]],-24,E,.5)

attachments=[]
layers={}
for index,k in enumerate(catalog):
    layers[index]=collection(f'{index+1:02d}  |  '+k['name'])
    if index==0:continue
    variant=[0,3,1,0,5,4,0,2,3,2,2,3,4,1,5,0,1,5][index]
    trim=[B,E,A,E,B,A,E,A,B,E,A,A,B,E,A,A,G,G][index]
    heavy=index in (2,5,8,12,16)
    batches.clear()
    crown()
    temples()
    reactor()
    for (tag,_,tier),data in batches.items():
        o=object_mesh(tag,*data)
        layers[index].objects.link(o)
        o.select_set(True)
        attachments.append((o,index,tag.split('_')[-1]))
bpy.ops.export_scene.gltf(filepath=str(src/'wardrobe.glb'),export_format='GLB',use_selection=True,
 export_yup=True,export_animations=False,export_cameras=False,export_lights=False,
 export_texcoords=False,export_tangents=False,export_normals=True,export_materials='EXPORT')
# Material-linked instances of the actual Titan body keep the complete library compact.
with bpy.data.libraries.load(str(src.parent/'titan/export/Titan.blend'),link=False) as (available,assets):
    assets.objects=available.objects
originals=[o for o in assets.objects if o and o.type=='MESH']
def coat(o,i):
    for j,m in enumerate(colors[i]):
        o.material_slots[j].link='OBJECT'
        o.material_slots[j].material=m
def offset(i):
    x=i%6
    y=i//6
    if i>=15:x=i-15+1.5;y=3
    if 12<=i<15:x=i-12+1.5
    return Matrix.Translation(((x-2.5)*1.48, (3-y)*2.65,0))@Matrix.Rotation(3.141592653589793,4,'Z')
colors=[]
for i,item in enumerate(catalog):
    palette=[]
    for j,hexcode in enumerate(item['palette']):
        m=paint[j].copy()
        m.name=item['name']+' / '+str(j)
        m.diffuse_color=tuple((a/255)**2.2 for a in bytes.fromhex(hexcode))+(1,)
        p=m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value=m.diffuse_color
        if j in (H,L): p.inputs['Emission Color'].default_value=m.diffuse_color
        palette.append(m)
    colors.append(palette)
    for proto in originals:
        copy=proto.copy()
        copy.name=item['name']+' · '+proto.name
        layers[i].objects.link(copy)
        copy.matrix_world=offset(i)@proto.matrix_basis
        coat(copy,i)
    for j,gear in enumerate(item['gear']):
        p=gear['points'];t=gear['triangles']
        pts=[(x,-z,y) for x,y,z in zip(p[0::3],p[1::3],p[2::3])]
        faces=list(zip(t[0::3],t[1::3],t[2::3]))
        o=object_mesh(item['name']+f' / Drive {j+1}',pts,faces,gear['finish'],[False]*len(faces),False)
        layers[i].objects.link(o)
        coat(o,i)
        o.matrix_world=offset(i)
for o,i,tag in attachments:
    o.select_set(False)
    o['runtime_tag']=o.name
    o.matrix_world=offset(i)@pose('head' if tag in ('head','mask') else 'spine')
    coat(o,i)
    clone=o.copy()
    layers[i].objects.link(clone)
    clone.matrix_world=offset(i)@pose('head' if tag in ('head','mask') else 'spine')@Matrix.Diagonal((-1,1,1,1))
    clone.name='Port '+o.name
scene=bpy.context.scene
rig=collection('Studio • front row')
def place(data,pos,aim):
    obj=bpy.data.objects.new(data.name,data)
    rig.objects.link(obj)
    obj.location=pos
    obj.rotation_euler=(Vector(aim)-Vector(pos)).to_track_quat('-Z','Y').to_euler()
    return obj
camera=bpy.data.cameras.new('Stratos • Onyx • Helios')
camera.lens=60
scene.camera=place(camera,(.32, -8.13,1.52),(0,0,1.02))
for name,power,color,size,pos in [
 ('Silk',670,(.86,.92,1),4.4,(-3,-4,4.7)),
 ('Bounce',410,(1,.82,.60),3.7,(3.7,-2.5,2.4)),
 ('Edge',810,(.64,.77,1),3.2,(0,1.5,4.2))]:
    lamp=bpy.data.lights.new(name,'AREA')
    lamp.energy=power
    lamp.color=color
    lamp.shape='RECTANGLE'
    lamp.size=size
    lamp.size_y=.7
    place(lamp,pos,(0,0,1))
scene.world=bpy.data.worlds.new('Slate')
scene.world.color=(.075,.1,.15)
scene.render.resolution_x=1920
scene.render.resolution_y=1080
scene.render.resolution_percentage=100
bpy.context.view_layer.update()
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type=='VIEW_3D':
            space=area.spaces.active
            space.overlay.show_overlays=False
            space.shading.color_type='MATERIAL'
            space.shading.show_cavity=True
            space.region_3d.view_distance=5.1
            space.region_3d.view_location=(0,0,1.02)
            space.region_3d.view_rotation=Vector((.06,1,-.08)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(src/'Lineup.blend'),compress=True)
print('Lineup',len(attachments),'fittings',len(originals),'parent meshes',(src/'wardrobe.glb').stat().st_size)
