// Local co-op: physical key routing and isolation, boost toggles that ignore
// key repeat, the existing gamepad reader routed to one pilot only, keyboard
// aim assist, the split/merge state machine and pane geometry, the
// temporary render scale, the room guard, and a clean exit. No WebGL.
import {strict as assert} from 'node:assert'
import * as T from 'three'
import {LOCAL,KEYMAPS,MODES,padSlot,canStartLocal,createKeyRouter,padInput,pickTarget,aimAssist,createSplit,layoutRects,perfScale} from '../src/local-coop.js'

// ---- thresholds ----
assert.ok(LOCAL.splitDist>LOCAL.mergeDist,'hysteresis gap')
assert.ok(LOCAL.settle>=.3&&LOCAL.settle<=.4)
assert.ok(LOCAL.AIM_ASSIST.coneDeg>=8&&LOCAL.AIM_ASSIST.coneDeg<=10)

// ---- keyboard routing ----
{
 const all=[...Object.values(KEYMAPS.p1),...Object.values(KEYMAPS.p2)]
 assert.equal(new Set(all).size,all.length,'no key shared by two pilots')
 for(const c of ['KeyI','KeyJ','KeyK','KeyL','KeyO','KeyU','Space','KeyH','ShiftLeft','KeyN','KeyM'])assert.ok(Object.values(KEYMAPS.p1).includes(c),c)
 for(const c of ['Numpad8','Numpad4','Numpad5','Numpad6','Numpad9','Numpad7','Numpad0','NumpadAdd','ControlRight','Numpad1','NumpadEnter','ArrowUp'])assert.ok(Object.values(KEYMAPS.p2).includes(c),c)
 // Only physical codes: nothing that depends on the layout's characters.
 assert.ok(all.every(c=>/^(Key[A-Z]|Arrow|Numpad|Space|Shift|Control)/.test(c)))
 const r=createKeyRouter('kb3')
 r.key('KeyW',true);r.key('KeyI',true);r.key('Space',true)
 assert.deepEqual(r.read(0),{forward:1,side:0,lookX:0,lookY:1,lift:0,fire:true,beam:false,boost:false})
 assert.deepEqual(r.read(1),{forward:0,side:0,lookX:0,lookY:0,lift:0,fire:false,beam:false,boost:false},'P1 keys never move P2')
 r.key('ArrowLeft',true);r.key('Numpad9',true);r.key('NumpadAdd',true)
 assert.deepEqual(r.read(1),{forward:0,side:-1,lookX:0,lookY:0,lift:1,fire:false,beam:true,boost:false})
 assert.equal(r.read(0).side,0,'P2 keys never move P1')
 assert.equal(r.read(2).forward,0,'the pad seat has no keys')
 assert.equal(r.key('KeyQ',true),false,'unbound codes are not taken')
 // Boost toggles once per press; key repeat never flips it.
 r.key('ShiftLeft',true);assert.equal(r.read(0).boost,true)
 r.key('ShiftLeft',true,true);r.key('ShiftLeft',true,true);assert.equal(r.read(0).boost,true,'repeat ignored')
 r.key('ShiftLeft',false);r.key('ShiftLeft',true);assert.equal(r.read(0).boost,false,'second press: off')
 r.key('ControlRight',true);assert.equal(r.read(1).boost,true);assert.equal(r.read(0).boost,false)
 // Taps for lock and interact, once.
 r.key('KeyM',true);assert.equal(r.take(0,'lock'),true);assert.equal(r.take(0,'lock'),false);assert.equal(r.take(1,'lock'),false)
 // Blur, pause or exit: no stuck keys.
 assert.ok(r.held(0)>0&&r.held(1)>0)
 r.clear()
 assert.equal(r.held(0),0);assert.equal(r.held(1),0)
 assert.equal(r.read(0).fire,false);assert.equal(r.read(1).beam,false)
 // In K+Gamepad mode the arrow keys belong to nobody.
 const kp=createKeyRouter('kbpad')
 assert.equal(kp.key('ArrowUp',true),false);assert.equal(kp.key('KeyW',true),true)
}

// ---- the existing gamepad reader, routed ----
assert.equal(padSlot('kbpad'),1,'P2 in 2P keyboard + gamepad');assert.equal(padSlot('kb3'),2,'P3 in 3P');assert.equal(padSlot('kb2'),-1)
{
 const held=new Set(['Space','ShiftLeft'])
 const pad={side:.4,forward:-.7,down:c=>held.has(c)}
 const aim={fire:true,beam:false,dx:12,dy:-3}
 assert.deepEqual(padInput(pad,aim),{forward:-.7,side:.4,lookX:0,lookY:0,lift:1,fire:true,beam:false,boost:true,dx:12,dy:-3},'values passed through as read')
}

// ---- aim assist ----
{
 const o={x:0,y:0,z:0},f={x:0,y:0,z:-1}
 const inCone={x:Math.tan(5*Math.PI/180)*100,y:0,z:-100},outCone={x:Math.tan(20*Math.PI/180)*100,y:0,z:-100}
 assert.equal(pickTarget(o,f,[outCone]),null)
 assert.equal(pickTarget(o,f,[inCone,outCone]),inCone)
 assert.equal(pickTarget(o,f,[{x:0,y:0,z:-5000}]),null,'out of range')
 const a=aimAssist(f,o,[inCone])
 const angle=v=>Math.acos(-v.z/Math.hypot(v.x,v.y,v.z))*180/Math.PI
 assert.ok(angle(a.dir)>0&&angle(a.dir)<5,'pulled part of the way: '+angle(a.dir))
 assert.ok(Math.abs(Math.hypot(a.dir.x,a.dir.y,a.dir.z)-1)<1e-9)
 assert.equal(aimAssist(f,o,[outCone]).dir,f,'outside the cone: untouched')
 assert.equal(aimAssist(f,o,[inCone],{enabled:false}).dir,f,'off for solo and the gamepad pilot')
}

// ---- split / merge ----
const at=(x,yaw=0)=>({pos:{x,y:50,z:0},yaw})
{
 const s=createSplit(2)
 assert.deepEqual(s.update([at(0),at(40)],1),[[0,1]],'together')
 assert.deepEqual(s.update([at(0),at(LOCAL.splitDist+1)],1),[[0],[1]],'past splitDist: split')
 // Inside the gap nothing changes, either way.
 const mid=(LOCAL.mergeDist+LOCAL.splitDist)/2
 assert.deepEqual(s.update([at(0),at(mid)],1),[[0],[1]],'band holds split')
 assert.deepEqual(s.update([at(0),at(LOCAL.mergeDist-1)],1),[[0,1]],'back under mergeDist: merge')
 // No flicker: right after a flip the next one waits for the settle time.
 assert.deepEqual(s.update([at(0),at(LOCAL.splitDist+5)],.01),[[0,1]],'settling')
 assert.deepEqual(s.update([at(0),at(mid)],1),[[0,1]],'band holds merged')
 assert.deepEqual(s.update([at(0),at(LOCAL.splitDist+5)],.01),[[0],[1]])
 assert.deepEqual(s.update([at(0),at(LOCAL.mergeDist-5)],.1),[[0],[1]],'still settling')
 // Looking far apart splits even when close.
 const d=createSplit(2)
 assert.deepEqual(d.update([at(0,0),at(10,Math.PI)],1),[[0],[1]],'aim divergence')
 assert.deepEqual(d.update([at(0,0),at(10,.2)],1),[[0,1]])
}
{
 const far=LOCAL.splitDist+50
 const cases=[
  [[at(0),at(10),at(20)],[[0,1,2]]],
  [[at(0),at(10),at(far)],[[0,1],[2]]],
  [[at(0),at(far),at(10)],[[0,2],[1]]],
  [[at(far),at(0),at(10)],[[0],[1,2]]],
  [[at(0),at(far),at(2*far)],[[0],[1],[2]]]]
 for(const [players,want] of cases){const s=createSplit(3);assert.deepEqual(s.update(players,1),want)}
}
// Panes cover the canvas exactly, with positive aspects.
for(const [W,H] of [[1280,720],[1366,768],[1001,577],[800,1200]])for(const n of [1,2,3]){
 const rs=layoutRects(n,W,H)
 assert.equal(rs.length,n)
 assert.equal(rs.reduce((s,r)=>s+r.w*r.h,0),W*H,'no gap')
 for(const r of rs){assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=W&&r.y+r.h<=H,'inside');assert.ok(r.w>0&&r.h>0&&r.w/r.h>0)}
 for(let a=0;a<n;a++)for(let b=a+1;b<n;b++){
  const A=rs[a],B=rs[b]
  assert.ok(A.x+A.w<=B.x||B.x+B.w<=A.x||A.y+A.h<=B.y||B.y+B.h<=A.y,'no overlap')
 }
}

// ---- performance guard ----
assert.equal(perfScale(1,2),1,'one view: player setting')
assert.ok(perfScale(2,1)<1&&perfScale(3,1)<1)
assert.ok(Math.abs(perfScale(2,2)*2-LOCAL.splitScale)<1e-9,'effective pixel ratio capped')

// ---- room guard ----
assert.equal(canStartLocal({role:'solo',roomCode:''}),true)
assert.equal(canStartLocal({role:'host',roomCode:'1234'}),false)
assert.equal(canStartLocal({role:'client',roomCode:''}),false)
assert.equal(canStartLocal({role:'solo',roomCode:'4321'}),false)

// ---- runtime with mocks: routing, rendering, exit ----
{
 const el=()=>{const e={hidden:false,style:{},dataset:{},textContent:'',innerHTML:'',className:'',children:[],classList:{add(){},remove(){},contains:()=>false},
  append(...c){e.children.push(...c)},prepend(...c){e.children.unshift(...c)},remove(){},replaceChildren(){e.children=[]},
  querySelector:()=>el(),querySelectorAll:()=>[],setAttribute(){},addEventListener(){}};return e}
 const bodyClasses=new Set()
 globalThis.document={createElement:el,body:{append(){},classList:{add:c=>bodyClasses.add(c),remove:c=>bodyClasses.delete(c),toggle:(c,on)=>on?bodyClasses.add(c):bodyClasses.delete(c)}},addEventListener(){},hidden:false}
 globalThis.addEventListener=()=>{}
 globalThis.innerWidth=1280;globalThis.innerHeight=720;globalThis.devicePixelRatio=1
 const saved=[];globalThis.localStorage={setItem:(...a)=>saved.push(a),getItem:()=>null}
 const {createLocalCoop}=await import('../src/local-split-screen.js')
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.1,4000)
 const calls=[],renderer={setScissorTest:v=>calls.push(['scissor',v]),setViewport:(...a)=>calls.push(['viewport',...a]),setScissor(){},setRenderTarget(){},render:(s,c)=>calls.push(['render',c])}
 const disposed=[];let views1=0,scaleSet=[],breaks=0
 const makeHero=sc=>{const root=new T.Group();sc.add(root);return {root,palms:[],update(){},material:{dispose:()=>disposed.push(root)}}}
 const hero={root:new T.Group()};hero.root.visible=true
 const fx={shot(){},strand:()=>({draw(){},hide(){}})}
 let padState={side:0,forward:0,down:()=>false}
 const coop=createLocalCoop({scene,camera,renderer,makeHero,hero,trace:()=>null,breakAt:()=>{breaks++;return false},debris:{hit(){}},fx,ground:()=>0,
  towers:()=>[],pad:{get side(){return padState.side},get forward(){return padState.forward},down:c=>padState.down(c)},suitCount:20,view:{render:()=>views1++},
  setScale:s=>scaleSet.push(s),self:()=>({pos:new T.Vector3(0,40,0),yaw:0,suit:0})})
 const key=(code,trusted=true,repeat=false)=>coop.key({code,isTrusted:trusted,repeat,preventDefault(){}},true)
 for(const [mode,padAt] of [['kbpad',1],['kb3',2]]){
  coop.start(mode);coop.update(.016,0)
  assert.equal(coop.pilots.length,MODES[mode].length)
  assert.equal(hero.root.visible,false,'the solo Titan rests')
  assert.ok(bodyClasses.has('coop'))
  const start=coop.pilots.map(p=>p.pos.clone())
  // The pad pushes forward and right and its aim callback turns the view.
  padState={side:1,forward:1,down:c=>c==='Space'}
  coop.padAim(200,0)
  // A synthetic key event (the pad's own button echo) is swallowed, not routed.
  assert.equal(key('KeyW',false),true)
  for(let i=0;i<30;i++)coop.update(1/30,i/30)
  const moved=coop.pilots.map((p,i)=>p.pos.distanceTo(start[i]))
  moved.forEach((m,i)=>i===padAt?assert.ok(m>5,'pad pilot moves'):assert.ok(m<1e-6,'pilot '+(i+1)+' untouched: '+m))
  assert.ok(Math.abs(coop.pilots[padAt].yaw)>.3,'pad aim turns only the pad pilot')
  assert.ok(coop.pilots.every((p,i)=>i===padAt||p.yaw===0))
  assert.ok(coop.pilots[padAt].pos.y>start[padAt].y,'pad A (Space) lifts')
  padState={side:0,forward:0,down:()=>false}
  // Keyboard P1 moves P1 only.
  const p1=coop.pilots[0].pos.clone(),pp=coop.pilots[padAt].pos.clone()
  assert.equal(key('KeyW'),true)
  for(let i=0;i<20;i++)coop.update(1/30,1+i/30)
  assert.ok(coop.pilots[0].pos.distanceTo(p1)>3)
  coop.keyUp({code:'KeyW',isTrusted:true})
  // Pad triggers fire for the pad pilot through the same callback.
  coop.padShoot(0,true);coop.update(1/30,3);coop.padShoot(0,false)
  // Escape and the pad's pause key go to the shared pause.
  assert.equal(coop.key({code:'Escape',isTrusted:true,preventDefault(){}},true),false)
  assert.equal(coop.key({code:'KeyP',isTrusted:false,preventDefault(){}},true),false)
  // Paused: menus get every key.
  assert.equal(coop.key({code:'KeyW',isTrusted:true,preventDefault(){}},false),false)
  coop.stop()
 }
 // Render: one view uses the normal pipeline once; panes scissor and reset.
 coop.start('kb3');coop.update(.016,0)
 calls.length=0;views1=0;coop.render(0,new T.Vector3(),new T.Vector3())
 assert.equal(views1,1);assert.equal(calls.filter(c=>c[0]==='render').length,0)
 const [a,b,c]=coop.pilots
 b.pos.x+=LOCAL.splitDist*3;c.pos.x-=LOCAL.splitDist*3
 coop.update(1,1);calls.length=0;views1=0
 coop.render(1,new T.Vector3(),new T.Vector3())
 assert.equal(coop.views,3);assert.equal(views1,0)
 assert.equal(calls.filter(c=>c[0]==='render').length,3,'three passes')
 assert.deepEqual(calls.at(-2),['scissor',false]);assert.deepEqual(calls.at(-1),['viewport',0,0,1280,720])
 assert.ok(scaleSet.at(-1)<1,'temporary render cap with 3 panes')
 for(const p of coop.pilots)assert.ok(Math.abs(p.cam.aspect-(p===c?1280/360:640/360))<1e-9,'pane aspect')
 // Two together, one away: two passes.
 c.pos.copy(a.pos).x+=10;coop.update(1,2);coop.update(1,3);calls.length=0
 coop.render(2,new T.Vector3(),new T.Vector3())
 assert.equal(coop.views,2);assert.equal(calls.filter(c=>c[0]==='render').length,2)
 // Exit: rigs gone, materials disposed, full viewport, scale back, solo Titan back.
 const rigs=coop.pilots.map(p=>p.rig.root)
 calls.length=0
 const back=coop.stop()
 assert.ok(back&&back.pos instanceof T.Vector3,'P1 hands back its place')
 assert.ok(rigs.every(r=>!scene.children.includes(r)));assert.ok(rigs.every(r=>disposed.includes(r)))
 assert.deepEqual(calls,[['scissor',false],['viewport',0,0,1280,720]])
 assert.equal(scaleSet.at(-1),1);assert.equal(hero.root.visible,true);assert.ok(!bodyClasses.has('coop'))
 assert.equal(coop.active,false);assert.equal(saved.length,0,'no saved setting touched')
 assert.equal(coop.key({code:'KeyW',isTrusted:true,preventDefault(){}},true),false,'solo keys untouched after exit')
 assert.ok(breaks>=0)
}
console.log('local-coop38 ok')
// A pilot at the edge of the shared view gets its own pane at once, even
// inside mergeDist and during the settle time; the others stay together.
{
 const s=createSplit(3)
 const near=[at(0),at(10),at(20)]
 assert.deepEqual(s.update(near,1),[[0,1,2]])
 assert.deepEqual(s.update(near,.01,[2]),[[0,1],[2]],'edge split, no wait')
 assert.deepEqual(s.update(near,.01),[[0,1],[2]],'settle holds it')
 assert.deepEqual(s.update(near,LOCAL.settle),[[0,1,2]],'back inside mergeDist after settle')
 const two=createSplit(2)
 two.update([at(0),at(LOCAL.splitDist+5)],1)
 assert.deepEqual(two.update([at(0),at(LOCAL.splitDist+5)],.01,[0]),[[0],[1]],'already split: nothing to do')
 assert.ok(LOCAL.edgeNdc>0&&LOCAL.edgeNdc<1)
 console.log('local-coop38 edge ok')
}
