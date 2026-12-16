"""Render full, rear and helmet strip contact sheets in CPU Cycles."""
import sys,bpy,math
from mathutils import Vector
from pathlib import Path
src=Path(__file__).parent
bpy.ops.wm.open_mainfile(filepath=str(src/'Aegis-23.blend'),load_ui=True,use_scripts=False)
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
s=bpy.context.scene
s.render.engine='CYCLES';s.cycles.device='CPU'
s.cycles.samples=4 if 'proof' in args else 10
s.cycles.use_denoising=True;s.cycles.max_bounces=4
s.render.resolution_percentage=47 if 'proof' in args else 100
s.render.image_settings.file_format='PNG';s.render.image_settings.color_mode='RGB'
s.cycles.sample_clamp_indirect=4
def surface(name,c,r,m):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    p=mat.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*c,1)
    p.inputs['Roughness'].default_value=r;p.inputs['Metallic'].default_value=m
    return mat
def save(label):
    s.render.filepath=str(src/(label+('-proof' if 'proof' in args else '')+'.png'))
    bpy.ops.render.render(write_still=True)
def camera(p,target):
    s.camera.location=p
    s.camera.rotation_euler=(Vector(target)-Vector(p)).to_track_quat('-Z','Y').to_euler()
floor=surface('Graphite',(.022,.032,.054),.39,.8)
z=min((o.matrix_world@v.co).z for o in s.objects if o.type=='MESH' and not o.hide_render for v in o.data.vertices)
pts=[(-20,z-.003),(1.4,z-.003)]
for i in range(1,21):
    a=i*math.pi/40
    pts.append((1.4+1.6*math.sin(a),z-.003+1.6*(1-math.cos(a))))
pts.append((3,15))
mesh=bpy.data.meshes.new('Cyclorama')
mesh.from_pydata([(x,y,t) for y,t in pts for x in (-20,20)],[],[(i,i+1,i+3,i+2) for i in range(0,len(pts)*2-2,2)])
for p in mesh.polygons:p.use_smooth=True
obj=bpy.data.objects.new('Cyclorama',mesh);s.collection.objects.link(obj)
mesh.materials.append(floor)
for o in s.objects:
    if o.type=='LIGHT' and o.name=='Reflector':o.location.z=.12
s.view_settings.exposure=-.71
def fill(name,position,target,energy,col):
    l=bpy.data.lights.new(name,'AREA');l.shape='RECTANGLE';l.size=11;l.size_y=.5
    l.energy=energy;l.color=col
    o=bpy.data.objects.new(name,l);s.collection.objects.link(o);o.location=position
    o.rotation_euler=(Vector(target)-Vector(position)).to_track_quat('-Z','Y').to_euler()
fill('Backdrop',(0,1.44,1.3),(0,3,1),172,(.072,.22,.71))
masters=[o for o in s.objects if 'id' in o and o.type=='EMPTY']
masters.sort(key=lambda o:o['id'])
assert len(masters)==3
if 'front' in args or not args:save('Open')
if 'rear' in args:
    for m in masters:m.rotation_euler.z=0
    save('Rear')
if 'closed' in args:
    s.frame_set(65)
    save('Closed')
