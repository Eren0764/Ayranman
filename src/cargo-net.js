// Cargo Run as a co-op relay in a room. The host owns one relay state: who
// carries, which leg, the splits and the clock. Guests fill their own
// capture meters and ask; the host answers with events and snapshots.
//
//   contract:state payload {phase,legIndex,carrierPeerId,elapsedTime,splits,legCarriers,pickupFallbackPos,boatClock}
//   contract:event  guest → host  pickup_claim {legIndex} · dropoff_claim {legIndex} · drop_request {legIndex,pos}
//   contract:event  host → all    pickup_locked {legIndex,carrierPeerId,carrierName}
//                                 pickup_denied {legIndex,carrierPeerId,carrierName,target}
//                                 leg_complete  {legIndex,carrierPeerId,carrierName,split}
//                                 carrier_dropped {legIndex,carrierPeerId,carrierName,reason,fallbackPos}
//
// Solo Cargo Run never reaches this file: relayFor() returns null outside a room.
import {CARGO_ROUTES} from './cargo38.js'
import {registerContractNetHandler} from './contract-net.js'
import {launchContract} from './contracts.js'
import {reconcile,roomPeers,fmtTime as fmt} from './room-share.js'

export const RELAY_HZ=3,PHASES=['pickup','dropoff','done']
const BOUND=2500,DROP_REASONS=['peer_left','drop']

export function relayState(contractId,runId=0){
 return {runId,contractId,phase:'pickup',legIndex:0,totalLegs:CARGO_ROUTES[contractId]?.length??0,carrierPeerId:null,
  legCarriers:[],splits:[],elapsedTime:0,pickupFallbackPos:null,boatClock:0}
}
// One claim against the state. Returns the event to broadcast, or null.
export function relayClaim(s,kind,legIndex,sender,participants){
 if(s.phase==='done'||legIndex!==s.legIndex||!participants.includes(sender))return null
 if(kind==='pickup'){
  if(s.phase!=='pickup'||s.carrierPeerId)return null
  s.carrierPeerId=sender;s.phase='dropoff';s.pickupFallbackPos=null
  return {event:'pickup_locked',payload:{legIndex,carrierPeerId:sender}}
 }
 if(kind!=='dropoff'||s.phase!=='dropoff'||s.carrierPeerId!==sender)return null
 const split=Math.max(0,s.elapsedTime-s.splits.reduce((a,b)=>a+b,0))
 s.splits.push(split);s.legCarriers[legIndex]=sender;s.carrierPeerId=null;s.pickupFallbackPos=null
 if(legIndex+1>=s.totalLegs){s.phase='done';return {event:'run_complete',payload:{legIndex,carrierPeerId:sender,split}}}
 s.legIndex++;s.phase='pickup'
 return {event:'leg_complete',payload:{legIndex,carrierPeerId:sender,split}}
}
// The carrier is gone or let go: the cargo waits at `pos` (or the leg's own
// pickup when pos is null). Splits, leg and clock stay.
export function relayDrop(s,peerId,pos,reason='peer_left'){
 if(s.phase!=='dropoff'||s.carrierPeerId!==peerId)return null
 s.carrierPeerId=null;s.phase='pickup';s.pickupFallbackPos=pos
 return {event:'carrier_dropped',payload:{legIndex:s.legIndex,carrierPeerId:peerId,reason,fallbackPos:pos}}
}
// A spot where dropped cargo can wait: on the map, above the sea and above
// any roof under it. Null when the last position is unusable.
export function safeDrop(p,{roof=()=>null,sea=()=>-5.02}={}){
 if(!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return null
 const [x,y,z]=p
 if(Math.abs(x)>BOUND||Math.abs(z)>BOUND||y>1200)return null
 const top=roof(x,z)
 return [x,Math.max(y,sea()+6,Number.isFinite(top)?top+3:-Infinity),z]
}
export const snapshot=s=>({phase:s.phase,legIndex:s.legIndex,carrierPeerId:s.carrierPeerId,elapsedTime:s.elapsedTime,
 splits:[...s.splits],legCarriers:[...s.legCarriers],pickupFallbackPos:s.pickupFallbackPos,boatClock:s.boatClock})
const finite3=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
export function readSnapshot(p,totalLegs){
 if(!p||typeof p!=='object'||!PHASES.includes(p.phase))return null
 if(!Number.isInteger(p.legIndex)||p.legIndex<0||p.legIndex>=totalLegs)return null
 if(p.carrierPeerId!==null&&typeof p.carrierPeerId!=='string')return null
 if(!Number.isFinite(p.elapsedTime)||!Number.isFinite(p.boatClock))return null
 if(!Array.isArray(p.splits)||p.splits.length>totalLegs||!p.splits.every(Number.isFinite))return null
 if(!Array.isArray(p.legCarriers)||p.legCarriers.length>totalLegs)return null
 if(p.pickupFallbackPos!==null&&!finite3(p.pickupFallbackPos))return null
 return {...p,splits:[...p.splits],legCarriers:p.legCarriers.map(c=>typeof c==='string'?c:null)}
}
// One handler for the 'cargo' type; it hands each message to the relay
// built on that bridge (a game has one; tests run several peers).
const relays=new Map()
const route=name=>(m,net)=>relays.get(net)?.[name]?.(m)
registerContractNetHandler('cargo',{onLaunch:route('onLaunch'),onState:route('onState'),onEvent:route('onEvent'),
 onFinish:route('onFinish'),onAbort:route('onAbort'),onMemberLeft:route('onMemberLeft')})
export {reconcile}

// cargo: the createCargo instance. net: the bridge instance. room: net37.
// world: {roof,sea,boats(t,dt),position()}. ui: {toast}. prepare(): bring the
// pilot into play before a room run starts.
export function createCargoNet({cargo,net,room,world={},ui={},prepare=()=>{},launch=launchContract}){
 let host=null,beat=0,detached=0,lastRun=0
 const peers=roomPeers(room),{nameOf,seen}=peers
 const self=()=>room.id
 const toast=t=>ui.toast?.(t)
 const rootOf=peers.rootOf
 const send=(event,payload)=>net.sendContractEvent(event,{...payload,carrierName:nameOf(payload.carrierPeerId)})

 // Board launches go through the normal launcher; in a room it asks here.
 function relayFor(contractId){
  const role=net.getContractNetRole(),run=net.getActiveNetRun()
  if(role==='solo'||!run||run.contractId!==contractId)return null
  if(role==='host'){host=relayState(contractId,run.runId);beat=0}
  else if(detached===run.runId)return null
  return adapter(net.isContractSpectator())
 }
 const adapter=spectator=>({spectator,get self(){return self()},nameOf,rootOf,
  claim(kind,legIndex){
   if(net.getContractNetRole()==='host')return decide(kind,legIndex,self())
   net.sendContractEvent(kind+'_claim',{legIndex})
  },
  // This pilot quit the run (hangar, menu): free the cargo if it had it.
  leave(pos){
   const run=net.getActiveNetRun()
   if(net.getContractNetRole()!=='client'||!run)return
   detached=run.runId
   net.sendContractEvent('drop_request',{legIndex:cargo.state?.leg??0,pos})
  }})

 // Host: the one place a claim becomes the truth.
 function decide(kind,legIndex,sender){
  if(!host)return false
  const run=net.getActiveNetRun()
  const ev=relayClaim(host,kind,legIndex,sender,run?.participants??[])
  if(!ev){
   if(kind==='pickup'&&host.carrierPeerId&&sender!==host.carrierPeerId){
    const target=sender,p={legIndex,carrierPeerId:host.carrierPeerId,target}
    if(target===self())cargo.deny?.();else send('pickup_denied',p)
   }
   return false
  }
  if(ev.event==='run_complete'){
   cargo.apply(snapshot(host))
   const metrics={time:host.elapsedTime,splits:[...host.splits],legCarriers:[...host.legCarriers],
    legNames:host.legCarriers.map(nameOf)}
   host.phase='done'
   cargo.complete(metrics)
   return true
  }
  publish(ev)
  return true
 }
 function publish(ev){
  send(ev.event,ev.payload)
  net.sendContractState(snapshot(host));beat=0
  cargo.apply(snapshot(host))
  announce(ev.event,{...ev.payload,carrierName:nameOf(ev.payload.carrierPeerId)})
 }
 function announce(event,p){
  const who=p.carrierPeerId===self()?'Sen':p.carrierName||'Pilot'
  if(event==='pickup_locked')toast(p.carrierPeerId===self()?'Kargo sende':who+' kargoyu aldı')
  else if(event==='leg_complete')toast(`Ayak ${p.legIndex+1} · ${who} · ${fmt(p.split)}`)
  else if(event==='carrier_dropped')toast(p.reason==='peer_left'?who+' ayrıldı — kargo alınmaya hazır!':who+' kargoyu bıraktı')
  else if(event==='pickup_denied'&&p.target===self())toast('Kargoyu '+who+' aldı')
 }

 // Host: a carrier who left drops the cargo where it was last seen.
 function memberLeft(peerId){
  if(!host)return
  const ev=relayDrop(host,peerId,safeDrop(seen.get(peerId),world),'peer_left')
  if(ev)publish(ev)
 }

 const handlers={
  onLaunch(m){
   detached=0
   prepare()
   launch(m.contractId)
  },
  onState(m){
   const s=readSnapshot(m.payload,CARGO_ROUTES[m.contractId]?.length??0)
   if(!s||net.getContractNetRole()!=='client'||detached===m.runId)return
   // A late joiner watches: markers and the carrier, no meter, no payout.
   if(!cargo.active&&net.isContractSpectator()&&lastRun!==m.runId){
    lastRun=m.runId
    cargo.start(m.contractId,{finish:()=>{},relay:adapter(true),viewer:true})
   }
   if(cargo.active&&cargo.state.id===m.contractId)cargo.apply(s)
  },
  onEvent(m){
   const p=m.payload??{}
   if(net.getContractNetRole()==='host'){
    if(!host||!Number.isInteger(p.legIndex))return
    if(m.event==='pickup_claim')decide('pickup',p.legIndex,m.senderId)
    else if(m.event==='dropoff_claim')decide('dropoff',p.legIndex,m.senderId)
    else if(m.event==='drop_request'){
     const ev=relayDrop(host,m.senderId,safeDrop(p.pos,world)??safeDrop(seen.get(m.senderId),world),'drop')
     if(ev)publish(ev)
    }
    return
   }
   if(['pickup_locked','leg_complete','carrier_dropped','pickup_denied'].includes(m.event)){
    if(m.event==='pickup_denied'&&p.target===self())cargo.deny?.()
    // Our meter was filling when someone else got it: say who.
    const s=cargo.state
    if(m.event==='pickup_locked'&&p.carrierPeerId!==self()&&s&&!s.viewer&&(s.pending>0||s.progress>0)){
     cargo.deny?.();toast('Kargoyu '+(p.carrierName||'Pilot')+' aldı');return
    }
    announce(m.event,p)
   }
  },
  onFinish(){end()},
  onAbort(){end()},
  onMemberLeft:memberLeft
 }
 relays.set(net,handlers)
 function end(){
  if(cargo.active&&cargo.relayed)cargo.cancel()
  host=null
 }

 // Every frame: the host's clock, heartbeat and carrier tracking; a
 // guest's boats onto the shared clock.
 function update(dt){
  const role=net.getContractNetRole()
  if(role==='solo'){host=null;return}
  peers.track()
  if(role==='host'&&host){
   if(!cargo.active||!cargo.relayed){host=null;return}
   host.elapsedTime=host.boatClock=cargo.state.time
   if((beat-=dt)<=0){beat=1/RELAY_HZ;net.sendContractState(snapshot(host))}
  }else if(role==='client'&&cargo.active&&cargo.relayed)world.boats?.(cargo.state.time,dt)
 }
 return {relayFor,update,decide,memberLeft,get host(){return host},dispose:()=>relays.delete(net)}
}
