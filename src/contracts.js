// Contract registry and the shared destruction gate.
// Each contract mode (cargo, signal, demo, defense) registers a launcher here;
// the board and the storage code never change when a new mode arrives.
import {CONTRACTS} from './contracts-balance.js'
import {progress} from './progress.js'

let destruction=true
// While false, hits on the city may flash and spark but never edit geometry,
// detach chunks, leave rubble, collapse buildings or reach the room.
export function setDestructionEnabled(enabled){destruction=enabled!==false;return destruction}
export function isDestructionEnabled(){return destruction}

const launchers=new Map(),starts=new Set(),ends=new Set()
let active=null

export function registerContractLauncher(contractId,launchFn){
 if(!CONTRACTS.has(contractId))throw new Error('Unknown contract '+contractId)
 if(typeof launchFn!=='function')throw new TypeError('launchFn must be a function')
 launchers.set(contractId,launchFn)
 return ()=>{if(launchers.get(contractId)===launchFn)launchers.delete(contractId)}
}
export const hasContractLauncher=id=>launchers.has(id)
export const activeContract=()=>active?.id??null
const subscribe=(set,fn)=>{set.add(fn);return ()=>set.delete(fn)}
export const onContractStart=fn=>subscribe(starts,fn)
export const onContractEnd=fn=>subscribe(ends,fn)
const emit=(set,value)=>{for(const fn of [...set]){try{fn(value)}catch(e){console.error(e)}}}

// A launcher receives {id, contract, finish(metrics), abort()} and may return
// a cleanup function, called once whichever way the run ends.
export function launchContract(contractId){
 const launch=launchers.get(contractId)
 if(!launch)return false
 if(active)abortActiveContract()
 const run={id:contractId,cleanup:null}
 active=run
 const done=summary=>{
  if(active!==run)return null
  active=null
  try{run.cleanup?.()}catch(e){console.error(e)}
  setDestructionEnabled(true)
  emit(ends,summary)
  return summary
 }
 const ctx={id:contractId,contract:CONTRACTS.get(contractId),
  finish:metrics=>active===run?done(progress.completeContract(contractId,metrics)):null,
  abort:()=>done({contractId,aborted:true})}
 emit(starts,{id:contractId,contract:ctx.contract})
 try{const cleanup=launch(ctx);if(typeof cleanup==='function')run.cleanup=cleanup}
 catch(e){console.error(e);ctx.abort();return false}
 return true
}
// Leaving for the hangar or menu ends any run and puts destruction back on.
export function abortActiveContract(){
 if(active){const run=active;active=null;try{run.cleanup?.()}catch(e){console.error(e)};emit(ends,{contractId:run.id,aborted:true})}
 setDestructionEnabled(true)
}
