// Signal Hunt: find hidden data boxes with a hot-cold radar, a compass
// bearing and sonar pings. No waypoint arrow and no beacon: the pilot
// searches. Boxes can be scanned in any order; the radar always tracks the
// nearest one left. World access goes through the same adapters as Cargo
// Run, and the mission reports through hooks (onStart, onLock,
// onBoxScanned, onFinish, onCancel) so a room can mirror it later.
import * as T from 'three'
import {CONTRACTS} from './contracts-balance.js'
import {registerContractLauncher} from './contracts.js'
import {trackStop,PENDING} from './cargo38.js'
import {reconcile} from './room-share.js'

const V=T.Vector3
const roof=(lot,x,z,y,label)=>({kind:'roof',lot,x,z,y,label})
const spot=(x,y,z,label)=>({kind:'spot',x,y,z,label})
const boat=(ship,label)=>({kind:'boat',ship,label})

// Fixed sites measured in the intact city. Street spots sit 0.6 m above
// open pavement; the bridge spots are under the x = -416 river bridge.
export const SIGNAL_SITES={
 signal_short:[
  roof(397,-136,268,127.8,'Güney çatısı'),
  roof(435,32,352,143,'Kıyı kulesi çatısı'),
  spot(-204,4.6,-990,'Northstar İskelesi')],
 signal_bridge:[
  spot(-416,1.2,-76,'Köprü ayağı'),
  spot(-416,6,-28,'Köprü altı'),
  spot(-50,.6,-164,'Dar sokak'),
  boat(-701,'Su taksisi')],
 signal_deep:[
  {kind:'meridian',local:[-24,.6,-52],label:'Meridian güvertesi'},
  spot(-56,.6,-124,'Ara sokak'),
  spot(154,.6,-164,'Doğu sokağı'),
  roof(88,-240,-228,31.3,'Alçak çatı'),
  boat(-700,'Su taksisi')]
}
// Radar reach: the distance where the signal first registers.
export const SIGNAL_RADIUS={signal_short:320,signal_bridge:220,signal_deep:140}
export const SCAN={hover:10,landed:14,hold:2,decay:.5}
export const PING={slow:1.3,fast:.16}
export const BANDS=[['LOCK',Infinity],['HOT',.6],['WARM',.25],['COLD',0]]
const WEDGE={COLD:70,WARM:40,HOT:16,LOCK:8}
export const ELEVATION=6

// 0 at the radar edge, 1 at the box. Monotone in distance.
export function signalStrength(distance,radius){
 if(!(radius>0)||!Number.isFinite(distance))return 0
 const k=Math.min(1,Math.max(0,1-distance/radius))
 return k*k*(3-2*k)
}
export function band(strength,locked=false){
 if(locked)return 'LOCK'
 return strength>=.6?'HOT':strength>=.25?'WARM':'COLD'
}
// Seconds between pings: slow when cold, never faster than PING.fast.
export function pingInterval(strength){
 const s=Number.isFinite(strength)?Math.min(1,Math.max(0,strength)):0
 return Math.max(PING.fast,PING.slow+(PING.fast-PING.slow)*s)
}
export const wrapAngle=a=>Number.isFinite(a)?Math.atan2(Math.sin(a),Math.cos(a)):0
// Bearing of the target relative to a view yaw (yaw 0 looks down -z,
// positive turns left). Positive result: target is to the left.
export function relativeBearing(from,to,yaw){
 return wrapAngle(Math.atan2(-(to.x-from.x),-(to.z-from.z))-yaw)
}
export function elevationCue(dy){return dy>ELEVATION?'ABOVE':dy<-ELEVATION?'BELOW':'LEVEL'}
export function nearest(from,points,done){
 let best=-1,d=Infinity
 points.forEach((p,i)=>{if(done[i])return;const k=from.distanceToSquared(p);if(k<d){d=k;best=i}})
 return best
}
export function inScan(pilot,target){
 const d=pilot.pos.distanceTo(target)
 return d<=(pilot.landed?SCAN.landed:SCAN.hover)&&pilot.speed<16
}
export function stepScan(progress,inside,dt){
 return inside?Math.min(1,progress+dt/SCAN.hold):Math.max(0,progress-dt*SCAN.decay)
}

function dataBox(){
 const group=new T.Group()
 const shell=new T.Mesh(new T.BoxGeometry(.9,.55,.9),new T.MeshStandardMaterial({color:0x223041,metalness:.7,roughness:.4}))
 const core=new T.Mesh(new T.BoxGeometry(.5,.18,.5),new T.MeshStandardMaterial({color:0x0c1c26,emissive:0x89e8ff,emissiveIntensity:.15}))
 core.position.y=.32
 const mast=new T.Mesh(new T.CylinderGeometry(.025,.025,.9,6),shell.material)
 mast.position.set(.3,.7,.3)
 const tip=new T.Mesh(new T.SphereGeometry(.07,8,6),core.material)
 tip.position.set(.3,1.15,.3)
 const rings=[0,1].map(()=>{
  const r=new T.Mesh(new T.RingGeometry(.9,1.05,40),new T.MeshBasicMaterial({color:0x89e8ff,transparent:true,opacity:0,
   blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}))
  r.rotation.x=-Math.PI/2;r.position.y=.05;return r
 })
 shell.position.y=.27
 group.add(shell,core,mast,tip,...rings)
 group.userData={core,rings}
 return group
}

export function createSignal({scene,camera,world,hooks={}}){
 const hud=document.createElement('section')
 hud.id='signalHud';hud.hidden=true
 hud.innerHTML='<strong></strong><span class="count"></span><b class="clock"></b>'+
  '<div class="compass"><i class="wedge"></i><i class="tick"></i></div>'+
  '<div class="signal"><i class="bar"><i></i></i><span class="elev"></span><span class="state"></span></div>'+
  '<i class="meter"><i></i></i><em class="split"></em><span class="team"></span>'+
  '<div class="radarTools"><button type="button" class="mute" aria-pressed="false">Ses açık</button><button type="button" class="quit">Görevi bırak</button></div>'
 document.body.append(hud)
 const $=s=>hud.querySelector(s)
 let pingsOn=true
 $('.mute').onclick=()=>{pingsOn=!pingsOn;$('.mute').textContent=pingsOn?'Ses açık':'Ses kapalı';$('.mute').setAttribute('aria-pressed',String(!pingsOn))}
 $('.quit').onclick=()=>world.quit?.()

 let run=null
 const look=new V(),tmp=new V()

 // relay: the room's adapter (signal-net.js); a full meter then asks the host.
 // viewer: a late joiner watching, with no radar, pings or meter.
 function start(id,{finish,relay=null,viewer=false}){
  stop()
  const sites=SIGNAL_SITES[id]
  if(!sites)return false
  if(!viewer)world.begin()
  const boxes=sites.map(site=>{const mesh=dataBox();scene.add(mesh);return {site,mesh,spot:trackStop(world,site),pos:new V(),done:false}})
  run={id,contract:CONTRACTS.get(id),radius:SIGNAL_RADIUS[id],boxes,time:0,splits:[],progress:0,target:-1,
   locked:false,ping:0,flash:0,finish,strength:0,relay,viewer:viewer||!!relay?.spectator,pending:0,scans:[]}
  for(const b of boxes)b.spot.get(b.pos,0)
  hud.hidden=false
  if(run.viewer)hud.dataset.view='1';else delete hud.dataset.view
  $('.quit').hidden=!!relay&&!relay.host
  $('.team').textContent=relay?'Avcılar: '+relay.hunters:''
  $('strong').textContent=run.contract.title
  hooks.onStart?.({id,boxes:boxes.length})
  return true
 }
 function stop(){
  if(!run)return
  const was=run
  for(const b of was.boxes){b.mesh.removeFromParent();b.mesh.traverse(o=>{o.geometry?.dispose();o.material?.dispose()})}
  run=null;hud.hidden=true
  return was
 }
 function cancel(){
  if(run?.relay&&!run.viewer)run.relay.leave()
  const was=stop();if(was)hooks.onCancel?.({id:was.id,scanned:was.splits.length,time:was.time})
 }
 // Room runs: the host's snapshot says which boxes are done and by whom.
 function apply(s){
  if(!run?.relay)return
  run.boxes.forEach((b,k)=>{
   if(b.done||(s.scannedMask&(1<<k))===0)return
   b.done=true
   if(!run.viewer){world.spark?.(b.pos);world.ping?.(990,.09,.2);world.ping?.(1480,.14,.2,.1)}
   // A teammate took the box this pilot was on: empty the meter, retarget.
   if(run.target===k){run.target=-1;run.progress=0;run.pending=0;run.locked=false}
  })
  if(s.splits.length>run.scans.length){
   const x=s.splits.at(-1),who=x.peerId===run.relay.self?'Sen':x.peerName||'Pilot'
   run.flash=2.2
   $('.split').textContent=`Kutu ${s.splits.length}/${run.boxes.length} · ${who} · ${fmt(x.time)}`
  }
  run.scans=s.splits
  run.time=reconcile(run.time,s.elapsedTime)
  $('.team').textContent='Avcılar: '+run.relay.hunters
 }
 // The host's last box: end like a solo run, with the room's metrics.
 function complete(metrics){
  const was=stop()
  if(!was)return
  hooks.onFinish?.({id:was.id,...metrics})
  was.finish(metrics)
 }
 // The host says this box is taken: drop the meter if it was ours.
 function deny(i){if(run&&run.target===i){run.progress=0;run.pending=0}}

 function update(dt,pilot){
  if(!run)return
  run.time+=dt
  for(const b of run.boxes){
   b.spot.get(b.pos,dt,b.mesh)
   b.mesh.position.copy(b.pos)
  }
  const done=run.boxes.map(b=>b.done)
  const i=nearest(pilot.pos,run.boxes.map(b=>b.pos),done)
  if(i<0)return // a room run waiting for the host's finish
  if(i!==run.target){run.target=i;run.progress=0;run.locked=false}
  const box=run.boxes[i],d=pilot.pos.distanceTo(box.pos)
  const strength=run.strength=signalStrength(d,run.radius)
  const inside=inScan(pilot,box.pos)
  if(inside&&!run.locked){run.locked=true;hooks.onLock?.({id:run.id,box:i,time:run.time})}
  if(!inside&&d>SCAN.landed*1.5)run.locked=false
  const state=band(strength,inside)
  // Box glow: discreet far away, bright and ringed once HOT.
  run.boxes.forEach((b,k)=>{
   const near=k===i&&(state==='HOT'||state==='LOCK')
   const {core,rings}=b.mesh.userData
   core.material.emissive.setHex(b.done?0x3dffa0:0x89e8ff)
   core.material.emissiveIntensity=b.done?.5:near?2.2+Math.sin(run.time*8):.15
   rings.forEach((r,n)=>{
    const phase=(run.time*.9+n*.5)%1
    r.material.opacity=near?(1-phase)*.7:0
    r.scale.setScalar(1+phase*5)
   })
  })
  if(run.relay){
   // Fill, ask once, wait; an unanswered claim lapses after PENDING.
   if(run.viewer)run.progress=0
   else if(run.pending>0){if((run.pending-=dt)<=0){run.pending=0;run.progress=0}}
   else{
    run.progress=stepScan(run.progress,inside,dt)
    if(run.progress>=1){run.pending=PENDING;run.relay.claim(i);if(!run)return}
   }
  }else run.progress=stepScan(run.progress,inside,dt)
  if(!run.relay&&run.progress>=1){
   box.done=true
   const split=run.time-(run.splits.reduce((a,b)=>a+b,0))
   run.splits.push(split)
   world.spark?.(box.pos)
   world.ping?.(990,.09,.2);world.ping?.(1480,.14,.2,.1)
   run.flash=2.2
   $('.split').textContent=`Kutu ${run.splits.length} · ${fmt(split)} · ${box.site.label}`
   hooks.onBoxScanned?.({id:run.id,box:i,time:run.time,split,label:box.site.label})
   run.progress=0;run.target=-1;run.locked=false
   if(run.boxes.every(b=>b.done)){
    const was=stop(),metrics={time:was.time,splits:was.splits}
    hooks.onFinish?.({id:was.id,...metrics})
    was.finish(metrics)
    return
   }
  }
  // Sonar: faster and higher as the signal rises.
  run.ping-=dt
  if(run.ping<=0){
   run.ping=pingInterval(strength)
   if(pingsOn&&strength>0&&!run.viewer)world.ping?.(520+620*strength,.07,.07+.08*strength)
  }
  draw(pilot,box,state,strength)
  run.flash=Math.max(0,run.flash-dt)
 }
 function fmt(t){return (Math.round(t*10)/10).toLocaleString('tr-TR',{minimumFractionDigits:1})+' sn'}
 function draw(pilot,box,state,strength){
  const total=run.boxes.length,left=run.boxes.filter(b=>!b.done).length
  $('.count').textContent=`Kutu ${total-left}/${total}`
  $('.clock').textContent=fmt(run.time)
  $('.bar>i').style.width=(strength*100).toFixed(1)+'%'
  $('.state').textContent={COLD:'SOĞUK',WARM:'ILIK',HOT:'SICAK',LOCK:'KİLİT'}[state]
  hud.dataset.band=state
  // Compass: bearing from the camera's view, a wedge that tightens as the
  // signal warms; the elevation hint appears from WARM on.
  camera.getWorldDirection(look)
  const yaw=Math.atan2(-look.x,-look.z)
  const rel=relativeBearing(pilot.pos,box.pos,yaw)
  const deg=-rel*180/Math.PI,span=90
  const x=Math.max(-1,Math.min(1,deg/span))
  $('.wedge').style.left=(50+x*50).toFixed(2)+'%'
  $('.wedge').style.width=(WEDGE[state]/span/2*100).toFixed(2)+'%'
  $('.wedge').classList.toggle('behind',Math.abs(deg)>span)
  const dy=box.pos.y-pilot.pos.y
  $('.elev').textContent=state==='COLD'?'':{ABOVE:'▲ YUKARIDA',BELOW:'▼ AŞAĞIDA',LEVEL:'AYNI SEVİYE'}[elevationCue(dy)]
  $('.meter').hidden=run.progress<=0
  $('.meter>i').style.width=(run.progress*100).toFixed(1)+'%'
  $('.split').style.opacity=Math.min(1,run.flash)
 }
 return {start,cancel,update,apply,complete,deny,
  get active(){return !!run},get relayed(){return !!run?.relay},
  get state(){return run&&{id:run.id,target:run.target,progress:run.progress,strength:run.strength,splits:[...run.splits],
   time:run.time,pending:run.pending,viewer:run.viewer,scans:run.scans.map(x=>({...x})),
   boxes:run.boxes.map(b=>({pos:b.pos.clone(),done:b.done,label:b.site.label}))}},
  get meshes(){return run?run.boxes.map(b=>b.mesh):[]},
  get pings(){return pingsOn},
  toggleMute(){$('.mute').onclick();return pingsOn}}
}

// relayFor(id) returns the room's adapter, or null for a solo run.
export function registerSignal(signal,{relayFor=()=>null}={}){
 return Object.keys(SIGNAL_SITES).map(id=>registerContractLauncher(id,({finish})=>{
  if(!signal.start(id,{finish,relay:relayFor(id)}))throw new Error('Signal sites missing '+id)
  return ()=>signal.cancel()
 }))
}
