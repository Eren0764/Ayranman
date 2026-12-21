// Precision Demolition as a crew job in a room. Hits already travel through
// the room's city-damage channel (net37 'dmg': every breakAt by any pilot,
// sent once, replayed once on every other screen), so each screen's city
// takes the same hits. The host measures its own voxel grid with the solo
// rules and is the only one that clears, fails or ranks the run; guests
// draw the host's numbers.
//
//   contract:state payload {phase:'demolishing',elapsedTime,resetGeneration,targetPcts,protectedPcts,collateralPct,projectedRank}
//   contract:event  host → all  protected_hit {buildingIndex,pct,collateralPct}   (at most every ALERT_GAP s)
//
// Solo Demolition never reaches this file: relayFor() returns null outside a room.
import {DEMO_SITES,projectedRank} from './demo38.js'
import {CONTRACTS,RANKS} from './contracts-balance.js'
import {registerContractNetHandler} from './contract-net.js'
import {launchContract} from './contracts.js'

export const DEMO_HZ=5,ALERT_GAP=.35
// Hits from the room are dropped this long after a launch, so shots fired
// at the old city cannot land on the freshly restored one.
export const RESET_HOLD=.6
// Margin around a contract lot inside which a hit counts as on the site.
const SITE_PAD=3
const PHASES=['demolishing','done','failed']
const pct=v=>Number.isFinite(v)&&v>=0&&v<=100

export function snapshotOf(state,runId,rank){
 return {phase:'demolishing',elapsedTime:state.done??state.time,resetGeneration:runId,
  targetPcts:state.targets.map(s=>+s.pct.toFixed(2)),protectedPcts:state.protected.map(s=>+s.pct.toFixed(2)),
  collateralPct:+state.collateral.toFixed(2),projectedRank:rank}
}
export function readSnapshot(p,contractId){
 const site=DEMO_SITES[contractId]
 if(!site||!p||typeof p!=='object'||!PHASES.includes(p.phase))return null
 if(!Number.isFinite(p.elapsedTime)||!Number.isInteger(p.resetGeneration))return null
 if(!Array.isArray(p.targetPcts)||p.targetPcts.length!==site.targets.length||!p.targetPcts.every(pct))return null
 if(!Array.isArray(p.protectedPcts)||p.protectedPcts.length!==site.protected.length||!p.protectedPcts.every(pct))return null
 if(!pct(p.collateralPct)||![...RANKS,'FAILED'].includes(p.projectedRank))return null
 return {...p,targetPcts:[...p.targetPcts],protectedPcts:[...p.protectedPcts]}
}
// Is a hit at p with radius r on (or next to) one of the contract's lots?
export function onSite(contractId,towers,p,r=0){
 const site=DEMO_SITES[contractId]
 if(!site||!p)return false
 const ids=[...site.targets,...site.protected]
 return towers.some(t=>ids.includes(t.id)&&Math.abs(p[0]-t.x)<=t.w/2+r+SITE_PAD&&Math.abs(p[2]-t.z)<=t.d/2+r+SITE_PAD&&p[1]<=t.top+r+SITE_PAD)
}
// A rising protected lot, at most once per ALERT_GAP: returns the lot index
// to announce, or -1.
export function alertCheck(last,now,gate){
 let hit=-1
 now.forEach((v,i)=>{if(v>(last[i]??0)+1e-6&&hit<0)hit=i})
 if(hit<0||gate.wait>0)return -1
 gate.wait=ALERT_GAP
 return hit
}

const crews=new Map()
const route=name=>(m,net)=>crews.get(net)?.[name]?.(m)
registerContractNetHandler('demo',{onLaunch:route('onLaunch'),onState:route('onState'),onEvent:route('onEvent'),
 onFinish:route('onFinish'),onAbort:route('onAbort'),onMemberLeft:route('onMemberLeft')})

// demo: the createDemo instance. net: the bridge instance. towers(): the
// city's lots. ui: {toast}. prepare(): bring the pilot into play.
export function createDemoNet({demo,net,towers=()=>[],ui={},prepare=()=>{},launch=launchContract,projected=s=>projectedRank(s.id,s.done??s.time,s.collateral)}={}){
 let hosting=false,beat=0,hold=0,last=[],sent=null,detached=0,lastRun=0,said=0
 const gate={wait:0}
 const toast=t=>ui.toast?.(t)
 const run=()=>{const r=net.getActiveNetRun();return r&&CONTRACTS.get(r.contractId)?.type==='demo'?r:null}

 function relayFor(contractId){
  const role=net.getContractNetRole(),r=net.getActiveNetRun()
  if(role==='solo'||!r||r.contractId!==contractId)return null
  hold=RESET_HOLD
  if(role==='host'){hosting=true;beat=0;last=[];sent=null;gate.wait=0}
  else if(detached===r.runId)return null
  return adapter(net.isContractSpectator())
 }
 const adapter=spectator=>({spectator,
  get host(){return net.getContractNetRole()==='host'},
  get crew(){return net.getActiveNetRun()?.participants.length??1},
  leave(){const r=net.getActiveNetRun();if(net.getContractNetRole()==='client'&&r)detached=r.runId}})

 const handlers={
  onLaunch(m){detached=0;prepare();launch(m.contractId)},
  onState(m){
   const s=readSnapshot(m.payload,m.contractId)
   if(!s||net.getContractNetRole()!=='client'||detached===m.runId)return
   // A late joiner watches: its city already has the room's hits.
   if(!demo.active&&net.isContractSpectator()&&lastRun!==m.runId){
    lastRun=m.runId
    demo.start(m.contractId,{finish:()=>{},relay:adapter(true),viewer:true})
   }
   if(demo.active&&demo.relayed&&demo.state.id===m.contractId)demo.apply(s)
  },
  onEvent(m){
   if(net.getContractNetRole()!=='client'||m.event!=='protected_hit')return
   const i=m.payload?.buildingIndex
   if(!Number.isInteger(i)||!demo.active||!demo.relayed)return
   demo.alert(i)
   // A team warning, never naming who fired; at most every 3 s.
   if(said<=0){said=3;toast('Korunan yapı hasar aldı — mavi bölgeye ateş etme')}
  },
  onFinish(){end()},
  onAbort(){end()},
  // A pilot who leaves takes nothing with it: the lots keep their damage.
  onMemberLeft(){}
 }
 crews.set(net,handlers)
 function end(){
  if(demo.active&&demo.relayed)demo.cancel()
  hosting=false
 }

 // Host: heartbeat, plus an immediate state when a target clears or the
 // projected rank moves, and a throttled alert when a protected lot rises.
 function update(dt){
  hold=Math.max(0,hold-dt);gate.wait=Math.max(0,gate.wait-dt);said=Math.max(0,said-dt)
  if(net.getContractNetRole()!=='host'||!hosting)return
  if(!demo.active||!demo.relayed){hosting=false;return}
  const s=demo.state,r=net.getActiveNetRun()
  const snap=snapshotOf(s,r?.runId??0,projected(s))
  const guard=snap.protectedPcts
  const i=alertCheck(last,guard,gate)
  if(i>=0)net.sendContractEvent('protected_hit',{buildingIndex:i,pct:guard[i],collateralPct:snap.collateralPct})
  last=guard
  const c=CONTRACTS.get(s.id)
  const key=snap.targetPcts.map(v=>v>=c.targetPct?1:0).join('')+snap.projectedRank
  if(key!==sent||(beat-=dt)<=0){sent=key;beat=1/DEMO_HZ;net.sendContractState(snap)}
 }

 return {relayFor,update,
  // A spectator's own shots never touch the contract's lots.
  lockout:p=>{const r=run();return !!r&&net.getContractNetRole()!=='solo'&&net.isContractSpectator()&&onSite(r.contractId,towers(),p.toArray?p.toArray():p,0)},
  // Host: hits on the site from anyone who is not on the crew are refused.
  acceptHit(peerId,e){
   const r=run()
   if(!r||net.getContractNetRole()!=='host'||r.participants.includes(peerId))return true
   return !onSite(r.contractId,towers(),e.p,e.r)
  },
  // Room hits that left before this screen restored the site.
  get holding(){return hold>0&&!!run()},
  dispose:()=>crews.delete(net)}
}
