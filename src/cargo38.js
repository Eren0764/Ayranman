// Cargo Run: pick up a capsule, carry it, drop it, leg after leg.
// The mission only talks to the world through the adapters main.js passes
// in, and reports each step through hooks (onStart, onPickup, onDropoff,
// onFinish, onCancel) so a room can mirror it later without changes here.
import * as T from 'three'
import {BALANCE,CONTRACTS} from './contracts-balance.js'
import {registerContractLauncher} from './contracts.js'
import {reconcile} from './room-share.js'

const V=T.Vector3

// Fixed routes on real geometry. Roofs are lot ids with the roof height
// measured in the intact city; boats are harbor fleet ids, reset to their
// home positions at launch so every attempt meets them in the same place.
const roof=(lot,x,z,y,label)=>({kind:'roof',lot,x,z,y,label})
const boat=(ship,label)=>({kind:'boat',ship,label})
const TOWER={kind:'tower',label:'Kalkış kulesi'},PIER={kind:'pier',label:'Northstar İskelesi'},MERIDIAN={kind:'meridian',label:'Meridian'}
export const CARGO_ROUTES={
 cargo_harbor:[
  {pickup:roof(137,32,-124,138.4,'Nehir kıyısı çatısı'),drop:TOWER},
  {pickup:boat(-701,'Su taksisi'),drop:PIER}],
 cargo_express:[
  {pickup:boat(-700,'Su taksisi'),drop:roof(139,52,-248,312,'Merkez kule çatısı')},
  {pickup:roof(153,136,-164,200.8,'Doğu kule çatısı'),drop:boat(-703,'Ekspres tekne')},
  {pickup:boat(-701,'Su taksisi'),drop:MERIDIAN}],
 cargo_storm:[
  {pickup:boat(-702,'Ekspres tekne'),drop:roof(139,52,-248,312,'Merkez kule çatısı')},
  {pickup:roof(120,-32,-352,184.1,'Kuzey kule çatısı'),drop:MERIDIAN},
  {pickup:boat(-703,'Ekspres tekne'),drop:PIER},
  {pickup:roof(586,-572,-976,118.7,'İskele kulesi çatısı'),drop:TOWER}]
}
// Handling while carrying, applied on top of the upgraded suit.
export const CARGO_LOAD={
 cargo_harbor:{drain:1.12,speed:.96},
 cargo_express:{drain:1.15,speed:.95},
 cargo_storm:{drain:1.3,speed:.9}
}
export function applyLoad(kit,load){
 if(!load)return kit
 return {...kit,cruise:kit.cruise*load.speed,boost:kit.boost*load.speed,charge:kit.charge*load.drain}
}
// Seconds a room claim waits for the host before the meter empties.
export const PENDING=2
// Seconds to fill the capture meter, and how fast it drains out of range.
export const CAPTURE={pickup:{landed:.8,hover:2},drop:{landed:.4,hover:1.25},decay:.6,
 landRadius:5.5,landHeight:3,hoverRadius:7,hoverSpeed:14}
export function inRange(pilot,target){
 const dx=pilot.pos.x-target.x,dz=pilot.pos.z-target.z,dy=pilot.pos.y-target.y
 if(pilot.landed&&dx*dx+dz*dz<CAPTURE.landRadius**2&&Math.abs(dy)<CAPTURE.landHeight)return 'landed'
 if(dx*dx+dy*dy+dz*dz<CAPTURE.hoverRadius**2&&pilot.speed<CAPTURE.hoverSpeed)return 'hover'
 return null
}
export function stepCapture(progress,state,dt,phase='pickup'){
 const hold=state?CAPTURE[phase][state]:0
 return hold?Math.min(1,progress+dt/hold):Math.max(0,progress-dt*CAPTURE.decay)
}
// A point fixed on a moving deck: local coordinates in the part's frame.
export function anchorPoint(matrix,local,out=new V()){return out.copy(local).applyMatrix4(matrix)}

function beacon(color){
 const group=new T.Group()
 const light=new T.Mesh(new T.CylinderGeometry(1.1,1.1,220,20,1,true),
  new T.MeshBasicMaterial({color,transparent:true,opacity:.22,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
 light.position.y=110;light.renderOrder=3
 const ring=new T.Mesh(new T.RingGeometry(CAPTURE.landRadius-.7,CAPTURE.landRadius,48),
  new T.MeshBasicMaterial({color,transparent:true,opacity:.85,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
 ring.rotation.x=-Math.PI/2;ring.position.y=.12
 const capsule=new T.Mesh(new T.CapsuleGeometry(.42,.9,6,14),
  new T.MeshStandardMaterial({color:0x1c2836,emissive:color,emissiveIntensity:1.4,metalness:.6,roughness:.35}))
 capsule.rotation.z=Math.PI/2;capsule.position.y=.75
 group.add(light,ring,capsule)
 group.userData={light,ring,capsule}
 return group
}

// Resolve a stop into a live point source: get(out,dt,ring) writes the
// current world position (and tilts a ring with a boat deck). Shared by
// Cargo Run and Signal Hunt.
const tmpV=new V(),quat=new T.Quaternion(),scale=new V()
export function trackStop(world,stop){
 if(stop.kind==='spot'){const p=new V(stop.x,stop.y,stop.z);return {label:stop.label,get:out=>out.copy(p)}}
 if(stop.kind==='tower')return {label:stop.label,get:out=>out.copy(world.tower())}
 if(stop.kind==='pier')return {label:stop.label,get:out=>out.copy(world.pier())}
 if(stop.kind==='meridian'){
  const last=new V()
  const local=stop.local&&new V(...stop.local)
  return {label:stop.label,get:out=>{const p=world.meridian(local);if(p)last.copy(p);return out.copy(last)}}
 }
 if(stop.kind==='roof'){
  // Keep the roof under the marker; if it falls, hold the old height so
  // the pickup can still be taken by hovering over the footprint.
  let y=world.roof(stop.x,stop.z)??stop.y,check=0
  return {label:stop.label,get:(out,dt=0)=>{
   if((check-=dt)<=0){check=.5;const now=world.roof(stop.x,stop.z);y=now!=null&&now>y-4?now:Math.max(y,stop.y-4)}
   return out.set(stop.x,y,stop.z)
  }}
 }
 // Boats: pin the point on the stern deck and follow the hull's matrix.
 const deck=world.deck(stop.ship),last=new V()
 if(deck)last.copy(deck.point)
 return {label:stop.label,boat:true,get:(out,dt,ring)=>{
  const part=deck?.part
  if(part&&!part.loose&&!part.gone){
   anchorPoint(part.matrix,deck.local,last)
   if(ring){part.matrix.decompose(tmpV,quat,scale);ring.quaternion.copy(quat)}
  }else{
   // Sunk or broken: hover over the last known spot, clear of the water.
   const ship=world.ship(stop.ship)
   if(ship&&!deck)last.set(ship.x,ship.y+3,ship.z)
   last.y=Math.max(last.y,world.sea()+3)
   ring?.quaternion.identity()
  }
  return out.copy(last)
 }}
}

export function createCargo({scene,camera,world,hooks={}}){
 const pickupMark=beacon(0xffbd52),dropMark=beacon(0x3dffa0)
 pickupMark.visible=dropMark.visible=false
 dropMark.userData.capsule.visible=false
 scene.add(pickupMark,dropMark)
 const pod=new T.Mesh(new T.CapsuleGeometry(.2,.46,5,12),
  new T.MeshStandardMaterial({color:0x1c2836,emissive:0xffbd52,emissiveIntensity:1.1,metalness:.6,roughness:.35}))
 pod.position.set(0,1.42,.3);pod.name='Cargo pod'
 // A teammate's pod in a room: same mesh, a little larger so it reads at range.
 const remotePod=pod.clone();remotePod.scale.setScalar(1.6);remotePod.name='Teammate cargo pod'
 const hud=document.createElement('section'),mark=document.createElement('div')
 hud.id='cargoHud';mark.id='cargoMark';hud.hidden=mark.hidden=true
 hud.innerHTML='<strong></strong><span class="leg"></span><b class="clock"></b><span class="goal"></span><i class="meter"><i></i></i><em class="split"></em><span class="next"></span>'
 mark.innerHTML='<i class="arrow"></i><span class="label"></span><span class="far"></span>'
 document.body.append(hud,mark)
 const $=s=>hud.querySelector(s)

 let run=null
 const target=new V(),tmp=new V()

 const locate=stop=>trackStop(world,stop)
 function activate(){
  const leg=run.legs[run.leg],stop=run.phase==='pickup'?leg.pickup:leg.drop
  // In a room, cargo a carrier dropped waits where it fell.
  const fell=run.relay&&run.phase==='pickup'&&run.fallback
  run.spot=fell?locate({kind:'spot',x:fell[0],y:fell[1],z:fell[2],label:'Düşen kargo'}):locate(stop);run.progress=0;run.pending=0
  pickupMark.visible=run.phase==='pickup';dropMark.visible=run.phase==='drop'
 }
 function setCarry(on){
  run.carrying=on
  if(on)world.hero().add(pod);else pod.removeFromParent()
  world.retune()
 }
 // relay: the room's adapter (cargo-net.js); captures then only ask the host.
 // viewer: a late joiner watching, with no meter and no teleport.
 function start(id,{finish,relay=null,viewer=false}){
  stop()
  const legs=CARGO_ROUTES[id]
  if(!legs)return false
  if(!viewer)world.begin()
  run={id,contract:CONTRACTS.get(id),legs,leg:0,phase:'pickup',time:0,legStart:0,splits:[],progress:0,
   carrying:false,finish,flash:0,relay,viewer:viewer||!!relay?.spectator,carrier:null,fallback:null,carriers:[],pending:0}
  activate()
  hud.hidden=mark.hidden=false
  $('strong').textContent=run.contract.title
  hooks.onStart?.({id,legs:legs.length})
  return true
 }
 function stop(){
  if(!run)return
  const was=run
  pod.removeFromParent();remotePod.removeFromParent()
  run=null
  pickupMark.visible=dropMark.visible=false
  hud.hidden=mark.hidden=true
  world.retune()
  return was
 }
 function cancel(){
  if(run?.relay&&!run.viewer)run.relay.leave(run.carrying?world.hero().getWorldPosition(tmp).toArray():null)
  const was=stop();if(was)hooks.onCancel?.({id:was.id,leg:was.leg,time:was.time})
 }
 // Room runs: the host's snapshot is the truth for leg, phase and carrier.
 function apply(s){
  if(!run?.relay)return
  const phase=s.phase==='dropoff'?'drop':'pickup',fell=s.pickupFallbackPos
  const moved=s.legIndex!==run.leg||phase!==run.phase||String(fell)!==String(run.fallback)
  const cleared=s.splits.length>run.splits.length
  run.leg=Math.min(s.legIndex,run.legs.length-1);run.phase=phase;run.fallback=fell;run.carrier=s.carrierPeerId
  run.carriers=[...s.legCarriers]
  if(cleared){
   const n=s.splits.length,split=s.splits[n-1]
   run.flash=2.4
   $('.split').textContent=`Ayak ${n} · ${run.relay.nameOf(s.legCarriers[n-1])} · ${fmt(split)}`
   $('.split').classList.toggle('fast',split<=run.contract.time.S/run.legs.length)
  }
  run.splits=[...s.splits];run.legStart=run.splits.reduce((a,b)=>a+b,0)
  run.time=reconcile(run.time,s.elapsedTime)
  if(moved)activate()
  const mine=run.carrier!=null&&run.carrier===run.relay.self
  if(mine!==run.carrying)setCarry(mine)
 }
 // The host's last leg: end like a solo run, with the room's metrics.
 function complete(metrics){
  const done=stop()
  if(!done)return
  hooks.onFinish?.({id:done.id,...metrics})
  done.finish(metrics)
 }
 // Someone else got there first: empty the meter.
 function deny(){if(run){run.pending=0;run.progress=0}}

 function update(dt,pilot){
  if(!run)return
  run.time+=dt
  const active=run.phase==='pickup'?pickupMark:dropMark
  run.spot.get(target,dt,active.userData.ring)
  active.position.copy(target)
  const pulse=.5+.5*Math.sin(run.time*5)
  active.userData.ring.scale.setScalar(1+.08*pulse)
  active.userData.light.material.opacity=.16+.1*pulse
  active.userData.capsule.rotation.y+=dt*1.4
  if(run.relay){relayed(dt,pilot);return}
  const state=inRange(pilot,target)
  run.progress=stepCapture(run.progress,state,dt,run.phase)
  if(run.progress>=1){
   const leg=run.legs[run.leg]
   if(run.phase==='pickup'){
    run.phase='drop';setCarry(true)
    hooks.onPickup?.({id:run.id,leg:run.leg,time:run.time,from:leg.pickup.label})
    activate()
   }else{
    const split=run.time-run.legStart,par=run.contract.time.S/run.legs.length
    run.splits.push(split);run.legStart=run.time;setCarry(false)
    run.flash=2.4
    $('.split').textContent=`Ayak ${run.leg+1} · ${fmt(split)}`+(split<=par?' · Hızlı!':'')
    $('.split').classList.toggle('fast',split<=par)
    hooks.onDropoff?.({id:run.id,leg:run.leg,time:run.time,split,to:leg.drop.label})
    if(++run.leg>=run.legs.length){
     const done=stop(),metrics={time:done.time,splits:done.splits}
     hooks.onFinish?.({id:done.id,...metrics})
     done.finish(metrics)
     return
    }
    run.phase='pickup';activate()
   }
  }
  draw(pilot)
  run.flash=Math.max(0,run.flash-dt)
 }
 // A room run fills the meter only for who may act, then asks once and
 // waits for the host; an unanswered claim lapses after PENDING seconds.
 function relayed(dt,pilot){
  const may=!run.viewer&&(run.phase==='pickup'||run.carrying)
  if(run.pending>0){if((run.pending-=dt)<=0){run.pending=0;run.progress=0}}
  else{
   run.progress=stepCapture(run.progress,may?inRange(pilot,target):null,dt,run.phase)
   if(may&&run.progress>=1){run.pending=PENDING;run.relay.claim(run.phase==='pickup'?'pickup':'dropoff',run.leg)}
  }
  // The host's own last delivery ends the run inside claim().
  if(!run)return
  // A teammate carrying wears the pod on its own Titan.
  const root=run.carrier&&run.carrier!==run.relay.self?run.relay.rootOf(run.carrier):null
  if(root){if(remotePod.parent!==root)root.add(remotePod);remotePod.position.copy(pod.position)}
  else remotePod.removeFromParent()
  draw(pilot)
  run.flash=Math.max(0,run.flash-dt)
 }
 function fmt(t){return (Math.round(t*10)/10).toLocaleString('tr-TR',{minimumFractionDigits:1})+' sn'}
 function draw(pilot){
  const leg=run.legs[run.leg],stop=run.phase==='pickup'?leg.pickup:leg.drop
  $('.leg').textContent=`Kargo ${run.leg+1}/${run.legs.length}`
  const fell=run.phase==='pickup'&&run.fallback
  $('.goal').textContent=!run.relay?(run.phase==='pickup'?'Al: '+stop.label:'Taşı → '+stop.label)
   :run.phase==='pickup'?'Al: '+(fell?'Düşen kargo':stop.label)
   :run.carrying?'SEN → '+stop.label:run.relay.nameOf(run.carrier)+' taşıyor → '+stop.label
  $('.next').textContent=run.relay&&run.leg+1<run.legs.length?'Sonraki alım: '+run.legs[run.leg+1].pickup.label:''
  $('.clock').textContent=fmt(run.time)
  $('.meter>i').style.width=(run.progress*100).toFixed(1)+'%'
  $('.split').style.opacity=Math.min(1,run.flash)
  // Screen marker: on target when visible, otherwise pinned to the edge.
  const p=tmp.copy(target).setY(target.y+1.2).project(camera)
  const behind=p.z>1
  let x=behind?-p.x:p.x,y=behind?-p.y:p.y
  const inside=!behind&&Math.abs(x)<.92&&Math.abs(y)<.88
  if(!inside){const k=Math.max(Math.abs(x)/.92,Math.abs(y)/.86,1e-6);x/=k;y/=k}
  mark.style.transform=`translate(${((x+1)/2*innerWidth).toFixed(1)}px,${((1-y)/2*innerHeight).toFixed(1)}px)`
  mark.classList.toggle('edge',!inside)
  mark.classList.toggle('drop',run.phase==='drop')
  mark.querySelector('.arrow').style.transform=`rotate(${Math.atan2(-y,x)}rad)`
  mark.querySelector('.label').textContent=(run.phase==='pickup'?'AL':run.relay&&!run.carrying?'HEDEF':'BIRAK')+(run.progress>0?' · %'+Math.round(run.progress*100):'')
  mark.querySelector('.far').textContent=Math.round(pilot.pos.distanceTo(target))+' m'
 }
 return {start,cancel,update,apply,complete,deny,
  get relayed(){return !!run?.relay},
  get active(){return !!run},get carrying(){return !!run?.carrying},
  get load(){return run?.carrying?CARGO_LOAD[run.id]:null},
  get state(){return run&&{id:run.id,leg:run.leg,phase:run.phase,time:run.time,progress:run.progress,splits:[...run.splits],target:target.clone(),
   carrier:run.carrier,pending:run.pending,viewer:run.viewer}},
  marks:{pickup:pickupMark,drop:dropMark,pod,remotePod}}
}

// Register the three launchers. The board calls them; ending or aborting
// the contract runs the cleanup, which removes every marker and the pod.
// relayFor(id) returns the room's adapter, or null for a solo run.
export function registerCargo(cargo,{relayFor=()=>null}={}){
 return Object.keys(CARGO_ROUTES).map(id=>registerContractLauncher(id,({finish})=>{
  if(!cargo.start(id,{finish,relay:relayFor(id)}))throw new Error('Cargo route missing '+id)
  return ()=>cargo.cancel()
 }))
}
export const CARGO_IDS=Object.keys(CARGO_ROUTES)
export const cargoContracts=()=>BALANCE.contracts.filter(c=>c.type==='cargo').map(c=>c.id)
