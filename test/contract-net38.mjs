// Contract bridge for rooms: roles, host authority, validation, run ids and
// sequence numbers, the MP-ready gate, late joiners as spectators, and every
// way out of a room putting destruction back on. Mock transports only.
import {strict as assert} from 'node:assert'
import {BALANCE} from '../src/contracts-balance.js'
import {createContractNet,registerContractNetHandler,isContractMpReady,readContractMessage,MP_READY} from '../src/contract-net.js'
import {registerContractLauncher,launchContract,isDestructionEnabled,setDestructionEnabled,activeContract} from '../src/contracts.js'

// A peer's own contract state, so three peers can share one process.
function fakeLocal(){
 let active=null
 const starts=new Set(),ends=new Set(),sub=(s,f)=>{s.add(f);return ()=>s.delete(f)}
 const L={destruction:true,completes:[],
  launch(id){if(active)L.abort();active=id;for(const f of [...starts])f({id});return true},
  abort(){if(active){const id=active;active=null;for(const f of [...ends])f({contractId:id,aborted:true})}L.destruction=true},
  win(rank='A',metrics={shield:70}){const id=active;active=null;L.destruction=true;for(const f of [...ends])f({contractId:id,failed:false,rank,metrics})},
  active:()=>active,complete:(id,m)=>{L.completes.push([id,m]);return {rank:'A'}},
  setDestruction:v=>(L.destruction=v!==false),onStart:f=>sub(starts,f),onEnd:f=>sub(ends,f)}
 return L
}
// Star room: the host reaches every guest, a guest reaches only the host.
function room(){
 const peers=new Map(),log=[]
 const wire=m=>JSON.parse(JSON.stringify(m))
 function add(id,local=fakeLocal()){
  const toasts=[],pill=[]
  const net=createContractNet({local,ui:{toast:t=>toasts.push(t),spectating:t=>pill.push(t)},transport:{send(m,to){
   log.push({from:id,to,m})
   if(id==='host'){for(const [pid,p] of peers)if(pid!=='host'&&(!to||to===pid))p.net.receive(wire(m),'host')}
   else peers.get('host')?.net.receive(wire(m),id)
  }}})
  const p={id,net,local,toasts,pill};peers.set(id,p);return p
 }
 return {add,peers,log,last:(to,kind)=>log.filter(x=>(!to||x.to===to||!x.to)&&x.m.t==='contract:'+kind).at(-1)?.m}
}
const ids=BALANCE.contracts.map(c=>c.id)

// Solo: all thirteen launch, nothing is sent.
{
 const r=room(),solo=r.add('solo')
 assert.equal(solo.net.getContractNetRole(),'solo')
 assert.equal(ids.length,13)
 assert.ok(ids.every(id=>solo.net.canLaunch(id)&&isContractMpReady(id)))
 solo.local.launch('cargo_harbor');solo.local.win()
 assert.equal(r.log.length,0,'solo runs stay off the wire')
 assert.equal(solo.net.sendContractLaunch('cargo_harbor'),null)
 assert.equal(solo.net.sendContractState({}),false)
 solo.net.dispose()
}

// The gate: in a room nothing launches until a mode is marked ready.
{
 MP_READY.cargo=false;MP_READY.signal=false;MP_READY.demo=false;MP_READY.defense=false
 const r=room(),host=r.add('host'),guest=r.add('g1')
 host.net.setRole('host','host');guest.net.setRole('client','g1')
 assert.equal(host.net.getContractNetRole(),'host');assert.equal(guest.net.getContractNetRole(),'client')
 assert.ok(ids.every(id=>!host.net.canLaunch(id)&&!guest.net.canLaunch(id)))
 assert.ok(ids.every(id=>!isContractMpReady(id,'host')))
 MP_READY.cargo=true
 assert.deepEqual(ids.filter(id=>host.net.canLaunch(id)),['cargo_harbor','cargo_express','cargo_storm'])
 assert.ok(ids.every(id=>!guest.net.canLaunch(id)),'guests never launch')
 MP_READY.cargo=false;MP_READY.signal=true;MP_READY.demo=true;MP_READY.defense=true
}

// Validation: unknown ids, wrong types and junk never throw and never apply.
for(const bad of [null,'x',42,[],{},{t:'chat'},{t:'contract:launch'},{t:'contract:nope',runId:1,contractId:'cargo_harbor'},
 {t:'contract:launch',runId:1,contractId:'cargo_mars',contractType:'cargo',hostStartTime:1,seed:1,participants:[]},
 {t:'contract:launch',runId:1,contractId:'cargo_harbor',contractType:'signal',hostStartTime:1,seed:1,participants:[]},
 {t:'contract:launch',runId:0,contractId:'cargo_harbor',contractType:'cargo',hostStartTime:1,seed:1,participants:[]},
 {t:'contract:launch',runId:1,contractId:'cargo_harbor',contractType:'cargo',hostStartTime:1,seed:1,participants:'all'},
 {t:'contract:state',runId:1,contractId:'cargo_harbor',seq:-1,time:1,payload:{}},
 {t:'contract:finish',runId:1,contractId:'cargo_harbor',failed:'no',rank:'S',metrics:{},participantIds:[]},
 {t:'contract:finish',runId:1,contractId:'cargo_harbor',failed:false,rank:'Z',metrics:{},participantIds:[]},
 {t:'contract:abort',runId:1,contractId:'cargo_harbor',reason:'bored'},
 {t:'contract:event',runId:1,contractId:'cargo_harbor',event:''}]){
 assert.equal(readContractMessage(bad),null)
}
{
 const r=room(),guest=r.add('g1');guest.net.setRole('client','g1')
 assert.equal(guest.net.receive({get t(){throw new Error('x')}},'host'),false,'a throwing payload is swallowed')
 assert.equal(guest.net.getActiveNetRun(),null)
}

// A full run: launch, state in order, events, finish with payouts.
MP_READY.cargo=true
const seen=[]
const off=registerContractNetHandler('cargo',{
 onLaunch:m=>seen.push('launch '+m.runId),onState:m=>seen.push('state '+m.seq),
 onEvent:(m,net)=>seen.push(net.getContractNetRole()+' event '+m.event+' '+m.senderId),
 onFinish:m=>seen.push('finish '+m.rank),onAbort:m=>seen.push('abort '+m.reason)})
{
 const r=room(),host=r.add('host'),g1=r.add('g1'),g2=r.add('g2')
 host.net.setRole('host','host');g1.net.setRole('client','g1');g2.net.setRole('client','g2')
 host.net.memberJoined('g1');host.net.memberJoined('g2')
 assert.equal(r.last(null,'sync_status'),undefined,'no run, no sync')
 host.local.launch('cargo_harbor')
 const launch=r.last(null,'launch')
 assert.deepEqual(Object.keys(launch).sort(),['contractId','contractType','hostStartTime','participants','runId','seed','t'])
 assert.deepEqual(launch.participants,['host','g1','g2'])
 assert.equal(launch.runId,1)
 assert.deepEqual(g1.net.getActiveNetRun(),{runId:1,contractId:'cargo_harbor',participants:['host','g1','g2'],isParticipant:true})
 assert.equal(g1.net.isContractSpectator(),false)

 // Only the host is an authority.
 assert.equal(host.net.receive({...launch,runId:9},'g1'),false,'host ignores a guest launch')
 assert.equal(host.net.receive({t:'contract:abort',runId:1,contractId:'cargo_harbor',reason:'host_abort'},'g1'),false)
 assert.equal(host.net.receive({t:'contract:finish',runId:1,contractId:'cargo_harbor',failed:false,rank:'S',metrics:{},participantIds:['g1']},'g1'),false)
 assert.equal(g1.net.receive({...launch,runId:2},'g2'),false,'guest ignores a peer posing as host')
 assert.equal(g1.net.receive({t:'contract:abort',runId:1,contractId:'cargo_harbor',reason:'host_abort'},'g2'),false)
 assert.equal(g1.net.getActiveNetRun().runId,1)
 assert.equal(g1.net.sendContractLaunch('cargo_harbor'),null,'guests cannot launch')
 assert.equal(g1.net.sendContractFinish({rank:'S'}),false);assert.equal(g1.net.sendContractAbort(),false)

 // Snapshots: newer only; stale run ids are dropped.
 seen.length=0
 host.net.sendContractState({x:1});host.net.sendContractState({x:2})
 const s2=r.last(null,'state')
 assert.equal(g1.net.receive({...s2,seq:1},'host'),false,'out of order')
 assert.equal(g1.net.receive(s2,'host'),false,'duplicate')
 assert.equal(g1.net.receive({...s2,seq:9,runId:7},'host'),false,'other run')
 assert.equal(g1.net.receive({...s2,seq:9},'host'),true)
 assert.deepEqual(seen.filter(x=>x.startsWith('state')),['state 1','state 1','state 2','state 2','state 9'])

 // Guest intents reach the host with the channel's id, not the claimed one.
 seen.length=0
 g1.net.sendContractEvent('pickup',{crate:2})
 assert.deepEqual(seen,['host event pickup g1'])
 assert.equal(host.net.receive({t:'contract:event',runId:9,contractId:'cargo_harbor',event:'pickup',senderId:'g1'},'g1'),false,'stale event')
 seen.length=0
 host.net.sendContractEvent('crate_lost',{crate:2})
 assert.deepEqual(seen,['client event crate_lost host','client event crate_lost host'])

 // Retry: a new run id; packets of the old run no longer apply.
 host.local.launch('cargo_harbor')
 assert.equal(r.last(null,'abort').reason,'host_abort')
 assert.equal(g1.net.getActiveNetRun().runId,2)
 assert.equal(g1.net.receive({...s2,seq:99},'host'),false,'run 1 state after the retry')
 assert.equal(g1.net.receive({...launch},'host'),false,'old launch replayed')

 // A guest drops out mid-run: the run goes on without it.
 g2.local.setDestruction(false)
 g2.net.setRole('solo','','leave');host.net.memberLeft('g2')
 assert.equal(g2.net.getActiveNetRun(),null);assert.equal(g2.local.destruction,true)
 assert.equal(g2.net.getContractNetRole(),'solo')
 assert.deepEqual(host.net.getActiveNetRun().participants,['host','g1'])
 assert.equal(host.local.active(),'cargo_harbor','host keeps flying')

 // Finish: participants record their own result once.
 seen.length=0
 host.local.win('A',{time:80})
 const fin=r.last(null,'finish')
 assert.deepEqual(fin.participantIds,['host','g1'])
 assert.deepEqual(g1.local.completes,[['cargo_harbor',{time:80}]])
 assert.deepEqual(g2.local.completes,[])
 assert.deepEqual(seen,['finish A'])
 assert.equal(g1.net.getActiveNetRun(),null);assert.equal(host.net.getActiveNetRun(),null)
 assert.equal(g1.net.receive(fin,'host'),false,'a finish replayed pays nothing')
 assert.equal(g1.local.completes.length,1)
}

// Late joiner: told a run is on, waits as a spectator, earns nothing.
{
 const r=room(),host=r.add('host'),g1=r.add('g1'),late=r.add('late')
 host.net.setRole('host','host');g1.net.setRole('client','g1');host.net.memberJoined('g1')
 host.local.launch('cargo_express')
 late.net.setRole('client','late');host.net.memberJoined('late')
 const sync=r.last('late','sync_status')
 assert.ok(sync&&r.log.at(-1).to==='late','sync_status goes to the joiner only')
 assert.equal(late.net.isContractSpectator(),true)
 assert.equal(late.pill.at(-1),'Görev sürüyor — sonraki turu bekle')
 assert.equal(late.net.getActiveNetRun().isParticipant,false)
 assert.equal(late.net.sendContractEvent('pickup'),false,'spectators send no intents')
 assert.equal(host.net.receive({t:'contract:event',runId:1,contractId:'cargo_express',event:'pickup',senderId:'late'},'late'),false)
 host.local.win('S',{time:50})
 assert.deepEqual(late.local.completes,[],'no payout for a run it did not fly')
 assert.equal(g1.local.completes.length,1)
 assert.equal(late.net.isContractSpectator(),false);assert.equal(late.pill.at(-1),null)
 // The next run includes it.
 host.local.launch('cargo_express')
 assert.deepEqual(r.last(null,'launch').participants,['host','g1','late'])
 assert.equal(late.net.isContractSpectator(),false)
 // Host abort clears everyone.
 late.local.setDestruction(false);g1.local.setDestruction(false)
 host.local.abort()
 assert.equal(r.last(null,'abort').reason,'host_abort')
 assert.ok([host,g1,late].every(p=>p.net.getActiveNetRun()===null&&p.local.destruction===true))
 // A late joiner who sees the run abort leaves spectator mode too.
 host.local.launch('cargo_storm')
 const l2=r.add('l2');l2.net.setRole('client','l2');host.net.memberJoined('l2')
 assert.equal(l2.net.isContractSpectator(),true)
 host.local.abort()
 assert.equal(l2.net.isContractSpectator(),false);assert.equal(l2.net.getActiveNetRun(),null)
}

// A guest of an older build with no handler for the mode only watches.
{
 MP_READY.signal=true
 const r=room(),host=r.add('host'),g1=r.add('g1')
 host.net.setRole('host','host');g1.net.setRole('client','g1');host.net.memberJoined('g1')
 host.local.launch('signal_short')
 assert.equal(g1.net.isContractSpectator(),true)
 host.local.win('B',{time:200})
 assert.deepEqual(g1.local.completes,[])
 MP_READY.signal=true
}

// Host leaves or drops: guests end the run, unlock the city and go solo.
{
 const r=room(),host=r.add('host'),g1=r.add('g1')
 host.net.setRole('host','host');g1.net.setRole('client','g1');host.net.memberJoined('g1')
 host.local.launch('cargo_harbor')
 g1.local.setDestruction(false)
 seen.length=0
 g1.net.setRole('solo','','host_left')
 assert.equal(g1.net.getContractNetRole(),'solo');assert.equal(g1.net.getActiveNetRun(),null)
 assert.equal(g1.local.destruction,true)
 assert.deepEqual(seen,['abort host_left'])
 assert.equal(g1.toasts.at(-1),'Oda kurucusu ayrıldı — görev sona erdi')
 // The host's own leave aborts its run, says so, and unlocks its city.
 host.local.setDestruction(false)
 host.net.setRole('solo','','leave')
 assert.equal(r.log.at(-1).m.reason,'host_left')
 assert.equal(host.local.active(),null);assert.equal(host.local.destruction,true)
 assert.equal(host.net.getActiveNetRun(),null)
}

// With the real contract registry: an Air Defense style lock is released.
{
 const r=room(),host=r.add('host'),guest=r.add('g1',{})
 let cleaned=0
 const unreg=registerContractLauncher('cargo_harbor',()=>{setDestructionEnabled(false);return ()=>cleaned++})
 const unhook=registerContractNetHandler('cargo',{onLaunch:()=>launchContract('cargo_harbor')})
 host.net.setRole('host','host');guest.net.setRole('client','g1');host.net.memberJoined('g1')
 host.local.launch('cargo_harbor')
 assert.equal(activeContract(),'cargo_harbor');assert.equal(isDestructionEnabled(),false)
 guest.net.setRole('solo','','host_left')
 assert.equal(activeContract(),null);assert.equal(isDestructionEnabled(),true);assert.equal(cleaned,1)
 // Same through an error drop and an abort message.
 guest.net.setRole('client','g1');host.net.memberJoined('g1')
 host.local.launch('cargo_harbor')
 assert.equal(isDestructionEnabled(),false)
 guest.net.setRole('solo','','error')
 assert.equal(isDestructionEnabled(),true);assert.equal(cleaned,2)
 guest.net.setRole('client','g1');host.net.memberJoined('g1')
 host.local.launch('cargo_harbor');assert.equal(isDestructionEnabled(),false)
 host.local.abort()
 assert.equal(isDestructionEnabled(),true);assert.equal(activeContract(),null);assert.equal(cleaned,3)
 unhook();unreg();guest.net.dispose()
}
off()
MP_READY.cargo=true
assert.deepEqual(MP_READY,{cargo:true,signal:true,demo:true,defense:true},'every mode is room-ready')
console.log('contract-net38 ok')
