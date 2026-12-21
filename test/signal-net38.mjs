// Signal Hunt as a room hunt: readiness, parallel scans on different boxes,
// the same-box race, local retargeting when a teammate takes your box, a
// pilot leaving mid-scan, the host leaving, spectators, the shared boat
// clock, and solo runs untouched. Mock peers, no PeerJS.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE} from '../src/contracts-balance.js'
import {isContractMpReady,createContractNet} from '../src/contract-net.js'
import {createSignal,SIGNAL_SITES,SCAN} from '../src/signal38.js'
import {createSignalNet,huntState,huntClaim,readSnapshot,snapshot,fullMask,durations,CLAIM_REACH} from '../src/signal-net.js'
import {reconcile} from '../src/room-share.js'
import {reconcile as cargoReconcile} from '../src/cargo-net.js'
import {boatX} from '../src/harbor.js'
import {progress} from '../src/progress.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},toggleAttribute(){},querySelector:s=>e.children[s]??=element(),querySelectorAll:()=>[],append(){},replaceChildren(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
const V=T.Vector3

// Readiness: Cargo Run and Signal Hunt only.
for(const c of BALANCE.contracts)assert.equal(isContractMpReady(c.id,'host'),c.type!=='defense',c.id)
assert.equal(reconcile,cargoReconcile,'one shared clock helper')

// Pure rules.
{
 const s=huntState('signal_bridge',1),all=['h','a','b']
 assert.equal(s.totalBoxes,4)
 s.elapsedTime=12
 assert.ok(huntClaim(s,0,'a',all,'Alex'));assert.ok(huntClaim(s,2,'b',all,'Bora'))
 assert.equal(s.scannedMask,0b0101)
 assert.deepEqual(s.scannedBy,['a',null,'b',null])
 assert.equal(huntClaim(s,2,'a',all),null,'already scanned')
 for(const bad of [-1,4,1.5,'1',null])assert.equal(huntClaim(s,bad,'a',all),null)
 assert.equal(huntClaim(s,1,'x',all),null,'not a participant')
 s.elapsedTime=30;huntClaim(s,1,'h',all,'Kaptan')
 s.elapsedTime=41;const last=huntClaim(s,3,'a',all,'Alex')
 assert.equal(last.payload.remainingCount,0);assert.equal(s.phase,'done');assert.equal(s.scannedMask,fullMask(4))
 assert.equal(huntClaim(s,3,'b',all),null,'nothing after the end')
 assert.deepEqual(durations(s.splits),[12,0,18,11])
 assert.deepEqual(readSnapshot(snapshot(s),4).scannedBy,['a','h','b','a'])
 for(const bad of [null,{...snapshot(s),scannedMask:16},{...snapshot(s),phase:'x'},{...snapshot(s),scannedBy:[]},
  {...snapshot(s),splits:[{boxIndex:9,time:1}]},{...snapshot(s),elapsedTime:'1'}])assert.equal(readSnapshot(bad,4),null)
 // Nothing radar-like is part of the wire state.
 assert.deepEqual(Object.keys(snapshot(s)).sort(),['boatClock','elapsedTime','phase','scannedBy','scannedMask','splits'])
}

// ---- a room ----
function makeRoom(){
 const peers=new Map()
 const wire=m=>JSON.parse(JSON.stringify(m))
 function add(id,name){
  const scene=new T.Scene(),toasts=[],completes=[],pings=[]
  let active=null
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
  const world={hero:()=>new T.Group(),retune(){},begin(){},sea:()=>-5.02,ping:(...a)=>pings.push(a),spark(){},
   tower:()=>new V(-156,176,166),pier:()=>new V(-208,4.15,-987),meridian:()=>new V(0,40,-500),
   roof:()=>null,deck:()=>null,ship:sid=>({x:boatX(sid===-700?-600:-300,1,0),y:-5,z:0})}
  const signal=createSignal({scene,camera:new T.PerspectiveCamera(),world})
  const p={id,name,scene,toasts,completes,pings,local,net,room,signal,pilot:{pos:new V(5000,500,5000),landed:false,speed:0}}
  p.signalNet=createSignalNet({signal,net,room,ui:{toast:t=>toasts.push(t)},
   launch:cid=>signal.start(cid,{finish:()=>{},relay:p.signalNet.relayFor(cid)})})
  peers.set(id,p)
  return p
 }
 function sync(){
  for(const p of peers.values())for(const q of peers.values())if(p!==q&&p.net.getContractNetRole()!=='solo'&&q.net.getContractNetRole()!=='solo'){
   const r=p.room.remotes.get(q.id)??{name:q.name,hero:{root:new T.Group()},target:{}}
   r.target={x:q.pilot.pos.x,y:q.pilot.pos.y,z:q.pilot.pos.z};p.room.remotes.set(q.id,r)
  }
 }
 function tick(dt=.1){sync();for(const p of peers.values()){p.signal.update(dt,p.pilot);p.signalNet.update(dt)}}
 return {peers,add,tick}
}
const boxAt=(p,i)=>p.signal.state.boxes[i].pos
const at=(p,i)=>{p.pilot.pos.copy(boxAt(p,i));p.pilot.speed=0;p.pilot.landed=false}
const away=p=>p.pilot.pos.set(5000,500,5000)
function hostLaunch(host,id){
 host.local.launch(id)
 host.signal.start(id,{relay:host.signalNet.relayFor(id),finish:m=>{const r=progress.completeContract(id,m);host.local.end(r);return r}})
}
// Fill a meter to just short of full.
const fill=(R,ticks=SCAN.hold/.1-1)=>{for(let i=0;i<ticks;i++)R.tick()}

{
 const R=makeRoom(),host=R.add('host','Kaptan'),a=R.add('a','Alex'),b=R.add('b','Bora')
 host.net.setRole('host','host');a.net.setRole('client','a');b.net.setRole('client','b')
 host.net.memberJoined('a');host.net.memberJoined('b')
 hostLaunch(host,'signal_bridge')
 assert.ok([host,a,b].every(p=>p.signal.active&&p.signal.relayed))
 R.tick()

 // Parallel: A on box 0, B on box 2, both full in the same frame.
 at(a,0);at(b,2);fill(R)
 a.signal.update(.2,a.pilot);b.signal.update(.2,b.pilot)
 const hs=host.signalNet.host
 assert.equal(hs.scannedMask,0b0101)
 assert.deepEqual(hs.scannedBy,['a',null,'b',null])
 assert.deepEqual(hs.splits.map(x=>[x.boxIndex,x.peerId,x.peerName]),[[0,'a','Alex'],[2,'b','Bora']])
 assert.ok([host,a,b].every(p=>p.signal.state.boxes[0].done&&p.signal.state.boxes[2].done),'everyone marks both')
 assert.ok(!a.signal.state.boxes[1].done)
 assert.equal(a.signal.state.progress,0);assert.equal(a.signal.state.target,-1,'A retargets')
 R.tick()
 assert.ok(![0,2].includes(a.signal.state.target),'A now tracks a box still open')

 // Same box: A and B both on box 1; A's claim lands first.
 at(a,1);at(b,1);fill(R)
 a.signal.update(.2,a.pilot)
 assert.equal(hs.scannedBy[1],'a')
 assert.equal(b.signal.state.progress,0,'B\'s meter empties when A takes its box')
 assert.equal(b.signal.state.target,-1)
 // B's own claim, sent before it heard, is rejected without double counting.
 b.net.sendContractEvent('box_scan_claim',{boxIndex:1})
 assert.equal(hs.splits.length,3)
 assert.ok(b.toasts.includes('Bu kutuyu Alex zaten taradı'))
 // A claim from across the map is refused.
 away(b);R.tick()
 b.net.sendContractEvent('box_scan_claim',{boxIndex:3})
 assert.equal(hs.scannedMask&8,0,'out of reach: '+CLAIM_REACH+' m')

 // B starts scanning box 3 and leaves halfway: the box stays open.
 at(b,3);for(let i=0;i<8;i++)R.tick()
 assert.ok(b.signal.state.progress>0)
 b.net.setRole('solo','','leave');R.peers.delete('b');host.room.remotes.delete('b');a.room.remotes.delete('b');host.net.memberLeft('b')
 assert.equal(hs.scannedMask&8,0);assert.ok(host.net.getActiveNetRun(),'run goes on')
 assert.equal(b.signal.active,false)
 assert.deepEqual(host.net.getActiveNetRun().participants,['host','a'])

 // The host scans the last box: finish, payouts, cleanup.
 at(host,3)
 for(let i=0;i<25&&host.signal.active;i++)R.tick()
 assert.equal(host.signal.active,false);assert.equal(a.signal.active,false)
 assert.equal(a.completes.length,1)
 const m=a.completes[0][1]
 assert.deepEqual(m.scannedBy,['a','a','b','host'])
 assert.deepEqual(m.scanNames,['Alex','Bora','Alex','Kaptan'])
 assert.equal(m.splits.length,4);assert.ok(Math.abs(m.splits.reduce((x,y)=>x+y,0)-m.time)<1e-9)
 assert.equal(b.completes.length,0)
 assert.ok([host,a,b].every(p=>p.scene.children.length===0),'no boxes left')
 // No pings once a run is over.
 const n=a.pings.length;for(let i=0;i<20;i++)R.tick();assert.equal(a.pings.length,n)
}

// Spectator, the shared boat clock, and the host leaving.
{
 const R=makeRoom(),host=R.add('host','Kaptan'),a=R.add('a','Alex')
 host.net.setRole('host','host');a.net.setRole('client','a');host.net.memberJoined('a')
 hostLaunch(host,'signal_deep')
 const late=R.add('late','Geç');late.net.setRole('client','late');host.net.memberJoined('late')
 for(let i=0;i<10;i++)R.tick()
 assert.ok(late.signal.active&&late.signal.state.viewer)
 // The viewer near a box: no meter, no pings, no claims.
 late.pings.length=0;at(late,1)
 for(let i=0;i<40;i++)R.tick()
 assert.equal(late.signal.state.progress,0);assert.equal(late.pings.length,0)
 assert.equal(host.signalNet.host.scannedMask&2,0)
 // Clocks agree: the boat box sits where the host's sits.
 // Within one frame: the guest ticks after the host's heartbeat lands.
 assert.ok(Math.abs(a.signal.state.time-host.signal.state.time)<=.11)
 // So the boat each guest aligns to (harbor align) is within a metre of the host's.
 for(const p of [a,late])assert.ok(Math.abs(boatX(-600,1,p.signal.state.time)-boatX(-600,1,host.signal.state.time))<1)
 // A pings; then the host leaves and every ping and box goes with it.
 a.pings.length=0;at(a,1);for(let i=0;i<15;i++)R.tick()
 assert.ok(a.pings.length>0,'participants hear their own radar')
 a.net.setRole('solo','','host_left');late.net.setRole('solo','','host_left')
 assert.equal(a.signal.active,false);assert.equal(late.signal.active,false)
 a.pings.length=0;for(let i=0;i<30;i++)R.tick();assert.equal(a.pings.length,0,'no ping after the host left')
 assert.equal(a.scene.children.length,0);assert.equal(late.scene.children.length,0)
 assert.equal(late.completes.length,0)
 host.local.abort();host.signal.cancel()
 assert.equal(host.scene.children.length,0)
}

// Retry and abort clean every peer.
{
 const R=makeRoom(),host=R.add('host','Kaptan'),a=R.add('a','Alex')
 host.net.setRole('host','host');a.net.setRole('client','a');host.net.memberJoined('a')
 hostLaunch(host,'signal_short');R.tick()
 at(a,0);for(let i=0;i<25;i++)R.tick()
 assert.equal(host.signalNet.host.scannedMask,1)
 // Retry: a fresh hunt everywhere.
 host.local.abort();host.signal.cancel();hostLaunch(host,'signal_short');R.tick()
 assert.equal(host.signalNet.host.scannedMask,0)
 assert.ok(a.signal.active&&a.signal.state.boxes.every(b=>!b.done))
 assert.equal(a.scene.children.length,SIGNAL_SITES.signal_short.length,'old boxes removed')
 host.local.abort();host.signal.cancel()
 assert.ok([host,a].every(p=>!p.signal.active&&p.scene.children.length===0))
}

// Solo: no relay, the hunt plays as before.
{
 const R=makeRoom(),solo=R.add('solo','Solo')
 assert.equal(solo.signalNet.relayFor('signal_short'),null)
 let done=null
 solo.signal.start('signal_short',{relay:solo.signalNet.relayFor('signal_short'),finish:m=>{done=m}})
 assert.equal(solo.signal.relayed,false)
 for(let i=0;i<300&&!done;i++){const s=solo.signal.state;at(solo,s.boxes.findIndex(b=>!b.done));solo.signal.update(.1,solo.pilot);solo.signalNet.update(.1)}
 assert.ok(done&&done.splits.length===3&&!('scannedBy' in done),'solo metrics unchanged')
}
console.log('signal-net38 ok')
