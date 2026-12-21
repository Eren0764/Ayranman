// Precision Demolition as a room crew job: readiness, the reset on every
// launch and retry, hits from two pilots adding up on the host's grid with
// no double count, the host's rank reaching every crew member, the shared
// fail, throttled alerts and state pacing, spectators kept off the site,
// pilots leaving, and solo runs untouched. Mock peers, no PeerJS.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE,CONTRACTS} from '../src/contracts-balance.js'
import {isContractMpReady,createContractNet} from '../src/contract-net.js'
import {createDemo,SETTLE,destroyedPct,cellTotal} from '../src/demo38.js'
import {createDemoNet,readSnapshot,onSite,alertCheck,ALERT_GAP,DEMO_HZ,RESET_HOLD} from '../src/demo-net.js'
import {evaluateRank,progress} from '../src/progress.js'
import {setDestructionEnabled,isDestructionEnabled} from '../src/contracts.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},querySelector:s=>e.children[s]??=element(),querySelectorAll:()=>[],append(){},replaceChildren(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
globalThis.innerWidth=1280;globalThis.innerHeight=720
const V=T.Vector3

// The same lots as the solo test, as buildings.js lays them out.
const LOTS=[
 {id:425,x:-72,z:664,w:32,d:64,top:20,nx:8,nz:16,layers:[{p:0,y:0,end:5}]},
 {id:426,x:-32,z:664,w:36,d:48,top:36,nx:9,nz:12,layers:[{p:0,y:0,end:9}]},
 {id:397,x:-136,z:268,w:28,d:32,top:124,nx:7,nz:8,layers:[{p:0,y:0,end:31}]},
 {id:395,x:-136,z:228,w:32,d:28,top:96,nx:8,nz:7,layers:[{p:0,y:0,end:24}]},
 {id:396,x:-176,z:268,w:36,d:36,top:92,nx:9,nz:9,layers:[{p:0,y:0,end:15},{p:1,y:15,end:18},{p:2,y:18,end:23}]},
 {id:383,x:-280,z:436,w:36,d:32,top:36,nx:9,nz:8,layers:[{p:0,y:0,end:9}]},
 {id:386,x:-240,z:476,w:36,d:28,top:40,nx:9,nz:7,layers:[{p:0,y:0,end:10}]},
 {id:384,x:-240,z:436,w:32,d:32,top:44,nx:8,nz:8,layers:[{p:0,y:0,end:11}]},
 {id:385,x:-280,z:476,w:32,d:32,top:104,nx:8,nz:8,layers:[{p:0,y:0,end:16},{p:1,y:16,end:20},{p:2,y:20,end:26}]}
]
function fracture(t){
 const stride=t.nx*t.nz;t.grid=new Uint8Array(stride*t.layers.at(-1).end)
 for(const {p,y,end} of t.layers)for(let f=y;f<end;f++)for(let z=p;z<t.nz-p;z++){const a=f*stride+z*t.nx;t.grid.fill(1,a+p,a+t.nx-p)}
 t.full=t.grid.slice()
}
// A hit as the city takes it: the first `share` of a lot's standing cells
// go, counted from the ground up. The same hit applied twice changes nothing.
function hitLot(towers,id,share){
 const t=towers.find(x=>x.id===id)
 if(!t.grid)fracture(t)
 const n=Math.round(cellTotal(t)*share)
 for(let i=0,k=0;i<t.grid.length&&k<n;i++)if(t.full[i]){t.grid[i]=0;k++}
}
const lotCenter=id=>{const t=LOTS.find(l=>l.id===id);return [t.x,t.top/2,t.z]}

// Readiness: every mode but Air Defense.
for(const c of BALANCE.contracts)assert.equal(isContractMpReady(c.id,'host'),c.type!=='defense',c.id)

// Pure parts.
{
 assert.ok(onSite('demo_double',LOTS,lotCenter(384),0))
 assert.ok(!onSite('demo_double',LOTS,[5000,10,5000],0))
 assert.ok(!onSite('demo_double',LOTS,lotCenter(425),0),'other sites do not count')
 const gate={wait:0}
 assert.equal(alertCheck([0,0],[0,2],gate),1);assert.equal(gate.wait,ALERT_GAP)
 assert.equal(alertCheck([0,2],[0,3],gate),-1,'throttled')
 gate.wait=0;assert.equal(alertCheck([0,3],[0,3],gate),-1,'no rise, no alert')
 const ok={phase:'demolishing',elapsedTime:3,resetGeneration:2,targetPcts:[10,20],protectedPcts:[0,1],collateralPct:1,projectedRank:'S'}
 assert.ok(readSnapshot(ok,'demo_double'))
 for(const bad of [null,{...ok,targetPcts:[10]},{...ok,protectedPcts:[0,101]},{...ok,projectedRank:'Z'},{...ok,phase:'x'},{...ok,resetGeneration:1.5}])
  assert.equal(readSnapshot(bad,'demo_double'),null)
}

// ---- a room ----
function makeRoom(){
 const peers=new Map(),log=[]
 const wire=m=>JSON.parse(JSON.stringify(m))
 function add(id){
  const scene=new T.Scene(),toasts=[],completes=[],pings=[]
  let active=null,restores=0
  const starts=new Set(),ends=new Set(),sub=(s,f)=>{s.add(f);return ()=>s.delete(f)}
  const local={launch(cid){active=cid;for(const f of [...starts])f({id:cid});return true},
   abort(){if(active){const cid=active;active=null;for(const f of [...ends])f({contractId:cid,aborted:true})}},
   end(r){active=null;for(const f of [...ends])f(r)},
   active:()=>active,complete:(cid,m)=>{completes.push([cid,m]);return {rank:evaluateRank(cid,m)}},
   setDestruction:setDestructionEnabled,onStart:f=>sub(starts,f),onEnd:f=>sub(ends,f)}
  const net=createContractNet({local,ui:{toast:t=>toasts.push(t)},transport:{send(m,to){
   log.push({from:id,m})
   if(id==='host'){for(const [pid,p] of peers)if(pid!=='host'&&(!to||to===pid))p.net.receive(wire(m),'host')}
   else peers.get('host')?.net.receive(wire(m),id)
  }}})
  const towers=LOTS.map(l=>({...l,grid:null}))
  const world={towers:()=>towers,ground:()=>0,restore(){restores++;for(const t of towers)t.grid=null},vantage(){},ping:(...a)=>pings.push(a),quit(){}}
  const demo=createDemo({scene,camera:new T.PerspectiveCamera(),world})
  const p={id,scene,toasts,completes,pings,local,net,demo,towers,get restores(){return restores}}
  p.demoNet=createDemoNet({demo,net,towers:()=>towers,ui:{toast:t=>toasts.push(t)},
   launch:cid=>demo.start(cid,{finish:()=>{},relay:p.demoNet.relayFor(cid)})})
  peers.set(id,p)
  return p
 }
 // The room's damage channel (net37 'dmg'): the shooter breaks its own
 // city, the host may refuse, everyone else replays it once.
 function hit(from,lot,share){
  const s=peers.get(from),at=lotCenter(lot)
  if(s.demoNet.lockout(at))return false
  if(from!=='host'&&!peers.get('host').demoNet.acceptHit(from,{p:at,r:4}))return false
  for(const p of peers.values())hitLot(p.towers,lot,share)
  return true
 }
 function tick(dt=.1){for(const p of peers.values()){p.demo.update(dt);p.demoNet.update(dt)}}
 return {peers,add,hit,tick,log}
}
function hostLaunch(host,id){
 host.local.launch(id)
 host.demo.start(id,{relay:host.demoNet.relayFor(id),finish:m=>{const r=progress.completeContract(id,m);host.local.end(r);return r}})
}
const crew=()=>{
 const R=makeRoom(),host=R.add('host'),a=R.add('a'),b=R.add('b')
 host.net.setRole('host','host');a.net.setRole('client','a');b.net.setRole('client','b')
 host.net.memberJoined('a');host.net.memberJoined('b')
 return {R,host,a,b}
}

// Reset on launch and retry, destruction on, then two pilots finish a
// two-target job; every crew member gets the host's rank.
{
 const {R,host,a,b}=crew()
 // Old damage everywhere and a lock left behind.
 for(const p of [host,a,b])hitLot(p.towers,383,.5)
 setDestructionEnabled(false)
 hostLaunch(host,'demo_double')
 assert.equal(isDestructionEnabled(),true)
 assert.ok([host,a,b].every(p=>p.restores===1&&p.towers.every(t=>t.grid===null)),'every screen restored')
 assert.ok([a,b].every(p=>p.demo.active&&p.demo.state.follow))
 R.tick()
 assert.ok([host,a,b].every(p=>p.demo.state.targets.every(t=>t.pct===0)&&p.demo.state.collateral===0))
 // Retry: damage, then a fresh launch puts every lot back.
 R.hit('a',383,.3);R.tick();R.tick()
 assert.ok(a.demo.state.targets[0].pct>0)
 host.local.abort();host.demo.cancel()
 hostLaunch(host,'demo_double');R.tick()
 assert.ok([host,a,b].every(p=>p.restores===2&&p.demo.state.targets.every(t=>t.pct===0)),'retry restores all')
 assert.ok(host.demoNet.holding&&a.demoNet.holding,'late room hits are held back after the reset')
 for(let i=0;i<RESET_HOLD/.1+1;i++)R.tick()
 assert.ok(!host.demoNet.holding)

 // A on target 1, B on target 2, in the same frame.
 R.hit('a',383,.5);R.hit('b',386,.5);R.tick();R.tick()
 const t1=host.demo.state.targets.map(t=>t.pct)
 assert.ok(t1.every(v=>v>45&&v<55),'both hits counted once: '+t1)
 // The same hits echoed back change nothing: progress is read from the grid.
 for(const p of R.peers.values()){hitLot(p.towers,383,.5);hitLot(p.towers,386,.5)}
 R.tick();R.tick()
 assert.deepEqual(host.demo.state.targets.map(t=>t.pct),t1)
 // Guests show the host's numbers, never their own.
 assert.deepEqual(a.demo.state.targets.map(t=>t.pct),t1)
 a.towers.find(t=>t.id===383).grid.fill(0);R.tick()
 assert.deepEqual(a.demo.state.targets.map(t=>t.pct),host.demo.state.targets.map(t=>t.pct),'a guest grid does not count')
 // A little collateral, then both targets past 85%.
 R.hit('b',384,.02);R.tick();R.tick()
 R.hit('a',383,.95);R.hit('b',386,.95)
 for(let i=0;i<SETTLE/.1+10&&host.demo.active;i++)R.tick()
 assert.equal(host.demo.active,false)
 assert.ok([a,b].every(p=>!p.demo.active),'every screen cleaned')
 assert.equal(a.completes.length,1);assert.equal(b.completes.length,1)
 const [cid,m]=a.completes[0]
 assert.equal(cid,'demo_double')
 assert.deepEqual(b.completes[0][1],m,'same metrics for the crew')
 const rank=evaluateRank('demo_double',m),c=CONTRACTS.get('demo_double')
 const order=['C','B','A','S'],timeRank=evaluateRank('demo_double',{...m,collateral:0}),colRank=evaluateRank('demo_double',{...m,time:0})
 assert.equal(rank,order[Math.min(order.indexOf(timeRank),order.indexOf(colRank))],'min(time rank, collateral rank)')
 const fin=R.log.filter(x=>x.m.t==='contract:finish').at(-1).m
 assert.equal(fin.rank,rank);assert.equal(fin.failed,false)
 assert.ok(m.targets.every(v=>v>=c.targetPct))
 assert.ok(m.collateral>0&&m.collateral<=c.fail)
 assert.ok([host,a,b].every(p=>p.scene.children.length===0),'no rings or beacons left')
 assert.equal(isDestructionEnabled(),true)
}

// Shared fail: collateral past the limit ends the run for everyone at once.
{
 const {R,host,a,b}=crew()
 hostLaunch(host,'demo_narrow')
 for(let i=0;i<8;i++)R.tick()
 const rec=progress.record('demo_narrow'),credits=progress.credits
 R.hit('a',395,.3)
 for(let i=0;i<3&&host.demo.active;i++)R.tick()
 assert.equal(host.demo.active,false)
 const fin=R.log.filter(x=>x.m.t==='contract:finish').at(-1).m
 assert.equal(fin.failed,true);assert.equal(fin.rank,'FAILED')
 assert.ok(fin.metrics.collateral>CONTRACTS.get('demo_narrow').fail)
 assert.equal(progress.credits,credits,'0 Cr');assert.deepEqual(progress.record('demo_narrow'),rec,'record untouched')
 assert.ok([a,b].every(p=>p.completes.length===1&&p.completes[0][1].failed===true&&evaluateRank('demo_narrow',p.completes[0][1])==='FAILED'))
 assert.ok([host,a,b].every(p=>!p.demo.active&&p.net.getActiveNetRun()===null))
 // Late packets for that run change nothing.
 const n=a.completes.length
 a.net.receive({...fin,rank:'S',failed:false},'host')
 assert.equal(a.completes.length,n)
 assert.equal(isDestructionEnabled(),true)
}

// Alert throttle and state pacing.
{
 const {R,host,a,b}=crew()
 hostLaunch(host,'demo_double')
 for(let i=0;i<8;i++)R.tick()
 R.log.length=0
 // Ten seconds of steady chipping at a protected lot, well under the limit.
 for(let i=0;i<100;i++){R.hit('b',385,.0002*(i+1));R.tick()}
 const alerts=R.log.filter(x=>x.m.t==='contract:event'&&x.m.event==='protected_hit').length
 const states=R.log.filter(x=>x.m.t==='contract:state').length
 assert.ok(alerts>=10/1.5&&alerts<=10/ALERT_GAP+1,'alerts throttled: '+alerts)
 assert.ok(states>=10*DEMO_HZ-2&&states<=10*DEMO_HZ+15,'about '+DEMO_HZ+' Hz: '+states)
 assert.ok(a.demo.state.flashing[1]||a.pings.length>0,'guests flash and tick')
 assert.ok(a.toasts.includes('Korunan yapı hasar aldı — mavi bölgeye ateş etme'))
 assert.ok(a.toasts.filter(t=>t.startsWith('Korunan')).length<=4,'team warning at most every 3 s')
 host.local.abort();host.demo.cancel()
}

// Spectators stay off the site and are not paid; leaving is safe.
{
 const {R,host,a,b}=crew()
 hostLaunch(host,'demo_single')
 const late=R.add('late');late.net.setRole('client','late');host.net.memberJoined('late')
 for(let i=0;i<5;i++)R.tick()
 assert.ok(late.demo.active&&late.demo.state.viewer)
 assert.equal(late.restores,0,'a spectator keeps the city it was given')
 assert.equal(late.demoNet.lockout(new V(...lotCenter(425))),true,'own shots on the site are blocked')
 assert.equal(late.demoNet.lockout(new V(5000,5,5000)),false,'elsewhere the city is fair game')
 assert.equal(host.demoNet.acceptHit('late',{p:lotCenter(426),r:4}),false,'host refuses them too')
 assert.equal(host.demoNet.acceptHit('late',{p:[5000,5,5000],r:4}),true)
 assert.equal(host.demoNet.acceptHit('a',{p:lotCenter(426),r:4}),true)
 assert.equal(R.hit('late',425,.9),false)
 R.tick();assert.equal(host.demo.state.targets[0].pct,0)
 // B leaves mid-run: progress stays, run goes on.
 R.hit('a',425,.4);R.tick();R.tick()
 const before=host.demo.state.targets[0].pct
 b.net.setRole('solo','','leave');R.peers.delete('b');host.net.memberLeft('b')
 assert.equal(b.demo.active,false);assert.equal(isDestructionEnabled(),true)
 R.tick();assert.equal(host.demo.state.targets[0].pct,before)
 assert.deepEqual(host.net.getActiveNetRun().participants,['host','a'])
 // Finish: crew paid, spectator not.
 R.hit('a',425,.95)
 for(let i=0;i<SETTLE/.1+10&&host.demo.active;i++)R.tick()
 assert.equal(a.completes.length,1);assert.equal(late.completes.length,0);assert.equal(b.completes.length,0)
 assert.equal(late.demo.active,false)
 // Host leaves mid-run: guests tear down and unlock.
 hostLaunch(host,'demo_single');R.tick()
 setDestructionEnabled(false)
 a.net.setRole('solo','','host_left')
 assert.equal(a.demo.active,false);assert.equal(isDestructionEnabled(),true)
 assert.equal(a.scene.children.length,0)
}

// Solo: no relay, measured and finished as before.
{
 const R=makeRoom(),solo=R.add('solo')
 assert.equal(solo.demoNet.relayFor('demo_single'),null)
 let done=null
 solo.demo.start('demo_single',{relay:solo.demoNet.relayFor('demo_single'),finish:m=>{done=m}})
 assert.equal(solo.demo.relayed,false)
 hitLot(solo.towers,425,.95)
 for(let i=0;i<SETTLE/.1+10&&!done;i++){solo.demo.update(.1);solo.demoNet.update(.1)}
 assert.ok(done&&done.targets[0]>=75&&!done.failed)
 assert.ok(destroyedPct(solo.towers.find(t=>t.id===425))>=75)
}
console.log('demo-net38 ok')
