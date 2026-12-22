// Local co-op: the pure parts. Physical key routing for two keyboard pilots,
// the gamepad pilot's view of the existing gamepad reader, keyboard aim
// assist, the split/merge state machine with hysteresis, pane rectangles and
// the temporary render scale. No DOM and no WebGL here, so tests run in Node.
import {BALANCE} from './contracts-balance.js'

export const LOCAL=BALANCE.LOCAL_COOP

// e.code only, so a Turkish-Q layout (I/ı) or any other layout keeps the
// same physical keys.
export const KEYMAPS={
 p1:{forward:'KeyW',left:'KeyA',back:'KeyS',right:'KeyD',lookUp:'KeyI',lookLeft:'KeyJ',lookDown:'KeyK',lookRight:'KeyL',
  up:'KeyO',down:'KeyU',fire:'Space',beam:'KeyH',boost:'ShiftLeft',interact:'KeyN',lock:'KeyM'},
 p2:{forward:'ArrowUp',left:'ArrowLeft',back:'ArrowDown',right:'ArrowRight',lookUp:'Numpad8',lookLeft:'Numpad4',lookDown:'Numpad5',lookRight:'Numpad6',
  up:'Numpad9',down:'Numpad7',fire:'Numpad0',beam:'NumpadAdd',boost:'ControlRight',interact:'Numpad1',lock:'NumpadEnter'}
}
// Slot sources per mode. 'pad' is the existing gamepad reader.
export const MODES={kb2:['p1','p2'],kbpad:['p1','pad'],kb3:['p1','p2','pad']}
export const padSlot=mode=>MODES[mode]?.indexOf('pad')??-1
// Online rooms and local co-op never run together.
export const canStartLocal=({role='solo',roomCode=''}={})=>role==='solo'&&!roomCode

const blank=()=>({forward:0,side:0,lookX:0,lookY:0,lift:0,fire:false,beam:false,boost:false})

// Keyboard routing for the keyboard slots of a mode. key() answers whether a
// code belongs to a local pilot; held keys only ever move their own pilot.
export function createKeyRouter(mode){
 const slots=MODES[mode]??[]
 const owner=new Map(),seats=slots.map(()=>({keys:new Set(),boost:false,taps:new Set()}))
 slots.forEach((s,i)=>{if(KEYMAPS[s])for(const [action,code] of Object.entries(KEYMAPS[s]))owner.set(code,{i,action})})
 return {
  key(code,down,repeat=false){
   const o=owner.get(code)
   if(!o)return false
   const seat=seats[o.i]
   if(!down){seat.keys.delete(code);return true}
   // A held key repeats: never a second toggle or tap.
   if(repeat||seat.keys.has(code))return true
   seat.keys.add(code)
   if(o.action==='boost')seat.boost=!seat.boost
   if(o.action==='interact'||o.action==='lock')seat.taps.add(o.action)
   return true
  },
  read(i){
   const seat=seats[i],map=KEYMAPS[slots[i]]
   if(!seat||!map)return blank()
   const on=a=>seat.keys.has(map[a])?1:0
   return {forward:on('forward')-on('back'),side:on('right')-on('left'),lookX:on('lookRight')-on('lookLeft'),lookY:on('lookUp')-on('lookDown'),
    lift:on('up')-on('down'),fire:!!on('fire'),beam:!!on('beam'),boost:seat.boost}
  },
  // One-shot presses (lock, interact) since the last call.
  take(i,action){const s=seats[i];return !!s?.taps.delete(action)},
  // Window blur, hidden tab, pause, exit: nothing stays held.
  clear(){for(const s of seats){s.keys.clear();s.taps.clear()}},
  held:i=>seats[i]?.keys.size??0,
  get slots(){return slots}
 }
}

// The gamepad pilot reads the existing reader's own outputs unchanged: its
// stick values, its held button codes, and the aim and trigger callbacks it
// already makes. Nothing is remapped here.
export function padInput(pad,aim){
 const held=c=>!!pad?.down?.(c)
 return {forward:pad?.forward||0,side:pad?.side||0,lookX:0,lookY:0,
  lift:(held('Space')?1:0)-(held('KeyC')?1:0),fire:!!aim.fire,beam:!!aim.beam,boost:held('ShiftLeft'),
  dx:aim.dx,dy:aim.dy}
}

// ---- keyboard aim assist ----
const len=v=>Math.hypot(v.x,v.y,v.z)
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z
// The candidate closest to the aim inside the cone and range, or null.
export function pickTarget(origin,dir,points,cfg=LOCAL.AIM_ASSIST){
 const cos=Math.cos(cfg.coneDeg*Math.PI/180),d=len(dir)||1
 let best=null,bestCos=cos
 for(const p of points){
  const v={x:p.x-origin.x,y:p.y-origin.y,z:p.z-origin.z},l=len(v)
  if(l<1||l>cfg.range)continue
  const c=dot(v,dir)/(l*d)
  if(c>bestCos){bestCos=c;best=p}
 }
 return best
}
// Bend `dir` a share of the way toward a target in the cone. Off (solo, the
// gamepad pilot) or nothing in the cone: the same direction comes back.
export function aimAssist(dir,origin,points,{enabled=true,cfg=LOCAL.AIM_ASSIST}={}){
 if(!enabled)return {dir,target:null}
 const t=pickTarget(origin,dir,points,cfg)
 if(!t)return {dir,target:null}
 const d=len(dir)||1,v={x:t.x-origin.x,y:t.y-origin.y,z:t.z-origin.z},l=len(v)
 const k=cfg.pull,out={x:dir.x/d*(1-k)+v.x/l*k,y:dir.y/d*(1-k)+v.y/l*k,z:dir.z/d*(1-k)+v.z/l*k},n=len(out)
 return {dir:{x:out.x/n,y:out.y/n,z:out.z/n},target:t}
}

// ---- split / merge ----
const yawGap=(a,b)=>{const d=Math.abs(((a-b)%(2*Math.PI)+3*Math.PI)%(2*Math.PI)-Math.PI);return d*180/Math.PI}
// players: [{pos:{x,y,z},yaw}]. Each pair keeps its own merged flag; a flag
// only flips past the far side of the gap, and not again for `settle` s.
export function createSplit(count,cfg=LOCAL){
 const pairs=[]
 for(let a=0;a<count;a++)for(let b=a+1;b<count;b++)pairs.push({a,b,merged:true,wait:0})
 let groups=[[...Array(count).keys()]]
 // edge: pilots near the edge of the shared view they are in right now.
 function update(players,dt=0,edge=[]){
  for(const p of pairs){
   p.wait=Math.max(0,p.wait-dt)
   if(p.merged&&(edge.includes(p.a)||edge.includes(p.b))){p.merged=false;p.wait=cfg.settle;continue}
   if(p.wait>0)continue
   const A=players[p.a],B=players[p.b]
   const dist=Math.hypot(A.pos.x-B.pos.x,A.pos.y-B.pos.y,A.pos.z-B.pos.z)
   const apart=yawGap(A.yaw,B.yaw)>cfg.aimDivergeDeg
   const next=p.merged?!(dist>=cfg.splitDist||apart):dist<=cfg.mergeDist&&!apart
   if(next!==p.merged){p.merged=next;p.wait=cfg.settle}
  }
  // Connected pilots share one view, in pilot order.
  const root=[...Array(count).keys()],find=i=>root[i]===i?i:(root[i]=find(root[i]))
  for(const p of pairs)if(p.merged)root[find(p.b)]=find(p.a)
  const by=new Map()
  for(let i=0;i<count;i++){const r=find(i);if(!by.has(r))by.set(r,[]);by.get(r).push(i)}
  groups=[...by.values()]
  return groups
 }
 return {update,get groups(){return groups},pairs}
}
// Pane rectangles in CSS pixels, top-left origin, covering the canvas with
// no gap or overlap: one full; two side by side; three as two on top and one
// wide below.
export function layoutRects(n,W,H){
 W=Math.max(1,Math.floor(W));H=Math.max(1,Math.floor(H))
 const hw=Math.floor(W/2),hh=Math.floor(H/2)
 if(n<=1)return [{x:0,y:0,w:W,h:H}]
 if(n===2)return [{x:0,y:0,w:hw,h:H},{x:hw,y:0,w:W-hw,h:H}]
 return [{x:0,y:0,w:hw,h:hh},{x:hw,y:0,w:W-hw,h:hh},{x:0,y:hh,w:W,h:H-hh}]
}
// Temporary render scale for 2–3 panes: the effective pixel ratio drops to
// at most splitScale. One pane: the player's own setting, untouched.
export function perfScale(views,dpr=1,cfg=LOCAL){
 if(views<2)return 1
 return Math.min(1,cfg.splitScale/Math.max(1,dpr))
}
