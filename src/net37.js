// Private peer-to-peer rooms over PeerJS (WebRTC data channels). The host
// claims the id `aegis-XXXX` and relays every pilot's state, name and chat
// to the others, so each guest needs one connection (star topology). No Peer
// exists until Create or Join is pressed, so a solo game makes no requests.
export const PREFIX='aegis-',RATE=1/15,STALE=10,MAX_PEERS=7,SMOOTH=12,RETRIES=8
export const NAME_MAX=16,CHAT_MAX=140,CHAT_BURST=5,CHAT_WINDOW=5000
const {exp,atan2,sin,cos,floor,abs,hypot}=Math

export const roomCode=(rand=Math.random)=>String(floor(rand()*1e4)).padStart(4,'0')
export const validCode=c=>/^\d{4}$/.test(c)
const CALLSIGNS=['Falcon','Viper','Comet','Nova','Raven','Bolt','Echo','Orbit','Flare','Ion','Drift','Vector']
export const callsign=(rand=Math.random)=>CALLSIGNS[floor(rand()*CALLSIGNS.length)]+'-'+String(floor(rand()*100)).padStart(2,'0')
// Names and chat come from other players: strip control characters, trim and cap.
// Shown with textContent only, never as HTML.
const clean=(s,max)=>typeof s==='string'?s.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g,'').trim().slice(0,max):''
export const cleanName=s=>clean(s,NAME_MAX)
export const cleanText=s=>clean(s,CHAT_MAX)

export const pack=(id,pos,yaw,fly,suit)=>[id,pos.x,pos.y,pos.z,yaw,fly?1:0,suit]
// Packets come from other players: reject anything that is not a sane state.
export function unpack(d,suitCount=256){
  if(!Array.isArray(d)||d.length!==7)return null
  const [id,x,y,z,yaw,fly,suit]=d
  if(!validId(id))return null
  if(![x,y,z,yaw].every(v=>Number.isFinite(v)&&abs(v)<1e5))return null
  if(!Number.isInteger(suit)||suit<0||suit>=suitCount||(fly!==0&&fly!==1))return null
  return {id,x,y,z,yaw,fly:fly===1,suit}
}
const validId=id=>typeof id==='string'&&id.length>0&&id.length<=64
// Name, chat and leave messages are small objects: {t:'hi',id,name},
// {t:'chat',id,text} and {t:'bye',id}. Guests omit id; the host fills it in.
export function unpackMessage(d){
  if(!d||typeof d!=='object'||Array.isArray(d))return null
  if(d.t==='hi'){const name=cleanName(d.name);return name?{t:'hi',id:d.id,name}:null}
  if(d.t==='chat'){const text=cleanText(d.text);return text?{t:'chat',id:d.id,text}:null}
  if(d.t==='bye')return {t:'bye',id:d.id}
  return null
}
// Frame-rate independent blend factor: the remaining gap shrinks by exp(−k·dt).
export const blend=(dt,k=SMOOTH)=>1-exp(-k*dt)
export const turnToward=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t

export function createRoom(scene,{makeHero,onStatus=()=>{},onChat=()=>{},onPeers=()=>{},suitCount=256,Peer,now=()=>Date.now()}={}){
  let peer=null,host=false,me='',clock=0,tries=0,code='',name='',quiet=false
  const conns=new Map(),remotes=new Map(),names=new Map(),said=new Map()
  const status=s=>onStatus(s)
  const loadPeer=async()=>Peer??(Peer=(await import('peerjs')).Peer)
  const nameOf=id=>names.get(id)||'Pilot'
  const broadcast=(out,except)=>{for(const [id,c] of conns)if(id!==except&&c.open)c.send(out)}

  // A silent pilot loses only its Titan and comes back with its name. A pilot
  // that left (closed channel, or the host's bye) also loses its name.
  function drop(id,gone=true){
    const r=remotes.get(id)
    if(r){
      // shortcut: the root leaves the scene but its geometry is not disposed, since
      // hero meshes share cached buffers with the local pilot. Fine for a few joins.
      scene.remove(r.hero.root);remotes.delete(id)
    }
    if(gone&&names.has(id)){if(!quiet)onChat({system:true,text:nameOf(id)+' left'});names.delete(id);said.delete(id)}
    onPeers()
  }
  function apply(m){
    if(m.id===me)return
    let r=remotes.get(m.id)
    if(!r){
      if(remotes.size>=MAX_PEERS)return
      const hero=makeHero(scene)
      hero.root.position.x=m.x;hero.root.position.y=m.y;hero.root.position.z=m.z;hero.root.rotation.y=m.yaw
      r={hero,target:m,seen:0,get name(){return nameOf(m.id)}};remotes.set(m.id,r)
      onPeers()
    }
    r.target=m;r.seen=0
  }
  function greet(id,n){
    if(id===me)return
    const fresh=!names.has(id)
    names.set(id,n)
    if(fresh)onChat({system:true,text:n+' joined'})
    onPeers()
  }
  function message(m){
    if(m.t==='hi')greet(m.id,m.name)
    else if(m.t==='bye')drop(m.id)
    else if(m.t==='chat'&&m.id!==me)onChat({id:m.id,name:nameOf(m.id),text:m.text})
  }
  function leave(){
    for(const c of conns.values())c.close()
    conns.clear()
    peer?.destroy();peer=null;host=false;me=''
    quiet=true
    for(const id of new Set([...remotes.keys(),...names.keys()]))drop(id)
    quiet=false
    onPeers()
  }
  const count=()=>status(`Room ${code} · ${conns.size+1} pilot${conns.size?'s':''}`)
  // A guest may post CHAT_BURST lines per CHAT_WINDOW; the host drops the rest.
  function allowed(id){
    const t=now(),recent=(said.get(id)||[]).filter(s=>t-s<CHAT_WINDOW)
    if(recent.length>=CHAT_BURST){said.set(id,recent);return false}
    recent.push(t);said.set(id,recent);return true
  }

  function accept(conn){
    if(conns.size>=MAX_PEERS){conn.on('open',()=>conn.close());return}
    conn.on('open',()=>{
      conns.set(conn.peer,conn);count()
      conn.send({t:'hi',id:me,name})
      for(const [id,n] of names)if(id!==conn.peer)conn.send({t:'hi',id,name:n})
    })
    conn.on('data',d=>{
      // The host trusts the channel, not the claimed id.
      const m=Array.isArray(d)?unpack(d,suitCount):unpackMessage(d)
      if(!m)return
      m.id=conn.peer
      if(m.t==='hi'){greet(m.id,m.name);broadcast({t:'hi',id:m.id,name:m.name},conn.peer);return}
      if(m.t==='chat'){
        if(!allowed(m.id))return
        message(m);broadcast({t:'chat',id:m.id,text:m.text},conn.peer);return
      }
      if(m.t)return // only the host announces departures
      apply(m)
      broadcast(pack(m.id,m,m.yaw,m.fly,m.suit),conn.peer)
    })
    const gone=()=>{if(conns.delete(conn.peer)){drop(conn.peer);broadcast({t:'bye',id:conn.peer});if(peer)count()}}
    conn.on('close',gone);conn.on('error',gone)
  }
  function fail(e){
    const t=e?.type
    status(t==='peer-unavailable'?`Room ${code} not found`
      :t==='browser-incompatible'?'This browser cannot open rooms · try Chrome, Edge or Firefox'
      :'Connection failed · '+(t||e?.message||'error'))
    leave()
  }

  async function create(nick){
    leave();tries=0;name=cleanName(nick)||callsign()
    const P=await loadPeer()
    const attempt=()=>{
      code=roomCode()
      status(`Opening room ${code}…`)
      const p=peer=new P(PREFIX+code,{debug:0})
      p.on('open',id=>{if(p!==peer)return;me=id;host=true;count()})
      p.on('connection',c=>{if(p===peer)accept(c)})
      p.on('error',e=>{
        if(p!==peer)return
        if(e?.type==='unavailable-id'&&++tries<=RETRIES){p.destroy();peer=null;attempt()}
        else fail(e)
      })
    }
    attempt()
  }
  async function join(value,nick){
    const c=String(value??'').trim()
    if(!validCode(c)){status('Enter a 4-digit room code');return}
    leave();code=c;name=cleanName(nick)||callsign()
    const P=await loadPeer()
    status(`Joining room ${c}…`)
    const p=peer=new P({debug:0})
    p.on('open',id=>{
      if(p!==peer)return
      me=id
      const conn=p.connect(PREFIX+c,{serialization:'json'})
      conn.on('open',()=>{conns.set(conn.peer,conn);conn.send({t:'hi',name});status(`Joined room ${c}`);onPeers()})
      conn.on('data',d=>{
        if(Array.isArray(d)){const m=unpack(d,suitCount);if(m)apply(m);return}
        const m=unpackMessage(d);if(m&&validId(m.id))message(m)
      })
      conn.on('close',()=>{if(p===peer){status(`Room ${c} closed`);leave()}})
    })
    p.on('error',e=>{if(p===peer)fail(e)})
  }
  // Post a chat line. Returns the cleaned line for local echo, or '' if nothing was sent.
  function say(value){
    const text=cleanText(value)
    if(!text||!conns.size)return ''
    if(host&&!allowed(me))return ''
    broadcast(host?{t:'chat',id:me,text}:{t:'chat',text})
    onChat({id:me,name,text,self:true})
    return text
  }
  // Last reported state of every remote pilot, nearest first when pos is given.
  function peers(pos){
    const list=[...remotes].map(([id,r])=>({id,name:r.name,x:r.target.x,y:r.target.y,z:r.target.z,yaw:r.target.yaw,
      distance:pos?hypot(r.target.x-pos.x,r.target.y-pos.y,r.target.z-pos.z):0}))
    return pos?list.sort((a,b)=>a.distance-b.distance):list
  }

  // Call once per frame. Sends at RATE, eases remote pilots toward their last
  // state and hides them outside play.
  function update(dt,{pos,yaw,fly,suit,time,visible}){
    if(peer&&me&&conns.size&&(clock+=dt)>=RATE){
      clock%=RATE
      broadcast(pack(me,pos,yaw,fly,suit))
    }
    const t=blend(dt)
    for(const [id,r] of remotes){
      if((r.seen+=dt)>STALE){drop(id,false);continue}
      const {root}=r.hero,m=r.target
      root.visible=visible
      root.position.x+=(m.x-root.position.x)*t
      root.position.y+=(m.y-root.position.y)*t
      root.position.z+=(m.z-root.position.z)*t
      root.rotation.y=turnToward(root.rotation.y,m.yaw,t)
      if(visible)r.hero.update(dt,{time,suit:m.suit,fly:+m.fly})
    }
  }
  return {create,join,leave,update,say,peers,remotes,
    get code(){return code},get host(){return host},get connected(){return conns.size>0},get name(){return name}}
}
