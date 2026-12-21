// Precision Demolition: curated sites against BALANCE and the intact lot
// layouts, destruction and collateral from the voxel grid (hits and
// support collapse), the two-condition rank, immediate failure, the city
// restore on every launch and cleanup through the contract registry.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {BALANCE,CONTRACTS} from '../src/contracts-balance.js'
import {DEMO_SITES,SETTLE,POLL,clampPct,cellTotal,destroyedPct,collateralPct,targetsCleared,exceeded,projectedRank,
 createDemo,registerDemo} from '../src/demo38.js'
import {evaluateRank,progress} from '../src/progress.js'
import {launchContract,abortActiveContract,activeContract,onContractEnd,setDestructionEnabled,isDestructionEnabled} from '../src/contracts.js'

const element=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',classList:{toggle(){}},children:{},
 setAttribute(){},querySelector:s=>e.children[s]??=element(),querySelectorAll:()=>[],append(){},replaceChildren(){}};return e}
globalThis.document={createElement:element,body:{append(){}}}
globalThis.innerWidth=1280;globalThis.innerHeight=720
const V=T.Vector3

// Lot layouts as buildings.js design() builds them in the intact city.
const LOTS=[
 {id:425,x:-72,z:664,w:32,d:64,top:20,nx:8,nz:16,layers:[{p:0,y:0,end:5}]},
 {id:426,x:-32,z:664,w:36,d:48,top:36,nx:9,nz:12,layers:[{p:0,y:0,end:9}]},
 {id:397,x:-136,z:268,w:28,d:32,top:124,nx:7,nz:8,layers:[{p:0,y:0,end:31}]},
 {id:395,x:-136,z:228,w:32,d:28,top:96,nx:8,nz:7,layers:[{p:0,y:0,end:24}]},
 {id:396,x:-176,z:268,w:36,d:36,top:92,nx:9,nz:9,layers:[{p:0,y:0,end:15},{p:1,y:15,end:18},{p:2,y:18,end:23}]},
 {id:383,x:-280,z:436,w:36,d:32,top:36,nx:9,nz:8,layers:[{p:0,y:0,end:9}]},
 {id:386,x:-240,z:476,w:36,d:28,top:40,nx:9,nz:7,layers:[{p:0,y:0,end:10}]},
 {id:384,x:-240,z:436,w:32,d:32,top:44,nx:8,nz:8,layers:[{p:0,y:0,end:11}]},
 {id:385,x:-280,z:476,w:32,d:32,top:104,nx:8,nz:8,layers:[{p:0,y:0,end:16},{p:1,y:16,end:20},{p:2,y:20,end:26}]}
]
const floorsOf=l=>l.layers.at(-1).end
const lot=id=>({...LOTS.find(l=>l.id===id),grid:null})
// Same fill as buildings.js fracture().
function fracture(t){
 const stride=t.nx*t.nz;t.grid=new Uint8Array(stride*floorsOf(t))
 for(const {p,y,end} of t.layers)for(let f=y;f<end;f++)for(let z=p;z<t.nz-p;z++){const a=f*stride+z*t.nx;t.grid.fill(1,a+p,a+t.nx-p)}
 return t
}
// Clear distance between two footprints.
const gap=(a,b)=>Math.hypot(Math.max(0,Math.abs(a.x-b.x)-(a.w+b.w)/2),Math.max(0,Math.abs(a.z-b.z)-(a.d+b.d)/2))

// Sites: exactly the demo contracts, counts from BALANCE, real lots.
const demoIds=BALANCE.contracts.filter(c=>c.type==='demo').map(c=>c.id)
assert.deepEqual(Object.keys(DEMO_SITES).sort(),demoIds.sort())
for(const [id,site] of Object.entries(DEMO_SITES)){
 const c=CONTRACTS.get(id)
 assert.equal(site.targets.length,c.targets,id)
 assert.equal(site.protected.length,c.protectedCount,id)
 assert.equal(new Set([...site.targets,...site.protected]).size,site.targets.length+site.protected.length,'no lot is both')
 for(const t of site.targets.map(lot)){
  // Every protected lot is a real neighbour of some target.
  assert.ok(cellTotal(t)>0)
  // Cutting the ground storey below the 19% load-path floor in
  // buildings.js checkSupport() sheds every storey above it. Even with
  // the most ground cells left standing, the lot still reaches the bar.
  const ground=t.nx*t.nz,worst=(1-ground*.19/cellTotal(t))*100
  assert.ok(worst>=c.targetPct,id+' lot '+t.id+' reaches only '+worst.toFixed(1))
 }
 for(const p of site.protected.map(lot)){
  const near=Math.min(...site.targets.map(id=>gap(lot(id),p)))
  assert.ok(near>=4&&near<=12,id+' protected '+p.id+' gap '+near)
 }
 assert.equal(site.view.length,3)
}
// The narrow gap target is tall and flanked by two tall lots.
assert.ok(lot(397).top>=100&&DEMO_SITES.demo_narrow.protected.every(id=>lot(id).top>=90))
// Double site: each target sits next to both protected lots.
for(const t of DEMO_SITES.demo_double.targets)for(const p of DEMO_SITES.demo_double.protected)assert.ok(gap(lot(t),lot(p))<=12)

// Cells and destruction.
assert.equal(cellTotal(lot(425)),8*16*5)
assert.equal(cellTotal(lot(396)),9*9*15+7*7*3+5*5*5)
assert.equal(destroyedPct(lot(425)),0,'pristine lot has no grid')
const a=fracture(lot(396))
assert.equal(destroyedPct(a),0,'fresh grid is intact')
assert.equal(a.grid.reduce((s,v)=>s+v,0),cellTotal(a),'fill matches the layer total')
a.grid.fill(0,0,a.nx*a.nz) // the whole ground storey shot away
const g=a.nx*a.nz
assert.ok(Math.abs(destroyedPct(a)-g/cellTotal(a)*100)<1e-9)
a.grid.fill(0) // support collapse sheds every storey above
assert.equal(destroyedPct(a),100)
// Collapse marks visited cells 2 while it walks; still standing.
const b=fracture(lot(383));b.grid.fill(2,0,10)
assert.equal(destroyedPct(b),0)
assert.equal(clampPct(-3),0);assert.equal(clampPct(140),100);assert.equal(clampPct(NaN),0)
assert.equal(collateralPct([]),0)
assert.equal(collateralPct([3,11.5,0]),11.5,'worst single protected lot')
assert.equal(targetsCleared([90],85),true)
assert.equal(targetsCleared([90,84.9],85),false,'both targets must clear')
assert.equal(targetsCleared([],85),false)
assert.equal(exceeded(25,CONTRACTS.get('demo_single')),false)
assert.equal(exceeded(25.1,CONTRACTS.get('demo_single')),true)

// Rank is the worse of the time and collateral ranks.
assert.equal(evaluateRank('demo_single',{time:60,collateral:4}),'S')
assert.equal(evaluateRank('demo_single',{time:60,collateral:8}),'A')
assert.equal(evaluateRank('demo_single',{time:100,collateral:1}),'A')
assert.equal(evaluateRank('demo_single',{time:140,collateral:8}),'B')
assert.equal(evaluateRank('demo_narrow',{time:90,collateral:15}),'C')
assert.equal(evaluateRank('demo_double',{time:300,collateral:2}),'C')
assert.equal(evaluateRank('demo_single',{time:60,collateral:26}),'FAILED')
assert.equal(evaluateRank('demo_double',{time:60,collateral:2,destroyed:80}),'FAILED','target below the bar')
assert.equal(projectedRank('demo_narrow',10,0),'S')
assert.equal(projectedRank('demo_narrow',10,19),'FAILED')

// Run lifecycle through the registry.
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.1,5000)
camera.position.set(0,200,900);camera.lookAt(0,0,0);camera.updateMatrixWorld()
let towers=[],restored=0,pings=0,vantage=null,quits=0
const freshCity=()=>{towers=LOTS.map(l=>({...l,grid:null}))}
freshCity()
const world={towers:()=>towers,ground:()=>0,restore:()=>{restored++;freshCity()},vantage:(from,at)=>{vantage={from:from.clone(),at:at.clone()}},
 ping:()=>{pings++},quit:()=>{quits++}}
const tower=id=>towers.find(t=>t.id===id)
const events=[]
const demo=createDemo({scene,camera,world,hooks:{onStart:e=>events.push('start '+e.targets.join('+')),
 onTargetProgress:e=>{if(e.cleared)events.push('cleared '+e.lot)},onProtectedDamage:e=>events.push('hit '+e.lot),
 onFail:()=>events.push('fail'),onFinish:()=>events.push('finish'),onCancel:()=>events.push('cancel')}})
registerDemo(demo)
const ends=[];onContractEnd(r=>ends.push(r))
const base=scene.children.length

// Launch restores the city and turns destruction back on.
setDestructionEnabled(false)
assert.equal(launchContract('demo_single'),true)
assert.equal(isDestructionEnabled(),true)
assert.equal(restored,1);assert.equal(activeContract(),'demo_single')
assert.equal(scene.children.length,base+4,'ring and beacon per lot')
assert.ok(vantage.from.distanceTo(new V(...DEMO_SITES.demo_single.view))<1e-9)
assert.ok(vantage.at.distanceTo(new V(-52,0,664))<30,'vantage looks at the site')
assert.deepEqual(events,['start 425'])
// Light collateral: warning tick, run continues.
demo.update(POLL)
fracture(tower(426)).grid.fill(0,0,20)
demo.update(POLL)
assert.ok(pings>0&&events.includes('hit 426'))
assert.ok(demo.state.collateral>0&&demo.state.collateral<5)
// Targets cleared: the run keeps watching for SETTLE seconds.
fracture(tower(425)).grid.fill(0)
demo.update(POLL)
assert.ok(events.includes('cleared 425'))
assert.equal(demo.active,true)
assert.ok(demo.state.done>0)
const credits=progress.credits
for(let t=0;t<SETTLE+.2;t+=POLL)demo.update(POLL)
assert.equal(demo.active,false);assert.equal(activeContract(),null)
assert.equal(scene.children.length,base)
const pass=ends.at(-1)
assert.equal(pass.rank,'S');assert.equal(pass.failed,false)
assert.equal(pass.metrics.destroyed,100);assert.ok(pass.metrics.collateral<5)
assert.ok(pass.payout.total>0&&progress.credits===credits+pass.payout.total)
const record=progress.record('demo_single')
assert.equal(record.bestRank,'S')

// Retry starts from an intact city at 0% / 0%.
assert.equal(launchContract('demo_single'),true)
assert.equal(restored,2)
assert.equal(tower(426).grid,null);assert.equal(tower(425).grid,null)
demo.update(POLL)
assert.equal(demo.state.collateral,0);assert.equal(demo.state.targets[0].pct,0)
// Collateral past the limit fails at once: 0 Cr, record untouched.
fracture(tower(426)).grid.fill(0,0,Math.ceil(cellTotal(tower(426))*.3))
const before=progress.credits
demo.update(POLL)
const fail=ends.at(-1)
assert.equal(fail.failed,true);assert.equal(fail.rank,'FAILED')
assert.equal(fail.payout.total,0);assert.equal(progress.credits,before)
assert.deepEqual(progress.record('demo_single'),record)
assert.ok(fail.metrics.collateral>25)
assert.equal(scene.children.length,base)
assert.ok(events.includes('fail'))

// Double site: both targets must clear.
assert.equal(launchContract('demo_double'),true)
assert.equal(scene.children.length,base+8)
fracture(tower(383)).grid.fill(0)
demo.update(POLL)
for(let t=0;t<SETTLE+.5;t+=POLL)demo.update(POLL)
assert.equal(demo.active,true,'one target down is not enough')
assert.equal(demo.state.done,null)
fracture(tower(386)).grid.fill(0)
for(let t=0;t<SETTLE+.5;t+=POLL)demo.update(POLL)
assert.equal(demo.active,false)
assert.deepEqual(ends.at(-1).metrics.targets,[100,100])

// Relaunching over a live run, then aborting, leaves nothing behind.
assert.equal(launchContract('demo_narrow'),true)
assert.equal(launchContract('demo_double'),true)
assert.equal(scene.children.length,base+8)
assert.ok(events.at(-2)==='cancel')
abortActiveContract()
assert.equal(demo.active,false);assert.equal(scene.children.length,base)
const quiet=pings
fracture(tower(384)).grid.fill(0)
demo.update(1)
assert.equal(pings,quiet,'no ticks after cleanup')
for(let i=0;i<5;i++){launchContract(demoIds[i%3]);abortActiveContract()}
assert.equal(scene.children.length,base)
console.log('demo38 ok')
