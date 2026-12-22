// Host-authoritative contract bridge for private rooms. The room (net37.js)
// only carries `contract:*` messages and reports role and member changes;
// everything about runs lives here.
//
//   contract:launch       host → all     {runId,contractId,contractType,hostStartTime,seed,participants}
//   contract:state        host → all     {runId,contractId,seq,time,payload}
//   contract:event        either way     {runId,contractId,event,senderId,payload}
//   contract:finish       host → all     {runId,contractId,failed,rank,metrics,participantIds}
//   contract:abort        host → all     {runId,contractId,reason}
//   contract:sync_status  host → joiner  {runId,contractId,contractType,t0}
// (`t` is the message type, so snapshot times travel as `time` and `t0`.)
//
// Mission modes plug in with registerContractNetHandler(type, handlers) and
// flip their entry in MP_READY once their own state sync exists.
import {CONTRACTS} from './contracts-balance.js'
import {progress} from './progress.js'
import {launchContract,abortActiveContract,activeContract,onContractStart,onContractEnd,setDestructionEnabled} from './contracts.js'

// One line per mode when its MP step lands.
export const MP_READY={cargo:true,signal:true,demo:true,defense:true}
export const ABORT_REASONS=['host_abort','host_left','error','disconnect']
export const NET_RANKS=['S','A','B','C','FAILED']
const KINDS=['launch','state','event','finish','abort','sync_status']
const FROM_HOST=['launch','state','finish','abort','sync_status']
const MAX_PARTICIPANTS=8,EVENT_MAX=32

const handlers=new Map()
// handlers: {onLaunch,onState,onEvent,onFinish,onAbort}, each (message, net), and
// onMemberLeft(peerId, net) on the host. Spectators get state, events and the
// end too, to draw a read-only view; net.isContractSpectator() tells them apart.
export function registerContractNetHandler(contractType,h){
 if(!(contractType in MP_READY))throw new Error('Unknown contract type '+contractType)
 handlers.set(contractType,h??{})
 return ()=>{if(handlers.get(contractType)===h)handlers.delete(contractType)}
}

const plain=v=>v!=null&&typeof v==='object'&&!Array.isArray(v)
const id=v=>typeof v==='string'&&v.length>0&&v.length<=64
const ids=v=>Array.isArray(v)&&v.length<=MAX_PARTICIPANTS&&v.every(id)
const count=v=>Number.isInteger(v)&&v>=0
const typeOf=contractId=>CONTRACTS.get(contractId)?.type??null

// The message as received, or null if any field is missing or malformed.
export function readContractMessage(d){
 if(!plain(d)||typeof d.t!=='string'||!d.t.startsWith('contract:'))return null
 const kind=d.t.slice(9)
 if(!KINDS.includes(kind)||!Number.isInteger(d.runId)||d.runId<1||!CONTRACTS.has(d.contractId))return null
 const m={kind,runId:d.runId,contractId:d.contractId}
 if(kind==='launch'||kind==='sync_status'){
  if(d.contractType!==typeOf(d.contractId))return null
  m.contractType=d.contractType
  if(kind==='sync_status')return Number.isFinite(d.t0??0)?m:null
  if(!Number.isFinite(d.hostStartTime)||!Number.isFinite(d.seed)||!ids(d.participants))return null
  return {...m,hostStartTime:d.hostStartTime,seed:d.seed,participants:[...d.participants]}
 }
 if(kind==='state')return count(d.seq)&&Number.isFinite(d.time)&&d.payload!==undefined?{...m,seq:d.seq,time:d.time,payload:d.payload}:null
 if(kind==='event'){
  if(typeof d.event!=='string'||!d.event||d.event.length>EVENT_MAX)return null
  return {...m,event:d.event,senderId:id(d.senderId)?d.senderId:'',payload:d.payload??null}
 }
 if(kind==='finish'){
  if(typeof d.failed!=='boolean'||!NET_RANKS.includes(d.rank)||!plain(d.metrics)||!ids(d.participantIds))return null
  return {...m,failed:d.failed,rank:d.rank,metrics:d.metrics,participantIds:[...d.participantIds]}
 }
 return ABORT_REASONS.includes(d.reason)?{...m,reason:d.reason}:null
}

// transport: {send(message,toPeerId?)} — without a peer id the host sends to
// every guest and a guest sends to the host. local: the contract and progress
// calls, swappable in tests. ui: {toast(text), spectating(text|null)}.
export function createContractNet({transport,local={},ui={},now=()=>Date.now(),random=Math.random}={}){
 const L={launch:launchContract,abort:abortActiveContract,active:activeContract,complete:(id,m)=>progress.completeContract(id,m),
  setDestruction:setDestructionEnabled,onStart:onContractStart,onEnd:onContractEnd,...local}
 let role='solo',self='',runs=0,run=null,spectator=false,quiet=false
 const members=[]
 const toast=t=>ui.toast?.(t),watch=t=>ui.spectating?.(t)
 const handler=type=>handlers.get(type)
 const call=(m,name,arg=m)=>{try{handler(m.contractType??typeOf(m.contractId))?.[name]?.(arg,api)}catch(e){console.error(e)}}
 const send=(kind,body,to)=>{try{transport?.send({t:'contract:'+kind,...body},to)}catch(e){console.error(e)}}

 function setSpectator(on){
  spectator=on
  watch(on?'Görev sürüyor — sonraki turu bekle':null)
 }
 // Drop the run on this peer: mission cleanup, then the city unlocked.
 function endLocal(m,stop){
  const r=run
  run=null
  if(r)call({...m,contractType:r.contractType},m.kind==='finish'?'onFinish':'onAbort')
  if(stop&&r&&L.active()===r.contractId){quiet=true;try{L.abort()}finally{quiet=false}}
  L.setDestruction(true)
  if(spectator)setSpectator(false)
 }

 // Host: a local launch, retry or abort becomes the room's run.
 const off=[
  L.onStart(({id:contractId})=>{if(role==='host'&&!quiet)sendContractLaunch(contractId)}),
  L.onEnd(r=>{
   if(role!=='host'||quiet||!run||r?.contractId!==run.contractId)return
   if(r.aborted)sendContractAbort('host_abort')
   else sendContractFinish(r)
  })]

 function sendContractLaunch(contractId,opts={}){
  if(role!=='host'||!CONTRACTS.has(contractId))return null
  const participants=[self,...(opts.participants??members)].filter(id).slice(0,MAX_PARTICIPANTS)
  run={runId:++runs,contractId,contractType:typeOf(contractId),participants,isParticipant:true,seq:0}
  send('launch',{runId:run.runId,contractId,contractType:run.contractType,hostStartTime:now(),
   seed:Number.isFinite(opts.seed)?opts.seed:Math.floor(random()*2**31),participants})
  return run.runId
 }
 function sendContractState(payload){
  if(role!=='host'||!run)return false
  send('state',{runId:run.runId,contractId:run.contractId,seq:++run.seq,time:now(),payload});return true
 }
 // Guests send intents to the host; the host sends authoritative events.
 function sendContractEvent(event,payload=null){
  if(role==='solo'||!run||run.spectating)return false
  send('event',{runId:run.runId,contractId:run.contractId,event,senderId:self,payload});return true
 }
 function sendContractFinish(r){
  if(role!=='host'||!run)return false
  const m={runId:run.runId,contractId:run.contractId,failed:!!r.failed,rank:r.failed?'FAILED':r.rank,
   metrics:plain(r.metrics)?r.metrics:{},participantIds:run.participants}
  send('finish',m);run=null;return true
 }
 function sendContractAbort(reason='host_abort'){
  if(role!=='host'||!run)return false
  send('abort',{runId:run.runId,contractId:run.contractId,reason:ABORT_REASONS.includes(reason)?reason:'error'})
  run=null;return true
 }

 // Every incoming contract message. `from` is 'host' on a guest, otherwise the
 // guest's peer id as the channel reports it (never the claimed senderId).
 function receive(d,from){
  try{
   const m=readContractMessage(d)
   if(!m||role==='solo')return false
   if(role==='host'){
    // Guests may only send intents for the current run.
    if(m.kind!=='event'||!run||m.runId!==run.runId||m.contractId!==run.contractId||!run.participants.includes(from))return false
    call({...m,contractType:run.contractType,senderId:from},'onEvent');return true
   }
   if(from!=='host')return false
   if(m.kind==='launch'){
    if(run&&m.runId<=run.runId)return false
    if(run)endLocal({kind:'abort',reason:'host_abort',runId:run.runId,contractId:run.contractId},true)
    const wired=handlers.has(m.contractType),isParticipant=m.participants.includes(self)
    run={runId:m.runId,contractId:m.contractId,contractType:m.contractType,participants:m.participants,isParticipant,lastSeq:-1,
     spectating:!isParticipant||!wired}
    if(run.spectating)setSpectator(true)
    else call(m,'onLaunch')
    return true
   }
   if(m.kind==='sync_status'){
    if(run&&run.runId===m.runId)return false
    if(run)endLocal({kind:'abort',reason:'host_abort',runId:run.runId,contractId:run.contractId},true)
    run={runId:m.runId,contractId:m.contractId,contractType:m.contractType,participants:[],isParticipant:false,lastSeq:-1,spectating:true}
    setSpectator(true);call(m,'onSync');return true
   }
   if(!run||m.runId!==run.runId||m.contractId!==run.contractId)return false
   if(m.kind==='state'){
    if(m.seq<=run.lastSeq)return false
    run.lastSeq=m.seq
    call({...m,contractType:run.contractType},'onState')
    return true
   }
   if(m.kind==='event'){call({...m,contractType:run.contractType},'onEvent');return true}
   if(m.kind==='finish'){
    const paid=!run.spectating&&m.participantIds.includes(self)
    endLocal(m,true)
    if(paid){const r=L.complete(m.contractId,m.metrics);if(ui.finished)ui.finished(r);else toast(r?.failed?'Görev başarısız':'Görev tamamlandı · '+(r?.rank??m.rank))}
    else toast('Görev bitti · '+m.rank)
    return true
   }
   endLocal(m,true)
   toast(m.reason==='host_left'?'Oda kurucusu ayrıldı — görev sona erdi':'Görev oda kurucusu tarafından iptal edildi')
   return true
  }catch(e){console.error(e);return false}
 }

 // Room lifecycle, reported by net37.js.
 function setRole(next,peerId='',why='leave'){
  const was=role
  if(next===was&&peerId===self)return
  if(run&&was!=='solo'){
   const reason=was==='client'&&why==='host_left'?'host_left':was==='client'&&why==='error'?'error':'disconnect'
   if(was==='host'&&next==='solo')send('abort',{runId:run.runId,contractId:run.contractId,reason:'host_left'})
   endLocal({kind:'abort',reason,runId:run.runId,contractId:run.contractId},true)
   if(reason==='host_left')toast('Oda kurucusu ayrıldı — görev sona erdi')
  }
  role=next;self=next==='solo'?'':peerId;members.length=0
  if(spectator)setSpectator(false)
 }
 function memberJoined(peerId){
  if(role!=='host'||!id(peerId))return
  if(!members.includes(peerId))members.push(peerId)
  if(run)send('sync_status',{runId:run.runId,contractId:run.contractId,contractType:run.contractType,t0:now()},peerId)
 }
 // A guest left: forget it, keep the run going for everyone else.
 function memberLeft(peerId){
  const i=members.indexOf(peerId);if(i>=0)members.splice(i,1)
  if(run?.participants)run.participants=run.participants.filter(p=>p!==peerId)
  if(run&&role==='host')call({kind:'leave',runId:run.runId,contractId:run.contractId,contractType:run.contractType},'onMemberLeft',peerId)
 }

 const api={
  receive,setRole,memberJoined,memberLeft,
  sendContractLaunch,sendContractState,sendContractEvent,sendContractFinish,sendContractAbort,
  getContractNetRole:()=>role,
  get self(){return self},
  isContractSpectator:()=>spectator,
  getActiveNetRun:()=>run&&{runId:run.runId,contractId:run.contractId,participants:[...run.participants],isParticipant:run.isParticipant},
  // Solo: every contract. In a room: the host only, and only wired modes.
  canLaunch:contractId=>role==='solo'||(role==='host'&&isContractMpReady(contractId,role)),
  dispose(){for(const f of off)f()}
 }
 return api
}

export function isContractMpReady(contractId,role='solo'){
 const type=typeOf(contractId)
 if(!type)return false
 return role==='solo'||MP_READY[type]===true
}

// The game's one bridge, for mission modes that only need to ask.
let bound=null
export const bindContractNet=net=>{bound=net;return net}
export const getContractNetRole=()=>bound?.getContractNetRole()??'solo'
export const isContractSpectator=()=>bound?.isContractSpectator()??false
export const getActiveNetRun=()=>bound?.getActiveNetRun()??null
export const sendContractLaunch=(id,opts)=>bound?.sendContractLaunch(id,opts)??null
export const sendContractState=payload=>bound?.sendContractState(payload)??false
export const sendContractEvent=(event,payload)=>bound?.sendContractEvent(event,payload)??false
export const sendContractFinish=result=>bound?.sendContractFinish(result)??false
export const sendContractAbort=reason=>bound?.sendContractAbort(reason)??false
