// Air Defense: hold the launch tower's shield dome through five waves per
// sector, the last one a boss. Building destruction stays off for the
// whole run (contracts.js gate), so every hit on the city only sparks.
// The mode only talks to the world through the adapters main.js passes in,
// and reports each step through hooks (onStart, onWaveStart, onWaveClear,
// onEnemyKill, onBossSpawn, onBossPhase, onTowerDamage, onFail, onFinish,
// onCancel) so a room can mirror it later without changes here.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {BALANCE,CONTRACTS} from './contracts-balance.js'
import {registerContractLauncher,setDestructionEnabled} from './contracts.js'
import {evaluateRank} from './progress.js'
import {reconcile} from './room-share.js'

const V=T.Vector3,{sin,cos,PI,min,max,hypot,atan2}=Math

// The launch deck (runway.js): the dome sits over the top of the tower.
export const TOWER={x:-156,y:160,z:144,radius:78}
// Enemies come in from the north, the way the deck faces at launch.
export const SPAWN={distance:860,arc:1.2,heading:PI}
// Hard cap on live enemies (orbs have their own pool). The rest wait in the
// wave queue and enter as slots free up.
export const CAP=48,ORB_CAP=40
export const BREATHER=3.6,BREATHER_SHIELD=.03
// Hit spheres are this much larger than the visual radius.
export const HITBOX=1.3
export const SHIELD_BASE=1000
// Player hits arrive as a destruction radius already scaled by the weapon
// multiplier (main.js breakAt). Damage grows with it.
export const DAMAGE_PER_RADIUS=2.6
export const damageFrom=radius=>Number.isFinite(radius)&&radius>0?radius*DAMAGE_PER_RADIUS:0
export const shieldMax=mult=>SHIELD_BASE*(Number.isFinite(mult)&&mult>0?mult:1)

// radius: visual radius. hp, speed m/s, hit: shield damage when it reaches
// the dome. Shielded allies take `guard` of incoming damage.
// Art is modelled at 1x and drawn at SIZE, so silhouettes read from 800 m.
export const SIZE=1.6
export const ENEMIES={
 scout:{radius:4.6*SIZE,hp:10,speed:34,hit:22,label:'Keşif dronu'},
 carrier:{radius:11*SIZE,hp:80,speed:13,hit:80,crit:1.85,core:3.2*SIZE,front:-11*SIZE,label:'Zırhlı taşıyıcı'},
 pod:{radius:4.2*SIZE,hp:14,speed:40,dive:74,hit:55,chain:34,chainDamage:32,label:'Dalış kapsülü'},
 prism:{radius:8*SIZE,hp:60,speed:22,link:70,guard:.35,label:'Kalkan prizması'},
 frigate:{radius:14*SIZE,hp:120,speed:16,fire:6.5,label:'Topçu fırkateyni'},
 orb:{radius:3.4*SIZE,hp:6,speed:26,hit:40,label:'Enerji küresi'}
}
export const hitRadius=kind=>ENEMIES[kind].radius*HITBOX

const W=(...groups)=>groups
// Waves 1–20. A boss wave names its boss and the escort.
export const WAVES=[
 W(['scout',8]),
 W(['scout',12],['carrier',1]),
 W(['scout',12],['pod',3],['carrier',1]),
 W(['scout',16],['carrier',2],['pod',4]),
 {boss:'iron',escort:W(['scout',8])},
 W(['scout',14],['prism',1],['pod',3]),
 W(['scout',16],['carrier',2],['prism',1],['frigate',1]),
 W(['scout',18],['pod',5],['prism',2],['frigate',1]),
 W(['scout',20],['carrier',3],['prism',2],['frigate',2]),
 {boss:'weaver',escort:W(['scout',10],['pod',3])},
 W(['scout',22],['carrier',2],['pod',4],['prism',2],['frigate',1]),
 W(['scout',24],['carrier',3],['pod',5],['prism',2],['frigate',2]),
 W(['scout',26],['carrier',3],['pod',6],['prism',3],['frigate',2]),
 W(['scout',28],['carrier',4],['pod',6],['prism',3],['frigate',3]),
 {boss:'maw',escort:W(['scout',12],['carrier',2])},
 W(['scout',30],['carrier',4],['pod',7],['prism',3],['frigate',3]),
 W(['scout',32],['carrier',4],['pod',8],['prism',4],['frigate',3]),
 W(['scout',34],['carrier',5],['pod',8],['prism',4],['frigate',4]),
 W(['scout',36],['carrier',6],['pod',9],['prism',4],['frigate',4]),
 {boss:'monolith',escort:W(['scout',14],['pod',4],['frigate',2])}
]
export const BOSS_BASE=1200
export const BOSSES={
 iron:{wave:5,name:'Demir Kubbe',scale:1,rings:4},
 weaver:{wave:10,name:'Fırtına Dokuyucu',scale:1.8,swap:6,fire:3.5},
 maw:{wave:15,name:'Yarık Ağzı',scale:2.8,charge:4,cycle:16,stun:180,stunTime:5,beam:110,squad:6,squadEvery:18},
 monolith:{wave:20,name:'Kıyamet Monoliti',scale:4.5,relays:6}
}
export const bossHp=id=>Math.round(BOSS_BASE*BOSSES[id].scale)
const waveOf=n=>WAVES[n-1]
export const sectorWaves=id=>CONTRACTS.get(id)?.waves??null

// Spawn order for one wave: squads of up to five scouts interleaved with
// single heavies, the same every run.
export function buildQueue(n){
 const w=waveOf(n),groups=Array.isArray(w)?w:w.escort
 const left=new Map(groups.map(([k,c])=>[k,c])),out=[]
 const heavy=['carrier','pod','prism','frigate']
 while([...left.values()].some(c=>c>0)){
  const s=min(5,left.get('scout')??0)
  if(s>0){left.set('scout',left.get('scout')-s);out.push({kind:'scout',count:s})}
  for(const k of heavy)if(left.get(k)>0){left.set(k,left.get(k)-1);out.push({kind:k,count:1})}
 }
 return out
}
export const waveSize=n=>{const w=waveOf(n);return (Array.isArray(w)?w:w.escort).reduce((s,[,c])=>s+c,0)}
// Take squads from the queue while they fit under the cap.
export function release(queue,live,cap=CAP){
 const out=[]
 while(queue.length&&live+queue[0].count<=cap){const s=queue.shift();live+=s.count;out.push(s)}
 return out
}
// Damage after shields: a shielded unit takes the prism's guard share.
export const mitigate=(unit,amount)=>unit.shielded?amount*ENEMIES.prism.guard:amount
// Units within `radius` of `at`, for a dive pod chain blast.
export function chainTargets(units,at,radius){
 return units.filter(u=>u.hp>0&&u.kind!=='orb'&&u.pos.distanceTo(at)<=radius+hitRadius(u.kind))
}
export const shieldRank=(id,pct)=>evaluateRank(id,{shield:pct})

// ---- room play (defense-net.js) ----
// Kinds travel as their index here.
export const KINDS=['scout','carrier','pod','prism','frigate','orb']
// Enemy and boss HP grow by this share per extra crew member at launch, so
// a full room still has to work through each boss phase. One pilot: 1x.
export const PARTY_HP=.35
export const partyScale=n=>1+PARTY_HP*max(0,(Number.isInteger(n)?n:1)-1)
// Ceiling for one guest hit: the 17 m shockwave at the top weapon level.
export const MAX_HIT=damageFrom(17*max(...BALANCE.upgrades.tracks.weapon))
// Unit flags on the wire.
export const F_SHIELD=1,F_WAIT=2,F_DIVE=4,F_GUARD=8
const r1=v=>Math.round(v*10)/10
// Glide toward a target; jump when it is far off (a fresh spawn, a long gap).
export const ease=(cur,target,k,snap=60)=>cur.distanceTo(target)>snap?cur.copy(target):cur.lerp(target,min(1,k))

// ---- art: one InstancedMesh per kind with baked vertex colours ----
function paint(geo,hex){
 const g=geo.index?geo.toNonIndexed():geo,c=new T.Color(hex),n=g.attributes.position.count,a=new Float32Array(n*3)
 for(let i=0;i<n;i++)c.toArray(a,i*3)
 g.setAttribute('color',new T.BufferAttribute(a,3))
 for(const k of Object.keys(g.attributes))if(!['position','color'].includes(k))g.deleteAttribute(k)
 return g
}
const at=(g,x,y,z,sx=1,sy=sx,sz=sx,rx=0)=>g.applyMatrix4(new T.Matrix4().compose(new V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,0,0)),new V(sx,sy,sz)))
function art(){
 const m=(...parts)=>mergeGeometries(parts)
 return {
  scout:m(paint(at(new T.OctahedronGeometry(3.4,0),0,0,0,1.35,.45,1),0x1d2b3c),
   paint(at(new T.OctahedronGeometry(1.3,0),0,.5,-.6),0xff4d6d),paint(at(new T.BoxGeometry(9,.3,1.2),0,0,.8),0x2d425a)),
  carrier:m(paint(at(new T.SphereGeometry(10,10,7),0,0,0,1,.75,1.15),0x34404d),
   paint(at(new T.SphereGeometry(3.2,8,6),0,0,-11),0xffd34d),paint(at(new T.TorusGeometry(10.4,.9,4,16),0,0,0,1,1,1,PI/2),0xff8a3d)),
  pod:m(paint(at(new T.ConeGeometry(2.6,9,8),0,0,0,1,1,1,-PI/2),0xff7a1a),paint(at(new T.SphereGeometry(2.4,8,6),0,0,2.6),0xffe066)),
  trail:paint(at(new T.ConeGeometry(1.8,16,6),0,0,10,1,1,1,PI/2),0xffb347),
  prism:m(paint(at(new T.OctahedronGeometry(7,0),0,0,0,.7,1.4,.7),0x7fe9ff),paint(at(new T.TorusGeometry(9,.5,4,20),0,0,0,1,1,1,PI/2),0x39c8ff)),
  frigate:m(paint(at(new T.BoxGeometry(30,4,14),0,0,0),0x3a3550),paint(at(new T.BoxGeometry(10,6,8),0,4,0),0x4b4566),
   paint(at(new T.SphereGeometry(2.8,8,6),0,0,-8),0xd75cff),paint(at(new T.SphereGeometry(2.2,8,6),-11,0,-6),0xd75cff),paint(at(new T.SphereGeometry(2.2,8,6),11,0,-6),0xd75cff)),
  orb:m(paint(new T.IcosahedronGeometry(3.4,1),0xff5cf0),paint(new T.IcosahedronGeometry(2,0),0xfff0ff))
 }
}
const CAPACITY={scout:CAP,carrier:16,pod:20,prism:10,frigate:8,orb:ORB_CAP,trail:20}

function bossArt(id){
 const g=new T.Group(),parts=[],mats=[]
 const mat=(color,o={})=>{const m=new T.MeshBasicMaterial({color,...o});mats.push(m);return m}
 const mesh=(geo,m,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o}
 const part=(name,obj,r,hp,extra={})=>{const p={name,obj,r:r*HITBOX,hp,max:hp,alive:true,pos:new V(),...extra};parts.push(p);return p}
 const B=bossHp(id)
 if(id==='iron'){
  const hull=mat(0x3a4656)
  const ring=mesh(new T.TorusGeometry(30,3.6,6,32),hull);ring.rotation.x=PI/2
  const core=mesh(new T.SphereGeometry(10,14,10),mat(0x55606e))
  part('core',core,10,B*.4,{locked:true})
  for(let i=0;i<4;i++){
   const a=i*PI/2,e=mesh(new T.TorusGeometry(6,1.8,6,16),mat(0x5ff3ff),cos(a)*30,0,sin(a)*30)
   e.rotation.y=-a
   part('ring',e,7.5,B*.15)
  }
 }else if(id==='weaver'){
  mesh(new T.BoxGeometry(96,2.4,16),mat(0x2f3a55));mesh(new T.BoxGeometry(30,6,26),mat(0x3d4a6b))
  for(const x of [-24,24]){
   const c=mesh(new T.SphereGeometry(7,14,10),mat(0x9b7bff),x,0,-4)
   const bubble=mesh(new T.SphereGeometry(10.5,16,10),mat(0x89e8ff,{transparent:true,opacity:.28,depthWrite:false}),x,0,-4)
   part('core',c,7.5,B/2,{bubble})
  }
 }else if(id==='maw'){
  const frame=mesh(new T.TorusGeometry(28,4,4,8),mat(0x40324a));frame.rotation.z=PI/8
  const maw=mesh(new T.CircleGeometry(20,8),mat(0xff3b6b,{side:T.DoubleSide}),0,0,.5);maw.rotation.z=PI/8
  for(let i=0;i<8;i++){const a=i*PI/4;mesh(new T.BoxGeometry(4,10,4),mat(0x5a4566),cos(a)*31,sin(a)*31,0)}
  part('maw',maw,20,B)
 }else{
  mesh(new T.BoxGeometry(34,78,20),mat(0x22252e));mesh(new T.BoxGeometry(54,10,24),mat(0x2e3240),0,26,0);mesh(new T.BoxGeometry(54,10,24),mat(0x2e3240),0,-26,0)
  const core=mesh(new T.SphereGeometry(10,14,10),mat(0x5a606e),0,0,-11)
  part('core',core,10.5,B*5/6,{locked:true})
  const spots=[[-27,26],[27,26],[-27,0],[27,0],[-27,-26],[27,-26]]
  for(const [x,y] of spots)part('relay',mesh(new T.OctahedronGeometry(5,0),mat(0x5ff3ff),x,y,-12),5.5,B/36)
 }
 return {group:g,parts,mats}
}

export function createDefense({scene,camera,world,hooks={}}){
 const geos=art()
 const meshes={},mats=[]
 for(const k of Object.keys(CAPACITY)){
  const m=new T.MeshBasicMaterial({vertexColors:true,transparent:k==='trail',opacity:k==='trail'?.55:1,depthWrite:k!=='trail',blending:k==='trail'?T.AdditiveBlending:T.NormalBlending})
  mats.push(m)
  const im=new T.InstancedMesh(geos[k],m,CAPACITY[k])
  im.count=0;im.frustumCulled=false;im.instanceMatrix.setUsage(T.DynamicDrawUsage)
  im.setColorAt(0,new T.Color(1,1,1));im.instanceColor.setUsage(T.DynamicDrawUsage)
  meshes[k]=im
 }
 const lineGeo=new T.BufferGeometry(),linePos=new Float32Array(160*6),lineCol=new Float32Array(160*6)
 lineGeo.setAttribute('position',new T.BufferAttribute(linePos,3).setUsage(T.DynamicDrawUsage))
 lineGeo.setAttribute('color',new T.BufferAttribute(lineCol,3).setUsage(T.DynamicDrawUsage))
 const lineMat=new T.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.8,depthWrite:false})
 const lines=new T.LineSegments(lineGeo,lineMat);lines.frustumCulled=false
 const domeMat=new T.MeshBasicMaterial({color:0x5ff3ff,transparent:true,opacity:.13,depthWrite:false,side:T.DoubleSide})
 const dome=new T.Mesh(new T.SphereGeometry(TOWER.radius,32,16,0,PI*2,0,PI*.62),domeMat)
 dome.position.set(TOWER.x,TOWER.y,TOWER.z)
 const beamMat=new T.MeshBasicMaterial({color:0xff3b6b,transparent:true,opacity:.5,depthWrite:false,blending:T.AdditiveBlending})
 const beam=new T.Mesh(new T.CylinderGeometry(1,1,1,8,1,true),beamMat);beam.visible=false
 const center=new V(TOWER.x,TOWER.y+18,TOWER.z)
 const tmp=new V(),tmp2=new V(),mtx=new T.Matrix4(),quat=new T.Quaternion(),scl=new V(SIZE,SIZE,SIZE),col=new T.Color(),Z=new V(0,0,1)

 const hud=document.createElement('section'),bossBar=document.createElement('section')
 hud.id='defenseHud';bossBar.id='defenseBoss';hud.hidden=bossBar.hidden=true
 hud.innerHTML='<strong></strong><span class="wave"></span><span class="left"></span><span class="rank"></span>'+
  '<div class="shield"><span class="name">Kule kalkanı</span><span class="value"></span><i class="track"><i class="fill"></i>'+
  '<b style="left:30%"></b><b style="left:55%"></b><b style="left:80%"></b></i></div>'+
  '<span class="crew"></span><em class="safe">GÜVENLİ HAVA SAHASI — Şehir korunuyor</em><em class="toast"></em>'+
  '<div class="defenseTools"><button type="button" class="mute"></button><button type="button" class="quit">Görevi bırak</button></div>'
 bossBar.innerHTML='<strong></strong><span class="phase"></span><i class="track"><i class="fill"></i></i>'
 document.body.append(hud,bossBar)
 const $=s=>hud.querySelector(s),$b=s=>bossBar.querySelector(s)
 let sounds=true
 $('.mute').onclick=()=>toggleMute();$('.quit').onclick=()=>world.quit?.()
 const cue=(f,l,v,d=0)=>{if(sounds)world.ping?.(f,l,v,d)}
 const lite=()=>!!world.lite?.()

 let run=null

 // relay: the room's adapter (defense-net.js). The host simulates as in solo;
 // guests only mirror the host's snapshots and send hit claims. viewer: a
 // late joiner, left where it is.
 function start(id,{finish,relay=null,viewer=false}){
  const c=CONTRACTS.get(id)
  if(!c?.waves)return false
  if(run)stop()
  setDestructionEnabled(false)
  // Clears collapses still falling from free roam, so nothing breaks mid-run.
  world.restore?.()
  if(!viewer)world.begin?.()
  const mult=world.multipliers?.()??{}
  const max=shieldMax(mult.shield)
  run={id,c,finish,first:c.waves[0],last:c.waves[1],wave:c.waves[0]-1,phase:'breather',timer:1.2,
   shield:max,max,units:[],queue:[],gate:0,kills:0,boss:null,time:0,toast:0,toastText:'',hitFlash:0,lowPing:0,linkTimer:0,
   relay,follow:!!relay&&!relay.host,viewer:viewer||!!relay?.spectator,hpScale:relay?.host?partyScale(relay.crew):1,uid:0,left:0,rank:null}
  $('.quit').hidden=run.follow
  scene.add(dome,lines,beam,...Object.values(meshes))
  $('strong').textContent=c.title
  $('.mute').textContent=sounds?'Ses açık':'Ses kapalı'
  hud.hidden=false;bossBar.hidden=true
  hooks.onStart?.({id,waves:c.waves,shield:max})
  draw()
  return true
 }
 function spawnPoint(i,n,alt){
  const a=SPAWN.heading+(((i*0.618034)%1)-.5)*SPAWN.arc
  return new V(TOWER.x+sin(a)*SPAWN.distance,alt,TOWER.z+cos(a)*SPAWN.distance)
 }
 function add(kind,pos,extra={}){
  const e=ENEMIES[kind],hp=kind==='orb'?e.hp:e.hp*run.hpScale,u={id:++run.uid,kind,pos:pos.clone(),vel:new V(),hp,max:hp,flash:0,shielded:false,age:0,seed:Math.random()*10,...extra}
  run.units.push(u);return u
 }
 function spawnSquad(s){
  const i=run.gate++
  const base=spawnPoint(i,0,s.kind==='frigate'?260:s.kind==='pod'?300:150+((i*37)%120))
  for(let k=0;k<s.count;k++){
   const off=new V((k%3-1)*14,(k>>1)*6-4,Math.floor(k/3)*14)
   const u=add(s.kind,base.clone().add(off))
   if(s.kind==='pod')u.state='approach'
   if(s.kind==='frigate'||s.kind==='prism'){
    const a=atan2(u.pos.x-TOWER.x,u.pos.z-TOWER.z),r=s.kind==='frigate'?380:300
    u.hold=new V(TOWER.x+sin(a)*r,s.kind==='frigate'?260:210,TOWER.z+cos(a)*r);u.fire=ENEMIES.frigate.fire*(.4+.15*(i%4))
   }
  }
 }
 function orb(from,speed=ENEMIES.orb.speed){
  if(run.units.filter(u=>u.kind==='orb').length>=ORB_CAP)return
  const u=add('orb',from);u.vel.subVectors(center,from).setLength(speed)
 }
 const liveEnemies=()=>run.units.reduce((n,u)=>n+(u.hp>0&&u.kind!=='orb'?1:0),0)
 const remaining=()=>run.follow?run.left:liveEnemies()+run.queue.reduce((s,q)=>s+q.count,0)+(run.boss?1:0)
 // Host in a room: tell every guest about a discrete moment.
 const tell=(e,p)=>{if(run?.relay?.host)run.relay.event(e,p)}
 const at3=v=>({x:r1(v.x),y:r1(v.y),z:r1(v.z)})

 function beginWave(){
  run.wave++
  const n=run.wave,w=waveOf(n)
  run.queue=buildQueue(n);run.phase='wave';run.spawnTimer=0
  cue(220,.35,.16);cue(330,.35,.13,.12);cue(440,.4,.12,.24)
  toast('DALGA '+n)
  hooks.onWaveStart?.({id:run.id,wave:n,size:waveSize(n),boss:w.boss??null})
  tell('wave_start',{wave:n,sectorWave:n-run.first+1,boss:w.boss??null})
  if(w.boss)spawnBoss(w.boss)
 }
 function toast(text){run.toastText=text;run.toast=2.4}

 // ---- bosses ----
 function spawnBoss(id){
  const b=BOSSES[id],{group,parts,mats:bm}=bossArt(id)
  const a=SPAWN.heading,r=id==='iron'?260:id==='monolith'?420:id==='maw'?360:330
  group.position.set(TOWER.x+sin(a)*r,id==='monolith'?300:id==='maw'?260:230,TOWER.z+cos(a)*r)
  scene.add(group)
  const s=run.hpScale
  for(const p of parts){p.hp*=s;p.max*=s}
  run.boss={id,b,group,parts,mats:bm,hp:bossHp(id)*s,max:bossHp(id)*s,phase:1,t:0,fire:3,swap:b.swap??0,active:0,
   charge:-1,cycle:6,stun:0,stunHit:0,squad:b.squadEvery??0,bonus:0,prisms:[]}
  if(id==='weaver')run.boss.parts[1].shield=true
  for(let i=0;i<3;i++)cue(180,.18,.2,i*.28)
  toast(b.name.toUpperCase())
  hooks.onBossSpawn?.({id:run.id,boss:id,hp:run.boss.max})
  tell('boss_spawn',{bossType:id,hp:run.boss.max})
  bossBar.hidden=false
 }
 function bossPhase(n){
  const B=run.boss
  if(B.phase===n)return
  B.phase=n;cue(1320,.16,.14);cue(1760,.2,.12,.1)
  hooks.onBossPhase?.({id:run.id,boss:B.id,phase:n})
  tell('boss_phase',{phase:n})
  if(B.id==='monolith'&&n===2){
   for(const s of [-1,1]){const p=add('prism',B.group.position.clone().add(new V(s*60,-20,30)));p.hold=p.pos.clone();p.guardBoss=true;B.prisms.push(p)}
  }
  if(B.id==='monolith'&&n===3)B.parts[0].obj.material.color.setHex(0xff2a2a)
 }
 function bossHit(part,amount){
  const B=run.boss
  if(!part.alive||amount<=0)return 0
  let k=1
  if(part.locked||part.shield){cue(1900,.03,.05);return 0}
  if(B.id==='maw'){
   if(B.charge>=0){B.stunHit+=amount;if(B.stunHit>=B.b.stun){B.charge=-1;B.stun=B.b.stunTime;B.stunHit=0;beam.visible=false;cue(1320,.14,.15);cue(1980,.2,.12,.1);toast('IŞIN KESİLDİ');hooks.onBossPhase?.({id:run.id,boss:'maw',phase:'stun'});tell('boss_stunned',{t:B.stun})}}
   k=B.stun>0?2:B.charge>=0?1:.5
  }
  if(B.id==='monolith'&&part.name==='core'&&B.prisms.some(p=>p.hp>0))k=.3
  const dealt=min(part.hp,amount*k)
  part.hp-=dealt;B.hp=max(0,B.hp-dealt)
  if(part.hp<=0){
   part.alive=false
   world.flash?.(part.pos,0x89e8ff,4,.2)
   if(part.name!=='core'&&part.name!=='maw')part.obj.visible=false
   cue(880,.1,.14)
   tell('boss_weakspot_broken',{partId:B.parts.indexOf(part)})
   const left=B.parts.filter(p=>p.alive&&p.name!=='core')
   if(B.id==='iron'&&part.name==='ring'&&!left.length){B.parts[0].locked=false;B.parts[0].obj.material.color.setHex(0xffd34d);bossPhase(2)}
   if(B.id==='monolith'&&part.name==='relay'&&!left.length){B.parts[0].locked=false;B.parts[0].obj.material.color.setHex(0xffd34d);bossPhase(2)}
  }
  if(B.id==='monolith'&&B.phase===2&&part.name==='core'&&part.hp<=part.max*.5)bossPhase(3)
  // Part HP adds up to the boss total, so the boss falls with its last part.
  if(B.hp<=.5||!B.parts.some(p=>p.alive))killBoss()
  return dealt
 }
 function killBoss(){
  const B=run.boss
  if(!B)return
  world.flash?.(B.group.position,0xffd34d,14,.4);if(!lite())world.wave?.(B.group.position,40)
  tell('boss_down',at3(B.group.position))
  hooks.onEnemyKill?.({id:run.id,kind:'boss',boss:B.id})
  for(const p of B.prisms)p.guardBoss=false
  dropBoss();run.kills++
 }
 function dropBoss(){
  const B=run.boss
  if(!B)return
  scene.remove(B.group)
  B.group.traverse(o=>o.geometry?.dispose());for(const m of B.mats)m.dispose()
  run.boss=null;beam.visible=false;bossBar.hidden=true
 }
 function updateBoss(dt){
  const B=run.boss
  if(!B)return
  B.t+=dt
  const g=B.group
  if(B.id==='iron'){
   const a=SPAWN.heading+.6*sin(B.t*.08)
   g.position.set(TOWER.x+sin(a)*260,230+8*sin(B.t*.5),TOWER.z+cos(a)*260);g.rotation.y+=dt*.35
   B.fire-=dt;if(B.fire<=0){B.fire=7;for(let i=0;i<3;i++)orb(g.position.clone().add(new V((i-1)*18,-6,0)))}
  }else if(B.id==='weaver'){
   g.position.x=TOWER.x+sin(SPAWN.heading)*330+60*sin(B.t*.15);g.lookAt(center)
   B.swap-=dt;if(B.swap<=0){B.swap=B.b.swap;B.active=1-B.active;cue(660,.08,.08)}
   B.parts.forEach((p,i)=>{p.shield=i!==B.active&&B.parts[1-i].alive;p.bubble.visible=p.shield&&p.alive
    p.obj.material.color.setHex(p.shield?0x6a5aa0:0xff6bff)})
   B.fire-=dt;if(B.fire<=0){B.fire=B.b.fire;orb(g.position.clone())}
  }else if(B.id==='maw'){
   g.lookAt(center)
   B.stun=max(0,B.stun-dt)
   B.squad-=dt;if(B.squad<=0){B.squad=B.b.squadEvery;if(liveEnemies()+B.b.squad<=CAP){const s={kind:'scout',count:B.b.squad};spawnSquad(s)}}
   const maw=B.parts[0].obj.material
   if(B.charge>=0){
    B.charge+=dt
    const p=B.charge/B.b.charge
    maw.color.setHex(Math.floor(B.t*(4+10*p))%2?0xff3b6b:0xffd0dc)
    if(B.charge>=B.b.charge){B.charge=-1;B.cycle=B.b.cycle;hurtTower(B.b.beam,'beam');beamFlash=.5}
   }else{
    maw.color.setHex(B.stun>0?0x7fe9ff:0xff3b6b)
    if(B.stun<=0){B.cycle-=dt;if(B.cycle<=0){B.charge=0;B.stunHit=0;cue(140,.5,.16);toast('IŞIN ŞARJ EDİLİYOR');tell('boss_beam_telegraph',{t:B.b.charge})}}
   }
   beamDraw(B)
  }else{
   g.position.y=300+6*sin(B.t*.3);g.lookAt(center)
   B.fire-=dt
   if(B.fire<=0){
    const n=B.phase===3?5:B.phase===2?4:2
    B.fire=B.phase===3?4:6
    for(let i=0;i<n;i++)orb(g.position.clone().add(new V((i-(n-1)/2)*16,-30,0)),B.phase===3?20:26)
   }
  }
  g.updateMatrixWorld(true)
  for(const p of B.parts)p.obj.getWorldPosition(p.pos)
 }
 let beamFlash=0
 function beamDraw(B){
  beam.visible=B.charge>=0||beamFlash>0
  if(!beam.visible)return
  const from=B.parts[0].pos,len=from.distanceTo(center)
  beam.position.copy(from).add(center).multiplyScalar(.5)
  beam.quaternion.setFromUnitVectors(new V(0,1,0),tmp.subVectors(center,from).normalize())
  const w=beamFlash>0?6:.5
  beam.scale.set(w,len,w);beamMat.opacity=beamFlash>0?.8:.35
 }

 // ---- tower ----
 function hurtTower(amount,from){
  if(!run||amount<=0)return
  run.shield=max(0,run.shield-amount);run.hitFlash=.5
  hooks.onTowerDamage?.({id:run.id,amount,from,shield:pct()})
  tell('tower_hit',{dmg:amount,shieldPct:r1(pct())})
  world.flash?.(center,0xff6b3d,3,.12)
 }
 const pct=()=>run.max>0?run.shield/run.max*100:0

 function kill(u,silent=false){
  if(u.hp<=0&&u.dead)return
  u.hp=0;u.dead=true
  if(silent)return
  run.kills++
  hooks.onEnemyKill?.({id:run.id,kind:u.kind})
  tell(u.kind==='orb'?'orb_intercept':'enemy_kill',{id:u.id,...at3(u.pos),typeCode:KINDS.indexOf(u.kind),killerId:u.by??run.relay?.self??null})
  if(u.kind==='prism')tell('prism_broken',{id:u.id,...at3(u.pos)})
  world.flash?.(u.pos,u.kind==='pod'?0xff9638:0x89e8ff,u.kind==='scout'||u.kind==='orb'?1.4:3,.12)
  if(u.kind==='pod')chain(u)
 }
 // A destroyed dive pod bursts: nearby enemies only, never the city.
 function chain(pod){
  const e=ENEMIES.pod
  cue(980,.06,.16);cue(620,.12,.12,.04)
  if(!lite())world.wave?.(pod.pos,e.chain)
  const near=chainTargets(run.units,pod.pos,e.chain).filter(u=>u!==pod)
  for(const u of near)hurt(u,e.chainDamage)
  tell('chain_blast',{...at3(pod.pos),radius:e.chain,killedIds:near.filter(u=>u.hp<=0).map(u=>u.id)})
 }
 // The carrier's glowing front core.
 function coreHit(u,point){
  tmp2.set(0,0,ENEMIES.carrier.front).applyQuaternion(u.quat??quat.identity()).add(u.pos)
  return point.distanceTo(tmp2)<=ENEMIES.carrier.core*1.35*HITBOX
 }
 // crit: a guest's claim that it hit the core; by: that guest.
 function hurt(u,amount,point=null,crit=false,by=null){
  if(u.hp<=0)return 0
  let dmg=mitigate(u,amount)
  if(u.kind==='carrier'&&(point?coreHit(u,point):crit))dmg*=ENEMIES.carrier.crit
  u.by=by
  u.hp-=dmg;u.flash=.15
  if(u.hp<=0)kill(u)
  return dmg
 }

 function update(dt){
  if(!run)return
  const r=run
  r.time+=dt;r.toast=max(0,r.toast-dt);r.hitFlash=max(0,r.hitFlash-dt);beamFlash=max(0,beamFlash-dt)
  // A guest only moves what the host last sent.
  if(r.follow){glide(dt);draw();return}
  if(r.phase==='breather'){
   r.timer-=dt
   if(r.timer<=0){
    if(r.wave>=r.last)return win()
    beginWave()
   }
  }else if(r.phase==='wave'){
   r.spawnTimer-=dt
   if(r.spawnTimer<=0&&r.queue.length){
    for(const s of release(r.queue.slice(0,1),liveEnemies()))r.queue.shift(),spawnSquad(s)
    r.spawnTimer=.7
   }
   if(!r.queue.length&&!liveEnemies()&&!r.boss&&!r.units.some(u=>u.hp>0)){
    hooks.onWaveClear?.({id:r.id,wave:r.wave})
    toast('DALGA '+r.wave+' TEMİZ')
    cue(660,.12,.12);cue(990,.18,.1,.1)
    if(r.wave<r.last)r.shield=min(r.max,r.shield+r.max*BREATHER_SHIELD)
    r.phase='breather';r.timer=r.wave>=r.last?.8:BREATHER
   }
  }
  updateBoss(dt)
  if(!run)return
  // prism links
  r.linkTimer-=dt
  if(r.linkTimer<=0){
   r.linkTimer=.25
   const prisms=r.units.filter(u=>u.kind==='prism'&&u.hp>0)
   for(const u of r.units){
    u.shielded=false;u.link=null
    if(u.hp<=0||u.kind==='prism'||u.kind==='orb')continue
    for(const p of prisms)if(p.pos.distanceTo(u.pos)<=ENEMIES.prism.link){u.shielded=true;u.link=p;break}
   }
  }
  for(const u of r.units){
   if(u.hp<=0)continue
   u.age+=dt;u.flash=max(0,u.flash-dt)
   const e=ENEMIES[u.kind]
   if(u.kind==='orb'){u.pos.addScaledVector(u.vel,dt)}
   else if(u.kind==='pod'&&u.state==='dive'){u.pos.addScaledVector(u.vel,dt)}
   else{
    let goal=center,speed=e.speed
    if(u.hold){goal=u.hold;if(u.guardBoss&&r.boss)goal=tmp2.copy(r.boss.group.position).add(new V(u.seed>5?60:-60,-20,30))}
    if(u.kind==='pod'){
     goal=u.perch??=new V(TOWER.x+(u.pos.x-TOWER.x)*.48,320,TOWER.z+(u.pos.z-TOWER.z)*.48)
    }
    tmp.subVectors(goal,u.pos);const d=tmp.length()
    if(d>2){
     tmp.multiplyScalar(1/d)
     if(u.kind==='scout'){tmp.x+=.25*sin(u.age*1.3+u.seed);tmp.y+=.15*cos(u.age*1.7+u.seed);tmp.normalize()}
     u.pos.addScaledVector(tmp,min(d,speed*dt))
     u.vel.copy(tmp).multiplyScalar(speed)
    }else if(u.kind==='pod'&&u.state==='approach'){u.state='wait';u.wait=1.4}
    if(u.kind==='pod'&&u.state==='wait'){u.wait-=dt;if(u.wait<=0){u.state='dive';u.vel.subVectors(center,u.pos).setLength(e.dive)}}
    if(u.kind==='frigate'&&d<=2){u.fire-=dt;if(u.fire<=0){u.fire=e.fire;orb(u.pos.clone().add(tmp.set(0,-4,0)));cue(300,.08,.06)}}
   }
   // reach the dome
   if(e.hit&&u.pos.distanceTo(center)<=TOWER.radius+hitRadius(u.kind)*.5){
    hurtTower(e.hit,u.kind);kill(u,true)
   }
  }
  r.units=r.units.filter(u=>u.hp>0)
  if(r.shield<=0)return lose()
  const p=pct()
  if(p<30&&!r.viewer){r.lowPing-=dt;if(r.lowPing<=0){r.lowPing=2;cue(440,.08,.1)}}
  draw()
 }
 function result(failed){
  const r=run
  return {failed,shield:failed?0:+pct().toFixed(1),kills:r.kills,waves:failed?r.wave-r.first:r.last-r.first+1,
   totalWaves:r.last-r.first+1,time:+r.time.toFixed(1)}
 }
 function win(){
  const r=run,m=result(false)
  cue(660,.18,.14);cue(880,.18,.13,.16);cue(1320,.4,.13,.32)
  hooks.onFinish?.(m);stop();r.finish?.(m)
 }
 function lose(){
  const r=run,m=result(true)
  cue(330,.25,.15);cue(247,.25,.14,.2);cue(196,.5,.14,.4)
  hooks.onFail?.(m);stop();r.finish?.(m)
 }

 // ---- hits from the player ----
 function sphere(o,d,c,r,limit){
  tmp.subVectors(o,c);const b=tmp.dot(d),q=tmp.lengthSq()-r*r
  if(q>0&&b>0)return null
  const disc=b*b-q;if(disc<0)return null
  const t=max(0,-b-Math.sqrt(disc));return t<=limit?t:null
 }
 function ray(o,d,limit=Infinity,r=0){
  if(!run)return null
  let best=null,dist=limit
  const test=(c,rad,ref)=>{const t=sphere(o,d,c,rad+r,dist);if(t!=null&&t<dist){dist=t;best={ref,c}}}
  for(const u of run.units)if(u.hp>0)test(u.pos,hitRadius(u.kind),u)
  if(run.boss)for(const p of run.boss.parts)if(p.alive&&(p.obj.visible||p.name==='core'))test(p.pos,p.r,p)
  if(!best)return null
  const point=o.clone().addScaledVector(d,dist)
  return {distance:dist,point,normal:point.clone().sub(best.c).normalize(),defense:best.ref}
 }
 function damage(point,radius,dir,contact=null){
  if(!run||!(radius>0))return 0
  const amount=damageFrom(radius)
  if(run.follow)return claimHits(point,radius,amount,contact)
  const ref=contact?.defense
  if(ref){
   if(ref.kind)return hurt(ref,amount,point)>0?1:0
   if(run.boss?.parts.includes(ref))return bossHit(ref,amount)>0?1:0
  }
  let n=0
  for(const u of run.units)if(u.hp>0&&u.pos.distanceTo(point)<=radius+hitRadius(u.kind)){hurt(u,amount*.7,point);n++}
  if(run.boss)for(const p of run.boss.parts)if(p.alive&&p.pos.distanceTo(point)<=radius+p.r){bossHit(p,amount*.7);n++}
  return n
 }

 // ---- drawing ----
 function draw(){
  const r=run
  const counts={}
  for(const k of Object.keys(meshes))counts[k]=0
  for(const u of r.units){
   if(u.hp<=0)continue
   const im=meshes[u.kind],i=counts[u.kind]++
   if(i>=CAPACITY[u.kind])continue
   const dir=u.kind==='orb'?Z:tmp.copy(u.vel).lengthSq()>.01?tmp.normalize():tmp.subVectors(center,u.pos).normalize()
   if(u.kind==='prism'){quat.setFromAxisAngle(new V(0,1,0),r.time*.8+u.seed)}
   else quat.setFromUnitVectors(Z,tmp2.copy(dir).negate())
   u.quat=(u.quat??new T.Quaternion()).copy(quat)
   mtx.compose(u.pos,quat,scl);im.setMatrixAt(i,mtx)
   col.setRGB(1,1,1)
   if(u.shielded)col.setRGB(.65,1.35,1.7)
   if(u.flash>0)col.setRGB(2.4,2.4,2.4)
   if(u.kind==='pod'&&u.state==='wait'&&Math.floor(u.wait*8)%2)col.setRGB(2,1.6,1)
   im.setColorAt(i,col)
   if(u.kind==='pod'&&u.state==='dive'&&!lite()&&counts.trail<CAPACITY.trail){meshes.trail.setMatrixAt(counts.trail++,mtx)}
  }
  for(const [k,im] of Object.entries(meshes)){im.count=min(counts[k],CAPACITY[k]);im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true}
  // tethers and dive lines
  let n=0
  const seg=(a,b,c1)=>{if(n>=160)return;a.toArray(linePos,n*6);b.toArray(linePos,n*6+3);col.setHex(c1);col.toArray(lineCol,n*6);col.toArray(lineCol,n*6+3);n++}
  for(const u of r.units){
   if(u.link)seg(u.link.pos,u.pos,0x39c8ff)
   if(u.kind==='pod'&&u.state==='wait')seg(u.pos,center,0xff9638)
  }
  if(r.boss)for(const p of r.boss.prisms)if(p.hp>0)seg(p.pos,r.boss.parts[0].pos,0x39c8ff)
  lineGeo.setDrawRange(0,n*2);lineGeo.attributes.position.needsUpdate=lineGeo.attributes.color.needsUpdate=true
  // dome colour by shield
  const p=pct()
  domeMat.color.setHex(p>55?0x5ff3ff:p>30?0xffb020:0xff3b30)
  domeMat.opacity=.1+(r.hitFlash>0?.18*(Math.floor(r.hitFlash*20)%2):0)+(p<30?.05*sin(r.time*8):0)
  // HUD
  const span=r.last-r.first+1,k=r.wave-r.first+1
  $('.wave').textContent=r.wave<r.first?'Hazırlan':'Dalga '+r.wave+' · '+k+'/'+span
  $('.left').textContent='Düşman '+remaining()
  $('.value').textContent='%'+Math.ceil(p)
  $('.fill').style.width=p.toFixed(1)+'%'
  $('.shield').dataset.level=p>55?'safe':p>30?'warn':'danger'
  const rank=r.follow&&r.rank?r.rank:shieldRank(r.id,p)
  $('.crew').textContent=r.relay?'Savunucular: '+r.relay.crew:''
  $('.rank').textContent=rank==='FAILED'?'—':rank;$('.rank').dataset.rank=rank
  $('.toast').textContent=r.toastText;$('.toast').style.opacity=min(1,r.toast)
  if(r.boss){
   const B=r.boss
   $b('strong').textContent=B.b.name
   const weak=B.parts.filter(q=>q.alive&&q.name!=='core'&&q.name!=='maw').length
   $b('.phase').textContent=B.id==='iron'?(weak?'Motor halkası '+weak+'/4':'Çekirdek açık'):
    B.id==='weaver'?'Parlayan çekirdeği vur':
    B.id==='maw'?(B.stun>0?'SERSEMLEDİ — hasar ×2':B.charge>=0?'IŞIN ŞARJI — ağzı vur!':'Ağız korumalı (×0,5)'):
    B.phase===1?'Faz 1 · Röle '+weak+'/6':B.phase===2?'Faz 2 · Prizmaları kır':'Faz 3 · Çekirdek kızgın'
   $b('.fill').style.width=(B.hp/B.max*100).toFixed(1)+'%'
  }
 }
 function stop(){
  if(!run)return
  dropBoss()
  scene.remove(dome,lines,beam,...Object.values(meshes))
  for(const im of Object.values(meshes))im.count=0
  run=null
  hud.hidden=bossBar.hidden=true
 }
 function cancel(){if(!run)return;const id=run.id;stop();hooks.onCancel?.({id})}

 // ---- room: host side ----
 // Compact snapshot: units and orbs as number tuples, boss parts as a mask.
 function snapshot(){
  const r=run
  if(!r||r.follow)return null
  const enemies=[],orbs=[]
  for(const u of r.units){
   if(u.hp<=0)continue
   const x=r1(u.pos.x),y=r1(u.pos.y),z=r1(u.pos.z)
   if(u.kind==='orb')orbs.push([u.id,x,y,z,r1(u.vel.x),r1(u.vel.y),r1(u.vel.z)])
   else enemies.push([u.id,KINDS.indexOf(u.kind),x,y,z,Math.ceil(u.hp/u.max*100),
    (u.shielded?F_SHIELD:0)|(u.state==='wait'?F_WAIT:0)|(u.state==='dive'?F_DIVE:0)|(u.guardBoss?F_GUARD:0)])
  }
  const B=r.boss
  return {phase:r.phase==='wave'?'combat':'breather',globalWave:r.wave,sectorWave:r.wave-r.first+1,remainingInWave:remaining(),
   breatherT:r.phase==='breather'?r1(max(0,r.timer)):0,towerShield:r1(r.shield),maxTowerShield:r.max,
   projectedRank:shieldRank(r.id,pct()),kills:r.kills,time:r1(r.time),enemies,orbs,
   boss:B&&{bossType:B.id,...at3(B.group.position),rotY:Math.round(B.group.rotation.y*100)/100,hp:Math.round(B.hp),maxHp:Math.round(B.max),
    phase:B.phase,state:B.active,weakMask:B.parts.reduce((m,p,i)=>p.alive?m|1<<i:m,0),stunT:r1(B.stun),targetTelegraph:B.charge<0?-1:r1(B.charge)}}
 }
 // A guest's hit, already checked for sender and duplicates by defense-net.
 // The damage is clamped here; prism guard, carrier core and boss rules apply
 // exactly as for the host's own shots.
 function claim(kind,p,by){
  const r=run
  if(!r||r.follow||r.phase!=='wave'||!p)return false
  const dmg=min(MAX_HIT,max(0,Number(p.dmg)||0))
  if(!dmg)return false
  if(kind==='hit_boss'){const part=r.boss?.parts[p.partId];return !!part&&bossHit(part,dmg)>0}
  const u=r.units.find(u=>u.id===p.id&&u.hp>0&&(kind==='hit_orb')===(u.kind==='orb'))
  return !!u&&hurt(u,dmg,null,!!p.crit,by)>0
 }

 // ---- room: guest side ----
 function apply(s){
  const r=run
  if(!r?.follow)return
  r.wave=s.globalWave;r.phase=s.phase==='combat'?'wave':'breather';r.shield=s.towerShield;r.max=s.maxTowerShield
  r.kills=s.kills;r.left=s.remainingInWave;r.rank=s.projectedRank;r.time=reconcile(r.time,s.time)
  const had=new Map(r.units.map(u=>[u.id,u])),next=[]
  const put=(id,kind,x,y,z)=>{
   let u=had.get(id)
   if(!u||u.kind!==kind)u={id,kind,pos:new V(x,y,z),goal:new V(x,y,z),vel:new V(),hp:1,max:100,flash:0,shielded:false,age:0,seed:id*1.7%10}
   else if(tmp.set(x,y,z).sub(u.goal).lengthSq()>1e-4)u.vel.copy(tmp)
   u.goal.set(x,y,z);next.push(u);return u
  }
  for(const [id,c,x,y,z,hp,f] of s.enemies){
   const u=put(id,KINDS[c],x,y,z)
   u.hp=max(1,hp);u.shielded=!!(f&F_SHIELD);u.guardBoss=!!(f&F_GUARD)
   const st=f&F_DIVE?'dive':f&F_WAIT?'wait':null
   if(st==='wait'&&u.state!=='wait')u.wait=1.4
   u.state=st
  }
  for(const [id,x,y,z,vx,vy,vz] of s.orbs)put(id,'orb',x,y,z).vel.set(vx,vy,vz)
  r.units=next
  const b=s.boss
  if(!b){dropBoss();return}
  if(r.boss?.id!==b.bossType){dropBoss();spawnBoss(b.bossType);r.boss.group.position.set(b.x,b.y,b.z)}
  const B=r.boss
  ;(B.goal??=new V()).set(b.x,b.y,b.z)
  if(B.charge>=0&&b.targetTelegraph<0&&b.stunT<=0)beamFlash=.5
  Object.assign(B,{rotY:b.rotY,hp:b.hp,max:b.maxHp,phase:b.phase,active:b.state,charge:b.targetTelegraph,stun:b.stunT})
  B.parts.forEach((p,i)=>{p.alive=!!(b.weakMask>>i&1)})
  B.prisms=r.units.filter(u=>u.guardBoss)
 }
 function glide(dt){
  const r=run,k=dt*8
  const prisms=r.units.filter(u=>u.kind==='prism'&&u.hp>0)
  for(const u of r.units){
   u.age+=dt;u.flash=max(0,u.flash-dt)
   if(u.kind==='orb')u.goal.addScaledVector(u.vel,dt)
   if(u.state==='wait')u.wait-=dt
   ease(u.pos,u.goal,k)
   u.link=u.shielded?prisms.find(p=>p.pos.distanceTo(u.pos)<=ENEMIES.prism.link)??null:null
  }
  const B=r.boss
  if(!B)return
  B.t+=dt;B.stun=max(0,B.stun-dt);if(B.charge>=0)B.charge+=dt
  ease(B.group.position,B.goal??B.group.position,k)
  if(B.id==='iron')B.group.rotation.y=B.rotY??0;else B.group.lookAt(center)
  B.group.updateMatrixWorld(true)
  for(const p of B.parts)p.obj.getWorldPosition(p.pos)
  const left=B.parts.filter(p=>p.alive&&p.name!=='core').length
  for(const p of B.parts)if(p.name!=='core'&&p.name!=='maw')p.obj.visible=p.alive
  const core=B.parts[0]
  if(B.id==='iron'||B.id==='monolith'){
   B.base??=core.obj.material.color.getHex()
   core.locked=left>0;core.obj.material.color.setHex(B.phase===3?0xff2a2a:left?B.base:0xffd34d)
  }else if(B.id==='weaver')B.parts.forEach((p,i)=>{p.shield=i!==B.active&&B.parts[1-i].alive;p.bubble.visible=p.shield&&p.alive
   p.obj.material.color.setHex(p.shield?0x6a5aa0:0xff6bff)})
  else if(B.id==='maw'){
   core.obj.material.color.setHex(B.charge>=0?(Math.floor(B.t*(4+10*B.charge/B.b.charge))%2?0xff3b6b:0xffd0dc):B.stun>0?0x7fe9ff:0xff3b6b)
   beamDraw(B)
  }
 }
 // Local feedback now; the host decides. Spectators never claim.
 function claimHits(point,radius,amount,contact){
  const r=run
  if(r.viewer||!r.relay?.claim)return 0
  const one=(ref,dmg)=>{
   if(ref.kind){
    if(ref.hp<=0)return 0
    ref.flash=.15
    r.relay.claim(ref.kind==='orb'?'hit_orb':'hit_enemy',{id:ref.id,dmg,crit:ref.kind==='carrier'&&coreHit(ref,point)})
    return 1
   }
   const i=r.boss?r.boss.parts.indexOf(ref):-1
   if(i<0||!ref.alive)return 0
   r.relay.claim('hit_boss',{partId:i,dmg,crit:false})
   return 1
  }
  let n=0
  const ref=contact?.defense
  if(ref)n=one(ref,amount)
  else{
   for(const u of r.units)if(u.hp>0&&u.pos.distanceTo(point)<=radius+hitRadius(u.kind))n+=one(u,amount*.7)
   if(r.boss)for(const p of r.boss.parts)if(p.alive&&p.pos.distanceTo(point)<=radius+p.r)n+=one(p,amount*.7)
  }
  if(n)cue(1500,.03,.05)
  return n
 }
 // The host's discrete moments, as a guest hears them.
 function hear(e,p){
  const r=run
  if(!r?.follow||!p)return
  const where=Number.isFinite(p.x)?new V(p.x,p.y,p.z):null
  const gone=id=>{const u=r.units.find(u=>u.id===id);if(u)u.hp=0}
  if(e==='wave_start'){cue(220,.35,.16);cue(330,.35,.13,.12);cue(440,.4,.12,.24);toast('DALGA '+p.wave)}
  else if(e==='wave_clear'){toast('DALGA '+p.wave+' TEMİZ');cue(660,.12,.12);cue(990,.18,.1,.1)}
  else if(e==='enemy_kill'||e==='orb_intercept'){gone(p.id);if(where)world.flash?.(where,KINDS[p.typeCode]==='pod'?0xff9638:0x89e8ff,p.typeCode===0||p.typeCode===5?1.4:3,.12)}
  else if(e==='prism_broken')gone(p.id)
  else if(e==='chain_blast'){cue(980,.06,.16);cue(620,.12,.12,.04);if(where&&!lite())world.wave?.(where,p.radius);for(const id of p.killedIds??[])gone(id)}
  else if(e==='boss_phase'){cue(1320,.16,.14);cue(1760,.2,.12,.1)}
  else if(e==='boss_weakspot_broken'){cue(880,.1,.14);const q=r.boss?.parts[p.partId];if(q){q.alive=false;world.flash?.(q.pos,0x89e8ff,4,.2)}}
  else if(e==='boss_beam_telegraph'){cue(140,.5,.16);toast('IŞIN ŞARJ EDİLİYOR')}
  else if(e==='boss_stunned'){cue(1320,.14,.15);cue(1980,.2,.12,.1);toast('IŞIN KESİLDİ');if(r.boss){r.boss.charge=-1;r.boss.stun=p.t??5}}
  else if(e==='boss_down'&&where){world.flash?.(where,0xffd34d,14,.4);if(!lite())world.wave?.(where,40);dropBoss()}
  else if(e==='tower_hit'){r.hitFlash=.5;world.flash?.(center,0xff6b3d,3,.12)}
 }
 function toggleMute(){sounds=!sounds;$('.mute').textContent=sounds?'Ses açık':'Ses kapalı';return sounds}

 return {start,update,cancel,ray,damage,toggleMute,snapshot,claim,apply,hear,
  get active(){return !!run},get relayed(){return !!run?.relay},get follow(){return !!run?.follow},
  get state(){return run&&{id:run.id,wave:run.wave,phase:run.phase,shield:pct(),max:run.max,kills:run.kills,viewer:run.viewer,follow:run.follow,hpScale:run.hpScale,left:remaining(),
   queue:run.queue.reduce((s,q)=>s+q.count,0),live:liveEnemies(),units:run.units,
   boss:run.boss&&{id:run.boss.id,hp:run.boss.hp,max:run.boss.max,phase:run.boss.phase,charge:run.boss.charge,stun:run.boss.stun,
    parts:run.boss.parts.map(p=>({name:p.name,hp:p.hp,alive:p.alive,locked:!!p.locked,shield:!!p.shield,pos:p.pos.clone()}))}}},
  get sounds(){return sounds},
  // test and debug helpers
  _skip(){if(run){run.timer=0}},
  _hurtTower:hurtTower,
  dispose(){stop();for(const g of Object.values(geos))g.dispose();for(const m of mats)m.dispose();lineGeo.dispose();lineMat.dispose();dome.geometry.dispose();domeMat.dispose();beam.geometry.dispose();beamMat.dispose()}}
}

// Only the four sectors in BALANCE. Ending or aborting runs the cleanup,
// and launchContract puts destruction back on whichever way the run ends.
// relayFor(id) returns the room's adapter, or null for a solo run.
export function registerDefense(defense,{relayFor=()=>null}={}){
 return BALANCE.contracts.filter(c=>c.type==='defense').map(c=>registerContractLauncher(c.id,({finish})=>{
  if(!defense.start(c.id,{finish,relay:relayFor(c.id)}))throw new Error('Defense sector missing '+c.id)
  return ()=>defense.cancel()
 }))
}
