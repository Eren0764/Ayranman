// Air Defense: sectors against BALANCE, wave tables and the live cap,
// forgiving hitboxes, dive pod chains that never touch the city, prism
// shields, the four bosses and their weak spots, the destruction lock and
// its restore, shield upgrades and shield ranking.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE,CONTRACTS} from '../src/contracts-balance.js'
import {TOWER,CAP,ORB_CAP,HITBOX,ENEMIES,WAVES,BOSSES,BOSS_BASE,bossHp,buildQueue,waveSize,release,mitigate,chainTargets,
 hitRadius,damageFrom,shieldMax,shieldRank,createDefense,registerDefense} from '../src/defense38.js'
import {multipliersFor,defaults,progress} from '../src/progress.js'
import {launchContract,abortActiveContract,activeContract,onContractEnd,isDestructionEnabled} from '../src/contracts.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},querySelector:s=>e.children[s]??=element(),querySelectorAll:()=>[],append(){},replaceChildren(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
const V=T.Vector3

// Sectors: the four BALANCE ids, waves 1–20, one unique boss per sector end.
const sectors=BALANCE.contracts.filter(c=>c.type==='defense')
assert.deepEqual(sectors.map(c=>c.id),['defense_s1','defense_s2','defense_s3','defense_s4'])
assert.deepEqual(sectors.map(c=>c.waves),[[1,5],[6,10],[11,15],[16,20]])
assert.equal(BALANCE.contracts.length,13,'no extra contracts')
assert.equal(WAVES.length,20)
const bossWaves=WAVES.map((w,i)=>w.boss?[i+1,w.boss]:null).filter(Boolean)
assert.deepEqual(bossWaves,[[5,'iron'],[10,'weaver'],[15,'maw'],[20,'monolith']])
for(const [w,id] of bossWaves)assert.equal(BOSSES[id].wave,w)
// New types arrive in order: scouts, carriers and pods in S1, prisms and
// frigates in S2, then mixed heavies.
const firstWave=k=>WAVES.findIndex(w=>(Array.isArray(w)?w:w.escort).some(([x])=>x===k))+1
assert.ok(firstWave('scout')===1&&firstWave('carrier')<=4&&firstWave('pod')<=4)
assert.ok(firstWave('prism')>=6&&firstWave('prism')<=10&&firstWave('frigate')>=6&&firstWave('frigate')<=10)
for(let n=2;n<=19;n++)if(!WAVES[n-1].boss&&!WAVES[n-2].boss)assert.ok(waveSize(n)>=waveSize(n-1),'wave '+n+' does not shrink')

// Five archetypes plus their orbs, hitboxes 25–35% larger than the art.
for(const k of ['scout','carrier','pod','prism','frigate','orb'])assert.ok(ENEMIES[k],k)
assert.ok(HITBOX>=1.25&&HITBOX<=1.35)
for(const k of Object.keys(ENEMIES))assert.ok(hitRadius(k)>=ENEMIES[k].radius*1.25)
assert.ok(ENEMIES.carrier.crit>=1.75&&ENEMIES.carrier.crit<=2)
assert.ok(ENEMIES.scout.hp<=damageFrom(3.88)*2,'a scout drops in one or two pulses')

// The queue keeps the wave order and respects the cap.
for(let n=1;n<=20;n++){
 const q=buildQueue(n)
 assert.equal(q.reduce((s,x)=>s+x.count,0),waveSize(n))
 assert.ok(q.every(x=>x.count>=1&&x.count<=5))
}
const q=buildQueue(19)
assert.deepEqual(release(q.slice(),CAP-4),[])
assert.equal(release(q.slice(),CAP-5).length,1)
assert.equal(release(q.slice(),0).reduce((s,x)=>s+x.count,0)<=CAP,true)

// Shields and chains as pure rules.
assert.equal(mitigate({shielded:true},100),100*ENEMIES.prism.guard)
assert.equal(mitigate({shielded:false},100),100)
const u=(kind,x,hp=10)=>({kind,hp,pos:new V(x,0,0)})
const near=chainTargets([u('scout',10),u('scout',60),u('orb',5),u('carrier',40,0)],new V(),ENEMIES.pod.chain)
assert.deepEqual(near.map(n=>n.pos.x),[10],'chain: live non-orb units in reach only')

// Boss HP escalation.
assert.deepEqual(['iron','weaver','maw','monolith'].map(bossHp),[BOSS_BASE,BOSS_BASE*1.8,BOSS_BASE*2.8,BOSS_BASE*4.5].map(Math.round))

// Shield upgrades: Stock Spec is exactly 1.0x.
const stock={...defaults(),stockSpec:true};stock.upgrades.shield=5
assert.equal(multipliersFor(stock).shield,1)
assert.equal(shieldMax(multipliersFor(stock).shield),1000)
const up=defaults();up.upgrades.shield=3
assert.equal(shieldMax(multipliersFor(up).shield),1320)
assert.equal(shieldMax(undefined),1000)

// Shield ranking.
assert.equal(shieldRank('defense_s1',80),'S');assert.equal(shieldRank('defense_s1',79.9),'A')
assert.equal(shieldRank('defense_s1',55),'A');assert.equal(shieldRank('defense_s1',30),'B')
assert.equal(shieldRank('defense_s1',.1),'C');assert.equal(shieldRank('defense_s1',0),'FAILED')

// ---- runs ----
const scene=new T.Scene(),camera=new T.PerspectiveCamera()
let mult={shield:1,weapon:1},restored=0,began=0,pings=0,cityHits=0
const world={begin:()=>{began++},restore:()=>{restored++},multipliers:()=>mult,ping:()=>{pings++},flash(){},wave(){},lite:()=>false,quit(){},
 // The defense never asks the world to damage anything; these would count.
 damage:()=>{cityHits++},breakAt:()=>{cityHits++}}
const events=[]
const defense=createDefense({scene,camera,world,hooks:{
 onStart:e=>events.push('start'),onWaveStart:e=>events.push('wave '+e.wave),onWaveClear:e=>events.push('clear '+e.wave),
 onBossSpawn:e=>events.push('boss '+e.boss),onBossPhase:e=>events.push('phase '+e.boss+' '+e.phase),
 onEnemyKill:()=>{},onTowerDamage:()=>events.push('tower'),onFail:()=>events.push('fail'),onFinish:()=>events.push('finish'),onCancel:()=>events.push('cancel')}})
registerDefense(defense)
const ends=[];onContractEnd(r=>ends.push(r))
const base=scene.children.length
const st=()=>defense.state
const step=(t,dt=.1)=>{for(let x=0;x<t;x+=dt)defense.update(dt)}
const shoot=(ref,r=40)=>defense.damage(ref.pos,r,null,{defense:ref})
// Every live enemy dies each tick until the wave clears.
function clearWave(){
 const w=st().wave
 for(let i=0;i<4000&&st()&&st().wave===w&&st().phase==='wave';i++){
  for(const x of st().units)if(x.hp>0)shoot(x,60)
  defense.update(.1)
  assert.ok(st()==null||st().live<=CAP,'cap holds')
  assert.ok(st()==null||st().units.filter(x=>x.kind==='orb').length<=ORB_CAP)
 }
}
function toWave(n){
 for(let i=0;i<200&&st()&&st().wave<n;i++){if(st().phase==='wave')clearWave();else step(.5)}
 while(st()?.phase==='breather')step(.2)
 assert.equal(st().wave,n)
}
// Aim from straight above so the ray meets the topmost part first.
const above=p=>defense.ray(p.pos.clone().add(new V(0,80,0)),new V(0,-1,0),200)

// Launch locks destruction, restores the city and spawns the dome.
assert.equal(isDestructionEnabled(),true)
assert.equal(launchContract('defense_s1'),true)
assert.equal(isDestructionEnabled(),false)
assert.equal(restored,1);assert.equal(began,1)
assert.ok(scene.children.length>base)
assert.equal(st().shield,100);assert.equal(st().max,1000)
step(1.5)
assert.equal(st().wave,1);assert.ok(events.includes('wave 1'))
// The cap holds when the biggest waves arrive all at once.
step(30)
assert.ok(st().live<=CAP)
// Scouts that reach the dome cost shield.
assert.ok(st().shield<100||st().units.length>0)
clearWave()
assert.ok(events.includes('clear 1'))

// Dive pod chain: drones around a destroyed pod die, the city is untouched.
toWave(3)
step(1)
const pods=()=>st().units.filter(x=>x.kind==='pod'&&x.hp>0)
for(let i=0;i<200&&!pods().length;i++)step(.5)
const pod=pods()[0]
const ring=[0,1,2].map(i=>{const s=st().units.find(x=>x.kind==='scout'&&x.hp>0&&!x.marked);if(s){s.marked=true;s.pos.copy(pod.pos).add(new V(8+i*6,0,0))}return s}).filter(Boolean)
assert.ok(ring.length>0)
const far=st().units.find(x=>x.kind==='scout'&&x.hp>0&&!x.marked)
if(far)far.pos.copy(pod.pos).add(new V(400,0,0))
shoot(pod,6)
assert.ok(pod.hp<=0)
assert.ok(ring.every(s=>s.hp<=0),'chain clears nearby drones')
if(far)assert.ok(far.hp>0,'chain stays local')
assert.equal(cityHits,0);assert.equal(isDestructionEnabled(),false)

// Carrier: the front core crits.
toWave(4);step(2)
for(let i=0;i<300&&!st().units.some(x=>x.kind==='carrier');i++)step(.3)
const carrier=st().units.find(x=>x.kind==='carrier')
defense.update(.01)
const front=new V(0,0,ENEMIES.carrier.front).applyQuaternion(carrier.quat).add(carrier.pos)
const hp0=carrier.hp
defense.damage(front,4,null,{defense:carrier})
const crit=hp0-carrier.hp
const hp1=carrier.hp
defense.damage(carrier.pos.clone().add(new V(0,12,0)),4,null,{defense:carrier})
assert.ok(Math.abs(crit-(hp1-carrier.hp)*ENEMIES.carrier.crit)<1e-6,'core hit = '+ENEMIES.carrier.crit+'x')

// Boss 1: four rings, then the core.
toWave(5)
assert.equal(st().boss.id,'iron')
step(.2)
const core=()=>st().boss.parts.find(p=>p.name==='core')
const coreHit=above(core())
assert.equal(coreHit.defense.name,'core')
assert.equal(defense.damage(coreHit.point,40,null,coreHit),0,'core locked behind the rings')
for(let i=0;i<4;i++){
 for(let k=0;k<40;k++){
  const ringPart=st().boss.parts.find(p=>p.name==='ring'&&p.alive);if(!ringPart)break
  const h=above(ringPart);assert.equal(h.defense.name,'ring');defense.damage(h.point,40,null,h)
 }
}
assert.equal(st().boss.parts.filter(p=>p.name==='ring'&&p.alive).length,0)
assert.ok(events.includes('phase iron 2'))
assert.equal(core().locked,false)
for(let k=0;k<200&&st().boss;k++){const h=above(core());defense.damage(h.point,40,null,h);defense.update(.05)}
assert.equal(st().boss,null)
clearWave()
while(defense.active)step(.2)
const s1=ends.at(-1)
assert.equal(s1.failed,false);assert.equal(s1.contractId,'defense_s1')
assert.equal(s1.rank,shieldRank('defense_s1',s1.metrics.shield))
assert.ok(s1.metrics.kills>0&&s1.metrics.waves===5)
assert.equal(isDestructionEnabled(),true,'restored on victory')
assert.equal(scene.children.length,base,'everything removed')
assert.ok(s1.payout.total>0)

// Boss 2: alternating cores.
assert.equal(launchContract('defense_s2'),true);assert.equal(isDestructionEnabled(),false)
toWave(10)
assert.equal(st().boss.id,'weaver')
step(.2)
const cores=()=>st().boss.parts
assert.equal(cores().filter(p=>p.shield).length,1,'one core shielded')
const shielded=cores().findIndex(p=>p.shield)
const hs=above(cores()[shielded]);assert.equal(defense.damage(hs.point,40,null,hs),0)
const ho=above(cores()[1-shielded]);assert.equal(defense.damage(ho.point,40,null,ho),1)
step(BOSSES.weaver.swap+.2)
assert.notEqual(cores().findIndex(p=>p.shield),shielded,'shield swaps cores')
abortActiveContract()
assert.equal(isDestructionEnabled(),true,'restored on abort');assert.equal(scene.children.length,base)
assert.ok(events.at(-1)==='cancel')

// Boss 3: the charge telegraphs, maw hits stun it, stun doubles damage.
launchContract('defense_s3')
toWave(15)
assert.equal(st().boss.id,'maw')
for(let i=0;i<400&&st().boss.charge<0;i++)step(.1)
assert.ok(st().boss.charge>=0,'beam charging')
const maw=()=>st().boss.parts[0]
let hm=above(maw());defense.damage(hm.point,40,null,hm)
hm=above(maw());defense.damage(hm.point,40,null,hm)
assert.equal(st().boss.charge,-1);assert.ok(st().boss.stun>0,'stunned')
const before=st().boss.hp
hm=above(maw());defense.damage(hm.point,40,null,hm)
assert.ok(Math.abs(before-st().boss.hp-damageFrom(40)*2)<1e-6,'bonus window x2')
// An uninterrupted beam hits the tower.
const shield0=st().shield
for(let i=0;i<600&&st().shield===shield0;i++)step(.1)
assert.ok(st().shield<shield0)
abortActiveContract()

// Boss 4: six relays, prisms, then the overheated core.
launchContract('defense_s4')
toWave(20)
assert.equal(st().boss.id,'monolith')
step(.2)
assert.equal(st().boss.parts.filter(p=>p.name==='relay').length,6)
assert.equal(st().boss.phase,1)
for(let k=0;k<200;k++){
 const relays=st().boss.parts.filter(p=>p.name==='relay'&&p.alive).sort((a,b)=>b.pos.y-a.pos.y)
 if(!relays.length)break
 const h=above(relays[0]);assert.equal(h.defense.name,'relay');defense.damage(h.point,40,null,h)
}
assert.equal(st().boss.phase,2)
const prisms=st().units.filter(x=>x.kind==='prism'&&x.guardBoss)
assert.equal(prisms.length,2)
let hc=above(st().boss.parts[0]),b0=st().boss.hp
defense.damage(hc.point,40,null,hc)
assert.ok(Math.abs(b0-st().boss.hp-damageFrom(40)*.3)<1e-6,'prisms guard the core')
for(const p of prisms)shoot(p,80)
for(let k=0;k<400&&st().boss&&st().boss.phase<3;k++){hc=above(st().boss.parts[0]);defense.damage(hc.point,40,null,hc)}
assert.equal(st().boss.phase,3)
assert.deepEqual(events.filter(e=>e.startsWith('phase monolith')),['phase monolith 2','phase monolith 3'])

// Tower falls: immediate fail, 0 Cr, no record, destruction back on.
const rec=progress.record('defense_s4'),credits=progress.credits
defense._hurtTower(1e9,'test')
defense.update(.1)
const f=ends.at(-1)
assert.equal(f.failed,true);assert.equal(f.rank,'FAILED');assert.equal(f.payout.total,0)
assert.equal(progress.credits,credits);assert.deepEqual(progress.record('defense_s4'),rec)
assert.equal(isDestructionEnabled(),true,'restored on fail')
assert.equal(activeContract(),null);assert.equal(scene.children.length,base)

// Shield upgrade raises the dome's capacity.
mult={shield:1.45,weapon:1}
launchContract('defense_s1')
assert.equal(st().max,1450)
abortActiveContract()
for(let i=0;i<4;i++){launchContract(sectors[i].id);step(2);abortActiveContract()}
assert.equal(scene.children.length,base);assert.equal(isDestructionEnabled(),true)
assert.equal(cityHits,0)
console.log('defense38 ok')
