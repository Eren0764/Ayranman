"""AEGIS • editable Barrage game VFX, built with local Blender 4.5.
blender -b --factory-startup --threads 2 --python-exit-code 1 --python gear32.py -- <studio-output>
The game samples the same keyed actions that appear in the Blender timeline.
"""
import base64
import bpy
import json
import math
import struct
import sys
from pathlib import Path
from math import cos, sin, tau
from mathutils import Vector

output = Path(sys.argv[sys.argv.index('--') + 1])
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.name = 'AEGIS • Barrage'
sc.frame_start, sc.frame_end = 1, 25
sc.render.fps = 60
sc.render.engine = 'CYCLES'
sc.cycles.samples = 4
sc.world = bpy.data.worlds.new('Slate')
sc.world.color = (.016, .025, .052)
palette = {
    'Graphite':(0x263345, .75, .27, 0),
    'Satin':(0x95acbb, .65, .21, 0),
    'Copper':(0xd07833, .71, .25, 0),
    'Amber':(0xff8238, .15, .16, 1.8),
    'Solar':(0xffcb69, .1, .3, 2.8),
    'Core':(0xfff4db, .0, .3, 4)
}
materials, names = {}, list(palette)
for name,(hexcolor,metal,rough,power) in palette.items():
    c = tuple((((hexcolor >> n) & 255) / 255)**2.2 for n in (16,8,0))+(1,)
    m = materials[name] = bpy.data.materials.new(name)
    m.diffuse_color, m.metallic, m.roughness = c,metal,rough
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF').inputs
    bs['Base Color'].default_value = c
    bs['Metallic'].default_value = metal
    bs['Roughness'].default_value = rough
    bs['Emission Color'].default_value = c
    bs['Emission Strength'].default_value = power
models = {}
def polar(a, r, h):
    return r*cos(a), r*sin(a), h
class Sculpt:
    def __init__(self):
        self.v,self.f,self.colors = [],[],[]
    def face(self, ids, mat):
        self.f.append(tuple(ids))
        self.colors.append(names.index(mat))
    def bands(self, rings, wrap, mats):
        # Ordered contour sweeps. One continuous surface per light streak.
        start,n = len(self.v),len(rings[0])
        for ring in rings:
            self.v.extend(ring)
        for j in range(len(rings)-1):
            for i in range(n if wrap else n-1):
                a = start+j*n+i
                b = start+j*n+(i+1)%n
                self.face((a,b,b+n,a+n),mats[j%len(mats)])
    def plate(self, a, aperture, profile, mats, steps=4):
        # Thinned and swept-back ends leave room for the luminous inlay.
        rings = []
        for h,r,twist,span in profile:
            rings.append([polar(a+twist+aperture*span*(2*i/steps-1),r,h) for i in range(steps+1)])
        self.bands(rings,False,mats)
    def lathe(self, profile, mats, n=10):
        self.bands([[polar(i*tau/n,r,h) for i in range(n)] for h,r in profile],True,mats)
    def ship(self, key, origin, keys):
        g = bpy.data.meshes.new(key)
        g.from_pydata(self.v,[],self.f)
        for m in materials.values():
            g.materials.append(m)
        for p,i in zip(g.polygons,self.colors):
            p.material_index=i
        g.update()
        o=bpy.data.objects.new(key,g)
        sc.collection.objects.link(o)
        o.location=origin
        # These are Blender space scale, travel, rotation and light keys.
        # The rotation about the flight axis is continuous for the loop clips.
        for frame,r,h,z,turn,light in keys:
            o.scale=(r,r,h)
            o.location.z=origin[2]+z
            o.rotation_euler.z=turn*tau
            o['radiance']=float(light)
            for channel in ['scale','location','rotation_euler','["radiance"]']:
                o.keyframe_insert(data_path=channel,frame=frame,group=key)
        action=o.animation_data.action
        action.name='Barrage / '+key
        for fc in action.fcurves:
            for k in fc.keyframe_points:
                if fc.data_path=='rotation_euler':
                    k.interpolation='LINEAR'
                else:
                    k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'
        models[key]=(o,origin)

def chassis():
    g=Sculpt()
    for i in range(6):
        a=tau*i/6
        g.plate(a,.49,[(-.86,.34,-.16,.52),(-.78,.57,-.14,.91),(-.63,.8,-.08,1),
            (-.21,.98,.05,1),(-.11,1,.08,.91),(.11,1,.13,.91),(.22,.96,.15,.78),
            (.54,.79,.19,.61),(.78,.5,.21,.23),(.83,.45,.21,0)],
            ['Satin','Copper','Graphite','Satin','Copper','Satin','Graphite','Satin','Copper'])
        g.plate(a,.095,[(-.75,.65,-.13,.53),(-.62,.82,-.08,1),(-.25,.99,.04,.5)],
            ['Graphite','Satin'],2)
    g.lathe([(-.96,.21),(-.87,.39),(-.78,.48)],['Copper','Graphite'],12)
    g.ship('Iris',(-2.51,0,0),[
        (1,.82,.86,-.04,0,1),(4,1.08,1,.02,.08,1),(8,.98,1,0,.292,1),
        (10,1,1,0,.375,1),(16,1.015,.96,.01,.625,1),(25,1,1,0,1,1)])
    g=Sculpt()
    g.lathe([(-1.1,.008),(-1.03,.22),(-.63,.66),(-.07,.88),(.57,.74),(.89,.38),(1.04,.008)],
        ['Core','Solar','Amber','Solar','Amber','Core'],12)
    for i in range(3):
        a=tau*i/3
        g.plate(a,.84,[(-.067,1.027,-.13,.93),(-.021,1.05,-.03,1),(.025,1.047,.06,.96),(.056,1.03,.22,.71)],
            ['Amber','Core','Solar'],6)
    g.ship('Corona',(-2.51,0,0),[
        (1,.66,1.25,0,0,1.56),(5,1.07,1,0,-.17,1.08),(10,1,1,0,-.375,.95),
        (18,1.08,1.035,0,-.7083,1.25),(25,1,1,0,-1,.95)])

def bolt():
    g=Sculpt()
    g.lathe([(-1.43,.006),(-.41,.63),(.04,.77),(.53,.44),(.78,.012)],['Amber','Solar','Core','Core'],8)
    for i in range(3):
        a=i*tau/3
        g.plate(a,.54,[(-1.27,.05,-1.28,0),(-.7,.76,-.81,.33),(-.29,.94,-.4,.51),
            (.07,1,0,1),(.31,.85,.39,.66),(.52,.52,.71,.18),(.56,.42,.76,0)],
            ['Amber','Solar','Solar','Core','Solar','Amber'],3)
    g.ship('Comet',(-.14,0,0),[
        (1,.43,.28,0,0,.58),(4,1.34,.74,0,.07,1.6),(10,1,1,0,.29,1.22),
        (18,.92,1.25,0,.71,1.1),(25,.56,.67,0,1,.67)])

def burst():
    g=Sculpt()
    for i in range(13):
        a=tau*i/13+.15*sin(i*8)
        l=.46+.47*abs(sin(i*9.1))
        z=.09+.51*abs(cos(i*7.7))
        g.plate(a,.1,[(.05,.11,-.18,.27),(.16,.27,-.11,1),(.19+z*.44,.65*l,.03,.43),
            (.21+z,l,.16,.017)],['Core','Solar','Amber'],2)
    for i in range(4):
        g.plate(tau*i/4,.72,[(.01,.22,-.38,.25),(.11,.64,.0,1),(.07,.77,.13,.84),
            (.11,.82,.33,.6)],['Amber','Core','Solar'],7)
    g.ship('Burst',(2.07,0,.54),[
        (1,.1,.09,0,0,.72),(3,.54,1.05,0,.02,1.1),(6,.8,.86,.04,.03,.72),
        (12,1,.54,.11,.08,.38),(20,1.18,.32,.13,.13,.1),(25,1.22,.08,.15,.16,0)])
    g=Sculpt()
    for i in range(5):
        a=tau*i/5
        g.plate(a,.35,[(0,.13,-.25,1),(.08,.38,-.2,1),(.31,.65,.1,.56),(.92,.9,.13,0)],['Core','Solar','Amber'],3)
        g.plate(a+.62,.48,[(0,.13,-.28,.63),(.36,.24,-.05,1),(.8,.19,.07,.29),(1.6,.01,.09,0)],
            ['Core','Core','Solar'],3)
    g.ship('Bloom',(2.07,0,-1.36),[
        (1,.48,.21,.0,0,.67),(4,1,1,.01,.02,1.62),(10,.87,.61,.09,.08,.71),
        (19,.47,.41,.19,.15,.2),(25,.11,.24,.31,.2,0)])

chassis()
bolt()
burst()
def pack(values,typ='h'):
    return base64.b64encode(struct.pack('<'+str(len(values))+typ,*values)).decode('ascii')
# Key the in-game suit's release controls separately from the detached VFX.
driver=bpy.data.objects.new('Barrage / sync controls',None)
sc.collection.objects.link(driver)
driver.empty_display_type='SPHERE'
driver.empty_display_size=.13
driver.location=(1,0,-1)
cues={}
for control,keys in {
        'bracer':[(1,0),(4,-.23),(6,.9),(7,1),(10,.56),(15,-.113),(21,.024),(25,0)],
        'shoulder':[(1,0),(5,1),(8,.81),(14,.12),(18,-.086),(25,0)]}.items():
    for frame,value in keys:
        driver[control]=float(value)
        driver.keyframe_insert(data_path='["'+control+'"]',frame=frame,group='Casting')
    fc=next(c for c in driver.animation_data.action.fcurves if control in c.data_path)
    for k in fc.keyframe_points:
        k.handle_left_type=k.handle_right_type='AUTO_CLAMPED'
    cues[control]=[round(fc.evaluate(f),4) for f in range(1,26)]
    assert len(set(cues[control]))>12,control
source={}
for key,(ob,origin) in models.items():
    motion=[]
    for f in range(1,26):
        sc.frame_set(f)
        motion.extend(round(a*1024) for a in (ob.scale.x,ob.scale.z,ob.location.z-origin[2],ob.rotation_euler.z,ob['radiance']))
    mesh=ob.data
    mesh.calc_loop_triangles()
    xyz=[round(v*8192) for pt in mesh.vertices for v in (pt.co.x,pt.co.z,-pt.co.y)]
    ids=[i for tri in mesh.loop_triangles for i in tri.vertices]
    shades=[tri.material_index for tri in mesh.loop_triangles]
    source[key]=[pack(xyz),pack(ids,'H'),pack(shades,'B'),pack(motion)]
    print(key,len(ids)//3,'triangles')
file=(Path(__file__).resolve().parents[1] / 'generated' / 'gear32-data.js')
file.write_text('// Blender geometry and action curves. Regenerate with gear32.py.\nexport default '+json.dumps({'colors':[item[0] for item in palette.values()],'parts':source,'cues':cues},separators=(',',':'))+'\n',encoding='utf-8')
# Show the slender comet at its presentation ratio. The game applies
# world-space length and radius per instance after sampling the same curve.
comet=models['Comet'][0]
anchor=bpy.data.objects.new('Comet / presentation scale',None)
sc.collection.objects.link(anchor)
anchor.empty_display_type='PLAIN_AXES'
anchor.empty_display_size=.16
anchor.location=comet.location.copy()
comet.parent=anchor
comet.matrix_parent_inverse=anchor.matrix_world.inverted()
anchor.scale=(.33,.33,1.19)
anchor.rotation_euler.y=.36
sc.frame_set(8)
bpy.ops.object.camera_add(location=(1.74,-8.6,4.62))
cam=sc.camera=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=8.05
cam.rotation_euler=(Vector((0,0,-.27))-cam.location).to_track_quat('-Z','Y').to_euler()
for p,energy,col in [((1,-3,4),220,(1,.82,.67)),((-2,2,2),330,(.54,.8,1))]:
    bpy.ops.object.light_add(type='AREA',location=p)
    l=bpy.context.object
    l.rotation_euler=(-l.location).to_track_quat('-Z','Y').to_euler()
    l.data.energy=energy
    l.data.size=3
    l.data.color=col
sc.render.resolution_x=1024
sc.render.resolution_y=546
sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG'
sc.render.filepath=str(output/'Barrage-FX.png')
sc.render.film_transparent=False
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(output/'Barrage-FX.blend'))
bpy.ops.render.render(write_still=True)

