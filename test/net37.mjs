import {strict as assert} from 'node:assert'
import {createRoom,roomCode,validCode,pack,unpack,unpackMessage,cleanName,cleanText,callsign,blend,turnToward,PREFIX,STALE,CHAT_BURST,CHAT_WINDOW,CHAT_MAX,packFx,unpackFx,FX_BURST,FX_WINDOW,FX_RANGE,BEAM_HOLD,RATE} from '../src/net37.js'
import {remoteFx} from '../src/fx37.js'
import * as T from 'three'
import {placeTag,tagText,EDGE} from '../src/room37-ui.js'

const near=(a,b,e=1e-9)=>assert(Math.abs(a-b)<e,`${a} vs ${b}`)

// Codes and packets
for(const r of [0,.00001,.4821,.99999])assert(validCode(roomCode(()=>r)))
assert.equal(roomCode(()=>.4821),'4821');assert.equal(roomCode(()=>0),'0000')
assert(!validCode('482')&&!validCode('48a1')&&!validCode(' 4821'))
const sample=pack('p1',{x:1,y:2,z:-3},.5,true,4)
assert.deepEqual(unpack(sample,27),{id:'p1',x:1,y:2,z:-3,yaw:.5,fly:true,suit:4})
for(const bad of [null,{},[1,2],['p',1,2,3,4,1,99],['p',NaN,2,3,4,0,0],['p',1,2,3,4,2,0],['',1,2,3,4,0,0],[7,1,2,3,4,0,0],['p',1e9,2,3,4,0,0],['p',1,2,3,4,0,1.5]])
  assert.equal(unpack(bad,27),null,JSON.stringify(bad))

// The blend is frame-rate independent: 6 steps at 60 Hz equal 12 at 120 Hz.
let a=0,b=0
for(let i=0;i<6;i++)a+=(1-a)*blend(1/60)
for(let i=0;i<12;i++)b+=(1-b)*blend(1/120)
near(a,b);near(a,1-Math.exp(-12*.1))
near(turnToward(3,-3,1),-3+2*Math.PI) // takes the short way across ±π
assert(Math.abs(turnToward(3,-3,.5))>3)

// A fake signaling server and data channels, all in memory.
const server=new Map(),taken=new Set(),created=[]
const later=f=>queueMicrotask(f)
class Emitter{constructor(){this.h={}}on(e,f){(this.h[e]??=[]).push(f);return this}emit(e,...a){for(const f of this.h[e]||[])f(...a)}}
class FakeConn extends Emitter{
  constructor(peer){super();this.peer=peer;this.open=false;this.sent=[]}
  send(d){this.sent.push(d);const o=this.other;if(this.open&&o.open)later(()=>o.emit('data',JSON.parse(JSON.stringify(d))))}
  close(){if(!this.open)return;this.open=this.other.open=false;later(()=>{this.emit('close');this.other.emit('close')})}
}
let anon=0
class FakePeer extends Emitter{
  constructor(id){
    super()
    if(typeof id!=='string')id='guest'+ ++anon
    created.push(id);this.id=id
    later(()=>{
      if(taken.has(id)||server.has(id))return this.emit('error',{type:'unavailable-id'})
      server.set(id,this);this.emit('open',id)
    })
  }
  connect(id){
    const local=new FakeConn(id),remote=new FakeConn(this.id);local.other=remote;remote.other=local
    later(()=>{
      const host=server.get(id)
      if(!host)return this.emit('error',{type:'peer-unavailable'})
      host.emit('connection',remote)
      later(()=>{local.open=remote.open=true;remote.emit('open');local.emit('open')})
    })
    return local
  }
  destroy(){if(server.get(this.id)===this)server.delete(this.id)}
}
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(r=>setTimeout(r,0))}

let clock=0
function client(){
  const heroes=[],log=[],chat=[]
  const scene={removed:[],remove(o){this.removed.push(o)}}
  const makeHero=()=>{const h={root:{position:{x:0,y:0,z:0},rotation:{y:0},visible:true},updates:[],update(dt,s){h.updates.push(s)}};heroes.push(h);return h}
  const room=createRoom(scene,{makeHero,suitCount:27,onStatus:s=>log.push(s),onChat:m=>chat.push(m),Peer:FakePeer,now:()=>clock})
  return {room,heroes,log,chat,scene}
}
const frame=(c,pos,visible=true,dt=.1)=>c.room.update(dt,{pos,yaw:pos.yaw??0,fly:true,suit:3,time:1,visible})
const lines=(c,name)=>c.chat.filter(m=>!m.system&&m.name===name).map(m=>m.text)
const notes=c=>c.chat.filter(m=>m.system).map(m=>m.text)

// Names and chat text from other players are cleaned and capped.
assert.equal(cleanName('  Ali\u0007\n '),'Ali');assert.equal(cleanName('x'.repeat(40)).length,16)
assert.equal(cleanName(42),'');assert.equal(cleanText('a'.repeat(500)).length,CHAT_MAX)
assert.match(callsign(),/^[A-Z][a-z]+-\d\d$/)
assert.deepEqual(unpackMessage({t:'hi',name:' Ali '}),{t:'hi',id:undefined,name:'Ali'})
for(const bad of [null,[],{t:'hi',name:''},{t:'chat',text:'\u0000'},{t:'kick'},'hi'])assert.equal(unpackMessage(bad),null)

// Creating retries on unavailable-id. Force the first two random codes to collide.
const realRandom=Math.random,seq=[.1111,.2222,.4821]
Math.random=()=>seq.length?seq.shift():realRandom()
taken.add(PREFIX+'1111');taken.add(PREFIX+'2222')
const host=client()
await host.room.create('Host <b>\u0007');await settle()
Math.random=realRandom
assert.deepEqual(created.slice(0,3),[PREFIX+'1111',PREFIX+'2222',PREFIX+'4821'])
assert.equal(host.room.code,'4821');assert(host.room.host);assert.equal(host.room.name,'Host <b>')
assert.match(host.log.at(-1),/Room 4821 · 1 pilot$/)

// Bad codes never create a peer.
const before=created.length
const g0=client();await g0.room.join('12');assert.equal(created.length,before);assert.match(g0.log.at(-1),/4-digit/)

// Missing rooms report clearly.
await g0.room.join('9999');await settle();assert.match(g0.log.at(-1),/Room 9999 not found/)

// Two guests join, one without a name. Everyone learns every name.
const g1=client(),g2=client()
await g1.room.join('4821','Ali');await g2.room.join(' 4821 ','');await settle()
assert.equal(g1.log.at(-1),'Joined room 4821');assert.match(host.log.at(-1),/3 pilots/)
const g2name=g2.room.name;assert.match(g2name,/^[A-Z][a-z]+-\d\d$/,'empty names get a callsign')
assert.deepEqual(notes(host),['Ali joined',g2name+' joined'])
assert(notes(g1).includes(g2name+' joined')&&notes(g1).includes('Host <b> joined'))

// Each guest sees the host and the other guest through the relay.
frame(host,{x:10,y:20,z:30});frame(g1,{x:-5,y:1,z:2,yaw:1});frame(g2,{x:7,y:7,z:7});await settle()
assert.equal(host.heroes.length,2);assert.equal(g1.heroes.length,2);assert.equal(g2.heroes.length,2)
const target=[...g2.room.remotes.values()].map(r=>r.target)
assert(target.some(t=>t.x===-5&&t.yaw===1&&t.fly&&t.suit===3),'guest 2 sees guest 1 through the host')
assert(target.some(t=>t.x===10),'guest 2 sees the host')
// The host replaces a claimed id with the channel's peer id.
assert.deepEqual([...host.room.remotes.keys()].sort(),['guest2','guest3'])
// The pilot list carries names and sorts by distance.
const list=g2.room.peers({x:8,y:7,z:7})
assert.deepEqual(list.map(p=>p.name),['Ali','Host <b>']) // about 15 m and 27 m away
assert(list[0].distance<=list[1].distance)
near(list.find(p=>p.name==='Ali').distance,Math.hypot(-13,-6,-5))
assert.equal(list.find(p=>p.name==='Ali').yaw,1)

// Chat reaches everyone once, cleaned, with the sender's name.
assert.equal(g1.room.say('  hi\u0000 there '),'hi there')
await settle()
assert.deepEqual(lines(host,'Ali'),['hi there']);assert.deepEqual(lines(g2,'Ali'),['hi there'])
assert.deepEqual(g1.chat.filter(m=>m.self).map(m=>m.text),['hi there'],'senders see their own line once')
assert.equal(lines(g1,'Ali').length,1)
host.room.say('welcome');await settle()
assert.deepEqual(lines(g1,'Host <b>'),['welcome']);assert.deepEqual(lines(g2,'Host <b>'),['welcome'])
assert.equal(g1.room.say('   '),'')

// The host drops chat floods: CHAT_BURST lines per CHAT_WINDOW per guest.
for(let i=0;i<CHAT_BURST+2;i++)g1.room.say('spam '+i)
await settle()
assert.equal(lines(host,'Ali').length,CHAT_BURST);assert.equal(lines(g2,'Ali').length,CHAT_BURST)
clock+=CHAT_WINDOW+1
g1.room.say('later');await settle()
assert.equal(lines(g2,'Ali').at(-1),'later')

// Remote pilots ease toward the target and hide outside play.
const r=[...g1.room.remotes.values()].find(r=>r.target.x===10)
assert.equal(r.hero.root.position.x,10,'new remotes spawn at their first state')
frame(host,{x:20,y:20,z:30});await settle()
frame(g1,{x:0,y:0,z:0},true,.1)
near(r.hero.root.position.x,10+10*blend(.1))
const n=r.hero.updates.length
frame(g1,{x:0,y:0,z:0},false,.1)
assert.equal(r.hero.root.visible,false);assert.equal(r.hero.updates.length,n,'hidden remotes skip animation')

// A guest leaving is removed on the host at once and announced to the others.
g2.room.leave();await settle()
assert.equal(host.room.remotes.size,1);assert.match(host.log.at(-1),/2 pilots/)
assert.equal(notes(host).at(-1),g2name+' left');assert.equal(notes(g1).at(-1),g2name+' left')
assert(!g1.room.peers().some(p=>p.name===g2name))
assert(!notes(g2).some(t=>t.endsWith(' left')),'leaving yourself is quiet')

// Silent peers time out but keep their name for when they come back.
for(let t=0;t<=STALE+1;t+=1)frame(g1,{x:0,y:0,z:0},true,1)
assert.equal(g1.room.remotes.size,0,'stale remotes are dropped')
assert(!notes(g1).includes('Host <b> left'))
frame(host,{x:1,y:1,z:1});await settle()
assert.deepEqual(g1.room.peers().map(p=>p.name),['Host <b>'])

// The host closing ends the room for guests.
host.room.leave();await settle()
assert.equal(g1.log.at(-1),'Room 4821 closed');assert.equal(g1.room.connected,false)
assert.equal(g1.room.say('anyone?'),'','no chat outside a room')

// Nametags: on screen at the projected point, otherwise clamped to the border.
let at=placeTag({x:0,y:0,z:-10},{x:0,y:0},800,600)
assert.deepEqual(at,{x:400,y:300,edge:false,angle:0})
at=placeTag({x:50,y:0,z:-10},{x:3,y:0},800,600)
assert(at.edge);near(at.x,800-EDGE);near(at.y,300);near(at.angle,0)
at=placeTag({x:-1,y:2,z:10},{x:9,y:9},800,600)
assert(at.edge&&at.y===EDGE&&at.x<400,'behind and up-left points to the top edge, left of centre')
at=placeTag({x:0,y:0,z:10},{x:0,y:0},800,600)
assert(at.edge);near(at.x,400);near(at.y,600-EDGE)
assert.equal(tagText('Ali',340.4),'Ali · 340m')

// Weapon events: origin, unit direction and capped range, validated on arrival.
const shotFx=packFx('p','pulse',{x:0,y:0,z:0},{x:3,y:4,z:0})
assert.deepEqual(shotFx,{t:'fx',k:'pulse',o:[0,0,0],d:[.6,.8,0],l:5,id:'p'})
assert.equal(packFx('','beam',{x:0,y:0,z:0},{x:0,y:0,z:1e5}).l,FX_RANGE)
assert.equal(packFx('','pulse',{x:1,y:1,z:1},{x:1,y:1,z:1}),null)
assert.deepEqual(unpackFx({k:'off',id:'p'}),{t:'fx',id:'p',k:'off'})
for(const bad of [{k:'nuke',o:[0,0,0],d:[1,0,0],l:1},{k:'pulse',o:[0,0],d:[1,0,0],l:1},{k:'pulse',o:[0,0,0],d:[0,0,0],l:1},
  {k:'pulse',o:[0,0,0],d:[1,0,0],l:FX_RANGE+1},{k:'beam',o:[NaN,0,0],d:[1,0,0],l:1},{k:'pulse',o:[0,0,0],d:[1,0,0],l:-1}])
  assert.equal(unpackFx(bad),null,JSON.stringify(bad))

// Shots and beams reach the other pilots through the host, under the shooter's id.
function firing(){
  const heroes=[],log=[],events=[]
  const makeHero=()=>{const h={root:{position:{x:0,y:0,z:0},rotation:{y:0},visible:true},update(){}};heroes.push(h);return h}
  const room=createRoom({remove(){}},{makeHero,suitCount:27,onStatus:s=>log.push(s),onFire:e=>events.push(e),Peer:FakePeer,now:()=>clock})
  return {room,log,events}
}
const H=firing(),A=firing(),B=firing()
await H.room.create('H');await settle()
await A.room.join(H.room.code,'A');await B.room.join(H.room.code,'B');await settle()
A.room.pulse({x:0,y:0,z:0},{x:0,y:0,z:-10});await settle()
assert.equal(H.events.length,1);assert.equal(B.events.length,1);assert.equal(A.events.length,0,'shooters do not get their own shots back')
assert.equal(B.events[0].k,'pulse');assert.equal(B.events[0].id,H.events[0].id);near(B.events[0].l,10)
assert.deepEqual(B.events[0].d,[0,0,-1])
H.room.pulse({x:1,y:0,z:0},{x:1,y:5,z:0});await settle()
assert.equal(A.events.at(-1).id,PREFIX+H.room.code,'host shots carry the host id');assert.deepEqual(A.events.at(-1).d,[0,1,0])
// A held beam rides the state tick; releasing it sends one off.
const st=(c,dt=RATE)=>c.room.update(dt,{pos:{x:0,y:0,z:0},yaw:0,fly:true,suit:0,time:0,visible:true})
B.room.beam({x:0,y:0,z:0},{x:20,y:0,z:0});st(B);st(B);await settle()
assert.equal(A.events.filter(e=>e.k==='beam').length,2)
B.room.beam(null);B.room.beam(null);await settle()
assert.equal(A.events.filter(e=>e.k==='off').length,1,'one off per release')
// The host drops weapon floods beyond FX_BURST per FX_WINDOW per pilot.
const before2=B.events.length
for(let i=0;i<FX_BURST+15;i++)A.room.pulse({x:0,y:0,z:0},{x:1,y:0,z:0})
await settle()
assert(B.events.length-before2<=FX_BURST,'flood is capped')
clock+=FX_WINDOW+1
A.room.pulse({x:0,y:0,z:0},{x:1,y:0,z:0});await settle()
assert.equal(B.events.at(-1).k,'pulse')
for(const c of [H,A,B])c.room.leave()

// Remote drawing: pulses from the remote palm to the shooter's aim point, beams
// from both palms until BEAM_HOLD passes without an update.
const shots=[],strands=[]
const fakeFx={shot:(a,b,laser,ink)=>shots.push({a:a.toArray(),b:b.toArray(),laser,ink}),
  strand:name=>{const st={name,draws:[],hidden:0,draw(a,b,ink){st.draws.push({a:a.toArray(),b:b.toArray(),ink})},hide(){st.hidden++}};strands.push(st);return st}}
const palm=(x)=>({getWorldPosition:o=>o.set(x,0,0)})
const pilot={target:{suit:4},hero:{root:{visible:true},palms:[palm(1),palm(2)]}}
const fakeRoom={remotes:new Map([['p',pilot]])}
const rfx=remoteFx(fakeRoom,fakeFx,{colorOf:s=>s?0x123456:null})
rfx.handle({k:'pulse',id:'p',o:[0,0,0],d:[0,0,-1],l:50})
assert.deepEqual(shots[0],{a:[2,0,0],b:[0,0,-50],laser:false,ink:0x123456})
rfx.handle({k:'pulse',id:'p',o:[0,0,0],d:[0,0,-1],l:50})
assert.deepEqual(shots[1].a,[1,0,0],'hands alternate')
rfx.handle({k:'pulse',id:'ghost',o:[7,8,9],d:[1,0,0],l:1})
assert.deepEqual(shots[2],{a:[7,8,9],b:[8,8,9],laser:false,ink:null},'unknown pilots shoot from the sent origin')
pilot.hero.root.visible=false;rfx.handle({k:'pulse',id:'p',o:[0,0,0],d:[1,0,0],l:1});pilot.hero.root.visible=true
assert.equal(shots.length,3,'hidden pilots fire nothing')
rfx.handle({k:'beam',id:'p',o:[0,0,0],d:[1,0,0],l:30})
rfx.update(.1)
assert.equal(strands.length,2);assert.deepEqual(strands.map(s=>s.draws.at(-1).a),[[1,0,0],[2,0,0]])
assert.deepEqual(strands[0].draws.at(-1).b,[30,0,0])
rfx.update(BEAM_HOLD)
assert(strands.every(s=>s.hidden===1),'a beam without updates fades out')
rfx.handle({k:'beam',id:'p',o:[0,0,0],d:[1,0,0],l:30});rfx.handle({k:'off',id:'p'});rfx.update(.01)
assert(strands.every(s=>s.hidden===2),'off ends a beam at once')
fakeRoom.remotes.delete('p');rfx.handle({k:'beam',id:'p',o:[0,0,0],d:[1,0,0],l:30});rfx.update(.01)
assert(strands.every(s=>s.hidden===3),'beams of departed pilots stay hidden')
console.log('net37: rooms, names, chat, weapons, flood limits, relay, nametags and smoothing ok')
