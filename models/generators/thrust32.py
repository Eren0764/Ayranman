"""Blender 4.5: nozzle hardware and keyed response. Pass an output directory after --."""
import bpy, math, sys, json
from pathlib import Path
from math import sin, cos, pi
from mathutils import Vector
output = Path(sys.argv[sys.argv.index('--') + 1])
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.fps = 60
sc.frame_start, sc.frame_end = 1, 25
def material(label, color, metal, emission=0):
    m = bpy.data.materials.new(label)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    b = m.node_tree.nodes.get('Principled BSDF')
    b.inputs['Base Color'].default_value=(*color,1)
    b.inputs['Metallic'].default_value=metal
    b.inputs['Roughness'].default_value=.31
    if emission:
        b.inputs['Emission Color'].default_value=(*color,1)
        b.inputs['Emission Strength'].default_value=emission
    return m
mats=[material('Heat shield',(.021,.037,.053),.88),material('Brushed alloy',(.35,.44,.55),.83),
      material('Ceramic',(.065,.092,.13),.44),material('Ion channel',(.12,.77,1),.3,4)]
def blade(name,angle,span,rows,colors,hinge):
    # A thin, closed strip folded over the lip. The local X axis is the hinge tangent.
    v=[]; f=[]
    for z,inner,outer,sweep,w in rows:
        for x,r in [(-1,inner),(-1,outer),(1,outer),(1,inner)]:
            a = x*span*w+sweep
            v.append((sin(a)*r,cos(a)*r-.91,z))
    for j in range(len(rows)-1):
        for k in range(4):
            i=j*4+k; b=j*4+(k+1)%4
            f.append((i,b,b+4,i+4))
    end=len(v)-4
    f.extend([(3,2,1,0),(end,end+1,end+2,end+3)])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(v,[],f)
    for m in mats:mesh.materials.append(m)
    for i,face in enumerate(mesh.polygons):face.material_index=colors[min(len(colors)-1,i//4)] if i%4==1 or i>=len(f)-2 else 0
    import bmesh
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
    ob=bpy.data.objects.new(name,mesh);sc.collection.objects.link(ob)
    ob.location=(-sin(angle)*.91,cos(angle)*.91,0)
    ob.rotation_euler.z=angle
    if hinge:
        for frame,value in [(1,-.28),(5,-.21),(12,.24),(17,.145),(21,.177),(25,.17)]:
            ob.rotation_euler.x=value
            ob.keyframe_insert(data_path='rotation_euler',index=0,frame=frame,group='Actuator')
        ob.animation_data.action.name=name+' • open'
    return ob
vanes=[]
for i in range(12):
    a=2*pi*i/12
    blade('Collar %02d'%i,a,.259,[(.12,.68,1.02,0,1),(-.01,.68,1.045,0,1),(-.064,.69,1.025,0,1),(-.085,.69,.985,0,1)],[2,1,0],False)
    vanes.append(blade('Iris %02d'%i,a,.24,[(0,.8,.928,0,1),(-.24,.785,.942,.04,1),(-.30,.772,.956,.052,.96),(-.51,.715,.865,.086,.81),(-.56,.711,.834,.092,.68)],[2,3,2,1],True))
    blade('Throat %02d'%i,a+.08,.23,[(-.07,.59,.79,0,1),(-.2,.575,.677,.04,.95)],[3],False)
# Sample transforms and the response directly from the keyed Blender action.
curve=[]
for frame in range(1,26):
    sc.frame_set(frame)
    curve.append(round((vanes[0].rotation_euler.x+.28)/.45,5))
def bake(frame):
    sc.frame_set(frame)
    values=[]
    for obj in sc.objects:
        for v in obj.data.vertices:
            p=obj.matrix_world@v.co
            values.append([round(c,4) for c in (p.x,p.z,-p.y)])
    return values
start,finish=bake(1),bake(25)
idx=[];groups=[];offset=0
for ob in sc.objects:
    for t in ob.data.loop_triangles:
        idx.extend(i+offset for i in t.vertices)
        groups.append(t.material_index)
    offset+=len(ob.data.vertices)
# Store baked endpoints and per-face material indices for one shared runtime mesh.
data={'rest':start,'open':finish,'faces':idx,'groups':groups,'curve':curve}
(Path(__file__).resolve().parents[1] / 'generated' / 'thrust32-data.js').write_text('// Generated from thrust32.py\nexport default '+json.dumps(data,separators=(',',':'))+'\n')
def aim(obj):
    obj.rotation_euler=(-obj.location).to_track_quat('-Z','Y').to_euler()
for i,loc in enumerate([(4,-4,-1),(-2,1,-2),(.1,2,3)]):
    bpy.ops.object.light_add(type='AREA',location=loc)
    ob=bpy.context.object; ob.data.energy=[400,130,600][i];ob.data.shape='DISK';ob.data.size=2.2
    ob.data.color=[(.58,.8,1),(1,.65,.31),(.76,.84,1)][i];aim(ob)
bpy.ops.object.camera_add(location=(2.8,-2.8,-2.55))
sc.camera=bpy.context.object;aim(sc.camera)
sc.camera.data.lens=60
sc.world=bpy.data.worlds.new('Studio');sc.world.color=(.012,.022,.041)
sc.render.engine='CYCLES';sc.cycles.samples=6;sc.cycles.use_denoising=True
sc.render.resolution_x=720;sc.render.resolution_y=480;sc.render.resolution_percentage=100
sc.render.filepath=str(output/'Vector.png')
bpy.ops.wm.save_as_mainfile(filepath=str(output/'Vector.blend'))
bpy.ops.render.render(write_still=True)
print('NOZZLE',len(start),len(groups),curve)