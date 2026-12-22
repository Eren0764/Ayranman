// Local co-op runtime: 2–3 pilots on one screen in free roam. Each pilot is
// a light flyer on its own Titan (createHero, its own armour material), aims
// with the city trace and breaks the same city through breakAt, so every
// local pilot shares one world. The screen merges into one shared view when
// pilots fly together and splits into straight panes when they part
// (setViewport/setScissor, no extra render targets). The pure rules live in
// local-coop.js.
import * as T from 'three'
import {LOCAL,MODES,createKeyRouter,padInput,aimAssist,pickTarget,createSplit,layoutRects,perfScale,padSlot} from './local-coop.js'

const V=T.Vector3,up=new V(0,1,0)
const dirOf=(yaw,pitch,out=new V())=>out.set(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(yaw)*Math.cos(pitch))
// Flight and weapons for local pilots. Pulse and beam radii match the
// solo suit at level 0 (main.js shoot()).
export const SPEED=40,BOOST=1.9,LIFT=24,TURN=1.9,PITCH=1.25,FIRE_CD=.24,BEAM_TICK=.12,RANGE=600,PULSE_R=3.88,BEAM_R=5.15
// Gamepad aim keeps the existing look gain (main.js lookMove).
const PAD_LOOK=.00206
// Accent suits for P2 and P3, never the one P1 wears.
const ACCENTS=[5,9,2,14,7]
const NAMES=['P1','P2','P3']

export function createLocalCoop({scene,camera,renderer,makeHero,hero,trace,breakAt,debris,fx,ground,towers=()=>[],pad,suitCount=1,
 colorOf=()=>null,view,setScale=()=>{},self,notify=()=>{},
 // Contract hooks (local-coop-contracts.js): live aim targets, the
 // interact tap, and who is about to shoot.
 aimPoints=null,onInteract=()=>{},shooting=()=>{}}){
 let mode=null,router=null,split=null,pilots=[],pending=false,views=1,scale=1,banner='',regrouping=false,padTap=false,panes=[],shared=new Set()
 const aim={fire:false,beam:false,dx:0,dy:0}
 const center=new V(),tmp=new V(),tmp2=new V(),palm=new V()
 const groupCams=new Map(),strands=[]
 const hud=document.createElement('div');hud.id='coopHud';hud.hidden=true
 const note=document.createElement('p');note.className='coopNote'
 document.body.append(hud)

 function start(next){
  if(!MODES[next])return false
  if(mode)stop()
  mode=next;router=createKeyRouter(mode);split=createSplit(MODES[mode].length);pending=true
  aim.fire=aim.beam=false;aim.dx=aim.dy=0;banner=''
  document.body.classList.add('coop')
  return true
 }
 // Spawn on the first frame, from where play() put the solo pilot.
 function spawn(){
  pending=false
  const {pos,yaw,suit}=self()
  const accents=ACCENTS.filter(s=>s<suitCount&&s!==suit)
  pilots=MODES[mode].map((source,i)=>{
   const at=formation(i,MODES[mode].length,pos,yaw)
   const s=i===0?suit:accents[(i-1)%accents.length]??0
   const rig=makeHero(scene)
   rig.root.position.copy(at);rig.root.rotation.y=yaw
   const cam=new T.PerspectiveCamera(camera.fov,camera.aspect,camera.near,camera.far)
   cam.position.copy(at).addScaledVector(dirOf(yaw,0),-15).y+=4.5
   const tag=document.createElement('span');tag.className='coopTag';tag.dataset.p=i+1;tag.textContent=NAMES[i]
   hud.append(tag)
   strands[i]??=[0,1].map(k=>fx.strand('Local beam '+i+' '+k))
   return {i,source,slot:i,suit:s,rig,cam,tag,pos:at,vel:new V(),yaw,pitch:-.05,fireCD:0,beamClock:0,beamAge:0,hand:0,lock:null,boost:false,points:[],pointsAge:0}
  })
  hero.root.visible=false
  hud.hidden=false;hud.append(note)
 }
 // Side by side across the heading, each a little higher than the last.
 function formation(i,n,pos,yaw){
  const at=pos.clone().addScaledVector(new V(Math.cos(yaw),0,-Math.sin(yaw)),(i-(n-1)/2)*9).add(new V(0,i===0?3:3+i,0))
  at.y=Math.max(at.y,ground(at.x,at.z)+2.2)
  return at
 }
 // A contract moved the solo pilot to its start: bring everyone there.
 function regroup(){regrouping=true}
 function gather(){
  regrouping=false
  const {pos,yaw,pitch=-.05}=self()
  pilots.forEach((p,i)=>{
   p.pos.copy(formation(i,pilots.length,pos,yaw));p.vel.setScalar(0);p.yaw=yaw;p.pitch=pitch;p.lock=null
   p.cam.position.copy(p.pos).addScaledVector(dirOf(yaw,0),-15).y+=4.5
  })
  // Shared views re-frame from scratch at the new spot.
  shared=new Set()
 }
 function stop(){
  if(!mode)return null
  const p1=pilots[0],back=p1&&{pos:p1.pos.clone(),yaw:p1.yaw,pitch:p1.pitch}
  for(const p of pilots){
   scene.remove(p.rig.root)
   // Each Titan owns its armour material (hero.js armorMaterial()).
   p.rig.material?.dispose?.()
   p.tag.remove()
  }
  for(const s of strands)s?.forEach(x=>x.hide())
  pilots=[];panes=[];groupCams.clear();mode=router=split=null;pending=regrouping=padTap=false;document.body.classList.remove('coopSplit')
  aim.fire=aim.beam=false;views=1
  if(scale!==1){scale=1;setScale(1)}
  renderer.setScissorTest(false)
  renderer.setViewport(0,0,innerWidth,innerHeight)
  camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix()
  hero.root.visible=true
  hud.hidden=true;hud.replaceChildren()
  document.body.classList.remove('coop')
  return back
 }

 // ---- input ----
 // Keyboard pilots take trusted key events only. The gamepad reader sends
 // its buttons as synthetic key events: those never drive a keyboard pilot.
 // Returns true when the event is consumed.
 function key(e,playing){
  if(!mode)return false
  if(e.code==='Escape'||e.code==='KeyP')return false
  if(!playing)return false
  if(e.isTrusted&&router.key(e.code,true,e.repeat)){e.preventDefault();return true}
  // The gamepad reader's own KeyN tap (its travel combo) is the pad pilot's interact.
  if(!e.isTrusted&&e.code==='KeyN'&&hasPad())padTap=true
  // Anything else while playing belongs to no solo action.
  if(/^(Arrow|Numpad|Space|Tab)/.test(e.code))e.preventDefault()
  return true
 }
 function keyUp(e){if(mode&&e.isTrusted)router.key(e.code,false)}
 function clear(){router?.clear();aim.fire=aim.beam=false;aim.dx=aim.dy=0}
 const hasPad=()=>!!mode&&padSlot(mode)>=0
 // The existing reader's aim and trigger callbacks, routed to the pad pilot.
 function padAim(dx,dy){if(hasPad()){aim.dx+=dx;aim.dy+=dy}}
 function padShoot(button,down){if(!hasPad())return;if(button===0)aim.fire=down;if(button===2)aim.beam=down}
 addEventListener('gamepaddisconnected',()=>{if(hasPad()){banner='Kumanda koptu — '+NAMES[padSlot(mode)]+' için yeniden bağla';clear()}})
 addEventListener('gamepadconnected',()=>{banner=''})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()})

 // ---- flight and weapons ----
 function targetsNear(p,eye){
  const live=aimPoints?.(eye,p)
  if(live)return live
  if((p.pointsAge-=1)>0)return p.points
  p.pointsAge=15
  p.points=[]
  for(const t of towers()){
   if(Math.abs(t.x-eye.x)>LOCAL.AIM_ASSIST.range||Math.abs(t.z-eye.z)>LOCAL.AIM_ASSIST.range)continue
   p.points.push({x:t.x,y:Math.min(Math.max(eye.y,4),Math.max(4,t.top-2)),z:t.z})
  }
  return p.points
 }
 function palmOf(p,k){
  const palms=p.rig.palms
  return palms?.length?palms[k%palms.length].getWorldPosition(palm):palm.copy(p.pos).addScaledVector(up,1)
 }
 function fly(p,dt,time){
  const pad=p.source==='pad'
  const inp=pad?padInput(padRef(),aim):router.read(p.slot)
  // look
  if(pad){
   if(aim.dx||aim.dy)p.lock=null
   if(padTap){padTap=false;onInteract(p.i)}
   p.yaw-=aim.dx*PAD_LOOK;p.pitch-=aim.dy*PAD_LOOK;aim.dx=aim.dy=0
  }else{
   if(inp.lookX||inp.lookY)p.lock=null
   p.yaw-=inp.lookX*TURN*dt;p.pitch+=inp.lookY*PITCH*dt
   // Lock tap: soft-lock the nearest target in the cone, else level the
   // view behind the flight path. Tap again to release.
   if(router.take(p.slot,'lock')){
    if(p.lock)p.lock=null
    else{const eye=tmp.copy(p.pos).addScaledVector(up,1.03);p.lock=pickTarget(eye,dirOf(p.yaw,p.pitch),targetsNear(p,eye))??'level'}
   }
   if(router.take(p.slot,'interact'))onInteract(p.i)
  }
  if(p.lock==='level'){p.pitch+=(-.05-p.pitch)*Math.min(1,dt*4);if(Math.abs(p.pitch+.05)<.01)p.lock=null}
  else if(p.lock){
   const dx=p.lock.x-p.pos.x,dy=p.lock.y-p.pos.y-1,dz=p.lock.z-p.pos.z
   const want=Math.atan2(-dx,-dz),gap=((want-p.yaw)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI
   p.yaw+=gap*Math.min(1,dt*3);p.pitch+=(Math.atan2(dy,Math.hypot(dx,dz))-p.pitch)*Math.min(1,dt*3)
  }
  p.pitch=Math.max(-1.2,Math.min(1.2,p.pitch))
  // move
  p.boost=inp.boost
  const fwd=dirOf(p.yaw,0,tmp),side=tmp2.set(Math.cos(p.yaw),0,-Math.sin(p.yaw))
  const want=new V().addScaledVector(fwd,inp.forward).addScaledVector(side,inp.side)
  if(want.lengthSq()>1)want.normalize()
  want.multiplyScalar(SPEED*(p.boost?BOOST:1)*(p.speedScale??1)).addScaledVector(up,inp.lift*LIFT)
  p.vel.lerp(want,1-Math.exp(-3.5*dt))
  const step=p.vel.length()*dt
  if(step>1e-4){
   // From the chest, so a deck or roof under the feet is not a wall; a
   // trace that starts in contact says nothing about the way ahead.
   const d=tmp.copy(p.vel).normalize(),hit=trace(tmp2.copy(p.pos).addScaledVector(up,1.6),d,step+2.5,.9)
   if(hit?.normal&&hit.distance>.05){const n=hit.normal,into=p.vel.dot(n);if(into<0)p.vel.addScaledVector(n,-into)}
  }
  p.pos.addScaledVector(p.vel,dt)
  const floor=ground(p.pos.x,p.pos.z)+2.2
  if(p.pos.y<floor){p.pos.y=floor;p.vel.y=Math.max(0,p.vel.y)}
  p.pos.y=Math.min(p.pos.y,900)
  p.rig.root.position.copy(p.pos);p.rig.root.rotation.y=p.yaw
  p.rig.update(dt,{time,suit:p.suit,fly:1})
  // weapons: assist only for keyboard pilots
  const eye=new V().copy(p.pos).addScaledVector(up,1.03)
  let dir=dirOf(p.yaw,p.pitch)
  if(!pad){const a=aimAssist(dir,eye,targetsNear(p,eye));dir=new V(a.dir.x,a.dir.y,a.dir.z)}
  p.fireCD-=dt
  if(inp.fire&&p.fireCD<=0){
   p.fireCD=FIRE_CD
   const hit=trace(eye,dir,RANGE,0,true),end=hit?.point??eye.clone().addScaledVector(dir,RANGE)
   fx.shot(palmOf(p,p.hand++).clone(),end,false,colorOf(p.suit))
   shooting(p.i)
   // Enemy hits (hit.defense) never throw city debris.
   if(hit&&breakAt(hit.point,PULSE_R,dir.clone(),false,'',hit)&&!hit.defense)debris.hit(hit.point,hit.normal??up,1.1)
  }
  const s=strands[p.i]
  if(inp.beam){
   const hit=trace(eye,dir,RANGE,0,true),end=hit?.point??eye.clone().addScaledVector(dir,RANGE)
   s.forEach((x,k)=>x.draw(palmOf(p,k).clone(),end,colorOf(p.suit),p.beamAge,k))
   p.beamAge+=dt;p.beamClock-=dt
   if(hit&&p.beamClock<=0){p.beamClock=BEAM_TICK;shooting(p.i);if(breakAt(hit.point,BEAM_R,dir.clone(),true,'',hit)&&!hit.defense)debris.hit(hit.point,hit.normal??up,.88)}
  }else{p.beamAge=0;p.beamClock=0;s.forEach(x=>x.hide())}
 }
 let padRef=()=>pad
 function update(dt,time){
  if(!mode)return
  if(pending)spawn()
  if(regrouping)gather()
  for(const p of pilots)fly(p,dt,time)
  split.update(pilots,dt,nearEdge())
  center.set(0,0,0);for(const p of pilots)center.add(p.pos);center.divideScalar(pilots.length)
  for(const p of pilots){
   const d=dirOf(p.yaw,p.pitch*.6,tmp),k=1-Math.exp(-6*dt)
   p.cam.position.lerp(tmp2.copy(p.pos).addScaledVector(d,-15).addScaledVector(up,4.5),k)
   p.cam.lookAt(tmp2.copy(p.pos).addScaledVector(dirOf(p.yaw,p.pitch,tmp),30).addScaledVector(up,1.5))
  }
  // A view that just formed starts framed, so it never opens with a pilot at its edge.
  const keys=new Set()
  for(const g of split.groups)if(g.length>1){groupCam(g,dt,!shared.has(g.join()));keys.add(g.join())}
  shared=keys
 }
 // Pilots about to leave the shared view they are in: they split at once.
 function nearEdge(){
  const out=[],lim=LOCAL.edgeNdc
  for(const g of split.groups){
   const cam=g.length>1&&groupCams.get(g.join())
   if(!cam)continue
   cam.updateMatrixWorld()
   for(const i of g){
    const s=tmp.copy(pilots[i].pos).addScaledVector(up,1).project(cam)
    if(s.z>1||Math.abs(s.x)>lim||Math.abs(s.y)>lim)out.push(i)
   }
  }
  return out
 }
 // One camera for pilots flying together, pulled back to frame them all.
 function groupCam(g,dt,fresh=false){
  const key=g.join(),c=new V(),members=g.map(i=>pilots[i])
  for(const p of members)c.add(p.pos)
  c.divideScalar(g.length)
  let spread=0,sx=0,sz=0
  for(const p of members){spread=Math.max(spread,p.pos.distanceTo(c));sx+=Math.sin(p.yaw);sz+=Math.cos(p.yaw)}
  const yaw=Math.atan2(sx,sz)
  let cam=groupCams.get(key)
  if(!cam){
   cam=new T.PerspectiveCamera(camera.fov,camera.aspect,camera.near,camera.far)
   cam.position.copy(members[0].cam.position)
   groupCams.set(key,cam)
  }
  const want=c.clone().addScaledVector(dirOf(yaw,-.28),-(16+spread*.9)).addScaledVector(up,5+spread*.3)
  cam.position.lerp(want,fresh?1:1-Math.exp(-4*dt))
  cam.lookAt(c)
 }
 const camOf=g=>g.length>1?groupCams.get(g.join())??pilots[g[0]].cam:pilots[g[0]].cam

 // ---- drawing ----
 function render(time,where,vel){
  const groups=split.groups,n=groups.length
  const next=perfScale(n,devicePixelRatio)
  if(next!==scale){scale=next;setScale(scale)}
  views=n
  const W=innerWidth,H=innerHeight,rects=layoutRects(n,W,H)
  panes=rects.map((rect,k)=>({rect,cam:camOf(groups[k]),members:groups[k]}))
  document.body.classList.toggle('coopSplit',n>1)
  if(n===1){
   // One view: the normal pipeline, effects and all.
   const cam=camOf(groups[0])
   camera.position.copy(cam.position);camera.quaternion.copy(cam.quaternion)
   camera.aspect=W/H;camera.updateProjectionMatrix()
   view.render(time,where,0,0,vel)
  }else{
   // Two or three panes: one direct pass each, scissored to its rectangle.
   renderer.setRenderTarget(null)
   renderer.setScissorTest(true)
   rects.forEach((r,k)=>{
    const cam=camOf(groups[k]),y=H-r.y-r.h
    cam.aspect=r.w/r.h;cam.updateProjectionMatrix()
    renderer.setViewport(r.x,y,r.w,r.h);renderer.setScissor(r.x,y,r.w,r.h)
    renderer.render(scene,cam)
   })
   renderer.setScissorTest(false)
   renderer.setViewport(0,0,W,H)
  }
  overlay(groups,rects)
 }
 // Pane badges, reticles and boost marks; tags over pilots sharing a view.
 let paneEls=[]
 function overlay(groups,rects){
  while(paneEls.length<rects.length){const el=document.createElement('div');el.className='coopPane';el.innerHTML='<b></b><i></i>';hud.prepend(el);paneEls.push(el)}
  paneEls.forEach((el,k)=>{
   const r=rects[k],g=groups[k]
   el.hidden=!r
   if(!r)return
   Object.assign(el.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'})
   el.dataset.split=String(rects.length>1)
   el.dataset.solo=String(g.length===1)
   el.querySelector('b').textContent=g.map(i=>NAMES[i]+(pilots[i].boost?' ▲':'')).join(' · ')
  })
  groups.forEach((g,k)=>{
   const r=rects[k],cam=camOf(g)
   for(const i of g){
    const p=pilots[i],t=p.tag
    if(g.length===1){t.hidden=true;continue}
    const s=tmp.copy(p.pos).addScaledVector(up,6).project(cam)
    t.hidden=s.z>1||Math.abs(s.x)>1.05||Math.abs(s.y)>1.05
    if(!t.hidden)t.style.transform=`translate(${(r.x+(s.x+1)/2*r.w).toFixed(1)}px,${(r.y+(1-s.y)/2*r.h).toFixed(1)}px)`
    t.textContent=NAMES[i]+(p.boost?' ▲':'')
   }
  })
  note.textContent=banner;note.hidden=!banner
 }

 return {start,stop,update,render,key,keyUp,clear,padAim,padShoot,regroup,
  get panes(){return panes},
  get active(){return !!mode},get mode(){return mode},get views(){return views},get scale(){return scale},get center(){return center},
  get pilots(){return pilots},get groups(){return split?.groups??[]},
  // test hook: drive the pad pilot from a fake reader
  _pad(f){padRef=f}}
}

// The launcher: three modes, gamepad status, and why it is closed in a room.
export function createCoopLauncher({onPick,inRoom,click=()=>{}}){
 const dlg=document.createElement('dialog');dlg.id='coopLauncher'
 dlg.innerHTML='<h2>Yerel Co-op</h2><p class="room"></p><p class="pad"></p>'+
  '<button type="button" data-mode="kb2"><span>2 oyuncu · iki klavye</span><small>P1 sol klavye · P2 oklar ve numpad</small></button>'+
  '<button type="button" data-mode="kbpad"><span>2 oyuncu · klavye + kumanda</span><small>P1 sol klavye · P2 kumanda</small></button>'+
  '<button type="button" data-mode="kb3"><span>3 oyuncu · iki klavye + kumanda</span><small>P1 sol klavye · P2 oklar ve numpad · P3 kumanda</small></button>'+
  '<p class="numlock">P2 numpad kontrolleri için Num Lock açık kalsın</p>'+
  '<p class="keys">P1: WASD hareket · IJKL bakış · O/U yüksel/alçal · Boşluk atış · H ışın · Sol Shift hız (aç/kapat) · M kilit<br>'+
  'P2: oklar hareket · Num 8456 bakış · Num 9/7 yüksel/alçal · Num 0 atış · Num + ışın · Sağ Ctrl hız (aç/kapat) · Num Enter kilit<br>Esc: herkes için duraklat</p>'+
  '<button type="button" class="close">Kapat</button>'
 document.body.append(dlg)
 const pads=()=>{try{return [...(navigator.getGamepads?.()??[])].some(p=>p&&p.connected!==false&&p.mapping!=='xr-standard')}catch{return false}}
 function sync(){
  const room=inRoom(),pad=pads()
  dlg.querySelector('.room').textContent=room?'Çevrimiçi odadayken yerel co-op başlatılamaz. Önce odadan çık.':''
  dlg.querySelector('.room').hidden=!room
  dlg.querySelector('.pad').textContent=pad?'Kumanda algılandı':'Kumanda modları için bir kumanda tak'
  dlg.querySelector('.pad').dataset.on=String(pad)
  for(const b of dlg.querySelectorAll('[data-mode]'))b.disabled=room||(b.dataset.mode!=='kb2'&&!pad)
 }
 dlg.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  click()
  if(b.classList.contains('close')){dlg.close();return}
  if(b.dataset.mode&&!b.disabled){dlg.close();onPick(b.dataset.mode)}
 })
 addEventListener('gamepadconnected',()=>{if(dlg.open)sync()})
 addEventListener('gamepaddisconnected',()=>{if(dlg.open)sync()})
 return {show(){sync();dlg.showModal()},close:()=>dlg.close(),get open(){return dlg.open},sync,el:dlg}
}
