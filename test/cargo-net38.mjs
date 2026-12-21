// Cargo Run as a room relay: readiness, the pickup race, carrier-only
// drop-offs, leg advance and the host's rank, a carrier leaving mid-leg,
// the carrying handling on one pilot only, the shared boat clock,
// spectators, and solo runs untouched. Mock peers, no PeerJS.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE} from '../src/contracts-balance.js'
import {isContractMpReady,createContractNet} from '../src/contract-net.js'
import {createCargo,CARGO_ROUTES,CARGO_LOAD,PENDING} from '../src/cargo38.js'
import {createCargoNet,relayState,relayClaim,relayDrop,safeDrop,readSnapshot,snapshot,reconcile} from '../src/cargo-net.js'
import {boatX} from '../src/harbor.js'
import {progress} from '../src/progress.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},querySelector:s=>e.children[s]??=element(),querySelectorAll:()=>[],append(){},replaceChildren(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
globalThis.innerWidth=1280;globalThis.innerHeight=720
const V=T.Vector3

// Readiness: Cargo Run (and Signal Hunt since MP Step 3); never Demolition or Air Defense.
for(const c of BALANCE.contracts)assert.equal(isContractMpReady(c.id,'host'),c.type!=='defense',c.id)
assert.ok(BALANCE.contracts.every(c=>isContractMpReady(c.id,'solo')))

// Pure rules.
{
 const s=relayState('cargo_express',1),all=['h','a','b']
 assert.equal(s.totalLegs,3)
 assert.ok(relayClaim(s,'pickup',0,'a',all))
 assert.equal(relayClaim(s,'pickup',0,'b',all),null,'second claim loses')
 assert.equal(s.carrierPeerId,'a');assert.equal(s.phase,'dropoff')
 assert.equal(relayClaim(s,'dropoff',0,'b',all),null,'only the carrier delivers')
 assert.equal(relayClaim(s,'dropoff',1,'a',all),null,'wrong leg')
 assert.equal(relayClaim(s,'pickup',0,'x',all),null,'not a participant')
 s.elapsedTime=30
 assert.equal(relayClaim(s,'dropoff',0,'a',all).event,'leg_complete')
 assert.deepEqual([s.legIndex,s.phase,s.carrierPeerId,s.splits,s.legCarriers],[1,'pickup',null,[30],['a']])
 relayClaim(s,'pickup',1,'b',all);s.elapsedTime=50
 const drop=relayDrop(s,'b',[1,2,3])
 assert.deepEqual(drop.payload,{legIndex:1,carrierPeerId:'b',reason:'peer_left',fallbackPos:[1,2,3]})
 assert.deepEqual([s.phase,s.legIndex,s.splits],['pickup',1,[30]],'a drop keeps leg and splits')
 assert.equal(relayDrop(s,'b',null),null)
 relayClaim(s,'pickup',1,'h',all);s.elapsedTime=70;relayClaim(s,'dropoff',1,'h',all)
 relayClaim(s,'pickup',2,'a',all);s.elapsedTime=95
 assert.equal(relayClaim(s,'dropoff',2,'a',all).event,'run_complete')
 assert.deepEqual([s.phase,s.splits,s.legCarriers],['done',[30,40,25],['a','h','a']])
 assert.equal(relayClaim(s,'pickup',2,'b',all),null,'nothing after the end')
 assert.equal(readSnapshot(snapshot(s),3).phase,'done')
 for(const bad of [null,{},{...snapshot(s),legIndex:3},{...snapshot(s),phase:'x'},{...snapshot(s),pickupFallbackPos:[1,2]},{...snapshot(s),splits:[1,2,3,4]}])
  assert.equal(readSnapshot(bad,3),null)
 // Safe drop points.
 const world={roof:(x,z)=>x>0?200:null,sea:()=>-5}
 assert.deepEqual(safeDrop([10,150,0],world),[10,203,0],'above the roof')
 assert.deepEqual(safeDrop([-10,-20,0],world),[-10,1,0],'above the sea')
 assert.equal(safeDrop([9000,50,0],world),null);assert.equal(safeDrop(undefined,world),null);assert.equal(safeDrop([NaN,1,1],world),null)
}

// The boat clock: same elapsed time, same deck, wrap included.
for(const t of [0,12.5,140,400])for(const [base,dir] of [[-600,1],[300,-1],[1040,1]])
 assert.equal(boatX(base,dir,t),boatX(base,dir,t),'deterministic')
assert.equal(boatX(1040,1,5),-1020,'wraps at the end of the lane')
let x=-600;for(let i=0;i<600;i++){x+=8/60;if(Math.abs(x)>1050)x-=2*1050}
assert.ok(Math.abs(x-boatX(-600,1,10))<1e-6,'matches the harbour integrator')
assert.equal(reconcile(10,10.4),10+.4*.35);assert.equal(reconcile(10,20),20)

// ---- a room: host, A, B ----
function makeRoom(){
 const peers=new Map()
 const wire=m=>JSON.parse(JSON.stringify(m))
 function add(id,name){
  const scene=new T.Scene(),hero=new T.Group(),toasts=[],completes=[]
  let retunes=0,active=null
  const starts=new Set(),ends=new Set(),sub=(s,f)=>{s.add(f);return ()=>s.delete(f)}
  const local={launch(cid){active=cid;for(const f of [...starts])f({id:cid});return true},
   abort(){if(active){const cid=active;active=null;for(const f of [...ends])f({contractId:cid,aborted:true})}},
   end(r){active=null;for(const f of [...ends])f(r)},
   active:()=>active,complete:(cid,m)=>{completes.push([cid,m]);return {rank:'A'}},setDestruction(){},onStart:f=>sub(starts,f),onEnd:f=>sub(ends,f)}
  const net=createContractNet({local,ui:{toast:t=>toasts.push(t)},transport:{send(m,to){
   if(id==='host'){for(const [pid,p] of peers)if(pid!=='host'&&(!to||to===pid))p.net.receive(wire(m),'host')}
   else peers.get('host')?.net.receive(wire(m),id)
  }}})
  const room={id,name,remotes:new Map()}
  const world={hero:()=>hero,retune:()=>retunes++,begin(){},sea:()=>-5.02,
   tower:()=>new V(-156,176,166),pier:()=>new V(-208,4.15,-987),meridian:()=>new V(0,40,-500),
   roof:(x,z)=>x===32&&z===-124?138.4:null,deck:()=>null,ship:sid=>({x:sid*-1,y:-5,z:0})}
  const cargo=createCargo({scene,camera:new T.PerspectiveCamera(),world})
  const p={id,name,scene,hero,toasts,completes,local,net,room,cargo,get retunes(){return retunes},pilot:{pos:new V(),landed:false,speed:0}}
  p.cargoNet=createCargoNet({cargo,net,room,ui:{toast:t=>toasts.push(t)},world:{roof:world.roof,sea:world.sea},
   launch:cid=>cargo.start(cid,{finish:()=>{},relay:p.cargoNet.relayFor(cid)})})
  peers.set(id,p)
  return p
 }
 // Each peer sees the others' Titans where they are.
 function sync(){
  for(const p of peers.values())for(const q of peers.values())if(p!==q&&p.net.getContractNetRole()!=='solo'&&q.net.getContractNetRole()!=='solo'){
   const r=p.room.remotes.get(q.id)??{name:q.name,hero:{root:new T.Group()},target:{}}
   r.target={x:q.pilot.pos.x,y:q.pilot.pos.y,z:q.pilot.pos.z};p.room.remotes.set(q.id,r)
  }
 }
 function tick(dt=.1){
  sync()
  for(const p of peers.values()){p.cargo.update(dt,p.pilot);p.cargoNet.update(dt)}
 }
 return {peers,add,tick,sync}
}
const at=(p,v=p.cargo.state.target)=>{p.pilot.pos.copy(v);p.pilot.speed=0;p.pilot.landed=false}
const away=p=>{p.pilot.pos.set(5000,500,5000)}
// The host's launch: the bridge broadcasts, the launcher starts the relay.
function hostLaunch(host,id){
 host.local.launch(id)
 host.cargo.start(id,{relay:host.cargoNet.relayFor(id),finish:m=>{const r=progress.completeContract(id,m);host.local.end(r);return r}})
}

{
 const R=makeRoom(),host=R.add('host','Kaptan'),a=R.add('a','Alex'),b=R.add('b','Bora')
 host.net.setRole('host','host');a.net.setRole('client','a');b.net.setRole('client','b')
 host.net.memberJoined('a');host.net.memberJoined('b')
 for(const p of [host,a,b])away(p)
 hostLaunch(host,'cargo_harbor')
 assert.ok([host,a,b].every(p=>p.cargo.active&&p.cargo.relayed),'everyone flies the relay')
 assert.deepEqual(host.net.getActiveNetRun().participants,['host','a','b'])
 R.tick()

 // Pickup race: A and B both reach the capsule; A's claim lands first.
 at(a);at(b)
 for(let i=0;i<19;i++)R.tick()
 assert.equal(host.cargoNet.host.carrierPeerId,null)
 // Both meters fill in the same frame; A's message reaches the host first.
 a.cargo.update(.2,a.pilot);b.cargo.update(.2,b.pilot)
 assert.equal(host.cargoNet.host.carrierPeerId,'a')
 assert.equal(host.cargoNet.host.phase,'dropoff')
 assert.ok(a.toasts.includes('Kargo sende'))
 assert.ok(b.toasts.includes('Kargoyu Alex aldı'),'the loser hears who won')
 assert.equal(b.cargo.state.progress,0,'and its meter empties')
 assert.equal(b.cargo.state.carrier,'a')
 // A late duplicate from B changes nothing.
 b.net.sendContractEvent('pickup_claim',{legIndex:0})
 assert.equal(host.cargoNet.host.carrierPeerId,'a')

 // Handling: only the carrier is loaded; others fly free.
 assert.deepEqual(a.cargo.load,CARGO_LOAD.cargo_harbor)
 assert.equal(b.cargo.load,null);assert.equal(host.cargo.load,null)
 assert.equal(a.cargo.marks.pod.parent,a.hero,'own pod on the back')
 R.tick()
 assert.equal(b.cargo.marks.remotePod.parent,b.room.remotes.get('a').hero.root,'teammate pod on A\'s Titan')
 assert.equal(host.cargo.marks.remotePod.parent,host.room.remotes.get('a').hero.root)

 // A non-carrier at the drop ring cannot deliver.
 at(b);at(host)
 for(let i=0;i<30;i++)R.tick()
 assert.equal(host.cargoNet.host.legIndex,0)
 assert.equal(host.cargo.state.progress,0)
 b.net.sendContractEvent('dropoff_claim',{legIndex:0})
 assert.equal(host.cargoNet.host.phase,'dropoff')

 // A delivers leg 1; the next leg opens for anyone.
 at(a)
 for(let i=0;i<20&&host.cargoNet.host.legIndex===0;i++)R.tick()
 assert.equal(host.cargoNet.host.legIndex,1)
 assert.deepEqual(host.cargoNet.host.legCarriers,['a'])
 assert.equal(host.cargoNet.host.splits.length,1)
 assert.equal(a.cargo.load,null,'load off after the drop')
 assert.equal(a.cargo.marks.pod.parent,null)
 assert.ok(b.toasts.some(t=>t.startsWith('Ayak 1 · Alex · ')))
 R.tick()
 assert.equal(b.cargo.marks.remotePod.parent,null)
 const split1=host.cargoNet.host.splits[0]

 // B takes leg 2, then leaves the room mid-leg: the run goes on.
 away(a);away(host);at(b)
 for(let i=0;i<25&&host.cargoNet.host.carrierPeerId!=='b';i++)R.tick()
 assert.equal(host.cargoNet.host.carrierPeerId,'b')
 b.pilot.pos.set(-400,30,-200);R.tick()
 const lastB=b.pilot.pos.clone()
 b.net.setRole('solo','','leave')
 R.peers.delete('b');host.room.remotes.delete('b');a.room.remotes.delete('b')
 host.net.memberLeft('b')
 const hs=host.cargoNet.host
 assert.deepEqual([hs.phase,hs.legIndex,hs.carrierPeerId,hs.splits],['pickup',1,null,[split1]])
 assert.ok(hs.pickupFallbackPos[0]===lastB.x&&hs.pickupFallbackPos[2]===lastB.z&&hs.pickupFallbackPos[1]>=lastB.y)
 assert.ok(a.toasts.includes('Bora ayrıldı — kargo alınmaya hazır!'))
 assert.equal(b.cargo.active,false,'the leaver cleaned up');assert.equal(b.cargo.load,null)
 assert.ok(host.net.getActiveNetRun(),'not aborted')
 R.tick()
 assert.ok(a.cargo.state.target.distanceTo(lastB)<10,'pickup beacon at the dropped cargo')
 assert.equal(a.room.remotes.has('b'),false)

 // The host picks the cargo up where it fell and finishes the run.
 at(host)
 for(let i=0;i<25&&hs.carrierPeerId!=='host';i++)R.tick()
 assert.equal(hs.carrierPeerId,'host')
 assert.deepEqual(host.cargo.load,CARGO_LOAD.cargo_harbor)
 R.tick();at(host)
 const credits=progress.credits
 for(let i=0;i<30&&host.cargo.active;i++)R.tick()
 assert.equal(host.cargo.active,false)
 assert.equal(host.net.getActiveNetRun(),null)
 assert.equal(a.cargo.active,false,'finish cleans every peer')
 assert.equal(host.cargo.load,null);assert.equal(a.cargo.load,null)
 assert.equal(a.completes.length,1)
 const [cid,m]=a.completes[0]
 assert.equal(cid,'cargo_harbor')
 assert.deepEqual(m.legCarriers,['a','host']);assert.deepEqual(m.legNames,['Alex','Kaptan'])
 assert.equal(m.splits.length,2);assert.equal(m.splits[0],split1)
 assert.ok(progress.credits>credits,'host paid through completeContract')
 assert.equal(b.completes.length,0,'a pilot who left is not paid')
 // Nothing left in any scene graph.
 for(const p of [host,a]){
  assert.ok(!p.cargo.marks.pickup.visible&&!p.cargo.marks.drop.visible)
  assert.equal(p.cargo.marks.pod.parent,null);assert.equal(p.cargo.marks.remotePod.parent,null)
 }
}

// Four legs, a late spectator, and an abort.
{
 const R=makeRoom(),host=R.add('host','Kaptan'),a=R.add('a','Alex')
 host.net.setRole('host','host');a.net.setRole('client','a');host.net.memberJoined('a')
 away(host);away(a)
 hostLaunch(host,'cargo_storm')
 assert.equal(host.cargoNet.host.totalLegs,4)
 const late=R.add('late','Geç')
 late.net.setRole('client','late');host.net.memberJoined('late');away(late)
 assert.equal(late.net.isContractSpectator(),true)
 for(let i=0;i<5;i++)R.tick()
 assert.ok(late.cargo.active&&late.cargo.state.viewer,'spectator sees the run')
 // Relay all four legs between host and A.
 for(let leg=0;leg<4;leg++){
  const who=leg%2?host:a,other=leg%2?a:host
  away(other);at(who)
  for(let i=0;i<40&&host.cargoNet.host?.carrierPeerId!==who.id;i++){R.tick();at(who)}
  assert.equal(host.cargoNet.host.carrierPeerId,who.id,'leg '+leg+' pickup')
  // The spectator at the same spot never fills a meter.
  at(late);R.tick()
  assert.equal(late.cargo.state.progress,0);assert.equal(late.cargo.load,null)
  away(late)
  R.tick();at(who)
  for(let i=0;i<40&&host.cargoNet.host&&host.cargoNet.host.legCarriers.length===leg;i++){R.tick();if(host.cargo.active)at(who)}
 }
 assert.equal(host.cargo.active,false)
 assert.equal(a.completes.length,1);assert.deepEqual(a.completes[0][1].legCarriers,['a','host','a','host'])
 assert.equal(late.completes.length,0,'no payout for spectators')
 assert.equal(late.cargo.active,false);assert.equal(late.net.isContractSpectator(),false)
 // The next run includes the late joiner; then the host aborts.
 hostLaunch(host,'cargo_express')
 assert.equal(late.cargo.active&&!late.cargo.state.viewer,true)
 away(host);away(a);R.tick()
 for(let i=0;i<25;i++){at(late);R.tick()}
 assert.equal(host.cargoNet.host.carrierPeerId,'late')
 assert.deepEqual(late.cargo.load,CARGO_LOAD.cargo_express)
 host.local.abort();host.cargo.cancel()
 assert.ok([host,a,late].every(p=>!p.cargo.active&&p.cargo.load===null&&p.cargo.marks.pod.parent===null))
 assert.ok([host,a,late].every(p=>p.net.getActiveNetRun()===null))
 // Host leaves mid-run: guests tear down.
 hostLaunch(host,'cargo_harbor')
 assert.ok(a.cargo.active)
 a.net.setRole('solo','','host_left')
 assert.equal(a.cargo.active,false)
}

// Solo: the relay never engages and the run plays as before.
{
 const R=makeRoom(),solo=R.add('solo','Solo')
 assert.equal(solo.cargoNet.relayFor('cargo_harbor'),null)
 let done=null
 solo.cargo.start('cargo_harbor',{relay:solo.cargoNet.relayFor('cargo_harbor'),finish:m=>{done=m}})
 assert.equal(solo.cargo.relayed,false)
 for(let i=0;i<200&&!done;i++){at(solo);solo.cargo.update(.1,solo.pilot);solo.cargoNet.update(.1)}
 assert.ok(done&&done.splits.length===2&&!('legCarriers' in done),'solo metrics unchanged')
 assert.equal(solo.cargo.load,null)
}
assert.ok(PENDING>0&&CARGO_ROUTES.cargo_express.length===3)
console.log('cargo-net38 ok')
