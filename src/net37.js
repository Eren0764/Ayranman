// Private peer-to-peer rooms over PeerJS (WebRTC data channels). The host
// claims the id `aegis-XXXX` and relays every pilot's state to the others,
// so each guest needs one connection (star topology). No Peer exists until
// Create or Join is pressed, so a solo game still makes no network requests.
export const PREFIX='aegis-',RATE=1/15,STALE=10,MAX_PEERS=7,SMOOTH=12,RETRIES=8
const {exp,atan2,sin,cos,floor,abs}=Math

export const roomCode=(rand=Math.random)=>String(floor(rand()*1e4)).padStart(4,'0')
export const validCode=c=>/^\d{4}$/.test(c)
export const pack=(id,pos,yaw,fly,suit)=>[id,pos.x,pos.y,pos.z,yaw,fly?1:0,suit]
// Packets come from other players: reject anything that is not a sane state.
export function unpack(d,suitCount=256){
  if(!Array.isArray(d)||d.length!==7)return null
  const [id,x,y,z,yaw,fly,suit]=d
  if(typeof id!=='string'||!id||id.length>64)return null
  if(![x,y,z,yaw].every(v=>Number.isFinite(v)&&abs(v)<1e5))return null
  if(!Number.isInteger(suit)||suit<0||suit>=suitCount||(fly!==0&&fly!==1))return null
  return {id,x,y,z,yaw,fly:fly===1,suit}
}
// Frame-rate independent blend factor: the remaining gap shrinks by exp(−k·dt).
export const blend=(dt,k=SMOOTH)=>1-exp(-k*dt)
export const turnToward=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t

export function createRoom(scene,{makeHero,onStatus=()=>{},suitCount=256,Peer}={}){
  let peer=null,host=false,me='',clock=0,tries=0,code=''
  const conns=new Map(),remotes=new Map()
  const status=s=>onStatus(s)
  const loadPeer=async()=>Peer??(Peer=(await import('peerjs')).Peer)

  function drop(id){
    const r=remotes.get(id);if(!r)return
    // shortcut: the root leaves the scene but its geometry is not disposed, since
    // hero meshes share cached buffers with the local pilot. Fine for a few joins.
    scene.remove(r.hero.root);remotes.delete(id)
  }
  function apply(m){
    if(m.id===me)return
    let r=remotes.get(m.id)
    if(!r){
      if(remotes.size>=MAX_PEERS)return
      const hero=makeHero(scene)
      hero.root.position.x=m.x;hero.root.position.y=m.y;hero.root.position.z=m.z;hero.root.rotation.y=m.yaw
      r={hero,target:m,seen:0};remotes.set(m.id,r)
    }
    r.target=m;r.seen=0
  }
  function leave(){
    for(const c of conns.values())c.close()
    conns.clear()
    peer?.destroy();peer=null;host=false;me=''
    for(const id of [...remotes.keys()])drop(id)
  }
  const count=()=>status(`Room ${code} · ${conns.size+1} pilot${conns.size?'s':''}`)

  function accept(conn){
    if(conns.size>=MAX_PEERS){conn.on('open',()=>conn.close());return}
    conn.on('open',()=>{conns.set(conn.peer,conn);count()})
    conn.on('data',d=>{
      const m=unpack(d,suitCount);if(!m)return
      m.id=conn.peer // the host trusts the channel, not the claimed id
      apply(m)
      const out=pack(m.id,m,m.yaw,m.fly,m.suit)
      for(const [id,c] of conns)if(id!==conn.peer&&c.open)c.send(out)
    })
    const gone=()=>{if(conns.delete(conn.peer)){drop(conn.peer);if(peer)count()}}
    conn.on('close',gone);conn.on('error',gone)
  }
  function fail(e){status(e?.type==='peer-unavailable'?`Room ${code} not found`:'Connection failed · '+(e?.type||e?.message||'error'));leave()}

  async function create(){
    leave();tries=0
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
  async function join(value){
    const c=String(value??'').trim()
    if(!validCode(c)){status('Enter a 4-digit room code');return}
    leave();code=c
    const P=await loadPeer()
    status(`Joining room ${c}…`)
    const p=peer=new P({debug:0})
    p.on('open',id=>{
      if(p!==peer)return
      me=id
      const conn=p.connect(PREFIX+c,{serialization:'json'})
      conn.on('open',()=>{conns.set(conn.peer,conn);status(`Joined room ${c}`)})
      conn.on('data',d=>{const m=unpack(d,suitCount);if(m)apply(m)})
      conn.on('close',()=>{if(p===peer){status(`Room ${c} closed`);leave()}})
    })
    p.on('error',e=>{if(p===peer)fail(e)})
  }

  // Call once per frame. Sends at RATE, eases remote pilots toward their last
  // state and hides them outside play.
  function update(dt,{pos,yaw,fly,suit,time,visible}){
    if(peer&&me&&conns.size&&(clock+=dt)>=RATE){
      clock%=RATE
      const out=pack(me,pos,yaw,fly,suit)
      for(const c of conns.values())if(c.open)c.send(out)
    }
    const t=blend(dt)
    for(const [id,r] of remotes){
      if((r.seen+=dt)>STALE){drop(id);continue}
      const {root}=r.hero,m=r.target
      root.visible=visible
      root.position.x+=(m.x-root.position.x)*t
      root.position.y+=(m.y-root.position.y)*t
      root.position.z+=(m.z-root.position.z)*t
      root.rotation.y=turnToward(root.rotation.y,m.yaw,t)
      if(visible)r.hero.update(dt,{time,suit:m.suit,fly:+m.fly})
    }
  }
  return {create,join,leave,update,remotes,
    get code(){return code},get host(){return host},get connected(){return conns.size>0}}
}
