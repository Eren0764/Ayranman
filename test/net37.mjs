import {strict as assert} from 'node:assert'
import {createRoom,roomCode,validCode,pack,unpack,blend,turnToward,PREFIX,STALE} from '../src/net37.js'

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

function client(){
  const heroes=[],log=[]
  const scene={removed:[],remove(o){this.removed.push(o)}}
  const makeHero=()=>{const h={root:{position:{x:0,y:0,z:0},rotation:{y:0},visible:true},updates:[],update(dt,s){h.updates.push(s)}};heroes.push(h);return h}
  const room=createRoom(scene,{makeHero,suitCount:27,onStatus:s=>log.push(s),Peer:FakePeer})
  return {room,heroes,log,scene}
}
const frame=(c,pos,visible=true,dt=.1)=>c.room.update(dt,{pos,yaw:pos.yaw??0,fly:true,suit:3,time:1,visible})

// Creating retries on unavailable-id. Force the first two random codes to collide.
const realRandom=Math.random,seq=[.1111,.2222,.4821]
Math.random=()=>seq.length?seq.shift():realRandom()
taken.add(PREFIX+'1111');taken.add(PREFIX+'2222')
const host=client()
await host.room.create();await settle()
Math.random=realRandom
assert.deepEqual(created.slice(0,3),[PREFIX+'1111',PREFIX+'2222',PREFIX+'4821'])
assert.equal(host.room.code,'4821');assert(host.room.host)
assert.match(host.log.at(-1),/Room 4821 · 1 pilot$/)

// Bad codes never create a peer.
const before=created.length
const g0=client();await g0.room.join('12');assert.equal(created.length,before);assert.match(g0.log.at(-1),/4-digit/)

// Missing rooms report clearly.
await g0.room.join('9999');await settle();assert.match(g0.log.at(-1),/Room 9999 not found/)

// Two guests join. Each sees the host and the other guest through the relay.
const g1=client(),g2=client()
await g1.room.join('4821');await g2.room.join(' 4821 ');await settle()
assert.equal(g1.log.at(-1),'Joined room 4821');assert.match(host.log.at(-1),/3 pilots/)
frame(host,{x:10,y:20,z:30});frame(g1,{x:-5,y:1,z:2,yaw:1});frame(g2,{x:7,y:7,z:7});await settle()
assert.equal(host.heroes.length,2);assert.equal(g1.heroes.length,2);assert.equal(g2.heroes.length,2)
const target=[...g2.room.remotes.values()].map(r=>r.target)
assert(target.some(t=>t.x===-5&&t.yaw===1&&t.fly&&t.suit===3),'guest 2 sees guest 1 through the host')
assert(target.some(t=>t.x===10),'guest 2 sees the host')
// The host replaces a claimed id with the channel's peer id.
assert.deepEqual([...host.room.remotes.keys()].sort(),['guest2','guest3'])

// Remote pilots ease toward the target and hide outside play.
const r=[...g1.room.remotes.values()].find(r=>r.target.x===10)
assert.equal(r.hero.root.position.x,10,'new remotes spawn at their first state')
frame(host,{x:20,y:20,z:30});await settle()
frame(g1,{x:0,y:0,z:0},true,.1)
near(r.hero.root.position.x,10+10*blend(.1))
const n=r.hero.updates.length
frame(g1,{x:0,y:0,z:0},false,.1)
assert.equal(r.hero.root.visible,false);assert.equal(r.hero.updates.length,n,'hidden remotes skip animation')

// A guest leaving is removed on the host at once; silent peers time out.
g2.room.leave();await settle()
assert.equal(host.room.remotes.size,1);assert.match(host.log.at(-1),/2 pilots/)
for(let t=0;t<=STALE+1;t+=1)frame(g1,{x:0,y:0,z:0},true,1)
assert.equal(g1.room.remotes.size,0,'stale remotes are dropped')

// The host closing ends the room for guests.
frame(host,{x:1,y:1,z:1});await settle()
host.room.leave();await settle()
assert.equal(g1.log.at(-1),'Room 4821 closed');assert.equal(g1.room.connected,false)
console.log('net37: rooms, retry, relay and smoothing ok')
