// Private peer-to-peer rooms over PeerJS (WebRTC data channels). The host
// claims the id `aegis-XXXX` and relays every pilot's state, name and chat
// to the others, so each guest needs one connection (star topology). No Peer
// exists until Create or Join is pressed, so a solo game makes no requests.
export const PREFIX='aegis-',RATE=1/15,STALE=10,MAX_PEERS=7,SMOOTH=12,RETRIES=8
export const NAME_MAX=16,CHAT_MAX=140,CHAT_BURST=5,CHAT_WINDOW=5000
// Weapon visuals: a pulse is one event; a held beam repeats at RATE and fades
// out after BEAM_HOLD without an update. Range is capped at FX_RANGE metres.
export const FX_BURST=40,FX_WINDOW=1000,FX_RANGE=3000,BEAM_HOLD=.35,FX_KINDS=['pulse','beam','off']
// City damage is shared as breakAt() arguments, not geometry. The host keeps a
// log of up to DAMAGE_LOG hits and replays it to late joiners in chunks.
export const DAMAGE_BURST=30,DAMAGE_WINDOW=1000,DAMAGE_LOG=4000,DAMAGE_CHUNK=200,DAMAGE_RADIUS=80
export const RACE_MIN=5,RACE_MAX=8,RACE_LIMIT=3600
const HOST_ONLY=['dmg','dmgs','race','board']
// Contract messages are checked and routed by contract-net.js, not here.
const isContract=d=>typeof d?.t==='string'&&d.t.startsWith('contract:')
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
  if(d.t==='fx')return unpackFx(d)
  if(d.t==='dmg'){const m=unpackDamage(d);return m&&{...m,id:d.id}}
  if(d.t==='dmgs'){
    if(!Array.isArray(d.list)||d.list.length>DAMAGE_CHUNK)return null
    return {t:'dmgs',id:d.id,list:d.list.map(unpackDamage).filter(Boolean)}
  }
  if(d.t==='race'){
    if(typeof d.race!=='string'||!d.race||d.race.length>32)return null
    if(!Array.isArray(d.gates)||d.gates.length<RACE_MIN||d.gates.length>RACE_MAX||!d.gates.every(triple))return null
    return {t:'race',id:d.id,race:d.race,gates:d.gates}
  }
  if(d.t==='lap')return typeof d.race==='string'&&validTime(d.time)?{t:'lap',id:d.id,race:d.race,time:d.time}:null
  if(d.t==='board'){
    if(typeof d.race!=='string'||!Array.isArray(d.rows)||d.rows.length>MAX_PEERS+1)return null
    const rows=d.rows.map(r=>({name:cleanName(r?.name),time:r?.time})).filter(r=>r.name&&validTime(r.time))
    return {t:'board',id:d.id,race:d.race,rows}
  }
  return null
}
const triple=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&abs(n)<1e5)
const validTime=t=>Number.isFinite(t)&&t>0&&t<RACE_LIMIT
// {t:'dmg',p:[x,y,z],r,d:[dx,dy,dz],c}: the arguments of one breakAt() hit.
export function packDamage(p,r,d,continuous){
  return {t:'dmg',p:[p.x,p.y,p.z],r,d:[d.x,d.y,d.z],c:continuous?1:0}
}
export function unpackDamage(d){
  if(!d||!triple(d.p)||!triple(d.d)||!Number.isFinite(d.r)||d.r<=0||d.r>DAMAGE_RADIUS||(d.c!==0&&d.c!==1))return null
  return {t:'dmg',p:d.p,r:d.r,d:d.d,c:d.c}
}
// Pick count consecutive gates from a route of clear-air points.
export function raceRoute(route,count=6,rand=Math.random){
  const n=Math.min(Math.max(count,RACE_MIN),RACE_MAX,route.length)
  const first=floor(rand()*(route.length-n+1))
  return route.slice(first,first+n).map(g=>[g[0],g[1],g[2]])
}
export const sortBoard=rows=>[...rows].sort((a,b)=>a.time-b.time)
// {t:'fx',k,o:[x,y,z],d:[dx,dy,dz],l}: origin, unit direction and range of a
// shot or beam. Visual only: nothing here can damage anyone.
export function packFx(id,k,a,b){
  const d=[b.x-a.x,b.y-a.y,b.z-a.z],l=Math.hypot(...d)
  if(!(l>1e-3))return null
  const m={t:'fx',k,o:[a.x,a.y,a.z],d:d.map(v=>v/l),l:Math.min(l,FX_RANGE)}
  if(id)m.id=id
  return m
}
export function unpackFx(d){
  if(!FX_KINDS.includes(d.k))return null
  if(d.k==='off')return {t:'fx',id:d.id,k:'off'}
  const ok=v=>Array.isArray(v)&&v.length===3&&v.every(n=>Number.isFinite(n)&&abs(n)<1e5)
  if(!ok(d.o)||!ok(d.d)||!Number.isFinite(d.l)||d.l<=0||d.l>FX_RANGE)return null
  const n=hypot(...d.d)
  if(n<.5||n>1.5)return null
  return {t:'fx',id:d.id,k:d.k,o:d.o,d:d.d.map(v=>v/n),l:d.l}
}
// Frame-rate independent blend factor: the remaining gap shrinks by exp(−k·dt).
export const blend=(dt,k=SMOOTH)=>1-exp(-k*dt)
export const turnToward=(a,b,t)=>a+atan2(sin(b-a),cos(b-a))*t

// A room step that has not finished in this time is reported as failed.
export const CONNECT_TIMEOUT=15000
const NO_SERVER='Oda sunucusuna ulaşılamıyor · internet bağlantısını kontrol et'
export function createRoom(scene,{wait=(f,ms)=>setTimeout(f,ms).unref?.(),makeHero,onStatus=()=>{},onChat=()=>{},onPeers=()=>{},onFire=()=>{},onDamage=()=>{},onRace=()=>{},onBoard=()=>{},onContract=()=>{},acceptDamage=()=>true,onMember=()=>{},onRole=()=>{},suitCount=256,Peer,now=()=>Date.now()}={}){
  let peer=null,host=false,me='',clock=0,tries=0,code='',name='',quiet=false
  const conns=new Map(),remotes=new Map(),names=new Map(),said=new Map(),fired=new Map(),acted=new Map()
  let aim=null,beaming=false,race='',results=new Map()
  const broke=new Map(),history=[]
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
    fired.delete(id);broke.delete(id)
    if(gone&&names.has(id)){if(!quiet)onChat({system:true,text:nameOf(id)+' ayrıldı'});names.delete(id);said.delete(id)}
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
    if(fresh)onChat({system:true,text:n+' katıldı'})
    onPeers()
  }
  function message(m){
    if(m.t==='hi')greet(m.id,m.name)
    else if(m.t==='bye')drop(m.id)
    else if(m.t==='fx'&&m.id!==me)onFire(m)
    else if(m.t==='chat'&&m.id!==me)onChat({id:m.id,name:nameOf(m.id),text:m.text})
    else if(m.t==='dmg')onDamage(m)
    else if(m.t==='dmgs')for(const e of m.list)onDamage(e)
    else if(m.t==='race'){race=m.race;onRace(m)}
    else if(m.t==='board'&&m.race===race)onBoard(m.rows)
  }
  function remember(m){
    history.push(m)
    if(history.length>DAMAGE_LOG)history.shift() // shortcut: oldest hits are forgotten by late joiners
  }
  // Host: one finish time per pilot per race, then everyone gets the board.
  function record(id,time){
    if(results.has(id))return
    results.set(id,{name:id===me?name:nameOf(id),time})
    const rows=sortBoard([...results.values()])
    broadcast({t:'board',race,rows})
    onBoard(rows)
  }
  function leave(why='leave'){
    const was=peer&&me?(host?'host':'client'):'solo'
    for(const c of conns.values())c.close()
    conns.clear()
    peer?.destroy();peer=null;host=false;me='';race='';results=new Map();history.length=0
    quiet=true
    for(const id of new Set([...remotes.keys(),...names.keys()]))drop(id)
    quiet=false
    onPeers()
    if(was!=='solo')onRole('solo','',why)
  }
  const count=()=>status(`Oda ${code} · ${conns.size+1} pilot`)
  // A guest may post CHAT_BURST lines per CHAT_WINDOW and FX_BURST weapon
  // events per FX_WINDOW; the host drops the rest.
  function allowed(id,log=said,burst=CHAT_BURST,window=CHAT_WINDOW){
    const t=now(),recent=(log.get(id)||[]).filter(s=>t-s<window)
    if(recent.length>=burst){log.set(id,recent);return false}
    recent.push(t);log.set(id,recent);return true
  }

  function accept(conn){
    if(conns.size>=MAX_PEERS){conn.on('open',()=>conn.close());return}
    conn.on('open',()=>{
      conns.set(conn.peer,conn);count()
      conn.send({t:'hi',id:me,name})
      for(const [id,n] of names)if(id!==conn.peer)conn.send({t:'hi',id,name:n})
      // Late joiners rebuild the damaged city from the host's log.
      for(let i=0;i<history.length;i+=DAMAGE_CHUNK)conn.send({t:'dmgs',list:history.slice(i,i+DAMAGE_CHUNK)})
      onMember(conn.peer,true)
    })
    conn.on('data',d=>{
      if(isContract(d)){if(allowed(conn.peer,acted,FX_BURST,FX_WINDOW))onContract(d,conn.peer);return}
      // The host trusts the channel, not the claimed id.
      const m=Array.isArray(d)?unpack(d,suitCount):unpackMessage(d)
      if(!m)return
      m.id=conn.peer
      if(m.t==='hi'){greet(m.id,m.name);broadcast({t:'hi',id:m.id,name:m.name},conn.peer);return}
      if(m.t==='chat'){
        if(!allowed(m.id))return
        message(m);broadcast({t:'chat',id:m.id,text:m.text},conn.peer);return
      }
      if(m.t==='fx'){
        if(!allowed(m.id,fired,FX_BURST,FX_WINDOW))return
        message(m);broadcast({...m},conn.peer);return
      }
      if(m.t==='dmg'){
        if(!allowed(m.id,broke,DAMAGE_BURST,DAMAGE_WINDOW))return
        const e=unpackDamage(m);if(!acceptDamage(e,conn.peer))return
        remember(e);onDamage(e);broadcast(e,conn.peer);return
      }
      if(m.t==='lap'){if(m.race===race)record(m.id,m.time);return}
      if(m.t)return // only the host announces departures, damage logs, races and boards
      apply(m)
      broadcast(pack(m.id,m,m.yaw,m.fly,m.suit),conn.peer)
    })
    const gone=()=>{if(conns.delete(conn.peer)){drop(conn.peer);acted.delete(conn.peer);onMember(conn.peer,false);broadcast({t:'bye',id:conn.peer});if(peer)count()}}
    conn.on('close',gone);conn.on('error',gone)
  }
  function fail(e){
    const t=e?.type
    status(t==='peer-unavailable'?`Oda ${code} bulunamadı`
      :t==='browser-incompatible'?'Bu tarayıcı oda açamıyor · Chrome, Edge ya da Firefox dene'
      :'Bağlantı kurulamadı · '+(t||e?.message||'hata'))
    leave('error')
  }

  async function create(nick){
    leave();tries=0;name=cleanName(nick)||callsign()
    const P=await loadPeer()
    const attempt=()=>{
      code=roomCode()
      status(`Oda ${code} açılıyor…`)
      const p=peer=new P(PREFIX+code,{debug:0})
      p.on('open',id=>{if(p!==peer)return;me=id;host=true;count();onRole('host',id)})
      wait(()=>{if(p===peer&&!me){status(NO_SERVER);leave()}},CONNECT_TIMEOUT)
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
    if(!validCode(c)){status('4 haneli bir oda kodu gir');return}
    leave();code=c;name=cleanName(nick)||callsign()
    const P=await loadPeer()
    status(`Oda ${c} için bağlanılıyor…`)
    const p=peer=new P({debug:0})
    // Without an id the signalling server never answered; with one, the
    // direct WebRTC link to the host did not open (often a blocking network).
    wait(()=>{
      if(p!==peer||conns.size)return
      status(me?`Oda ${c} ile bağlantı kurulamadı · bu ağ doğrudan bağlantıları engelliyor olabilir`:NO_SERVER)
      leave()
    },CONNECT_TIMEOUT)
    p.on('open',id=>{
      if(p!==peer)return
      me=id
      const conn=p.connect(PREFIX+c,{serialization:'json'})
      conn.on('open',()=>{conns.set(conn.peer,conn);conn.send({t:'hi',name});status(`Oda ${c} için bağlandın`);onPeers();onRole('client',me)})
      conn.on('data',d=>{
        if(Array.isArray(d)){const m=unpack(d,suitCount);if(m)apply(m);return}
        if(isContract(d)){onContract(d,'host');return}
        // Pilot messages name their sender; host messages (damage, races, boards) need not.
        const m=unpackMessage(d);if(m&&(validId(m.id)||HOST_ONLY.includes(m.t)))message(m)
      })
      conn.on('close',()=>{if(p===peer){status(`Oda ${c} kapandı`);leave('host_left')}})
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
  // Local weapon visuals. pulse(a,b) sends at once; beam(a,b) is sent with
  // the next state tick while held, and beam(null) ends it.
  function pulse(a,b){
    if(!conns.size)return
    const m=packFx(host?me:'','pulse',a,b)
    if(m)broadcast(m)
  }
  function beam(a,b){
    if(a){aim=packFx(host?me:'','beam',a,b);return}
    aim=null
    if(beaming&&conns.size)broadcast(host?{t:'fx',id:me,k:'off'}:{t:'fx',k:'off'})
    beaming=false
  }
  // Local city damage: the arguments of a breakAt() hit by this pilot.
  function damage(p,r,d,continuous){
    if(!peer||!me)return
    const m=packDamage(p,r,d,continuous)
    if(!unpackDamage(m))return
    if(host)remember(m)
    if(conns.size)broadcast(m)
  }
  // Host only: forget the log after restoring the city locally.
  function forgetDamage(){history.length=0}
  // A contract message to one guest, or to the whole room (a guest's only peer is the host).
  function sendContract(m,to){
    if(!peer||!me)return
    if(to)conns.get(to)?.open&&conns.get(to).send(m)
    else broadcast(m)
  }
  // Host only: start a race over the given gates for everyone in the room.
  function startRace(gates){
    if(!host||!me)return false
    race=me+'-'+now();results=new Map()
    const m={t:'race',race,gates:gates.map(g=>[g[0],g[1],g[2]])}
    broadcast(m);onRace(m);return true
  }
  function finish(id,time){
    if(id!==race||!validTime(time))return
    if(host)record(me,time)
    else broadcast({t:'lap',race:id,time})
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
      if(aim){broadcast(aim);beaming=true}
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
  return {create,join,leave,update,say,peers,pulse,beam,damage,forgetDamage,sendContract,startRace,finish,remotes,history,
    get id(){return me},get code(){return code},get host(){return host},get connected(){return conns.size>0},get name(){return name}}
}
