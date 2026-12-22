// Contracts in local co-op: all 13 run on one live simulation with 2–3
// pilots on one screen. The contract modules stay as they are. Cargo and
// Signal run as room relays, with this module as the in-process host: it
// reads every local pilot, fills each one's own meter and settles claims
// with the same pure rules the room uses (cargo-net.js, signal-net.js),
// with no network and no serialising. Demolition runs as in solo, since
// every shot already hits the one shared city. Air Defense runs as a room
// host with the local crew, so enemy HP scales by partyScale and each kill
// names its pilot. completeContract still runs once per run, through
// launchContract.
import {CARGO_LOAD,inRange,stepCapture} from './cargo38.js'
import {relayState,relayClaim,relayDrop,safeDrop,snapshot as relaySnapshot} from './cargo-net.js'
import {SIGNAL_RADIUS,nearest,signalStrength,band,inScan,stepScan,relativeBearing,elevationCue,pingInterval} from './signal38.js'
import {huntState,huntClaim,isScanned,snapshot as huntSnapshot,durations} from './signal-net.js'
import {CONTRACTS} from './contracts-balance.js'

export const SLOTS=['P1','P2','P3']
export const slotIds=n=>SLOTS.slice(0,Math.max(1,Math.min(3,n)))
const slotOf=id=>SLOTS.indexOf(id)
const fmt=t=>(Math.round(t*10)/10).toLocaleString('tr-TR',{minimumFractionDigits:1})+' sn'

// ---- pure rules, one state per run ----

// Cargo relay. pilots: [{pos,landed,speed}] in slot order. Each slot fills
// its own meter; the first full meter in slot order takes the claim, so a
// tie never locks twice, and every other meter empties.
export function localRelay(contractId,n){
 const ids=slotIds(n),s=relayState(contractId),gauges=ids.map(()=>0)
 function step(pilots,target,dt){
  const phase=s.phase==='pickup'?'pickup':'drop',carrier=slotOf(s.carrierPeerId)
  if(s.phase==='done')return null
  ids.forEach((id,i)=>{
   const may=phase==='pickup'||i===carrier
   gauges[i]=may&&pilots[i]?stepCapture(gauges[i],inRange(pilots[i],target),dt,phase):0
  })
  const won=gauges.findIndex(g=>g>=1)
  if(won<0)return null
  gauges.fill(0)
  return relayClaim(s,phase==='pickup'?'pickup':'dropoff',s.legIndex,ids[won],ids)
 }
 // A voluntary drop: the cargo waits where the carrier let go.
 function drop(slot,pos){
  const ev=relayDrop(s,ids[slot],pos,'drop')
  if(ev)gauges.fill(0)
  return ev
 }
 return {state:s,ids,gauges,step,drop,
  get carrier(){const i=slotOf(s.carrierPeerId);return i<0?null:i},
  metrics:()=>({time:s.elapsedTime,splits:[...s.splits],legCarriers:[...s.legCarriers],legNames:[...s.legCarriers]})}
}

// Signal hunt. boxes: [{pos}] in site order. Each slot keeps its own
// nearest unscanned box, strength and scan meter; a finished box empties
// every meter on it, and everyone retargets.
export function localHunt(contractId,n){
 const ids=slotIds(n),s=huntState(contractId),radius=SIGNAL_RADIUS[contractId]??200
 const slots=ids.map(()=>({target:-1,progress:0,strength:0,inside:false,distance:Infinity}))
 function step(pilots,boxes,dt){
  const done=boxes.map((_,k)=>isScanned(s.scannedMask,k)),events=[]
  const points=boxes.map(b=>b.pos)
  ids.forEach((id,i)=>{
   const p=pilots[i],r=slots[i]
   if(!p||s.phase!=='hunting'){r.target=-1;r.progress=0;r.strength=0;return}
   const k=nearest(p.pos,points,done)
   if(k!==r.target){r.target=k;r.progress=0}
   if(k<0){r.strength=0;return}
   r.distance=p.pos.distanceTo(points[k])
   r.strength=signalStrength(r.distance,radius)
   r.inside=inScan(p,points[k])
   r.progress=stepScan(r.progress,r.inside,dt)
  })
  ids.forEach((id,i)=>{
   const r=slots[i]
   if(r.progress<1||r.target<0)return
   const box=r.target,ev=huntClaim(s,box,id,ids,id)
   for(const o of slots)if(o.target===box){o.progress=0;o.target=-1}
   if(ev)events.push(ev)
  })
  return events
 }
 return {state:s,ids,slots,radius,step,
  bandOf:i=>band(slots[i].strength,slots[i].inside&&slots[i].target>=0),
  metrics:()=>({time:s.elapsedTime,splits:durations(s.splits),scannedBy:[...s.scannedBy],scanNames:s.splits.map(x=>x.peerName)})}
}

// One sonar for the whole screen: the slot with the strongest signal, or -1.
export function hottest(strengths){
 let best=-1,top=0
 strengths.forEach((v,i)=>{if(Number.isFinite(v)&&v>top){top=v;best=i}})
 return best
}

// Aim assist in Precision Demolition: red target lots only. Protected
// (blue) lots are never offered, so the assist cannot pull a shot onto one.
export function demoAimPoints(state,towers,eye){
 if(!state)return null
 const want=new Set(state.targets.map(t=>t.lot)),out=[]
 for(const t of towers)if(want.has(t.id))out.push({x:t.x,y:Math.min(Math.max(eye.y,4),Math.max(4,(t.top??8)-2)),z:t.z,lot:t.id})
 return out
}
// Aim assist in Air Defense: exposed boss weak spots first, then enemies
// and shootable artillery orbs.
export function defenseAimPoints(state){
 if(!state)return null
 const out=[]
 for(const p of state.boss?.parts??[])if(p.alive&&!p.locked&&!p.shield)out.push(p.pos)
 for(const u of state.units??[])if(u.hp>0&&!u.dead)out.push(u.pos)
 return out
}
// Kills per pilot from the defense host's own events.
export function countKill(kills,event,p){
 if(event!=='enemy_kill'&&event!=='orb_intercept')return false
 const i=slotOf(p?.killerId)
 if(i<0||i>=kills.length)return false
 kills[i]++;return true
}
// One line for the summary: what each pilot did.
export function crewLine(type,n,{legCarriers=[],scannedBy=[],kills=[]}={}){
 const ids=slotIds(n)
 if(type==='cargo')return ids.map(id=>id+' '+legCarriers.filter(x=>x===id).length+' ayak').join(' · ')
 if(type==='signal')return ids.map(id=>id+' '+scannedBy.filter(x=>x===id).length+' kutu').join(' · ')
 if(type==='defense')return ids.map((id,i)=>id+' '+(kills[i]??0)+' düşürme').join(' · ')
 return ids.join(' · ')
}

// ---- runtime ----
export function createLocalContracts({coop,cargo,signal,demo,defense,world={},towers=()=>[],toast=()=>{}}){
 let cargoRun=null,huntRun=null,kills=[0,0,0],shooter=null,ping=0,type=null,size=1,lastCrew=null
 const box=document.createElement('div');box.id='coopMission';box.hidden=true
 document.body.append(box)
 const cards=SLOTS.map((id,i)=>{
  const c=document.createElement('div');c.className='coopCard';c.dataset.p=i+1;c.hidden=true
  c.innerHTML='<b>'+id+'</b><span class="role"></span><i class="arrow"></i><span class="far"></span>'+
   '<i class="bar"><i></i></i><i class="compass"><i class="wedge"></i></i><span class="elev"></span><i class="scan"><i></i></i>'
  box.append(c);return c
 })
 const $=(c,s)=>c.querySelector(s)
 const view=p=>({pos:p.pos,landed:false,speed:p.vel.length(),yaw:p.yaw})

 // relayFor(kind,id): the adapter a contract module starts with in local
 // co-op, or null outside it. Demolition keeps its solo path.
 function relayFor(kind,id){
  if(!coop.active)return null
  size=coop.pilots.length||1
  type=kind;lastCrew=null;kills=[0,0,0];shooter=null;ping=0
  cargoRun=huntRun=null
  if(kind==='cargo'){
   cargoRun=localRelay(id,size)
   return {spectator:true,local:true,self:'local',nameOf:x=>x??'Pilot',rootOf:x=>coop.pilots[slotOf(x)]?.rig.root??null,claim(){},leave(){}}
  }
  if(kind==='signal'){
   huntRun=localHunt(id,size)
   return {spectator:true,local:true,host:true,self:'local',hunters:size,nameOf:x=>x??'Pilot',claim(){},leave(){}}
  }
  if(kind==='defense')return {spectator:false,local:true,host:true,crew:size,get self(){return shooter},
   event:(e,p)=>countKill(kills,e,p),claim(){}}
  return null
 }
 // Called before a local pilot's shot reaches breakAt.
 const shooting=i=>{shooter=SLOTS[i]??null}

 // KeyN (P1), Numpad1 (P2) or the pad's own KeyN: the carrier lets go.
 function interact(i){
  if(!cargoRun||!cargo.active||cargoRun.carrier!==i)return false
  const p=coop.pilots[i]
  const at=safeDrop(p.pos.toArray(),{roof:world.roof,sea:world.sea})??null
  const ev=cargoRun.drop(i,at)
  if(!ev)return false
  cargo.apply(relaySnapshot(cargoRun.state))
  toast(SLOTS[i]+' kargoyu bıraktı — alınmaya hazır')
  return true
 }

 function cargoStep(dt,pilots){
  const s=cargo.state
  cargoRun.state.elapsedTime=cargoRun.state.boatClock=s.time
  const ev=cargoRun.step(pilots.map(view),s.target,dt)
  if(ev){
   const who=ev.payload.carrierPeerId
   if(ev.event==='run_complete'){
    cargo.apply(relaySnapshot(cargoRun.state))
    lastCrew=crewLine('cargo',size,cargoRun.state)
    const m=cargoRun.metrics();cargoRun=null
    cargo.complete(m)
    return
   }
   cargo.apply(relaySnapshot(cargoRun.state))
   toast(ev.event==='pickup_locked'?who+' kargoyu aldı':`Ayak ${ev.payload.legIndex+1} · ${who} · ${fmt(ev.payload.split)}`)
  }
  // Carrying handling for the carrier only; everyone else flies free.
  const load=CARGO_LOAD[cargoRun.state.contractId],c=cargoRun.carrier
  pilots.forEach((p,i)=>{p.speedScale=i===c&&load?load.speed:1})
 }
 function huntStep(dt,pilots){
  const s=signal.state
  huntRun.state.elapsedTime=huntRun.state.boatClock=s.time
  const before=huntRun.state.scannedMask
  const events=huntRun.step(pilots.map(view),s.boxes,dt)
  for(const ev of events){
   const b=s.boxes[ev.payload.boxIndex]
   if(b){world.spark?.(b.pos);if(signal.pings){world.ping?.(990,.09,.2);world.ping?.(1480,.14,.2,.1)}}
   toast(`Kutu ${huntRun.state.splits.length}/${huntRun.state.totalBoxes} · ${ev.payload.scannedByPeerId} · ${fmt(ev.payload.elapsedTime)}`)
  }
  if(huntRun.state.phase==='done'){
   signal.apply(huntSnapshot(huntRun.state))
   lastCrew=crewLine('signal',size,huntRun.state)
   const m=huntRun.metrics();huntRun=null
   signal.complete(m)
   return
  }
  if(huntRun.state.scannedMask!==before)signal.apply(huntSnapshot(huntRun.state))
  // One sonar on this speaker, timed by the hottest pilot.
  const k=hottest(huntRun.slots.map(r=>r.strength))
  ping-=dt
  if(ping<=0){
   const v=k<0?0:huntRun.slots[k].strength
   ping=pingInterval(v)
   if(signal.pings&&v>0)world.ping?.(520+620*v,.07,.07+.08*v)
  }
 }

 function update(dt){
  if(!coop.active)return
  const pilots=coop.pilots
  if(!pilots.length)return
  const lead=view(pilots[0])
  if(cargo.active){
   cargo.update(dt,lead)
   if(cargoRun&&cargo.active)cargoStep(dt,pilots)
  }else for(const p of pilots)p.speedScale=1
  if(signal.active){
   const k=huntRun?hottest(huntRun.slots.map(r=>r.strength)):-1
   signal.update(dt,k>0?view(pilots[k]):lead)
   if(huntRun&&signal.active)huntStep(dt,pilots)
  }
  if(demo.active)demo.update(dt)
  if(defense.active)defense.update(dt)
  if(!cargo.active)cargoRun=null
  if(!signal.active)huntRun=null
 }

 function aimPoints(eye){
  if(!coop.active)return null
  if(demo.active)return demoAimPoints(demo.state,towers(),eye)
  if(defense.active)return defenseAimPoints(defense.state)
  return null
 }

 // Per-pilot cards inside each pilot's own pane, stacked when they share one.
 function draw(){
  const panes=coop.panes,live=coop.active&&(cargoRun||huntRun||defense.active)
  box.hidden=!live
  document.body.classList.toggle('coopMission',!!(coop.active&&(cargo.active||signal.active||demo.active||defense.active)))
  if(!live){for(const c of cards)c.hidden=true;return}
  const H=innerHeight
  cards.forEach((c,i)=>{c.hidden=i>=coop.pilots.length})
  for(const {rect,cam,members} of panes){
   members.forEach((i,j)=>{
    const c=cards[i],p=coop.pilots[i]
    c.style.left=rect.x+12+'px'
    c.style.bottom=(H-rect.y-rect.h)+12+(members.length-1-j)*50+'px'
    c.dataset.mode=cargoRun?'cargo':huntRun?'signal':'defense'
    if(cargoRun)cargoCard(c,i,p,cam,rect)
    else if(huntRun)huntCard(c,i,p)
    else $(c,'.role').textContent=(kills[i]??0)+' düşürme'
   })
  }
 }
 function cargoCard(c,i,p,cam,rect){
  const s=cargo.state;if(!s)return
  const carrier=cargoRun.carrier,pickup=s.phase==='pickup'
  $(c,'.role').textContent=pickup?'AL':carrier===i?'TAŞIYOR → BIRAK':'ESKORT · '+SLOTS[carrier]
  const g=cargoRun.gauges[i]
  $(c,'.bar>i').style.width=(g*100).toFixed(1)+'%'
  $(c,'.far').textContent=Math.round(p.pos.distanceTo(s.target))+' m'
  // Arrow: where the goal is on this pilot's own view.
  const q=s.target.clone().setY(s.target.y+1.2).project(cam),behind=q.z>1
  const x=behind?-q.x:q.x,y=behind?-q.y:q.y
  $(c,'.arrow').style.transform=`rotate(${Math.atan2(-y*rect.h,x*rect.w)}rad)`
 }
 const BANDS={COLD:'SOĞUK',WARM:'ILIK',HOT:'SICAK',LOCK:'KİLİT'},WEDGE={COLD:70,WARM:40,HOT:16,LOCK:8}
 function huntCard(c,i,p){
  const r=huntRun.slots[i],state=huntRun.bandOf(i),b=signal.state?.boxes[r.target]
  $(c,'.role').textContent=r.target<0?'—':BANDS[state]
  c.dataset.band=state
  $(c,'.bar>i').style.width=(r.strength*100).toFixed(1)+'%'
  $(c,'.scan>i').style.width=(r.progress*100).toFixed(1)+'%'
  $(c,'.scan').hidden=r.progress<=0
  if(!b){$(c,'.elev').textContent='';return}
  const deg=-relativeBearing(p.pos,b.pos,p.yaw)*180/Math.PI,x=Math.max(-1,Math.min(1,deg/90))
  $(c,'.wedge').style.left=(50+x*50).toFixed(2)+'%'
  $(c,'.wedge').style.width=(WEDGE[state]/180*100).toFixed(2)+'%'
  $(c,'.elev').textContent=state==='COLD'?'':{ABOVE:'▲ YUKARIDA',BELOW:'▼ AŞAĞIDA',LEVEL:'AYNI SEVİYE'}[elevationCue(b.pos.y-p.pos.y)]
 }
 // The summary's crew line, for the run that just ended in local co-op.
 function crew(){
  if(!coop.active)return null
  if(lastCrew)return lastCrew
  if(type==='defense'&&size>1)return crewLine('defense',size,{kills})
  return null
 }
 function reset(){
  cargoRun=huntRun=null;type=null;lastCrew=null;kills=[0,0,0];shooter=null
  for(const p of coop.pilots)p.speedScale=1
  box.hidden=true;document.body.classList.remove('coopMission')
 }
 return {relayFor,shooting,interact,update,aimPoints,draw,crew,reset,
  get padCarrying(){const s=coop.pilots.findIndex(p=>p.source==='pad');return !!cargoRun&&s>=0&&cargoRun.carrier===s},
  dropPad(){const s=coop.pilots.findIndex(p=>p.source==='pad');return s>=0&&interact(s)},
  get kills(){return [...kills]},get cargoRun(){return cargoRun},get huntRun(){return huntRun}}
}
