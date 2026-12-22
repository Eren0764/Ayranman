// Air Defense in a room. The host runs the whole simulation exactly as in
// solo (AI, spawns, waves, orbs, chain blasts, prism tethers, bosses, the
// tower shield) and streams compact snapshots; guests only draw them and
// send hit claims. Every peer keeps city destruction off while a run lives.
//
//   contract:state payload
//     {phase:'combat'|'breather', globalWave, sectorWave, remainingInWave, breatherT,
//      towerShield, maxTowerShield, projectedRank, kills, time,
//      enemies:[[id,typeCode,x,y,z,hpPct,flags]], orbs:[[id,x,y,z,vx,vy,vz]],
//      boss:null|{bossType,x,y,z,rotY,hp,maxHp,phase,state,weakMask,stunT,targetTelegraph}}
//   guest → host  contract:event hit_enemy {id,dmg,crit,hitId} · hit_orb {id,dmg,hitId} · hit_boss {partId,dmg,crit,hitId}
//   host → all    contract:event wave_start, wave_clear, enemy_kill, orb_intercept, prism_broken,
//                 chain_blast, boss_spawn, boss_phase, boss_weakspot_broken, boss_beam_telegraph,
//                 boss_stunned, boss_down, tower_hit
//
// Solo Air Defense never reaches this file: relayFor() returns null outside a room.
import {KINDS,BOSSES} from './defense38.js'
import {CONTRACTS,RANKS} from './contracts-balance.js'
import {registerContractNetHandler} from './contract-net.js'
import {launchContract,setDestructionEnabled} from './contracts.js'

export const DEFENSE_HZ=10
export const HITS=['hit_enemy','hit_orb','hit_boss']
// Hit ids remembered per guest, so a resent claim never lands twice.
export const SEEN_HITS=256

const num=Number.isFinite
const tuple=(t,n)=>Array.isArray(t)&&t.length===n&&t.every(num)
export function readSnapshot(p){
 if(!p||typeof p!=='object'||!['combat','breather'].includes(p.phase))return null
 for(const k of ['globalWave','sectorWave','remainingInWave','breatherT','towerShield','maxTowerShield','kills','time'])if(!num(p[k]))return null
 if(![...RANKS,'FAILED'].includes(p.projectedRank))return null
 if(!Array.isArray(p.enemies)||!p.enemies.every(t=>tuple(t,7)&&KINDS[t[1]]&&KINDS[t[1]]!=='orb'))return null
 if(!Array.isArray(p.orbs)||!p.orbs.every(t=>tuple(t,7)))return null
 const b=p.boss
 if(b!=null&&(typeof b!=='object'||!BOSSES[b.bossType]||!['x','y','z','rotY','hp','maxHp','phase','state','weakMask','stunT','targetTelegraph'].every(k=>num(b[k]))))return null
 return p
}
// Dedupe one guest's hit ids, forgetting the oldest past SEEN_HITS.
export function fresh(seen,peer,hitId){
 if(!Number.isInteger(hitId))return false
 let s=seen.get(peer)
 if(!s)seen.set(peer,s=new Set())
 if(s.has(hitId))return false
 s.add(hitId)
 if(s.size>SEEN_HITS)s.delete(s.values().next().value)
 return true
}

const crews=new Map()
const route=name=>(m,net)=>crews.get(net)?.[name]?.(m)
registerContractNetHandler('defense',{onLaunch:route('onLaunch'),onSync:route('onSync'),onState:route('onState'),onEvent:route('onEvent'),
 onFinish:route('onFinish'),onAbort:route('onAbort'),onMemberLeft:route('onMemberLeft')})

// defense: the createDefense instance. net: the bridge instance.
// prepare(): bring the pilot into play.
export function createDefenseNet({defense,net,prepare=()=>{},launch=launchContract}={}){
 let beat=0,hits=0,lastRun=0
 const seen=new Map()
 const isDefense=id=>CONTRACTS.get(id)?.type==='defense'

 function relayFor(contractId){
  const role=net.getContractNetRole(),r=net.getActiveNetRun()
  if(role==='solo'||!r||r.contractId!==contractId)return null
  if(role==='host'){beat=0;seen.clear()}
  return adapter(net.isContractSpectator())
 }
 const adapter=spectator=>({spectator,
  get host(){return net.getContractNetRole()==='host'},
  get crew(){return net.getActiveNetRun()?.participants.length??1},
  get self(){return net.self||null},
  event:(e,p)=>net.sendContractEvent(e,p),
  claim:(kind,p)=>{if(!spectator)net.sendContractEvent(kind,{...p,hitId:++hits})}})

 const handlers={
  onLaunch(m){prepare();launch(m.contractId)},
  // A late joiner entering a live run: the city locks before anything draws.
  onSync(m){if(isDefense(m.contractId))setDestructionEnabled(false)},
  onState(m){
   const s=readSnapshot(m.payload)
   if(!s||net.getContractNetRole()!=='client')return
   if(!defense.active&&net.isContractSpectator()&&lastRun!==m.runId){
    lastRun=m.runId
    defense.start(m.contractId,{finish:()=>{},relay:adapter(true),viewer:true})
   }
   if(defense.active&&defense.follow)defense.apply(s)
  },
  onEvent(m){
   const role=net.getContractNetRole()
   if(role==='host'){
    // The bridge already checked the run and that the sender is crew.
    if(HITS.includes(m.event)&&fresh(seen,m.senderId,m.payload?.hitId))defense.claim(m.event,m.payload,m.senderId)
   }else if(role==='client'&&defense.active&&defense.follow)defense.hear(m.event,m.payload)
  },
  onFinish(){end()},
  onAbort(){end()},
  // A guest who leaves takes nothing with it; the wave goes on.
  onMemberLeft(m){seen.delete(m?.peerId??m)}
 }
 crews.set(net,handlers)
 function end(){if(defense.active&&defense.relayed)defense.cancel()}

 return {relayFor,
  // Host: a snapshot every 1/DEFENSE_HZ s while a room run lives.
  update(dt){
   if(net.getContractNetRole()!=='host'||!defense.active||!defense.relayed)return
   if((beat-=dt)>0)return
   beat+=1/DEFENSE_HZ
   if(beat<0)beat=0
   const s=defense.snapshot()
   if(s)net.sendContractState(s)
  },
  // Room city hits are refused while any Air Defense run is live.
  get locked(){const r=net.getActiveNetRun();return !!r&&isDefense(r.contractId)},
  dispose:()=>crews.delete(net)}
}
