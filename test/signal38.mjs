// Signal Hunt: sites, nearest-box radar, signal curve and bands, compass
// bearing with wrap-around, ping pacing, scan meter, boat tracking and the
// run lifecycle through the contract registry.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE,CONTRACTS} from '../src/contracts-balance.js'
import {SIGNAL_SITES,SIGNAL_RADIUS,SCAN,PING,ELEVATION,signalStrength,band,pingInterval,wrapAngle,relativeBearing,
 elevationCue,nearest,inScan,stepScan,createSignal,registerSignal} from '../src/signal38.js'
import {launchContract,abortActiveContract,activeContract,onContractEnd} from '../src/contracts.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},querySelector:s=>e.children[s]??=element(),append(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
const V=T.Vector3,close=(a,b,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)

// Sites: 3, 4 and 5 boxes for exactly the signal contracts in BALANCE.
assert.deepEqual(Object.keys(SIGNAL_SITES).sort(),BALANCE.contracts.filter(c=>c.type==='signal').map(c=>c.id).sort())
for(const [id,sites] of Object.entries(SIGNAL_SITES)){
 assert.equal(sites.length,CONTRACTS.get(id).boxes,id)
 assert.ok(SIGNAL_RADIUS[id]>SCAN.landed*4)
 for(const s of sites){
  assert.ok(['roof','spot','boat','meridian'].includes(s.kind)&&s.label)
  if(s.kind==='spot')assert.ok(s.y>=.5,'spots sit above the surface')
 }
}
assert.ok(SIGNAL_RADIUS.signal_short>SIGNAL_RADIUS.signal_bridge&&SIGNAL_RADIUS.signal_bridge>SIGNAL_RADIUS.signal_deep)
assert.ok(SIGNAL_SITES.signal_bridge.some(s=>s.kind==='boat')&&SIGNAL_SITES.signal_deep.some(s=>s.kind==='boat'))
assert.ok(SIGNAL_SITES.signal_deep.some(s=>s.kind==='meridian'))

// Nearest unscanned box.
const pts=[new V(0,0,0),new V(10,0,0),new V(30,0,0)],done=[false,false,false]
assert.equal(nearest(new V(9,0,0),pts,done),1)
done[1]=true
assert.equal(nearest(new V(9,0,0),pts,done),0)
done[0]=true
assert.equal(nearest(new V(9,0,0),pts,done),2)
done[2]=true
assert.equal(nearest(new V(9,0,0),pts,done),-1)

// Signal curve: 0..1, monotone, scales with radius.
assert.equal(signalStrength(0,100),1)
assert.equal(signalStrength(100,100),0)
assert.equal(signalStrength(500,100),0)
assert.equal(signalStrength(-5,100),1)
assert.equal(signalStrength(NaN,100),0)
assert.equal(signalStrength(10,0),0)
let last=2
for(let d=0;d<=120;d+=2){const s=signalStrength(d,100);assert.ok(s<=last&&s>=0&&s<=1);last=s}
assert.ok(signalStrength(50,200)>signalStrength(50,100))
assert.equal(band(.1),'COLD');assert.equal(band(.3),'WARM');assert.equal(band(.7),'HOT');assert.equal(band(.1,true),'LOCK')
assert.equal(band(.25),'WARM');assert.equal(band(.6),'HOT')

// Compass: yaw 0 looks down -z; positive bearing is to the left.
const o=new V(0,0,0)
close(relativeBearing(o,new V(0,0,-10),0),0)
close(relativeBearing(o,new V(-10,0,0),0),Math.PI/2)
close(relativeBearing(o,new V(10,0,0),0),-Math.PI/2)
close(Math.abs(relativeBearing(o,new V(0,0,10),0)),Math.PI)
// Wrap: facing almost backwards, a target just across ±π is a small angle.
close(relativeBearing(o,new V(-1,0,10),Math.PI-.05),Math.atan2(1,-10)-(Math.PI-.05))
close(relativeBearing(o,new V(1,0,10),Math.PI-.05),Math.atan2(-1,-10)-(Math.PI-.05)+2*Math.PI)
assert.ok(Math.abs(relativeBearing(o,new V(1,0,10),Math.PI-.05))<.2,'no 2π jump across the seam')
for(let yaw=-10;yaw<=10;yaw+=.37){const r=relativeBearing(o,new V(3,0,-4),yaw);assert.ok(r>-Math.PI-1e-12&&r<=Math.PI+1e-12)}
close(wrapAngle(3*Math.PI/2),-Math.PI/2)
close(wrapAngle(-3*Math.PI/2),Math.PI/2)
assert.equal(wrapAngle(Infinity),0)
assert.equal(elevationCue(ELEVATION+.1),'ABOVE');assert.equal(elevationCue(-ELEVATION-.1),'BELOW')
assert.equal(elevationCue(ELEVATION),'LEVEL');assert.equal(elevationCue(0),'LEVEL')

// Ping pacing: clamped, never NaN or Infinity.
assert.equal(pingInterval(0),PING.slow)
close(pingInterval(1),PING.fast)
for(const s of [-1,0,.2,.5,.99,1,2,NaN,Infinity,-Infinity,undefined]){
 const t=pingInterval(s);assert.ok(Number.isFinite(t)&&t>=PING.fast&&t<=PING.slow,String(s))
}
assert.ok(pingInterval(.3)>pingInterval(.7))

// Scan meter: fills in SCAN.hold, decays outside, never past 0..1.
let p=0
for(let i=0;i<10;i++)p=stepScan(p,true,.1)
close(p,.5)
p=stepScan(p,false,.4);close(p,.5-.4*SCAN.decay)
for(let i=0;i<40;i++)p=stepScan(p,true,.1)
assert.equal(p,1)
assert.equal(stepScan(.1,false,5),0)
const pilot=(x,landed=false,speed=0)=>({pos:new V(x,0,0),landed,speed})
assert.equal(inScan(pilot(SCAN.hover-.1),o),true)
assert.equal(inScan(pilot(SCAN.hover+.5),o),false)
assert.equal(inScan(pilot(SCAN.hover+.5,true),o),true,'landing scans a little wider')
assert.equal(inScan(pilot(1,false,40),o),false,'too fast to scan')

// Lifecycle on a stub world with a sailing boat.
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
camera.position.set(0,50,0);camera.lookAt(0,50,-10);camera.updateMatrixWorld()
const hull=new T.Object3D()
const part={matrix:hull.matrixWorld,inverse:new T.Matrix4(),loose:false,gone:false}
const moveHull=(x,yaw=0)=>{hull.position.set(x,-5,-17);hull.rotation.y=yaw;hull.updateMatrixWorld()}
moveHull(100)
const pings=[];let began=0
const world={hero:()=>new T.Object3D(),retune(){},sea:()=>-5,tower:()=>new V(-156,176,166),pier:()=>new V(-208,4,-987),
 meridian:local=>new V(-364,400,-242).add(local??new V()),roof:(x,z)=>({'-136':127.8,'32':143,'-240':31.3})[x]??null,
 ship:()=>({x:hull.position.x,y:-5,z:-17,hp:3}),deck:()=>({part,point:new V(),local:new V(9,1.6,0)}),
 begin:()=>began++,ping:(...a)=>pings.push(a),spark(){}}
const events=[]
const signal=createSignal({scene,camera,world,hooks:{onStart:e=>events.push('start '+e.boxes),onLock:()=>events.push('lock'),
 onBoxScanned:e=>events.push('box '+e.box),onFinish:()=>events.push('finish'),onCancel:()=>events.push('cancel')}})
registerSignal(signal)
const ends=[];onContractEnd(r=>ends.push(r))
const base=scene.children.length

assert.equal(launchContract('signal_bridge'),true)
assert.equal(began,1);assert.equal(activeContract(),'signal_bridge')
assert.equal(scene.children.length,base+4)
// The boat box rides the deck: translation and yaw.
signal.update(.1,pilot(5000,false,50))
const boatBox=()=>signal.state.boxes[3].pos
assert.deepEqual(boatBox().toArray().map(n=>+n.toFixed(4)),[109,-3.4,-17])
moveHull(80,Math.PI/2);signal.update(.1,pilot(5000,false,50))
assert.deepEqual(boatBox().toArray().map(n=>+n.toFixed(4)),[80,-3.4,-26])
assert.ok(pings.length===0,'no ping out of radar range')
// Fly to the boat: radar targets it, pings start, scan fills and drains.
const near={pos:boatBox().clone().add(new V(0,30,0)),landed:false,speed:20}
signal.update(.1,near)
assert.equal(signal.state.target,3)
assert.ok(signal.state.strength>.5)
for(let i=0;i<20;i++)signal.update(.1,near)
assert.ok(pings.length>=2,'pings while warm')
assert.ok(pings.every(a=>a.every(Number.isFinite)))
const on={pos:boatBox().clone().add(new V(2,1,0)),landed:true,speed:0}
for(let i=0;i<10;i++)signal.update(.1,on)
const part1=signal.state.progress
assert.ok(part1>.4&&part1<1)
signal.update(.4,near)
assert.ok(signal.state.progress<part1)
for(let i=0;i<30&&!signal.state.boxes[3].done;i++)signal.update(.1,{...on,pos:boatBox().clone().add(new V(2,1,0))})
assert.equal(signal.state.boxes[3].done,true)
assert.equal(signal.state.splits.length,1)
assert.ok(events.includes('lock')&&events.includes('box 3'))
// The radar moves on to the nearest box left.
signal.update(.1,{pos:new V(-50,2,-160),landed:false,speed:0})
assert.equal(signal.state.target,2)
// Abort mid-run: boxes and HUD go away, nothing keeps pinging.
abortActiveContract()
assert.equal(signal.active,false);assert.equal(scene.children.length,base)
assert.equal(ends.at(-1).aborted,true);assert.ok(events.includes('cancel'))
const after=pings.length
signal.update(1,near);assert.equal(pings.length,after)

// A full run in any order reports time and per-box splits.
moveHull(100,0)
assert.equal(launchContract('signal_short'),true)
const order=[2,0,1]
for(const k of order){
 for(let i=0;i<40&&signal.active&&!signal.state.boxes[k].done;i++){
  const b=signal.state.boxes[k].pos
  signal.update(.1,{pos:b.clone().add(new V(0,2,0)),landed:false,speed:0})
 }
}
assert.equal(signal.active,false)
const r=ends.at(-1)
assert.equal(r.contractId,'signal_short');assert.equal(r.metrics.splits.length,3)
close(r.metrics.time,r.metrics.splits.reduce((a,b)=>a+b,0),1e-6)
assert.equal(r.rank,'S');assert.equal(r.payout.total,180+150+45+90+150)
assert.equal(activeContract(),null);assert.equal(scene.children.length,base)
// Repeated launches leave nothing behind.
for(const id of ['signal_deep','signal_bridge','signal_deep']){launchContract(id);signal.update(.1,near);abortActiveContract()}
assert.equal(scene.children.length,base)
console.log('signal38 ok')
