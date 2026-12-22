// Air Defense in a room: every contract room-ready, the destruction lock on
// every peer and its restore on every exit, compact snapshots and their
// pacing, guest mirroring, hit claims (dedupe, clamp, prism guard, carrier
// core, chain blasts that never touch the city), the four bosses driven by
// guest hits, shared victory and defeat, spectators, pilots leaving, and
// solo runs untouched. Mock peers, no PeerJS.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE} from '../src/contracts-balance.js'
import {isContractMpReady,createContractNet} from '../src/contract-net.js'
import {createDefense,registerDefense,ENEMIES,BOSSES,KINDS,MAX_HIT,PARTY_HP,partyScale,ease,damageFrom,shieldRank,F_SHIELD} from '../src/defense38.js'
import {createDefenseNet,readSnapshot,fresh,DEFENSE_HZ,SEEN_HITS} from '../src/defense-net.js'
import {evaluateRank,progress} from '../src/progress.js'
import {setDestructionEnabled,isDestructionEnabled} from '../src/contracts.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},querySelector:s=>e.children[s]??=element(),querySelectorAll:()=>[],append(){},replaceChildren(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
const V=T.Vector3

// Every contract is room-ready now.
assert.equal(BALANCE.contracts.length,13)
for(const c of BALANCE.contracts)assert.equal(isContractMpReady(c.id,'host'),true,c.id)

// Pure parts.
{
 assert.equal(partyScale(1),1,'one pilot: exact solo HP');assert.equal(partyScale(3),1+2*PARTY_HP)
 assert.ok(Math.abs(MAX_HIT-damageFrom(17*1.7))<1e-9)
 const seen=new Map()
 assert.ok(fresh(seen,'a',1));assert.ok(!fresh(seen,'a',1),'same hit id twice');assert.ok(fresh(seen,'b',1),'per guest')
 assert.ok(!fresh(seen,'a','x'))
 for(let i=2;i<SEEN_HITS+10;i++)fresh(seen,'a',i)
 assert.equal(seen.get('a').size,SEEN_HITS,'bounded')
 const cur=new V(0,0,0)
 ease(cur,new V(10,0,0),.5);assert.equal(cur.x,5)
 ease(cur,new V(500,0,0),.5);assert.equal(cur.x,500,'snaps across a long jump')
 const ok={phase:'combat',globalWave:3,sectorWave:3,remainingInWave:4,breatherT:0,towerShield:900,maxTowerShield:1000,projectedRank:'S',kills:2,time:9,
  enemies:[[1,0,1.5,2,3,90,F_SHIELD]],orbs:[[2,1,2,3,0,0,-26]],boss:null}
 assert.equal(readSnapshot(ok),ok)
 for(const bad of [null,{...ok,phase:'x'},{...ok,enemies:[[1,9,0,0,0,1,0]]},{...ok,enemies:[[1,5,0,0,0,1,0]]},{...ok,orbs:[[1,2]]},
  {...ok,projectedRank:'Z'},{...ok,boss:{bossType:'nope'}},{...ok,towerShield:'1'}])assert.equal(readSnapshot(bad),null)
}

// ---- a room ----
function makeRoom(){
 const peers=new Map(),log=[]
 const wire=m=>JSON.parse(JSON.stringify(m))
 function add(id){
  const scene=new T.Scene(),toasts=[],completes=[]
  let active=null,cityHits=0
  const starts=new Set(),ends=new Set(),sub=(s,f)=>{s.add(f);return ()=>s.delete(f)}
  const local={launch(cid){active=cid;for(const f of [...starts])f({id:cid});return true},
   abort(){if(active){const cid=active;active=null;for(const f of [...ends])f({contractId:cid,aborted:true})}},
   end(r){active=null;for(const f of [...ends])f(r)},
   active:()=>active,complete:(cid,m)=>{completes.push([cid,m]);return {rank:evaluateRank(cid,m)}},
   setDestruction:setDestructionEnabled,onStart:f=>sub(starts,f),onEnd:f=>sub(ends,f)}
  const net=createContractNet({local,ui:{toast:t=>toasts.push(t)},transport:{send(m,to){
   log.push({from:id,to,m})
   if(id==='host'){for(const [pid,p] of peers)if(pid!=='host'&&(!to||to===pid))p.net.receive(wire(m),'host')}
   else peers.get('host')?.net.receive(wire(m),id)
  }}})
  const world={begin(){},restore(){},multipliers:()=>({shield:1,weapon:1}),ping(){},flash(){},wave(){},lite:()=>false,quit(){},
   damage:()=>{cityHits++},breakAt:()=>{cityHits++}}
  const defense=createDefense({scene,camera:new T.PerspectiveCamera(),world})
  const base=scene.children.length
  const p={id,scene,base,toasts,completes,local,net,defense,world,get cityHits(){return cityHits}}
  p.defenseNet=createDefenseNet({defense,net,launch:cid=>defense.start(cid,{finish:()=>{},relay:p.defenseNet.relayFor(cid)})})
  peers.set(id,p)
  return p
 }
 function tick(dt=.1){for(const p of peers.values()){p.defense.update(dt);p.defenseNet.update(dt)}}
 return {peers,add,tick,log}
}
function hostLaunch(host,id){
 host.local.launch(id)
 return host.defense.start(id,{relay:host.defenseNet.relayFor(id),finish:m=>{const r=progress.completeContract(id,m);host.local.end(r);return r}})
}
const crew=()=>{
 const R=makeRoom(),host=R.add('host'),a=R.add('a'),b=R.add('b')
 host.net.setRole('host','host');a.net.setRole('client','a');b.net.setRole('client','b')
 host.net.memberJoined('a');host.net.memberJoined('b')
 return {R,host,a,b}
}
const st=p=>p.defense.state
// The host clears its own units; guests only watch.
function toWave(R,host,n){
 for(let i=0;i<3000&&st(host)&&st(host).wave<n;i++){
  if(st(host).phase==='wave')for(const u of st(host).units)if(u.hp>0)host.defense.damage(u.pos,60,null,{defense:u})
  R.tick(.25)
 }
 for(let i=0;i<100&&st(host)?.phase==='breather';i++)R.tick(.1)
 assert.equal(st(host).wave,n)
 for(let i=0;i<5;i++)R.tick(.1)
}
// Aim from straight above on a guest's own mirror.
const above=(p,part)=>p.defense.ray(part.pos.clone().add(new V(0,80,0)),new V(0,-1,0),200)
const guestBoss=p=>p.defense.state.boss
const partOf=(p,i)=>above(p,guestBoss(p).parts[i])

// Launch: every peer locked, guests mirror, the crew scales HP.
{
 const {R,host,a,b}=crew()
 setDestructionEnabled(true)
 assert.ok(hostLaunch(host,'defense_s1'))
 assert.equal(isDestructionEnabled(),false)
 assert.ok([a,b].every(p=>p.defense.active&&st(p).follow&&!st(p).viewer))
 assert.equal(st(host).hpScale,partyScale(3))
 // Pacing: about DEFENSE_HZ snapshots a second.
 R.log.length=0
 for(let i=0;i<20;i++)R.tick(.1)
 const states=R.log.filter(x=>x.m.t==='contract:state').length
 assert.ok(states>=2*DEFENSE_HZ-2&&states<=2*DEFENSE_HZ+1,'about '+DEFENSE_HZ+' Hz: '+states)
 // A stale snapshot is dropped by the bridge.
 const last=R.log.filter(x=>x.m.t==='contract:state').at(-1).m
 assert.equal(a.net.receive({...last,seq:1},'host'),false)
 toWave(R,host,4)
 for(let i=0;i<30;i++)R.tick(.1)
 // Guests hold the host's units, by id and roughly in place.
 const hostUnits=st(host).units.filter(u=>u.hp>0)
 assert.ok(hostUnits.length>3)
 for(const u of hostUnits){
  const g=st(a).units.find(x=>x.id===u.id)
  assert.ok(g&&g.kind===u.kind,'mirrored '+u.kind)
  assert.ok(g.pos.distanceTo(u.pos)<20,'close '+g.pos.distanceTo(u.pos))
 }
 const snap=host.defense.snapshot(),bytes=JSON.stringify(snap).length
 assert.ok(bytes<120+snap.enemies.length*48+snap.orbs.length*48,'compact: '+bytes)
 assert.ok(snap.enemies.every(t=>t.length===7&&KINDS[t[1]]))

 // Two guests on one scout in the same frame: both hits land, a resend does not.
 const scout=st(host).units.find(u=>u.kind==='scout'&&u.hp>0)
 const hp0=scout.hp
 a.net.sendContractEvent('hit_enemy',{id:scout.id,dmg:3,crit:false,hitId:9001})
 b.net.sendContractEvent('hit_enemy',{id:scout.id,dmg:3,crit:false,hitId:9001})
 a.net.sendContractEvent('hit_enemy',{id:scout.id,dmg:3,crit:false,hitId:9001})
 assert.ok(Math.abs(hp0-scout.hp-6)<1e-9,'two guests, one resend ignored: '+(hp0-scout.hp))
 // Clamp: a junk huge hit does at most MAX_HIT.
 const big=st(host).units.find(u=>u.kind==='carrier'&&u.hp>0)
 const c0=big.hp
 a.net.sendContractEvent('hit_enemy',{id:big.id,dmg:1e9,crit:false,hitId:9002})
 assert.ok(Math.abs(c0-big.hp-Math.min(c0,MAX_HIT*(big.shielded?ENEMIES.prism.guard:1)))<1e-9,'clamped')
 // Carrier core: crit claims hit 1.85x.
 const c1=big.hp
 a.net.sendContractEvent('hit_enemy',{id:big.id,dmg:4,crit:true,hitId:9003})
 const crit=c1-big.hp,c2=big.hp
 a.net.sendContractEvent('hit_enemy',{id:big.id,dmg:4,crit:false,hitId:9004})
 assert.ok(Math.abs(crit-(c2-big.hp)*ENEMIES.carrier.crit)<1e-9,'carrier core crit')
 // Prism guard on a tethered unit, on the host's rules.
 const other=st(host).units.find(u=>u.kind==='scout'&&u.hp>0&&u!==scout)
 other.shielded=true;const s0=other.hp
 a.net.sendContractEvent('hit_enemy',{id:other.id,dmg:2,crit:false,hitId:9005})
 assert.ok(Math.abs(s0-other.hp-2*ENEMIES.prism.guard)<1e-9,'prism guard')
 // A real guest shot on its own mirror becomes a claim.
 const mine=st(a).units.find(u=>u.hp>0&&u.kind==='scout')
 const before=R.log.length
 assert.equal(a.defense.damage(mine.pos,3.88,null,{defense:mine}),1)
 assert.ok(R.log.slice(before).some(x=>x.from==='a'&&x.m.event==='hit_enemy'&&x.m.payload.id===mine.id))
 // Chain blast: a pod killed by a guest bursts on enemies only.
 for(let i=0;i<200&&!st(host).units.some(u=>u.kind==='pod'&&u.hp>0);i++)R.tick(.1)
 const pod=st(host).units.find(u=>u.kind==='pod'&&u.hp>0)
 R.log.length=0
 a.net.sendContractEvent('hit_enemy',{id:pod.id,dmg:MAX_HIT,crit:false,hitId:9006})
 a.net.sendContractEvent('hit_enemy',{id:pod.id,dmg:MAX_HIT,crit:false,hitId:9007})
 const blast=R.log.find(x=>x.m.event==='chain_blast')
 assert.ok(blast,'chain blast broadcast');assert.ok(Number.isFinite(blast.m.payload.radius))
 assert.ok(R.log.some(x=>x.m.event==='enemy_kill'&&x.m.payload.id===pod.id&&x.m.payload.killerId==='a'))
 assert.ok(R.log.every(x=>x.m.t!=='dmg'),'no city damage on the wire')
 assert.ok([host,a,b].every(p=>p.cityHits===0))
 assert.equal(isDestructionEnabled(),false)

 // Iron Dome over the network: guests break the four rings, then the core.
 toWave(R,host,5)
 assert.equal(guestBoss(a).id,'iron')
 const core=partOf(a,0)
 assert.equal(core.defense.name,'core')
 const h0=st(host).boss.hp
 a.defense.damage(core.point,40,null,core)
 assert.equal(st(host).boss.hp,h0,'core locked behind the rings')
 for(let k=0;k<200&&guestBoss(a)?.parts.some(p=>p.name==='ring'&&p.alive);k++){
  const i=guestBoss(a).parts.findIndex(p=>p.name==='ring'&&p.alive)
  const h=partOf(k%2?a:b,i)??partOf(a,i);(k%2?a:b).defense.damage(h.point,40,null,h);R.tick(.05)
 }
 assert.equal(st(host).boss.parts.filter(p=>p.name==='ring'&&p.alive).length,0)
 assert.equal(guestBoss(b).phase,2)
 for(let k=0;k<400&&st(host).boss;k++){const h=partOf(b,0);if(h)b.defense.damage(h.point,40,null,h);R.tick(.05)}
 assert.equal(st(host).boss,null)
 for(let i=0;i<50&&host.defense.active;i++){for(const u of st(host).units)if(u.hp>0)host.defense.damage(u.pos,60,null,{defense:u});R.tick(.2)}
 assert.equal(host.defense.active,false)
 // Victory: the same rank for the crew, destruction back on everywhere.
 const fin=R.log.filter(x=>x.m.t==='contract:finish').at(-1).m
 assert.equal(fin.failed,false);assert.equal(fin.rank,shieldRank('defense_s1',fin.metrics.shield))
 assert.ok([a,b].every(p=>p.completes.length===1&&p.completes[0][1].shield===fin.metrics.shield))
 assert.ok([host,a,b].every(p=>!p.defense.active&&p.scene.children.length===p.base),'nothing left in any scene')
 assert.equal(isDestructionEnabled(),true,'restored on victory')
 for(const [s,r] of [[80,'S'],[60,'A'],[35,'B'],[5,'C']])assert.equal(shieldRank('defense_s1',s),r)
}

// Storm Weaver and Rift Maw, mirrored and driven by guests.
{
 const {R,host,a,b}=crew()
 hostLaunch(host,'defense_s2')
 toWave(R,host,10)
 assert.equal(guestBoss(a).id,'weaver')
 const hb=()=>st(host).boss
 assert.equal(guestBoss(a).parts.filter(p=>p.shield).length,1)
 const shielded=guestBoss(a).parts.findIndex(p=>p.shield)
 assert.equal(hb().parts[shielded].shield,true,'guest sees the host shield')
 let h0=hb().hp,h=partOf(a,shielded);a.defense.damage(h.point,40,null,h)
 assert.equal(hb().hp,h0,'shielded core refuses')
 h=partOf(a,1-shielded);a.defense.damage(h.point,40,null,h)
 assert.ok(hb().hp<h0,'open core takes it')
 for(let i=0;i<(BOSSES.weaver.swap+.5)*10;i++)R.tick(.1)
 assert.notEqual(guestBoss(a).parts.findIndex(p=>p.shield),shielded,'swap mirrored')
 host.local.abort();host.defense.cancel()
 assert.ok([a,b].every(p=>!p.defense.active));assert.equal(isDestructionEnabled(),true,'restored on abort')

 hostLaunch(host,'defense_s3')
 toWave(R,host,15)
 assert.equal(guestBoss(b).id,'maw')
 for(let i=0;i<400&&hb().charge<0;i++)R.tick(.1)
 R.tick(.1)
 assert.ok(guestBoss(b).charge>=0,'telegraph mirrored')
 for(let k=0;k<10&&hb().stun<=0;k++){const m=partOf(b,0);b.defense.damage(m.point,40,null,m)}
 assert.ok(hb().stun>0&&hb().charge===-1,'guest hits stun the beam')
 R.tick(.1)
 assert.ok(guestBoss(b).stun>0&&guestBoss(b).charge===-1)
 const s0=hb().hp,m=partOf(a,0);a.defense.damage(m.point,10,null,m)
 assert.ok(Math.abs(s0-hb().hp-damageFrom(10)*2)<1e-6,'stun window x2 for guests too')
 host.local.abort();host.defense.cancel()
}

// Doomsday Monolith: six relays, prisms, the overheated core.
{
 const {R,host,a,b}=crew()
 hostLaunch(host,'defense_s4')
 toWave(R,host,20)
 const hb=()=>st(host).boss
 assert.equal(guestBoss(a).id,'monolith');assert.equal(guestBoss(a).parts.filter(p=>p.name==='relay').length,6)
 for(let k=0;k<300&&hb().phase===1;k++){
  const i=guestBoss(a).parts.findIndex(p=>p.name==='relay'&&p.alive)
  if(i<0){R.tick(.1);continue}
  const h=partOf(a,i);if(h&&h.defense.name==='relay')a.defense.damage(h.point,40,null,h);else R.tick(.1)
 }
 assert.equal(hb().phase,2);R.tick(.2)
 assert.equal(guestBoss(a).phase,2)
 const prisms=st(host).units.filter(u=>u.kind==='prism'&&u.guardBoss)
 assert.equal(prisms.length,2)
 assert.ok(st(a).units.filter(u=>u.guardBoss).length===2,'guard prisms mirrored')
 for(const p of prisms)for(let k=0;k<20&&p.hp>0;k++)b.net.sendContractEvent('hit_enemy',{id:p.id,dmg:MAX_HIT,crit:false,hitId:50000+p.id*100+k})
 for(let k=0;k<600&&hb()&&hb().phase<3;k++){const h=partOf(a,0);if(h)a.defense.damage(h.point,40,null,h);R.tick(.05)}
 assert.equal(hb().phase,3);R.tick(.2)
 assert.equal(guestBoss(b).phase,3)

 // Late joiner: locked on sync, watches, cannot claim, is not paid.
 setDestructionEnabled(true)
 const late=R.add('late');late.net.setRole('client','late');host.net.memberJoined('late')
 assert.equal(isDestructionEnabled(),false,'sync_status locks a late joiner')
 for(let i=0;i<3;i++)R.tick(.1)
 assert.ok(late.defense.active&&st(late).viewer&&st(late).follow)
 const lh=above(late,guestBoss(late).parts[0])
 const n=R.log.length
 assert.equal(late.defense.damage(lh.point,40,null,lh),0)
 assert.ok(R.log.slice(n).every(x=>x.from!=='late'),'spectators never claim')
 const h0=hb().hp
 late.net.sendContractEvent('hit_boss',{partId:0,dmg:40,crit:false,hitId:1})
 assert.equal(hb().hp,h0,'host refuses non-crew')

 // B leaves mid-wave: the wave goes on, B is clean.
 const kills=st(host).kills
 b.net.setRole('solo','','leave');R.peers.delete('b');host.net.memberLeft('b')
 assert.equal(b.defense.active,false);assert.equal(b.scene.children.length,b.base)
 assert.equal(isDestructionEnabled(),true,'restored for the leaver');setDestructionEnabled(false)
 R.tick(.1)
 assert.ok(host.defense.active&&st(host).kills>=kills)
 assert.deepEqual(host.net.getActiveNetRun().participants,['host','a'])

 // The tower falls: everyone fails at once, 0 Cr, late hits ignored.
 const rec=progress.record('defense_s4'),credits=progress.credits
 host.defense._hurtTower(1e9,'test');R.tick(.1)
 const fin=R.log.filter(x=>x.m.t==='contract:finish').at(-1).m
 assert.equal(fin.failed,true);assert.equal(fin.rank,'FAILED');assert.equal(fin.metrics.shield,0)
 assert.equal(progress.credits,credits);assert.deepEqual(progress.record('defense_s4'),rec)
 assert.equal(a.completes.length,1);assert.equal(a.completes[0][1].failed,true)
 assert.equal(late.completes.length,0,'spectator not paid')
 assert.ok([host,a,late].every(p=>!p.defense.active&&p.scene.children.length===p.base))
 assert.equal(isDestructionEnabled(),true,'restored on defeat')
 assert.equal(a.net.receive({t:'contract:event',runId:fin.runId,contractId:'defense_s4',event:'hit_boss',senderId:'a',payload:{}},'host'),false)
 a.net.sendContractEvent('hit_enemy',{id:1,dmg:5,crit:false,hitId:77})

 // Host leaves mid-run: guests tear down and unlock.
 hostLaunch(host,'defense_s1');R.tick(.1)
 assert.ok(a.defense.active);assert.equal(isDestructionEnabled(),false)
 a.net.setRole('solo','','host_left')
 assert.equal(a.defense.active,false);assert.equal(isDestructionEnabled(),true)
 assert.equal(a.scene.children.length,a.base)
 host.local.abort();host.defense.cancel()
}

// Solo: no relay, solo HP, nothing sent.
{
 const R=makeRoom(),solo=R.add('solo')
 assert.equal(solo.defenseNet.relayFor('defense_s1'),null)
 let done=null
 solo.defense.start('defense_s1',{relay:solo.defenseNet.relayFor('defense_s1'),finish:m=>{done=m}})
 assert.equal(st(solo).hpScale,1);assert.equal(st(solo).follow,false);assert.equal(solo.defense.relayed,false)
 assert.equal(isDestructionEnabled(),false)
 for(let i=0;i<30;i++)R.tick(.1)
 assert.equal(R.log.length,0,'solo sends nothing')
 assert.ok(st(solo).units.every(u=>u.hp<=ENEMIES[u.kind].hp))
 solo.defense.cancel();setDestructionEnabled(true)
}
console.log('defense-net38 ok')
