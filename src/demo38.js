// Precision Demolition: bring down the red target lots without damaging
// the blue protected neighbours. Progress is read from the same voxel grid
// the building damage edits (buildings.js), so a base cut that drops the
// storeys above counts as soon as they come loose.
// The mission only talks to the world through the adapters main.js passes
// in, and reports each step through hooks (onStart, onTargetProgress,
// onProtectedDamage, onFail, onFinish, onCancel) so a room can mirror it
// later without changes here.
import * as T from 'three'
import {BALANCE,CONTRACTS} from './contracts-balance.js'
import {registerContractLauncher,setDestructionEnabled} from './contracts.js'
import {evaluateRank} from './progress.js'
import {reconcile} from './room-share.js'

const V=T.Vector3

// Curated lots from the intact city (buildings.js design()). Gaps are the
// clear distance between footprints. `view` is the launch vantage, placed
// over open street with the whole site in frame.
export const DEMO_SITES={
 // 5-storey block with a 9-storey neighbour 6 m east.
 demo_single:{targets:[425],protected:[426],view:[-52,64,744]},
 // 31-storey tower; 24 storeys 10 m north and 23 storeys 8 m west.
 demo_narrow:{targets:[397],protected:[395,396],view:[-96,150,362]},
 // Checkerboard: targets on one diagonal (10.8 m apart), protected on the
 // other, every target 6–11.3 m from both protected lots.
 demo_double:{targets:[383,386],protected:[384,385],view:[-200,96,540]}
}
// Seconds the run keeps watching collateral after the last target falls,
// so debris that lands on a neighbour still counts.
export const SETTLE=2.5
export const POLL=.1

export const clampPct=v=>Number.isFinite(v)?Math.min(100,Math.max(0,v)):0
// Cells a lot holds when intact: every layer fills its padded rectangle.
export function cellTotal(t){
 let n=0
 for(const {p,y,end} of t.layers)n+=(end-y)*Math.max(0,t.nz-2*p)*Math.max(0,t.nx-2*p)
 return n
}
// Destroyed share of one lot. An untouched lot has no grid yet. Cells cut
// by hits and cells shed by a support failure are both zero in the grid.
export function destroyedPct(t,total=cellTotal(t)){
 if(!t||!(total>0))return 0
 if(!t.grid)return 0
 let left=0
 for(let i=0;i<t.grid.length;i++)if(t.grid[i])left++
 return clampPct((1-left/total)*100)
}
// The evaluated collateral is the worst single protected lot.
export const collateralPct=list=>clampPct(Math.max(0,...list))
export const targetsCleared=(pcts,need)=>pcts.length>0&&pcts.every(p=>p>=need)
export const exceeded=(collateral,c)=>collateral>c.fail
// Live rank from the clock and collateral so far ('S'…'C', or 'FAILED').
export const projectedRank=(id,time,collateral)=>evaluateRank(id,{time,collateral})

function ring(t,ground,color){
 const g=new T.Group(),m=new T.MeshBasicMaterial({color,transparent:true,opacity:.85,depthWrite:false,side:T.DoubleSide})
 const pad=1.6,w=t.w+2*pad,d=t.d+2*pad,k=.9
 const strip=(sx,sz,x,z)=>{const s=new T.Mesh(new T.PlaneGeometry(sx,sz),m);s.rotation.x=-Math.PI/2;s.position.set(x,0,z);g.add(s)}
 strip(w,k,0,-d/2);strip(w,k,0,d/2);strip(k,d,-w/2,0);strip(k,d,w/2,0)
 g.position.set(t.x,ground+.12,t.z)
 g.renderOrder=2
 g.userData.material=m
 return g
}
function beacon(t,target){
 const color=target?0xff3b30:0x39c8ff
 const m=new T.MeshBasicMaterial({color,transparent:true,opacity:.9,depthWrite:false})
 const g=new T.Group()
 if(target){
  const tip=new T.Mesh(new T.OctahedronGeometry(2.6,0),m);tip.scale.y=1.5;g.add(tip)
 }else{
  const halo=new T.Mesh(new T.TorusGeometry(4.2,.35,4,20),m);halo.rotation.x=Math.PI/2;g.add(halo)
  const pin=new T.Mesh(new T.OctahedronGeometry(1.2,0),m);g.add(pin)
 }
 g.position.set(t.x,t.top+(target?10:7),t.z)
 g.userData.material=m
 return g
}

export function createDemo({scene,camera,world,hooks={}}){
 const hud=document.createElement('section'),tags=document.createElement('div')
 hud.id='demoHud';tags.id='demoTags';hud.hidden=tags.hidden=true
 document.body.append(hud,tags)
 const $=s=>hud.querySelector(s)
 const tmp=new V()
 let run=null

 function bar(cls,label){
  return `<div class="row ${cls}"><span class="name">${label}</span><span class="value"></span><i class="track"><i class="fill"></i></i></div>`
 }
 function build(c){
  hud.innerHTML='<strong></strong><b class="clock"></b><span class="rank"></span>'+
   run.targets.map((_,i)=>bar('target t'+i,run.targets.length>1?'Hedef '+(i+1):'Hedef')).join('')+
   bar('collateral','Yan hasar')+
   (run.relay?'<span class="crew"></span>':'')+
   '<div class="demoTools">'+(run.relay?'<button type="button" class="mute" aria-pressed="false">Uyarı sesi açık</button>':'')+
   '<button type="button" class="quit">Görevi bırak</button></div>'
  $('strong').textContent=c.title
  if(run.relay){
   $('.quit').hidden=!run.relay.host
   $('.mute').onclick=()=>{run.muted=!run.muted;$('.mute').textContent=run.muted?'Uyarı sesi kapalı':'Uyarı sesi açık';$('.mute').setAttribute('aria-pressed',String(run.muted))}
  }
  for(const row of hud.querySelectorAll('.target')){
   const tick=document.createElement('b');tick.className='need';tick.style.left=c.targetPct+'%'
   row.querySelector('.track').append(tick)
  }
  const track=$('.collateral .track')
  for(const r of ['S','A','B']){
   const tick=document.createElement('b');tick.className='zone';tick.dataset.rank=r
   tick.style.left=(c.collateral[r]/c.fail*100).toFixed(1)+'%';track.append(tick)
  }
  $('.quit').onclick=()=>world.quit?.()
  tags.replaceChildren(...[...run.targets,...run.protected].map(s=>{
   const el=document.createElement('span');el.className='tag '+(s.target?'target':'keep');s.tag=el;return el}))
 }

 // relay: the room's adapter (demo-net.js). The host measures as in solo;
 // guests show the host's numbers. viewer: a late joiner, whose city already
 // holds the room's hits, so nothing is restored and nothing moves.
 function start(id,{finish,relay=null,viewer=false}){
  const c=CONTRACTS.get(id),site=DEMO_SITES[id]
  if(!c||!site)return false
  if(run)stop()
  if(!viewer){setDestructionEnabled(true);world.restore()}
  const lots=new Map(world.towers().map(t=>[t.id,t]))
  const make=(lotId,target)=>{
   const t=lots.get(lotId)
   if(!t)throw new Error('Demolition lot missing '+lotId)
   const s={t,target,total:cellTotal(t),pct:0,shown:-1,flash:0,
    ring:ring(t,world.ground(t.x,t.z),target?0xff3b30:0x39c8ff),beacon:beacon(t,target)}
   scene.add(s.ring,s.beacon)
   return s
  }
  run={id,c,finish,time:0,poll:0,settle:-1,done:null,tick:0,collateral:0,relay,viewer:viewer||!!relay?.spectator,
   follow:!!relay&&!relay.host,rank:null,muted:false,
   targets:site.targets.map(l=>make(l,true)),protected:site.protected.map(l=>make(l,false))}
  build(c)
  hud.hidden=tags.hidden=false
  const all=[...run.targets,...run.protected]
  const center=all.reduce((a,s)=>a.add(tmp.set(s.t.x,s.t.top*.45,s.t.z)),new V()).divideScalar(all.length)
  if(!viewer)world.vantage(new V(...site.view),center)
  hooks.onStart?.({id,targets:site.targets,protected:site.protected})
  draw()
  return true
 }

 function measure(){
  for(const [i,s] of run.targets.entries()){
   const pct=destroyedPct(s.t,s.total)
   if(pct!==s.pct){s.pct=pct;hooks.onTargetProgress?.({id:run.id,index:i,lot:s.t.id,pct,cleared:pct>=run.c.targetPct})}
  }
  for(const [i,s] of run.protected.entries()){
   const pct=destroyedPct(s.t,s.total)
   if(pct>s.pct+1e-6){
    s.flash=.7
    if(run.tick<=0&&!run.muted){world.ping?.(340,.07,.13);world.ping?.(250,.09,.1,.07);run.tick=.3}
    hooks.onProtectedDamage?.({id:run.id,index:i,lot:s.t.id,pct,delta:pct-s.pct})
   }
   s.pct=Math.max(s.pct,pct)
  }
  run.collateral=collateralPct(run.protected.map(s=>s.pct))
 }
 function metrics(){
  const targets=run.targets.map(s=>+s.pct.toFixed(1)),guard=run.protected.map(s=>+s.pct.toFixed(1))
  return {time:+(run.done??run.time).toFixed(2),collateral:+run.collateral.toFixed(1),
   destroyed:Math.min(...targets),targets,protected:guard}
 }
 function update(dt){
  if(!run)return
  const r=run
  r.time+=dt;r.poll-=dt;r.tick=Math.max(0,r.tick-dt)
  for(const s of [...r.targets,...r.protected])s.flash=Math.max(0,s.flash-dt)
  // A guest never measures, clears or fails: it draws the host's numbers.
  if(r.follow){draw();return}
  if(r.poll<=0){r.poll=POLL;measure()}
  if(exceeded(r.collateral,r.c)){
   const m={...metrics(),failed:true}
   hooks.onFail?.(m);stop();r.finish?.(m);return
  }
  if(r.done==null&&targetsCleared(r.targets.map(s=>s.pct),r.c.targetPct)){r.done=r.time;r.settle=SETTLE}
  if(r.done!=null){
   r.settle-=dt
   if(r.settle<=0){
    measure()
    const m=metrics()
    if(exceeded(r.collateral,r.c)){const f={...m,failed:true};hooks.onFail?.(f);stop();r.finish?.(f);return}
    hooks.onFinish?.(m);stop();r.finish?.(m);return
   }
  }
  draw()
 }
 const fmt=t=>(Math.round(t*10)/10).toLocaleString('tr-TR',{minimumFractionDigits:1})+' sn'
 const pctText=v=>'%'+Math.round(v)
 function draw(){
  const r=run,c=r.c
  $('.clock').textContent=fmt(r.done??r.time)
  const rank=r.follow&&r.rank?r.rank:projectedRank(r.id,r.done??r.time,r.collateral)
  if(r.relay)$('.crew').textContent='Ekip: '+r.relay.crew
  $('.rank').textContent=rank==='FAILED'?'—':rank;$('.rank').dataset.rank=rank
  r.targets.forEach((s,i)=>{
   const row=$('.t'+i)
   row.querySelector('.value').textContent=pctText(s.pct)+' / '+pctText(c.targetPct)
   row.querySelector('.fill').style.width=s.pct.toFixed(1)+'%'
   row.classList.toggle('ok',s.pct>=c.targetPct)
  })
  const col=$('.collateral'),ratio=r.collateral/c.fail
  col.querySelector('.value').textContent=pctText(r.collateral)+' / '+pctText(c.fail)
  col.querySelector('.fill').style.width=Math.min(100,ratio*100).toFixed(1)+'%'
  col.dataset.level=ratio>=.8?'danger':ratio>=.5?'warn':'safe'
  col.classList.toggle('flash',r.protected.some(s=>s.flash>0))
  const spin=r.time*1.4
  for(const s of [...r.targets,...r.protected]){
   const m=s.ring.userData.material
   if(s.target){
    s.beacon.rotation.y=spin
    const cleared=s.pct>=c.targetPct
    m.color.setHex(cleared?0x3dffa0:0xff3b30);s.beacon.userData.material.color.setHex(cleared?0x3dffa0:0xff3b30)
   }else{
    m.color.setHex(s.flash>0?(Math.floor(s.flash*14)%2?0xffb020:0xff3b30):0x39c8ff)
    s.beacon.userData.material.color.copy(m.color)
   }
   // Screen tag over the roof, hidden when behind the camera.
   const p=tmp.set(s.t.x,s.t.top+4,s.t.z).project(camera)
   const on=p.z<1&&Math.abs(p.x)<1.05&&Math.abs(p.y)<1.05
   s.tag.hidden=!on
   if(!on)continue
   s.tag.style.transform=`translate(${((p.x+1)/2*innerWidth).toFixed(1)}px,${((1-p.y)/2*innerHeight).toFixed(1)}px)`
   const text=s.target?'HEDEF'+(r.targets.length>1?' '+(r.targets.indexOf(s)+1):'')+' — '+pctText(s.pct):'KORUNAN'+(s.pct>=.5?' — '+pctText(s.pct):'')
   if(s.tag.textContent!==text)s.tag.textContent=text
   s.tag.classList.toggle('warn',s.flash>0)
  }
 }
 function stop(){
  if(!run)return
  for(const s of [...run.targets,...run.protected]){
   for(const g of [s.ring,s.beacon]){
    scene.remove(g)
    g.traverse(o=>o.geometry?.dispose())
    g.userData.material.dispose()
   }
   s.tag=null
  }
  run=null
  hud.hidden=tags.hidden=true;hud.replaceChildren();tags.replaceChildren()
 }
 function cancel(){
  if(!run)return
  if(run.relay&&!run.viewer)run.relay.leave()
  const id=run.id;stop();hooks.onCancel?.({id})
 }
 // Room guests: the host's snapshot is the truth for every bar and the rank.
 function apply(s){
  if(!run?.follow)return
  s.targetPcts.forEach((v,i)=>{if(run.targets[i])run.targets[i].pct=v})
  s.protectedPcts.forEach((v,i)=>{if(run.protected[i])run.protected[i].pct=v})
  run.collateral=s.collateralPct;run.rank=s.projectedRank
  run.time=reconcile(run.time,s.elapsedTime)
 }
 // The host saw a protected lot take damage: flash it, tick once.
 function alert(i){
  const s=run?.protected[i]
  if(!s)return
  s.flash=.7
  if(!run.muted&&!run.viewer){world.ping?.(340,.07,.13);world.ping?.(250,.09,.1,.07)}
 }

 return {start,update,cancel,apply,alert,
  get active(){return !!run},get relayed(){return !!run?.relay},
  get state(){return run&&{id:run.id,time:run.time,done:run.done,collateral:run.collateral,rank:run.rank,viewer:run.viewer,follow:run.follow,
   flashing:run.protected.map(s=>s.flash>0),muted:run.muted,
   targets:run.targets.map(s=>({lot:s.t.id,pct:s.pct,total:s.total})),
   protected:run.protected.map(s=>({lot:s.t.id,pct:s.pct,total:s.total}))}},
  get meshes(){return run?[...run.targets,...run.protected].flatMap(s=>[s.ring,s.beacon]):[]}}
}

// Register the three launchers. Ending or aborting the contract runs the
// cleanup, which removes every ring, beacon, tag and the HUD.
// relayFor(id) returns the room's adapter, or null for a solo run.
export function registerDemo(demo,{relayFor=()=>null}={}){
 return Object.keys(DEMO_SITES).map(id=>registerContractLauncher(id,({finish})=>{
  if(!demo.start(id,{finish,relay:relayFor(id)}))throw new Error('Demolition site missing '+id)
  return ()=>demo.cancel()
 }))
}
export const demoContracts=()=>BALANCE.contracts.filter(c=>c.type==='demo').map(c=>c.id)
