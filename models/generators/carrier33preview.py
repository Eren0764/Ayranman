"""Run with headless Blender after carrier33.py to audit assembled game geometry."""
import sys,json,subprocess
from pathlib import Path
import bpy
from mathutils import Vector

out=Path(sys.argv[sys.argv.index('--')+1])
out.mkdir(exist_ok=True,parents=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine="CYCLES"
sc.cycles.samples=6
sc.cycles.max_bounces=4
sc.world=bpy.data.worlds.new("Sky")
sc.world.use_nodes=True
bg=sc.world.node_tree.nodes.get('Background')
sky=sc.world.node_tree.nodes.new('ShaderNodeTexSky')
sky.sky_type='NISHITA'
sky.sun_rotation=-1.05
sky.sun_elevation=.61
sky.sun_size=.045
sky.sun_intensity=.5
sc.world.node_tree.links.new(sky.outputs[0],bg.inputs[0])
bg.inputs[1].default_value=.21
sc.render.resolution_x=1120;sc.render.resolution_y=720;sc.render.resolution_percentage=100
sc.view_settings.look="AgX - Medium High Contrast"
parts=json.loads(subprocess.check_output(['node','--input-type=module','-e',"""
import {makeMeridian} from '../../src/carrier33model.js'
import {Group} from 'three'
const g=new Group(),parts=[]
makeMeridian(g)
g.updateMatrixWorld(true)
g.traverseVisible(o=>{
  if(!o.geometry)return
  const src=o.geometry.clone().applyMatrix4(o.matrixWorld)
  const {metalness,roughness,clearcoat,clearcoatRoughness}=o.material
  parts.push({name:o.name||'Rotor',v:Array.from(src.attributes.position.array),c:Array.from(src.attributes.color.array),
    n:Array.from(src.attributes.normal.array),i:Array.from(src.index.array),metalness,roughness,clearcoat,clearcoatRoughness})
})
console.log(JSON.stringify(parts))
"""],cwd=Path(__file__).parent))
for part in parts:
  v,i,c=part['v'],part['i'],part['c']
  mesh=bpy.data.meshes.new(part['name'])
  mesh.from_pydata([(x,-z,y) for x,y,z in zip(v[::3],v[1::3],v[2::3])],[],list(zip(i[::3],i[1::3],i[2::3])))
  mats={}
  for p,t in zip(mesh.polygons,i[::3]):
    color=tuple(c[t*3:t*3+3])+(1,)
    if color not in mats:
      mat=bpy.data.materials.new('Meridian alloy')
      mat.use_nodes=True
      props=mat.node_tree.nodes.get('Principled BSDF').inputs
      props['Base Color'].default_value=color
      mat.diffuse_color=color
      for i,k in [('Metallic','metalness'),('Roughness','roughness'),('Coat Weight','clearcoat'),('Coat Roughness','clearcoatRoughness')]:
        props[i].default_value=part[k]
      if max(color)>1:
        props['Emission Color'].default_value=color
        props['Emission Strength'].default_value=1
      mats[color]=len(mesh.materials)
      mesh.materials.append(mat)
    p.material_index=mats[color]
  mesh.update()
  if part['name']=='Rotor':
    n=part['n']
    for tri in mesh.polygons:tri.use_smooth=True
    mesh.normals_split_custom_set_from_vertices([(x,-z,y) for x,y,z in zip(n[::3],n[1::3],n[2::3])])
  ob=bpy.data.objects.new(part['name'],mesh)
  sc.collection.objects.link(ob)
# Distant bounce underneath to approximate diffuse sky light from the city.
bpy.ops.mesh.primitive_plane_add(size=20000,location=(0,0,-500))
ground=bpy.context.object
mat=bpy.data.materials.new('Atmosphere bounce')
mat.use_nodes=True
props=mat.node_tree.nodes.get('Principled BSDF').inputs
props['Base Color'].default_value=(.105,.17,.24,1)
props['Roughness'].default_value=1
props['Specular IOR Level'].default_value=0
ground.data.materials.append(mat)
ground.name='Bounce card'
bpy.ops.object.camera_add()
sc.camera=bpy.context.object
sc.camera.data.clip_end=5000
for name,loc,at,lens in [('Airframe',(226,-331,215),(0,0,-2),46),('Bridge',(9,-67,33),(58,0,14),49),('Keel',(183,-223,-95),(0,0,-5),32)]:
  sc.camera.location=loc
  sc.camera.rotation_euler=(Vector(at)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
  sc.camera.data.lens=lens
  if name=='Airframe':bpy.ops.wm.save_as_mainfile(filepath=str(out/'MeridianAssembly.blend'))
  sc.render.filepath=str(out/(name+'.png'))
  bpy.ops.render.render(write_still=True)
