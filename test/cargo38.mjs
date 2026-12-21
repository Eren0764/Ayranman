// Cargo Run: routes, capture meter, moving-deck anchoring, carrying load
// on top of upgrades, and the run lifecycle through the contract registry.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE,CONTRACTS} from '../src/contracts-balance.js'
import {createProgress,tuneKit} from '../src/progress.js'
import {CARGO_ROUTES,CARGO_LOAD,CAPTURE,applyLoad,stepCapture,inRange,anchorPoint,createCargo,registerCargo} from '../src/cargo38.js'
import {launchContract,abortActiveContract,activeContract,onContractEnd,setDestructionEnabled,isDestructionEnabled} from '../src/contracts.js'

// A small DOM stand-in: the controller only sets text, styles and classes.
const element=()=>{const e={hidden:false,style:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 querySelector:s=>e.children[s]??=element(),append(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
globalThis.innerWidth=1280;globalThis.innerHeight=720
const V=T.Vector3

// Routes: 2, 3 and 4 legs for exactly the cargo contracts in BALANCE.
assert.deepEqual(Object.keys(CARGO_ROUTES).sort(),BALANCE.contracts.filter(c=>c.type==='cargo').map(c=>c.id).sort())
for(const [id,legs] of Object.entries(CARGO_ROUTES)){
 assert.equal(legs.length,CONTRACTS.get(id).legs,id)
 for(const leg of legs)for(const stop of [leg.pickup,leg.drop]){
  assert.ok(['roof','boat','tower','pier','meridian'].includes(stop.kind))
  assert.ok(stop.label)
  if(stop.kind==='roof')assert.ok(stop.y>100,'landmark roofs only')
 }
 assert.ok(legs.some(l=>l.pickup.kind==='boat'),id+' has a moving boat pickup')
}
assert.equal(CARGO_ROUTES.cargo_harbor.at(-1).drop.kind,'pier')
assert.equal(CARGO_ROUTES.cargo_express.at(-1).drop.kind,'meridian')
assert.ok(['meridian','pier','tower'].includes(CARGO_ROUTES.cargo_storm.at(-1).drop.kind))

// Capture: fills while in range, drains when the pilot drifts, caps at 1.
let p=0
for(let i=0;i<10;i++)p=stepCapture(p,'hover',.1)
assert.ok(Math.abs(p-.5)<1e-9)
p=stepCapture(p,null,.5)
assert.ok(Math.abs(p-(.5-.5*CAPTURE.decay))<1e-9)
for(let i=0;i<30;i++)p=stepCapture(p,'hover',.1)
assert.equal(p,1)
assert.equal(stepCapture(0,null,1),0)
assert.ok(stepCapture(0,'landed',.4)>stepCapture(0,'hover',.4),'landing captures faster')
assert.equal(stepCapture(0,'landed',CAPTURE.drop.landed,'drop'),1)
const at=(x,y,z,landed=false,speed=0)=>({pos:new V(x,y,z),landed,speed})
assert.equal(inRange(at(3,1,0,true),new V(0,0,0)),'landed')
assert.equal(inRange(at(3,1,0),new V(0,0,0)),'hover')
assert.equal(inRange(at(3,1,0,false,30),new V(0,0,0)),null)
assert.equal(inRange(at(9,0,0,true),new V(0,0,0)),null)

// Anchoring: a deck point follows the hull through translation and yaw.
{
 const hull=new T.Object3D()
 hull.position.set(100,-5,-17);hull.updateMatrixWorld()
 const local=new V(9,1.6,0)
 assert.deepEqual(anchorPoint(hull.matrixWorld,local).toArray().map(n=>+n.toFixed(6)),[109,-3.4,-17])
 hull.position.x-=8;hull.rotation.y=Math.PI/2;hull.updateMatrixWorld()
 assert.deepEqual(anchorPoint(hull.matrixWorld,local).toArray().map(n=>+n.toFixed(6)),[92,-3.4,-26])
}

// Load sits on top of the upgrades and comes off with the cargo.
{
 const suit={cruise:30,boost:100,damage:1,charge:.2,run:9}
 const store=createProgress({getItem:()=>null,setItem(){}})
 store.grant(10000);store.purchaseUpgrade('speed');store.purchaseUpgrade('weapon')
 const upgraded=tuneKit(suit,store.getSuitMultipliers())
 const heavy=applyLoad(upgraded,CARGO_LOAD.cargo_storm)
 assert.ok(Math.abs(heavy.boost-100*1.04*.9)<1e-9)
 assert.ok(Math.abs(heavy.charge-.2*1.3)<1e-9)
 assert.equal(heavy.damage,1.12,'weapon upgrade still applies')
 assert.equal(applyLoad(upgraded,null),upgraded)
 assert.ok(CARGO_LOAD.cargo_storm.speed<CARGO_LOAD.cargo_express.speed&&CARGO_LOAD.cargo_storm.drain>CARGO_LOAD.cargo_express.drain)
 for(const load of Object.values(CARGO_LOAD))assert.ok(load.speed>=.9&&load.drain<=1.3)
}

// Lifecycle on a stub world: a boat that sails, roofs, Meridian, pier, tower.
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
camera.position.set(0,50,100);camera.updateMatrixWorld()
const hull=new T.Object3D(),hero=new T.Object3D()
const part={matrix:hull.matrixWorld,inverse:new T.Matrix4(),loose:false,gone:false}
const spots={tower:new V(-156,176,166),pier:new V(-208,4.15,-987),meridian:new V(-364,400,-230)}
let retunes=0,began=0
const world={hero:()=>hero,retune:()=>retunes++,sea:()=>-5,
 tower:()=>spots.tower,pier:()=>spots.pier,meridian:()=>spots.meridian,
 roof:(x,z)=>x===52?312:x===136?200.8:x===32?138.4:x===-32?184.1:118.7,
 ship:id=>({id,x:hull.position.x,y:-5,z:hull.position.z,hp:3}),
 deck:()=>({part,point:new V(),local:new V(9,1.6,0)}),
 begin:()=>began++}
const events=[]
const cargo=createCargo({scene,camera,world,hooks:{
 onStart:e=>events.push('start '+e.legs),onPickup:e=>events.push('pickup '+e.leg),
 onDropoff:e=>events.push('drop '+e.leg),onFinish:e=>events.push('finish'),onCancel:()=>events.push('cancel')}})
registerCargo(cargo)
const moveHull=(x)=>{hull.position.set(x,-5,-17);hull.updateMatrixWorld()}
moveHull(80)
// Fly to whatever the controller is pointing at, hover, and let it count.
function serve(steps=40){
 for(let i=0;i<steps&&cargo.active;i++){
  const target=cargo.state.target
  cargo.update(.1,{pos:target.clone().add(new V(0,1,0)),landed:true,speed:0})
 }
}
const ends=[]
onContractEnd(r=>ends.push(r))

assert.equal(launchContract('cargo_express'),true)
assert.equal(began,1);assert.equal(activeContract(),'cargo_express')
assert.equal(cargo.marks.pickup.visible,true)
// First pickup is the boat: the marker rides the deck as the hull moves.
cargo.update(.1,{pos:new V(0,300,0),landed:false,speed:40})
assert.deepEqual(cargo.marks.pickup.position.toArray().map(n=>+n.toFixed(3)),[89,-3.4,-17])
moveHull(72)
cargo.update(.1,{pos:new V(0,300,0),landed:false,speed:40})
assert.deepEqual(cargo.marks.pickup.position.toArray().map(n=>+n.toFixed(3)),[81,-3.4,-17])
// Drifting out of range drains the meter; standing on the deck fills it.
cargo.update(.3,{pos:new V(81,-2.4,-17),landed:true,speed:0})
const partial=cargo.state.progress
assert.ok(partial>0&&partial<1)
cargo.update(.2,{pos:new V(0,300,0),landed:false,speed:40})
assert.ok(cargo.state.progress<partial)
serve(10)
assert.equal(cargo.carrying,true)
assert.equal(hero.children.includes(cargo.marks.pod),true)
assert.deepEqual(cargo.load,CARGO_LOAD.cargo_express)
const tuned=retunes
// Abort mid-carry: markers, pod and load are gone, handling retuned.
setDestructionEnabled(true)
abortActiveContract()
assert.equal(cargo.active,false);assert.equal(cargo.load,null)
assert.equal(hero.children.length,0)
assert.equal(cargo.marks.pickup.visible||cargo.marks.drop.visible,false)
assert.ok(retunes>tuned)
assert.equal(ends.at(-1).aborted,true)
assert.equal(isDestructionEnabled(),true)

// A full run reports the time and splits to completeContract.
moveHull(80)
assert.equal(launchContract('cargo_harbor'),true)
serve(200)
assert.equal(cargo.active,false)
const result=ends.at(-1)
assert.equal(result.contractId,'cargo_harbor')
assert.equal(result.metrics.splits.length,2)
assert.ok(Math.abs(result.metrics.time-result.metrics.splits.reduce((a,b)=>a+b,0))<1e-9)
assert.equal(result.rank,'S')
assert.equal(result.payout.total,180+150+45+90+150)
assert.equal(activeContract(),null)
assert.equal(hero.children.length,0)
assert.deepEqual(events.slice(-6),['start 2','pickup 0','drop 0','pickup 1','drop 1','finish'])
assert.ok(events.includes('cancel'))
// Repeated launches leave nothing behind in the scene.
const count=scene.children.length
for(const id of ['cargo_storm','cargo_express','cargo_storm']){launchContract(id);serve(5);abortActiveContract()}
assert.equal(scene.children.length,count)
assert.equal(hero.children.length,0)
console.log('cargo38 ok')
