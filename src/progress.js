// Solo progression: credits, contract records and suit upgrades, kept in
// localStorage under one versioned key. Every read is validated, so missing,
// blocked or corrupted storage falls back to a fresh profile.
import {BALANCE,CONTRACTS,RANKS,TRACKS,MAX_LEVEL} from './contracts-balance.js'

export const STORAGE_KEY='ayranman.progress'
export const SCHEMA_VERSION=1
const MILESTONES=['B','A','S']
const order=rank=>RANKS.indexOf(rank)
const count=v=>Number.isFinite(v)&&v>=0?Math.floor(v):0
const metric=v=>Number.isFinite(v)&&v>=0?v:null

function freshRecord(){
 return {bestRank:null,bestTime:null,bestCollateral:null,bestShield:null,clears:0,firstCleared:false,
  unlockedMilestones:{B:false,A:false,S:false}}
}
export function defaults(){
 return {schemaVersion:SCHEMA_VERSION,credits:0,lifetimeCredits:0,stockSpec:false,records:{},
  upgrades:Object.fromEntries(TRACKS.map(t=>[t,0]))}
}
// Keep only known fields of the right type; anything else is dropped.
export function sanitize(raw){
 const s=defaults()
 if(!raw||typeof raw!=='object'||raw.schemaVersion!==SCHEMA_VERSION)return s
 s.credits=count(raw.credits)
 s.lifetimeCredits=Math.max(count(raw.lifetimeCredits),s.credits)
 s.stockSpec=raw.stockSpec===true
 for(const t of TRACKS){const v=raw.upgrades?.[t];if(Number.isInteger(v))s.upgrades[t]=Math.min(MAX_LEVEL,Math.max(0,v))}
 for(const id of CONTRACTS.keys()){
  const r=raw.records?.[id]
  if(!r||typeof r!=='object')continue
  const rec=freshRecord()
  rec.bestRank=RANKS.includes(r.bestRank)?r.bestRank:null
  rec.bestTime=metric(r.bestTime);rec.bestCollateral=metric(r.bestCollateral);rec.bestShield=metric(r.bestShield)
  rec.clears=count(r.clears);rec.firstCleared=r.firstCleared===true
  for(const m of MILESTONES)rec.unlockedMilestones[m]=r.unlockedMilestones?.[m]===true
  s.records[id]=rec
 }
 return s
}

const rankBy=(value,limits,lower)=>{
 for(const r of ['S','A','B'])if(lower?value<=limits[r]:value>=limits[r])return r
 return 'C'
}
// Returns 'S' | 'A' | 'B' | 'C' or 'FAILED'.
export function evaluateRank(contractId,metrics={}){
 const c=CONTRACTS.get(contractId)
 if(!c||!metrics||metrics.failed)return 'FAILED'
 if(c.type==='defense'){
  const shield=metrics.shield
  if(!Number.isFinite(shield)||shield<=0)return 'FAILED'
  return rankBy(shield,BALANCE.shield,false)
 }
 const time=metrics.time
 if(!Number.isFinite(time)||time<0)return 'FAILED'
 const byTime=rankBy(time,c.time,true)
 if(c.type!=='demo')return byTime
 const collateral=metrics.collateral
 if(!Number.isFinite(collateral)||collateral<0||collateral>c.fail)return 'FAILED'
 if(metrics.destroyed!=null&&!(metrics.destroyed>=c.targetPct))return 'FAILED'
 const byDamage=rankBy(collateral,c.collateral,true)
 return order(byTime)<order(byDamage)?byTime:byDamage
}
// Credits for one finished run against the record as it stood before it.
export function payout(contractId,rank,record=freshRecord()){
 const c=CONTRACTS.get(contractId),zero={basePay:0,firstClearBonus:0,milestoneBonus:0,total:0,milestones:[]}
 if(!c||!RANKS.includes(rank))return zero
 const {completion,firstClear,milestones}=BALANCE.payout
 const basePay=Math.round(completion[rank]*c.base)
 const firstClearBonus=record.firstCleared?0:Math.round(firstClear*c.base)
 const earned=MILESTONES.filter(m=>order(rank)>=order(m)&&!record.unlockedMilestones[m])
 const milestoneBonus=earned.reduce((n,m)=>n+Math.round(milestones[m]*c.base),0)
 return {basePay,firstClearBonus,milestoneBonus,total:basePay+firstClearBonus+milestoneBonus,milestones:earned}
}
export function multipliersFor(state){
 const out={}
 for(const t of TRACKS)out[t]=state.stockSpec?1:BALANCE.upgrades.tracks[t][state.upgrades[t]]
 return out
}
// The suit tuning a pilot flies with. Level 0 (or Stock Spec) returns the
// suit itself, so the base flight and destruction feel stay untouched.
export function tuneKit(base,m){
 if(m.boost===1&&m.speed===1&&m.weapon===1)return base
 return {...base,cruise:base.cruise*m.speed,boost:base.boost*m.speed,damage:base.damage*m.weapon,
  charge:base.charge/m.boost,refill:m.boost}
}

export function createProgress(storage=null){
 const store=()=>{try{return storage??globalThis.localStorage??null}catch{return null}}
 let state=load()
 function load(){
  try{const text=store()?.getItem(STORAGE_KEY);return sanitize(text?JSON.parse(text):null)}
  catch{return defaults()}
 }
 function save(){
  try{store()?.setItem(STORAGE_KEY,JSON.stringify(state));return true}catch{return false}
 }
 const record=id=>state.records[id]??freshRecord()
 return {
  get state(){return structuredClone(state)},
  get credits(){return state.credits},
  record:id=>structuredClone(record(id)),
  getSuitMultipliers:()=>multipliersFor(state),
  evaluateRank,
  completeContract(contractId,metrics={}){
   const c=CONTRACTS.get(contractId)
   const rank=evaluateRank(contractId,metrics),failed=rank==='FAILED'
   const before=record(contractId),pay=failed?payout(null):payout(contractId,rank,before)
   let isNewBest=false
   if(c&&!failed){
    const rec=structuredClone(before)
    const better=(a,b,lower)=>b==null||(lower?a<b:a>b)
    const time=metrics.time,collateral=metrics.collateral,shield=metrics.shield
    isNewBest=rec.bestRank==null||order(rank)>order(rec.bestRank)||
     (rank===rec.bestRank&&(c.type==='defense'?better(shield,rec.bestShield,false):better(time,rec.bestTime,true)))
    if(rec.bestRank==null||order(rank)>order(rec.bestRank))rec.bestRank=rank
    if(Number.isFinite(time)&&better(time,rec.bestTime,true))rec.bestTime=time
    if(Number.isFinite(collateral)&&better(collateral,rec.bestCollateral,true))rec.bestCollateral=collateral
    if(Number.isFinite(shield)&&better(shield,rec.bestShield,false))rec.bestShield=shield
    rec.clears++;rec.firstCleared=true
    for(const m of pay.milestones)rec.unlockedMilestones[m]=true
    state.records[contractId]=rec
    state.credits+=pay.total;state.lifetimeCredits+=pay.total
    save()
   }
   const {milestones,...breakdown}=pay
   return {contractId,title:c?.title??contractId,type:c?.type??null,rank,failed,isNewBest,
    metrics:{...metrics},payout:breakdown,milestones,credits:state.credits}
  },
  purchaseUpgrade(trackId){
   if(!TRACKS.includes(trackId))return {ok:false,reason:'unknown'}
   const level=state.upgrades[trackId]
   if(level>=MAX_LEVEL)return {ok:false,reason:'max',level,credits:state.credits}
   const cost=BALANCE.upgrades.costs[level]
   if(state.credits<cost)return {ok:false,reason:'funds',level,cost,credits:state.credits}
   state.credits-=cost;state.upgrades[trackId]=level+1;save()
   return {ok:true,level:level+1,cost,credits:state.credits}
  },
  setStockSpec(enabled){state.stockSpec=!!enabled;save();return state.stockSpec},
  resetProgress(){state=defaults();save();return structuredClone(state)},
  // For tests and tools: grant credits without a contract.
  grant(n){state.credits+=count(n);state.lifetimeCredits+=count(n);save();return state.credits}
 }
}

// The game's profile, bound to the browser's localStorage.
export const progress=createProgress()
export const getSuitMultipliers=()=>progress.getSuitMultipliers()
export const completeContract=(id,metrics)=>progress.completeContract(id,metrics)
export const purchaseUpgrade=id=>progress.purchaseUpgrade(id)
export const setStockSpec=on=>progress.setStockSpec(on)
export const resetProgress=()=>progress.resetProgress()
