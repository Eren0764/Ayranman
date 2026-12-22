// Local co-op contracts: one payout per run, the cargo relay and the signal
// hunt settled in-process for 2–3 local pilots, Demolition aim assist that
// never offers a protected lot, Air Defense destruction lock and kill
// counts, party HP, and the solo, room and gamepad paths left alone.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {localRelay,localHunt,hottest,demoAimPoints,defenseAimPoints,countKill,crewLine,slotIds,createLocalContracts} from '../src/local-coop-contracts.js'
import {pickTarget,canStartLocal} from '../src/local-coop.js'
import {CAPTURE} from '../src/cargo38.js'
import {SCAN} from '../src/signal38.js'
import {partyScale} from '../src/defense38.js'
import {registerContractLauncher,launchContract,abortActiveContract,setDestructionEnabled,isDestructionEnabled} from '../src/contracts.js'
import {progress,createProgress} from '../src/progress.js'
import {CONTRACTS} from '../src/contracts-balance.js'

const V=T.Vector3,still=(x,y,z)=>({pos:new V(x,y,z),landed:false,speed:0})
const run=(f,seconds,dt=.05)=>{for(let t=0;t<seconds;t+=dt){const r=f(dt);if(r)return r}return null}

assert.deepEqual(slotIds(3),['P1','P2','P3']);assert.deepEqual(slotIds(2),['P1','P2'])

// ---- cargo relay ----
{
 const r=localRelay('cargo_harbor',3),goal=new V(0,10,0)
 // P1 and P3 reach the beacon together: one lock, P1 by slot order.
 const pilots=[still(0,10,0),still(400,10,0),still(0,10,1)]
 const ev=run(dt=>r.step(pilots,goal,dt),CAPTURE.pickup.hover+.2)
 assert.equal(ev.event,'pickup_locked');assert.equal(r.carrier,0)
 assert.deepEqual(r.gauges,[0,0,0],'the other meter empties')
 // Only the carrier fills the drop meter.
 for(let i=0;i<30;i++)r.step([still(500,0,0),still(0,10,0),still(0,10,0)],goal,.1)
 assert.equal(r.state.phase,'dropoff');assert.equal(r.gauges[2],0)
 // A voluntary drop: back to pickup at the given spot, splits kept.
 assert.equal(r.drop(1,[1,2,3]),null,'only the carrier can drop')
 const dropped=r.drop(0,[5,20,5])
 assert.equal(dropped.event,'carrier_dropped');assert.equal(r.state.phase,'pickup');assert.deepEqual(r.state.pickupFallbackPos,[5,20,5])
 assert.equal(r.carrier,null)
 // P2 picks it up and delivers leg 1.
 run(dt=>r.step([still(900,0,0),still(0,10,0),still(900,0,0)],goal,dt),CAPTURE.pickup.hover+.2)
 assert.equal(r.carrier,1)
 r.state.elapsedTime=12
 const leg=run(dt=>r.step([still(0,10,0),still(0,10,0),still(0,10,0)],goal,dt),CAPTURE.drop.hover+.2)
 assert.equal(leg.event,'leg_complete');assert.deepEqual(r.state.legCarriers,['P2']);assert.equal(r.state.legIndex,1)
 assert.equal(crewLine('cargo',3,r.state),'P1 0 ayak · P2 1 ayak · P3 0 ayak')
}

// ---- signal hunt ----
{
 const h=localHunt('signal_short',3),n=h.state.totalBoxes
 assert.ok(n>=3)
 const boxes=Array.from({length:n},(_,k)=>({pos:new V(k*1000,20,0)}))
 // Each pilot tracks its own nearest box and its own strength.
 h.step([still(10,20,0),still(990,20,0),still(2050,20,0)],boxes,.01)
 assert.deepEqual(h.slots.map(s=>s.target),[0,1,2])
 assert.ok(h.slots[0].strength>h.slots[2].strength,'closer is hotter')
 assert.equal(hottest(h.slots.map(s=>s.strength)),0)
 assert.equal(hottest([0,0,0]),-1)
 assert.equal(hottest([.2,.9,.4]),1)
 // P1 and P2 scan two boxes at the same time.
 const events=run(dt=>{const e=h.step([still(0,20,0),still(1000,20,0),still(2300,20,0)],boxes,dt);return e.length?e:null},SCAN.hold+.2)
 assert.deepEqual(events.map(e=>e.payload.boxIndex).sort(),[0,1])
 assert.equal(h.state.scannedMask,3);assert.deepEqual(h.state.scannedBy.slice(0,2),['P1','P2'])
 // Everyone retargets to what is left.
 h.step([still(0,20,0),still(1000,20,0),still(2300,20,0)],boxes,.01)
 assert.ok(h.slots.every(s=>s.target>=2))
 // P1 and P3 on the same box: one scan, the other meter empties.
 const same=run(dt=>{const e=h.step([still(2000,20,0),still(9e3,20,0),still(2000,20,3)],boxes,dt);return e.length?e:null},SCAN.hold+.2)
 assert.equal(same.length,1);assert.equal(same[0].payload.scannedByPeerId,'P1')
 assert.equal(h.slots[2].progress,0)
}

// ---- payout once, through the contract registry ----
{
 let calls=0
 const real=progress.completeContract
 progress.completeContract=(id,m)=>{calls++;return {contractId:id,payout:{total:1},metrics:m}}
 for(const players of [2,3]){
  calls=0
  let ctx=null
  const off=registerContractLauncher('cargo_harbor',c=>{ctx=c;return ()=>{}})
  launchContract('cargo_harbor')
  // The local host's last delivery ends the run: complete once.
  const r=localRelay('cargo_harbor',players),goal=new V()
  const finish=()=>ctx.finish(r.metrics())
  for(let leg=0;leg<r.state.totalLegs;leg++){
   run(dt=>r.step([still(0,0,0)],goal,dt),3)
   run(dt=>r.step([still(0,0,0)],goal,dt),3)
  }
  assert.equal(r.state.phase,'done')
  assert.ok(finish());assert.equal(finish(),null,'a second finish is refused')
  assert.equal(calls,1,players+'P: one completeContract')
  off()
 }
 progress.completeContract=real
 // A failed Demolition or a lost defense pays nothing and keeps the record.
 const mem=new Map(),p=createProgress({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)})
 const demo=p.completeContract('demo_single',{failed:true,time:20,collateral:CONTRACTS.get('demo_single').fail+5})
 assert.equal(demo.rank,'FAILED');assert.equal(demo.payout.total,0)
 const lost=p.completeContract('defense_s1',{failed:true,shield:0,kills:12})
 assert.equal(lost.payout.total,0);assert.equal(p.state?.credits??0,0)
}

// ---- Precision Demolition aim assist ----
{
 const towers=[{id:425,x:0,z:-100,top:40},{id:426,x:12,z:-100,top:40},{id:7,x:-300,z:-100,top:40}]
 const pts=demoAimPoints({targets:[{lot:425}],protected:[{lot:426}]},towers,{x:0,y:20,z:0})
 assert.deepEqual(pts.map(p=>p.lot),[425],'red only, blue never offered')
 // Looking straight at the blue lot: the assist has nothing to pull to it.
 const o={x:12,y:20,z:0},blue={x:0,y:0,z:-1}
 const pick=pickTarget(o,blue,pts)
 assert.ok(!pick||pick.lot!==426)
 assert.equal(demoAimPoints(null,towers,o),null)
}

// ---- Air Defense ----
{
 // The sector locks destruction; every way out puts it back.
 for(const end of ['finish','abort','exit']){
  let ctx=null
  const off=registerContractLauncher('defense_s1',c=>{ctx=c;setDestructionEnabled(false);return ()=>{}})
  const real=progress.completeContract
  progress.completeContract=(id,m)=>({contractId:id,metrics:m,payout:{total:0}})
  launchContract('defense_s1')
  assert.equal(isDestructionEnabled(),false)
  if(end==='finish')ctx.finish({failed:false,shield:60})
  else if(end==='abort')ctx.abort()
  else abortActiveContract()
  assert.equal(isDestructionEnabled(),true,end)
  progress.completeContract=real;off()
 }
 // Defeat ends through finish too.
 {
  let ctx=null
  const off=registerContractLauncher('defense_s2',c=>{ctx=c;setDestructionEnabled(false)})
  const real=progress.completeContract;progress.completeContract=()=>({payout:{total:0}})
  launchContract('defense_s2');ctx.finish({failed:true,shield:0})
  assert.equal(isDestructionEnabled(),true,'defeat')
  progress.completeContract=real;off()
 }
 // Weak spots first, then live enemies and orbs; locked or shielded parts and dead units are skipped.
 const s={boss:{parts:[{alive:true,locked:false,shield:false,pos:new V(1,1,1)},{alive:true,locked:true,pos:new V(2,2,2)},{alive:false,pos:new V(3,3,3)},{alive:true,shield:true,pos:new V(4,4,4)}]},
  units:[{hp:10,pos:new V(5,5,5)},{hp:0,pos:new V(6,6,6)},{hp:3,kind:'orb',pos:new V(7,7,7)}]}
 assert.deepEqual(defenseAimPoints(s).map(p=>p.x),[1,5,7])
 const kills=[0,0,0]
 assert.ok(countKill(kills,'enemy_kill',{killerId:'P2'}));countKill(kills,'orb_intercept',{killerId:'P3'});countKill(kills,'enemy_kill',{killerId:'P2'})
 assert.equal(countKill(kills,'tower_hit',{killerId:'P1'}),false);assert.equal(countKill(kills,'enemy_kill',{killerId:'peer-x'}),false)
 assert.deepEqual(kills,[0,2,1])
 assert.equal(crewLine('defense',3,{kills}),'P1 0 düşürme · P2 2 düşürme · P3 1 düşürme')
 assert.equal(partyScale(1),1);assert.ok(Math.abs(partyScale(2)-1.35)<1e-9);assert.ok(Math.abs(partyScale(3)-1.7)<1e-9)
}

// ---- runtime adapter with fakes ----
{
 const el=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',className:'',children:[],
  append(...c){e.children.push(...c)},querySelector:()=>el(),classList:{toggle(){},remove(){},add(){}}};return e}
 globalThis.document={createElement:el,body:{append(){},classList:{toggle(){},remove(){},add(){}}}}
 globalThis.innerHeight=720
 const pilot=(x,src='kb')=>({pos:new V(x,10,0),vel:new V(),yaw:0,source:src,rig:{root:new T.Group()}})
 const coop={active:false,pilots:[pilot(0),pilot(5),pilot(9,'pad')],panes:[],regroup(){}}
 let completed=0,applied=null
 const cargo={active:true,relayed:true,state:{time:0,phase:'pickup',target:new V(0,10,0)},update(){},apply(s){applied=s;this.state.phase=s.phase==='dropoff'?'drop':'pickup'},complete(){completed++;this.active=false}}
 const off={active:false},lc=createLocalContracts({coop,cargo,signal:{...off},demo:{...off},defense:{...off,state:null},toast:()=>{}})
 // Solo: no adapter, the contract runs exactly as before.
 assert.equal(lc.relayFor('cargo','cargo_harbor'),null)
 assert.equal(lc.aimPoints({x:0,y:0,z:0}),null);assert.equal(lc.crew(),null)
 coop.active=true
 const relay=lc.relayFor('cargo','cargo_harbor')
 assert.ok(relay.spectator,'the module never claims for itself')
 assert.equal(relay.rootOf('P2'),coop.pilots[1].rig.root,'the pod rides on the carrier Titan')
 // The pad pilot (P3) takes the cargo: only it slows down.
 coop.pilots[0].pos.set(300,10,0);coop.pilots[1].pos.set(300,10,0);coop.pilots[2].pos.set(0,10,0)
 for(let t=0;t<3;t+=.05){cargo.state.time=t;lc.update(.05)}
 assert.equal(applied.carrierPeerId,'P3')
 assert.ok(coop.pilots[2].speedScale<1);assert.equal(coop.pilots[0].speedScale,1);assert.equal(coop.pilots[1].speedScale,1)
 assert.equal(lc.padCarrying,true)
 // Its drop comes from the pause menu fallback or its own KeyN tap.
 assert.equal(lc.interact(0),false,'P1 is not carrying')
 assert.equal(lc.dropPad(),true)
 assert.equal(applied.phase,'pickup');assert.equal(applied.carrierPeerId,null)
 assert.equal(coop.pilots[2].pos.y,10)
 // Deliver every leg with P1: the module completes once.
 const legs=lc.cargoRun.state.totalLegs
 coop.pilots.forEach(p=>p.pos.set(0,10,0))
 for(let t=3;t<3+legs*6&&cargo.active;t+=.05){cargo.state.time=t;lc.update(.05)}
 assert.equal(completed,1);assert.equal(lc.crew().startsWith('P1 '+legs+' ayak'),true)
 lc.reset();assert.ok(coop.pilots.every(p=>p.speedScale===1))
}

// ---- solo, room and gamepad paths ----
assert.equal(canStartLocal({role:'host',roomCode:'1234'}),false)
{
 const pad=readFileSync(new URL('../src/gamepad32.js',import.meta.url),'utf8')
 assert.ok(pad.includes("const buttons=['Space','KeyC','KeyJ','KeyK',null,'ShiftLeft','beam','pulse',null,'KeyP','AltLeft','Tab','Digit1','Digit3','Digit4','Digit2','KeyW','KeyS','KeyA','KeyD']"),'gamepad bindings unchanged')
 const net=readFileSync(new URL('../src/net37.js',import.meta.url),'utf8')
 assert.ok(!/local-coop/.test(net),'net37 knows nothing of local co-op')
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
 // Each module asks the local adapter first, which answers null outside local co-op.
 for(const k of ['cargo','signal','demo','defense'])assert.ok(main.includes(`localContracts?.relayFor('${k}',id)??`),k)
 assert.ok(main.includes('abortActiveContract();localContracts.reset()'),'leaving local co-op ends the contract')
}
console.log('local-coop-contracts38 ok')
