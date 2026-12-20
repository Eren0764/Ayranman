import {strict as assert} from 'node:assert'
import {createRoom,roomCode,validCode,pack,unpack,unpackMessage,cleanName,cleanText,callsign,blend,turnToward,PREFIX,STALE,CHAT_BURST,CHAT_WINDOW,CHAT_MAX,packFx,unpackFx,FX_BURST,FX_WINDOW,FX_RANGE,BEAM_HOLD,RATE,packDamage,unpackDamage,raceRoute,sortBoard,DAMAGE_BURST,DAMAGE_WINDOW,DAMAGE_CHUNK,DAMAGE_RADIUS,RACE_MIN,RACE_MAX,CONNECT_TIMEOUT} from '../src/net37.js'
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
assert.match(host.log.at(-1),/Oda 4821 · 1 pilot$/)

// Bad codes never create a peer.
const before=created.length
const g0=client();await g0.room.join('12');assert.equal(created.length,before);assert.match(g0.log.at(-1),/4 haneli/)

// Missing rooms report clearly.
await g0.room.join('9999');await settle();assert.match(g0.log.at(-1),/Oda 9999 bulunamadı/)

// Two guests join, one without a name. Everyone learns every name.
const g1=client(),g2=client()
await g1.room.join('4821','Ali');await g2.room.join(' 4821 ','');await settle()
assert.equal(g1.log.at(-1),'Oda 4821 için bağlandın');assert.match(host.log.at(-1),/3 pilot$/)
const g2name=g2.room.name;assert.match(g2name,/^[A-Z][a-z]+-\d\d$/,'empty names get a callsign')
assert.deepEqual(notes(host),['Ali katıldı',g2name+' katıldı'])
assert(notes(g1).includes(g2name+' katıldı')&&notes(g1).includes('Host <b> katıldı'))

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
assert.equal(host.room.remotes.size,1);assert.match(host.log.at(-1),/2 pilot$/)
assert.equal(notes(host).at(-1),g2name+' ayrıldı');assert.equal(notes(g1).at(-1),g2name+' ayrıldı')
assert(!g1.room.peers().some(p=>p.name===g2name))
assert(!notes(g2).some(t=>t.endsWith(' ayrıldı')),'leaving yourself is quiet')

// Silent peers time out but keep their name for when they come back.
for(let t=0;t<=STALE+1;t+=1)frame(g1,{x:0,y:0,z:0},true,1)
assert.equal(g1.room.remotes.size,0,'stale remotes are dropped')
assert(!notes(g1).includes('Host <b> ayrıldı'))
frame(host,{x:1,y:1,z:1});await settle()
assert.deepEqual(g1.room.peers().map(p=>p.name),['Host <b>'])

// The host closing ends the room for guests.
host.room.leave();await settle()
assert.equal(g1.log.at(-1),'Oda 4821 kapandı');assert.equal(g1.room.connected,false)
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
  const heroes=[],log=[],events=[],hits=[],races=[],boards=[]
  const makeHero=()=>{const h={root:{position:{x:0,y:0,z:0},rotation:{y:0},visible:true},update(){}};heroes.push(h);return h}
  const room=createRoom({remove(){}},{makeHero,suitCount:27,onStatus:s=>log.push(s),onFire:e=>events.push(e),
    onDamage:e=>hits.push(e),onRace:m=>races.push(m),onBoard:r=>boards.push(r),Peer:FakePeer,now:()=>clock})
  return {room,log,events,hits,races,boards}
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

// City damage travels as breakAt() arguments and is validated on arrival.
const hit=packDamage({x:1,y:2,z:3},4.5,{x:0,y:-1,z:0},true)
assert.deepEqual(hit,{t:'dmg',p:[1,2,3],r:4.5,d:[0,-1,0],c:1})
assert.deepEqual(unpackDamage(hit),hit)
for(const bad of [{p:[1,2],r:1,d:[0,0,0],c:0},{p:[1,2,3],r:0,d:[0,0,0],c:0},{p:[1,2,3],r:DAMAGE_RADIUS+1,d:[0,0,0],c:0},
  {p:[1,2,3],r:1,d:[0,NaN,0],c:0},{p:[1,2,3],r:1,d:[0,0,0],c:2},null])assert.equal(unpackDamage(bad),null,JSON.stringify(bad))
assert.deepEqual(unpackMessage({t:'dmgs',list:[hit,{bad:1},hit]}).list.length,2,'bad entries in a replay are skipped')
assert.equal(unpackMessage({t:'dmgs',list:Array(DAMAGE_CHUNK+1).fill(hit)}),null)

// The host logs every hit, relays guests' hits and replays the log to late joiners.
const D=firing(),E=firing(),F=firing()
await D.room.create('D');await settle()
D.room.damage({x:0,y:0,z:0},3,{x:1,y:0,z:0},false)
await E.room.join(D.room.code,'E');await settle()
assert.deepEqual(E.hits.map(h=>h.p),[[0,0,0]],'a late joiner replays the hits made before it arrived')
E.room.damage({x:5,y:0,z:0},2,{x:0,y:0,z:1},true);await settle()
assert.deepEqual(D.hits.map(h=>h.p),[[5,0,0]]);assert.equal(D.hits[0].c,1)
assert.equal(D.room.history.length,2)
await F.room.join(D.room.code,'F');await settle()
assert.deepEqual(F.hits.map(h=>h.p),[[0,0,0],[5,0,0]],'replay keeps the order of the hits')
D.room.damage({x:9,y:0,z:0},1,{x:0,y:1,z:0},false);await settle()
assert.equal(E.hits.at(-1).p[0],9);assert.equal(F.hits.at(-1).p[0],9)
assert.equal(E.hits.filter(h=>h.p[0]===5).length,0,'pilots do not get their own hits back')
// Floods are capped per pilot; restoring the city on the host empties the log.
const n0=F.hits.length
clock+=DAMAGE_WINDOW+1 // start with an empty allowance
for(let i=0;i<DAMAGE_BURST+10;i++)E.room.damage({x:i,y:1,z:1},1,{x:0,y:1,z:0},false)
await settle()
assert.equal(F.hits.length-n0,DAMAGE_BURST)
clock+=DAMAGE_WINDOW+1
D.room.forgetDamage();assert.equal(D.room.history.length,0)

// Races: only the host starts one; every pilot gets the gates; finish times
// come back as one board, fastest first, one time per pilot.
const route=Array.from({length:20},(_,i)=>[i,10+i,-i])
const picked=raceRoute(route,6,()=>.5)
assert.equal(picked.length,6);assert.deepEqual(picked[0],route[7]);assert.deepEqual(picked[5],route[12])
assert.equal(raceRoute(route,2,()=>0).length,RACE_MIN);assert.equal(raceRoute(route,99,()=>.999).length,RACE_MAX)
assert.deepEqual(raceRoute(route,6,()=>.999).at(-1),route[19],'the window never runs off the route')
assert.equal(E.room.startRace(picked),false,'guests cannot start a race')
assert(D.room.startRace(picked));await settle()
for(const c of [D,E,F])assert.deepEqual(c.races.at(-1).gates,picked)
const id=D.races.at(-1).race;assert.equal(E.races.at(-1).race,id)
for(const bad of [{t:'race',race:'x',gates:picked.slice(0,RACE_MIN-1)},{t:'race',race:'x',gates:[...picked,...picked]},{t:'race',race:'',gates:picked},{t:'race',race:'x',gates:[[0,0],...picked.slice(1)]}])
  assert.equal(unpackMessage(bad),null,JSON.stringify(bad))
E.room.finish(id,42.5);F.room.finish(id,40.25);await settle()
E.room.finish(id,1);F.room.finish('old-race',1);E.room.finish(id,-3);await settle()
D.room.finish(id,50);await settle()
const final=[{name:'F',time:40.25},{name:'E',time:42.5},{name:'D',time:50}]
assert.deepEqual(D.boards.at(-1),final);assert.deepEqual(E.boards.at(-1),final);assert.deepEqual(F.boards.at(-1),final)
assert.equal(D.boards.length,3,'one board per finisher')
assert.deepEqual(sortBoard([{name:'a',time:3},{name:'b',time:1}]).map(r=>r.name),['b','a'])
for(const c of [D,E,F])c.room.leave()

// A room step that never finishes is reported instead of hanging forever.
{
  const quiet=class{on(){}connect(){return {on(){}}}destroy(){}}           // server never answers
  const deaf=class{on(e,f){if(e==='open')later(()=>f('guest-x'))}connect(){return {on(){},close(){}}}destroy(){}} // link never opens
  const trial=async(Peer,act)=>{
    const timers=[],log=[]
    const room=createRoom({remove(){}},{Peer,wait:(f,ms)=>timers.push([f,ms]),onStatus:t=>log.push(t)})
    await act(room);await settle()
    assert.equal(timers.length,1);assert.equal(timers[0][1],CONNECT_TIMEOUT)
    timers[0][0]()
    return log.at(-1)
  }
  assert.match(await trial(quiet,r=>r.create('A')),/sunucusuna ulaşılamıyor/)
  assert.match(await trial(quiet,r=>r.join('1234','B')),/sunucusuna ulaşılamıyor/)
  assert.match(await trial(deaf,r=>r.join('1234','B')),/Oda 1234 ile bağlantı kurulamadı/)
  // A room that opened in time ignores its timer.
  const ok=[],host=createRoom({remove(){}},{Peer:FakePeer,makeHero:()=>({root:{position:{x:0,y:0,z:0},rotation:{y:0}},update(){}}),wait:f=>ok.push(f),onStatus:t=>ok.status=t})
  await host.create('H');await settle();ok[0]();assert.match(ok.status,/^Oda \d{4} · 1 pilot$/);host.leave()
}

// The gate course runs a room route and reports the finish time.
const fakeEl=()=>({textContent:'',style:{}})
globalThis.document??={getElementById:fakeEl}
const {makeCourse}=await import('../src/course.js')
const scene3={add(){}},course=makeCourse(scene3),camera=new T.PerspectiveCamera()
const stock=course.gates.length;let time=0
course.start(new T.Vector3(),picked,t=>time=t)
assert.equal(course.gates.length,6);assert(course.active)
for(const g of picked)course.update(.5,new T.Vector3(...g),camera,()=>{},()=>{})
assert(!course.active);near(time,3)
course.start(new T.Vector3());assert.equal(course.gates.length,stock,'the solo gate run keeps its own route')
course.clear()
console.log('net37: rooms, names, chat, weapons, damage replay, races, flood limits, relay, nametags and smoothing ok')
