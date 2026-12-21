// Signal Hunt as a co-op hunt in a room. The host owns which boxes are
// scanned and by whom; every pilot keeps its own radar, compass, pings and
// scan meter, and only asks the host once its meter is full.
//
//   contract:state payload {phase:'hunting'|'done',scannedMask,elapsedTime,splits,scannedBy,boatClock}
//     splits: [{boxIndex,peerId,peerName,time}] in scan order; scannedBy[boxIndex] = peerId | null
//   contract:event  guest → host  box_scan_claim {boxIndex}
//   contract:event  host → all    box_scanned {boxIndex,scannedMask,scannedByPeerId,scannedByName,elapsedTime,remainingCount}
//                                 box_already_scanned {boxIndex,scannedByPeerId,scannedByName,target}
//
// Solo Signal Hunt never reaches this file: relayFor() returns null outside a room.
import {SIGNAL_SITES} from './signal38.js'
import {registerContractNetHandler} from './contract-net.js'
import {launchContract} from './contracts.js'
import {roomPeers,fmtTime} from './room-share.js'

export const HUNT_HZ=1.5
// A guest's claim must come from within this many metres of the box, as
// last seen by the host: wide enough for lag, tight enough to stop a claim
// from across the map.
export const CLAIM_REACH=150

export function huntState(contractId,runId=0){
 const n=SIGNAL_SITES[contractId]?.length??0
 return {runId,contractId,phase:'hunting',totalBoxes:n,scannedMask:0,scannedBy:Array(n).fill(null),splits:[],elapsedTime:0,boatClock:0}
}
export const fullMask=n=>(1<<n)-1
export const isScanned=(mask,i)=>(mask&(1<<i))!==0
export const remaining=s=>s.totalBoxes-s.splits.length
// One scan claim. Returns the event to broadcast, or null.
export function huntClaim(s,boxIndex,sender,participants,peerName=''){
 if(s.phase!=='hunting'||!participants.includes(sender))return null
 if(!Number.isInteger(boxIndex)||boxIndex<0||boxIndex>=s.totalBoxes||isScanned(s.scannedMask,boxIndex))return null
 s.scannedMask|=1<<boxIndex
 s.scannedBy[boxIndex]=sender
 s.splits.push({boxIndex,peerId:sender,peerName,time:s.elapsedTime})
 if(s.scannedMask===fullMask(s.totalBoxes))s.phase='done'
 return {event:'box_scanned',payload:{boxIndex,scannedMask:s.scannedMask,scannedByPeerId:sender,scannedByName:peerName,
  elapsedTime:s.elapsedTime,remainingCount:remaining(s)}}
}
export const snapshot=s=>({phase:s.phase,scannedMask:s.scannedMask,elapsedTime:s.elapsedTime,
 splits:s.splits.map(x=>({...x})),scannedBy:[...s.scannedBy],boatClock:s.boatClock})
export function readSnapshot(p,totalBoxes){
 if(!p||typeof p!=='object'||(p.phase!=='hunting'&&p.phase!=='done'))return null
 if(!Number.isInteger(p.scannedMask)||p.scannedMask<0||p.scannedMask>fullMask(totalBoxes))return null
 if(!Number.isFinite(p.elapsedTime)||!Number.isFinite(p.boatClock))return null
 if(!Array.isArray(p.scannedBy)||p.scannedBy.length!==totalBoxes)return null
 if(!Array.isArray(p.splits)||p.splits.length>totalBoxes)return null
 const splits=p.splits.map(x=>x&&Number.isInteger(x.boxIndex)&&x.boxIndex>=0&&x.boxIndex<totalBoxes&&Number.isFinite(x.time)
  ?{boxIndex:x.boxIndex,peerId:typeof x.peerId==='string'?x.peerId:'',peerName:typeof x.peerName==='string'?x.peerName.slice(0,16):'',time:x.time}:null)
 if(splits.includes(null))return null
 return {...p,splits,scannedBy:p.scannedBy.map(v=>typeof v==='string'?v:null)}
}
// Box times as durations between scans, the shape solo Signal Hunt reports.
export const durations=splits=>splits.map((x,i)=>x.time-(i?splits[i-1].time:0))

const hunts=new Map()
const route=name=>(m,net)=>hunts.get(net)?.[name]?.(m)
registerContractNetHandler('signal',{onLaunch:route('onLaunch'),onState:route('onState'),onEvent:route('onEvent'),
 onFinish:route('onFinish'),onAbort:route('onAbort'),onMemberLeft:route('onMemberLeft')})

// signal: the createSignal instance. net: the bridge instance. room: net37.
// world: {boats(t,dt)}. ui: {toast}. prepare(): bring the pilot into play.
export function createSignalNet({signal,net,room,world={},ui={},prepare=()=>{},launch=launchContract}){
 let host=null,beat=0,detached=0,lastRun=0
 const peers=roomPeers(room),{nameOf,seen}=peers
 const self=()=>room.id
 const toast=t=>ui.toast?.(t)

 function relayFor(contractId){
  const role=net.getContractNetRole(),run=net.getActiveNetRun()
  if(role==='solo'||!run||run.contractId!==contractId)return null
  if(role==='host'){host=huntState(contractId,run.runId);beat=0}
  else if(detached===run.runId)return null
  return adapter(net.isContractSpectator())
 }
 const adapter=spectator=>({spectator,nameOf,
  get self(){return self()},
  get host(){return net.getContractNetRole()==='host'},
  get hunters(){return net.getActiveNetRun()?.participants.length??1},
  claim(boxIndex){
   if(net.getContractNetRole()==='host')return decide(boxIndex,self())
   net.sendContractEvent('box_scan_claim',{boxIndex})
  },
  // This pilot quit (hangar, menu): stop following this run.
  leave(){const run=net.getActiveNetRun();if(net.getContractNetRole()==='client'&&run)detached=run.runId}})

 function decide(boxIndex,sender){
  if(!host)return false
  // A guest must be near the box the host sees; the host trusts itself.
  const at=sender!==self()?seen.get(sender):null,box=signal.state?.boxes[boxIndex]?.pos
  if(at&&box&&Math.hypot(at[0]-box.x,at[1]-box.y,at[2]-box.z)>CLAIM_REACH)return false
  const ev=huntClaim(host,boxIndex,sender,net.getActiveNetRun()?.participants??[],nameOf(sender))
  if(!ev){
   if(Number.isInteger(boxIndex)&&isScanned(host.scannedMask,boxIndex)){
    const by=host.scannedBy[boxIndex],p={boxIndex,scannedByPeerId:by,scannedByName:nameOf(by),target:sender}
    if(sender===self()){signal.deny(boxIndex);announce('box_already_scanned',p)}
    else net.sendContractEvent('box_already_scanned',p)
   }
   return false
  }
  net.sendContractEvent(ev.event,ev.payload)
  if(host.phase==='done'){
   signal.apply(snapshot(host))
   const metrics={time:host.elapsedTime,splits:durations(host.splits),scannedBy:[...host.scannedBy],
    scanNames:host.splits.map(x=>x.peerName)}
   signal.complete(metrics)
   return true
  }
  net.sendContractState(snapshot(host));beat=0
  signal.apply(snapshot(host))
  return true
 }
 function announce(event,p){
  const who=p.scannedByPeerId===self()?'Sen':p.scannedByName||'Pilot'
  if(event==='box_already_scanned'&&p.target===self())toast('Bu kutuyu '+who+' zaten taradı')
 }

 const handlers={
  onLaunch(m){detached=0;prepare();launch(m.contractId)},
  onState(m){
   const s=readSnapshot(m.payload,SIGNAL_SITES[m.contractId]?.length??0)
   if(!s||net.getContractNetRole()!=='client'||detached===m.runId)return
   // A late joiner watches: boxes, count and clock; no radar, no pings.
   if(!signal.active&&net.isContractSpectator()&&lastRun!==m.runId){
    lastRun=m.runId
    signal.start(m.contractId,{finish:()=>{},relay:adapter(true),viewer:true})
   }
   if(signal.active&&signal.state.id===m.contractId)signal.apply(s)
  },
  onEvent(m){
   const p=m.payload??{}
   if(net.getContractNetRole()==='host'){
    if(host&&m.event==='box_scan_claim')decide(p.boxIndex,m.senderId)
    return
   }
   if(m.event==='box_already_scanned'&&p.target===self()){signal.deny(p.boxIndex);announce(m.event,p)}
  },
  onFinish(){end()},
  onAbort(){end()},
  // A pilot leaving mid-scan takes only its own meter with it.
  onMemberLeft(){}
 }
 hunts.set(net,handlers)
 function end(){
  if(signal.active&&signal.relayed)signal.cancel()
  host=null
 }
 function update(dt){
  const role=net.getContractNetRole()
  if(role==='solo'){host=null;return}
  peers.track()
  if(role==='host'&&host){
   if(!signal.active||!signal.relayed){host=null;return}
   host.elapsedTime=host.boatClock=signal.state.time
   if((beat-=dt)<=0){beat=1/HUNT_HZ;net.sendContractState(snapshot(host))}
  }else if(role==='client'&&signal.active&&signal.relayed)world.boats?.(signal.state.time,dt)
 }
 return {relayFor,update,decide,get host(){return host},dispose:()=>hunts.delete(net),fmt:fmtTime}
}
