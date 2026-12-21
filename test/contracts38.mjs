// Contract ranks, credit payouts, the upgrade economy, saved-profile safety,
// the launcher registry and the destruction gate.
import {strict as assert} from 'node:assert'
import {readFileSync} from 'node:fs'
import {BALANCE,CONTRACTS,TRACKS} from '../src/contracts-balance.js'
import {createProgress,evaluateRank,payout,tuneKit,STORAGE_KEY,SCHEMA_VERSION} from '../src/progress.js'
import {setDestructionEnabled,isDestructionEnabled,registerContractLauncher,launchContract,
 abortActiveContract,activeContract,onContractStart,onContractEnd,hasContractLauncher} from '../src/contracts.js'

const memory=(text)=>{const m=new Map(text==null?[]:[[STORAGE_KEY,text]]);return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),dump:()=>m.get(STORAGE_KEY)}}
const blocked={getItem(){throw new Error('denied')},setItem(){throw new Error('denied')}}

assert.equal(CONTRACTS.size,13)
assert.deepEqual([...new Set(BALANCE.contracts.map(c=>c.type))],['cargo','signal','demo','defense'])

// Time ranks: cargo and signal.
assert.equal(evaluateRank('cargo_harbor',{time:75}),'S')
assert.equal(evaluateRank('cargo_harbor',{time:75.1}),'A')
assert.equal(evaluateRank('cargo_harbor',{time:140}),'B')
assert.equal(evaluateRank('cargo_harbor',{time:141}),'C')
assert.equal(evaluateRank('signal_deep',{time:300}),'A')
assert.equal(evaluateRank('signal_short',{time:400}),'C')
assert.equal(evaluateRank('signal_short',{}),'FAILED')
assert.equal(evaluateRank('cargo_storm',{time:10,failed:true}),'FAILED')
// Demolition: the lower of the time and collateral ranks; over the cap fails.
assert.equal(evaluateRank('demo_single',{time:60,collateral:4}),'S')
assert.equal(evaluateRank('demo_single',{time:60,collateral:15}),'B')
assert.equal(evaluateRank('demo_single',{time:120,collateral:1}),'B')
assert.equal(evaluateRank('demo_single',{time:200,collateral:1}),'C')
assert.equal(evaluateRank('demo_single',{time:60,collateral:25}),'C')
assert.equal(evaluateRank('demo_single',{time:60,collateral:25.1}),'FAILED')
assert.equal(evaluateRank('demo_double',{time:100,collateral:12.5}),'FAILED')
assert.equal(evaluateRank('demo_narrow',{time:90,collateral:3,destroyed:70}),'FAILED')
assert.equal(evaluateRank('demo_narrow',{time:90,collateral:3,destroyed:80}),'S')
// Defense: remaining tower shield, 0% fails.
assert.equal(evaluateRank('defense_s1',{shield:80}),'S')
assert.equal(evaluateRank('defense_s2',{shield:55}),'A')
assert.equal(evaluateRank('defense_s3',{shield:30}),'B')
assert.equal(evaluateRank('defense_s4',{shield:1}),'C')
assert.equal(evaluateRank('defense_s4',{shield:0}),'FAILED')
assert.equal(evaluateRank('nope',{time:1}),'FAILED')

// Payouts on a fresh record (base 150).
assert.deepEqual(payout('cargo_harbor','C'),{basePay:90,firstClearBonus:150,milestoneBonus:0,total:240,milestones:[]})
assert.equal(payout('cargo_harbor','B').total,120+150+45)
assert.equal(payout('cargo_harbor','A').total,150+150+45+90)
assert.equal(payout('cargo_harbor','S').total,180+150+45+90+150)
{
 const p=createProgress(memory())
 assert.equal(p.completeContract('cargo_harbor',{time:150}).payout.total,240)
 const skip=p.completeContract('cargo_harbor',{time:70})
 assert.deepEqual(skip.payout,{basePay:180,firstClearBonus:0,milestoneBonus:45+90+150,total:465})
 assert.equal(skip.isNewBest,true)
 const again=p.completeContract('cargo_harbor',{time:74})
 assert.deepEqual(again.payout,{basePay:180,firstClearBonus:0,milestoneBonus:0,total:180})
 assert.equal(again.isNewBest,false)
 const failed=p.completeContract('demo_single',{time:10,collateral:40})
 assert.equal(failed.rank,'FAILED');assert.equal(failed.payout.total,0)
 assert.equal(p.record('demo_single').clears,0)
 assert.equal(p.credits,240+465+180)
 assert.equal(p.record('cargo_harbor').bestRank,'S')
 assert.equal(p.record('cargo_harbor').bestTime,70)
 assert.equal(p.record('cargo_harbor').clears,3)
}

// Economy sanity.
const perTrack=BALANCE.upgrades.costs.reduce((a,b)=>a+b,0)
assert.equal(perTrack,4800)
assert.equal(perTrack*TRACKS.length,19200)
{
 const p=createProgress(memory())
 for(const c of BALANCE.contracts)p.completeContract(c.id,c.type==='defense'?{shield:90}:{time:1,collateral:0})
 assert.equal(p.credits,19475)
 const q=createProgress(memory())
 const run=(c,rank)=>c.type==='defense'?{shield:{B:40,A:60,S:90}[rank]}:{time:c.time[rank],collateral:c.collateral?.[rank]??0}
 for(const rank of ['B','A','S'])for(const c of BALANCE.contracts)assert.equal(q.completeContract(c.id,run(c,rank)).rank,rank)
 assert.equal(q.credits,28025)
}

// Upgrades, Stock Spec and reset.
{
 const store=memory(),p=createProgress(store)
 assert.deepEqual(p.getSuitMultipliers(),{boost:1,speed:1,weapon:1,shield:1})
 assert.equal(p.purchaseUpgrade('boost').reason,'funds')
 assert.equal(p.purchaseUpgrade('laser').reason,'unknown')
 p.grant(4800+200)
 for(let i=0;i<5;i++)assert.equal(p.purchaseUpgrade('weapon').ok,true)
 assert.equal(p.purchaseUpgrade('weapon').reason,'max')
 assert.equal(p.credits,200)
 assert.equal(p.purchaseUpgrade('speed').ok,true)
 assert.deepEqual(p.getSuitMultipliers(),{boost:1,speed:1.04,weapon:1.7,shield:1})
 p.setStockSpec(true)
 assert.deepEqual(p.getSuitMultipliers(),{boost:1,speed:1,weapon:1,shield:1})
 const reload=createProgress(store)
 assert.equal(reload.state.upgrades.weapon,5)
 assert.equal(reload.state.stockSpec,true)
 reload.setStockSpec(false)
 assert.equal(reload.getSuitMultipliers().weapon,1.7)
 reload.resetProgress()
 assert.equal(createProgress(store).credits,0)
 assert.equal(createProgress(store).state.upgrades.weapon,0)
}
// Level 0 leaves the suit object itself in play; upgrades scale a copy.
{
 const suit={cruise:30,boost:60,damage:1,charge:.2,run:9,color:1}
 assert.equal(tuneKit(suit,{boost:1,speed:1,weapon:1,shield:1}),suit)
 const t=tuneKit(suit,{boost:1.45,speed:1.2,weapon:1.7,shield:1})
 assert.equal(t.boost,72);assert.equal(t.cruise,36);assert.equal(t.damage,1.7);assert.equal(t.run,9)
 assert.ok(Math.abs(t.charge-.2/1.45)<1e-12);assert.equal(t.refill,1.45);assert.equal(suit.boost,60)
}

// Corrupted, missing, foreign and blocked storage fall back to defaults.
for(const text of [null,'','{','null','[]','"x"',JSON.stringify({schemaVersion:99,credits:5000})]){
 const p=createProgress(memory(text))
 assert.equal(p.credits,0);assert.deepEqual(p.state.records,{})
}
{
 const p=createProgress(memory(JSON.stringify({schemaVersion:SCHEMA_VERSION,credits:-5,lifetimeCredits:'lots',stockSpec:'yes',
  upgrades:{boost:9,speed:-1,weapon:2.5,shield:'3',extra:4},
  records:{cargo_harbor:{bestRank:'Z',bestTime:-1,clears:2.7,firstCleared:1,unlockedMilestones:{B:true,S:'y'}},bogus:{bestRank:'S'}}})))
 const s=p.state
 assert.equal(s.credits,0);assert.equal(s.lifetimeCredits,0);assert.equal(s.stockSpec,false)
 assert.deepEqual(s.upgrades,{boost:5,speed:0,weapon:0,shield:0})
 assert.deepEqual(Object.keys(s.records),['cargo_harbor'])
 assert.deepEqual(s.records.cargo_harbor,{bestRank:null,bestTime:null,bestCollateral:null,bestShield:null,clears:2,
  firstCleared:false,unlockedMilestones:{B:true,A:false,S:false}})
}
{
 const p=createProgress(blocked)
 assert.equal(p.credits,0)
 assert.equal(p.completeContract('signal_short',{time:80}).rank,'S')
 assert.equal(p.credits,180+150+45+90+150)
}
{
 const store=memory(),p=createProgress(store)
 p.completeContract('defense_s1',{shield:85})
 assert.equal(JSON.parse(store.dump()).schemaVersion,1)
 assert.equal(createProgress(store).record('defense_s1').bestShield,85)
}

// Registry, lifecycle and the destruction gate.
assert.equal(isDestructionEnabled(),true)
assert.equal(launchContract('cargo_harbor'),false)
assert.throws(()=>registerContractLauncher('nope',()=>{}))
{
 const seen=[]
 onContractStart(e=>seen.push('start '+e.id))
 onContractEnd(e=>seen.push('end '+e.contractId+(e.aborted?' aborted':' '+e.rank)))
 let ctx,cleaned=0
 const off=registerContractLauncher('defense_s1',c=>{ctx=c;setDestructionEnabled(false);return ()=>cleaned++})
 assert.equal(hasContractLauncher('defense_s1'),true)
 assert.equal(launchContract('defense_s1'),true)
 assert.equal(activeContract(),'defense_s1')
 assert.equal(isDestructionEnabled(),false)
 abortActiveContract()
 assert.equal(isDestructionEnabled(),true);assert.equal(activeContract(),null);assert.equal(cleaned,1)
 launchContract('defense_s1')
 assert.equal(isDestructionEnabled(),false)
 const result=ctx.finish({shield:0})
 assert.equal(result.failed,true);assert.equal(result.payout.total,0)
 assert.equal(isDestructionEnabled(),true);assert.equal(cleaned,2)
 assert.equal(ctx.finish({shield:90}),null)
 assert.deepEqual(seen,['start defense_s1','end defense_s1 aborted','start defense_s1','end defense_s1 FAILED'])
 off();assert.equal(hasContractLauncher('defense_s1'),false)
}
// Every geometry-changing call in main.js sits behind the gate; remote replays
// still apply so the shared city stays in step with the room.
{
 const main=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
 const body=main.slice(main.indexOf('function breakAt('),main.indexOf('function clearMotion('))
 const gate=body.indexOf('if(!build)return extra')
 // A room spectator's own shots on a demolition site are held back too.
 assert.ok(body.includes('const build=remote||(isDestructionEnabled()&&!demoNet?.lockout(p))'))
 assert.ok(/if\(build&&!remote[^\n]*room\.damage/.test(body),'room damage is sent only while enabled')
 for(const call of ['blocks.damage','city.damage','port.damage','pier.damage','works30.damage','land.damage'])
  assert.ok(body.indexOf(call)>gate,call+' runs after the gate')
 for(const line of main.split('\n').filter(l=>/blocks\.damage\(|city\.damage\(|land\.damage\(|roadCut\(/.test(l)&&!body.includes(l)))
  assert.ok(/isDestructionEnabled\(\)/.test(line)||main.slice(Math.max(0,main.indexOf(line)-120),main.indexOf(line)).includes('if(!isDestructionEnabled())return 0'),'ungated: '+line.trim())
}
console.log('contracts38 ok')
