// Settled concrete chunks linger as rubble, take the struck building's paint,
// and still clear out; glass splinters keep their short life.
import {strict as assert} from 'node:assert'
import {Scene,Vector3 as V,InstancedMesh,MeshStandardMaterial,Color} from 'three'
import {createBuildings,RUBBLE_REST} from '../src/buildings.js'

const cottage={id:435,x:56,z:350,w:12,d:16,style:2,floors:3}
const scene=new Scene(),world=createBuildings(scene,[cottage])
scene.userData.ground=()=>0
// Tumbling shards are the instanced meshes built from a broken-edge profile.
const shards=scene.children.filter(m=>m instanceof InstancedMesh&&!m.name&&m.geometry.userData.base)
const glass=shards.filter(m=>m.material instanceof MeshStandardMaterial)
const concrete=shards.filter(m=>!glass.includes(m))
assert(concrete.length>=3&&glass.length===1)
const live=list=>list.reduce((n,m)=>n+m.count,0)
const run=seconds=>{for(let t=0;t<seconds;t+=1/30)world.update(1/30)}

assert(world.damage(new V(cottage.x,6,cottage.z+cottage.d/2),3.2,new V(0,0,-1))>0)
run(.1) // pool counts are published by update()
assert(live(concrete)>0&&live(glass)>0,'a hit throws concrete and glass')

// Before this change every shard was gone 7.2 s after the hit.
run(10)
assert(live(concrete)>0,'settled concrete is still on the ground after 10 s')
assert.equal(live(glass),0,'glass splinters still clear quickly')

// Chunks carry the building's paint mixed into the grit palette.
const grit=[0xd2c4a9,0x876855,0xa39d90,0x413e3d,0x6d6b68,0xaaa79c,0x403d38]
const paint=new Color()
const tinted=concrete.filter(m=>m.count).some(m=>{
  m.getColorAt(0,paint);return !grit.includes(paint.getHex())
})
assert(tinted,'chunks are tinted by the struck building')

// Rubble still clears out on its own.
run(RUBBLE_REST*1.3+2)
assert.equal(live(concrete),0,'old rubble shrinks away')

// Repeated hits stay inside the pool caps.
for(let i=0;i<60;i++)world.damage(new V(cottage.x-4+i%8,2+i%3*3,cottage.z+cottage.d/2),2.5,new V(0,0,-1))
run(4)
for(const m of shards)assert(m.count<=m.instanceMatrix.count,'pool cap holds')
console.log('rubble37: lingering rubble, building tint, glass life and caps ok')
