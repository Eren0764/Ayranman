import * as T from 'three'

// Room HUD: nametags over remote Titans with edge arrows for pilots off screen,
// the pilot list with Teleport buttons and the chat box. Every string from
// another player goes through textContent, never innerHTML.
export const TAG_LIFT=2.35,EDGE=34,CHAT_LINES=6,CHAT_LIFE=12000,BOARD_LIFE=30000

// Screen placement for a point in camera space (x right, y up, −z forward).
// On screen: the projected point. Behind or outside: a spot on the screen
// border, inset by EDGE, along the direction towards the point.
export function placeTag(cam,ndc,width,height){
  const ahead=cam.z<-.1
  if(ahead&&Math.abs(ndc.x)<=1&&Math.abs(ndc.y)<=1)
    return {x:(ndc.x+1)/2*width,y:(1-ndc.y)/2*height,edge:false,angle:0}
  let dx=cam.x,dy=-cam.y
  if(Math.hypot(dx,dy)<1e-6)dx=0,dy=1 // straight behind: point down
  const angle=Math.atan2(dy,dx),ux=Math.cos(angle),uy=Math.sin(angle)
  const hw=width/2-EDGE,hh=height/2-EDGE
  const s=Math.min(Math.abs(ux)>1e-6?hw/Math.abs(ux):Infinity,Math.abs(uy)>1e-6?hh/Math.abs(uy):Infinity)
  return {x:width/2+ux*s,y:height/2+uy*s,edge:true,angle}
}
export const tagText=(name,distance)=>name+' · '+Math.round(distance)+'m'

export function roomUI(room,{by,onTeleport,onTyping}){
  const tags=new Map(),layer=by('tags37'),table=by('board37')
  let boardTimer=0,box=by('chat37'),log=by('chatLog37'),input=by('chatInput37'),list=by('roomPeers')
  const cam=new T.Vector3(),ndc=new T.Vector3()

  function chat({name,text,system,self}){
    const line=document.createElement('p')
    if(system)line.className='system'
    else{
      const who=document.createElement('b')
      who.textContent=name+(self?' (sen)':'')
      line.append(who,' ')
    }
    line.append(text)
    log.append(line)
    while(log.children.length>CHAT_LINES)log.firstElementChild.remove()
    setTimeout(()=>line.classList.add('old'),CHAT_LIFE)
  }
  function open(){
    if(!room.connected)return false
    box.classList.add('typing');input.hidden=false;input.focus();onTyping()
    return true
  }
  function close(){
    box.classList.remove('typing');input.hidden=true;input.value=''
    if(document.activeElement===input)input.blur()
  }
  // Keys typed into chat never reach the flight controls.
  input.addEventListener('keydown',e=>{
    e.stopPropagation()
    if(e.key==='Enter'){e.preventDefault();room.say(input.value);close()}
    else if(e.key==='Escape'){e.preventDefault();close()}
  })
  input.addEventListener('blur',close)

  function peers(){
    box.hidden=!room.connected
    const rows=room.peers().map(p=>{
      const li=document.createElement('li'),label=document.createElement('span'),go=document.createElement('button')
      label.textContent=p.name
      go.type='button';go.textContent='Işınlan';go.dataset.id=p.id;go.setAttribute('aria-label',p.name+' yanına ışınlan')
      li.append(label,go);return li
    })
    list.replaceChildren(...rows)
    list.hidden=!rows.length
  }
  list.addEventListener('click',e=>{const id=e.target.closest?.('button')?.dataset.id;if(id)onTeleport(id)})

  // Call after the camera moves for the frame.
  function draw(camera,pos){
    const width=innerWidth,height=innerHeight
    for(const [id,el] of tags)if(!room.remotes.has(id)){el.remove();tags.delete(id)}
    for(const [id,r] of room.remotes){
      let el=tags.get(id)
      if(!el){
        el=document.createElement('div');el.className='tag37'
        el.append(document.createElement('i'),document.createElement('span'))
        layer.append(el);tags.set(id,el)
      }
      const root=r.hero.root
      cam.set(root.position.x,root.position.y+TAG_LIFT,root.position.z).applyMatrix4(camera.matrixWorldInverse)
      ndc.copy(cam).applyMatrix4(camera.projectionMatrix)
      const at=placeTag(cam,ndc,width,height)
      const text=tagText(r.name,Math.hypot(root.position.x-pos.x,root.position.y-pos.y,root.position.z-pos.z))
      if(el.lastChild.textContent!==text)el.lastChild.textContent=text
      el.classList.toggle('edge',at.edge)
      // Keep the whole edge label on screen, not just its centre.
      if(at.edge){
        const hw=el.offsetWidth/2+4,hh=el.offsetHeight/2+4
        at.x=Math.min(Math.max(at.x,hw),width-hw);at.y=Math.min(Math.max(at.y,hh),height-hh)
      }
      el.style.transform=`translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) translate(-50%,${at.edge?'-50%':'-100%'})`
      el.firstChild.style.transform=`rotate(${at.angle.toFixed(3)}rad)`
    }
  }
  // Race results, fastest first. null hides the table for a new race.
  function board(rows){
    clearTimeout(boardTimer)
    table.hidden=!rows?.length
    if(!rows?.length){table.replaceChildren();return}
    table.replaceChildren(...rows.map(r=>{
      const li=document.createElement('li'),time=document.createElement('span')
      li.textContent=r.name;time.textContent=r.time.toFixed(2).replace('.',',')+' sn'
      if(r.name===room.name)li.className='you'
      li.append(time);return li
    }))
    chat({system:true,text:'Yarış · '+rows.length+' pilot bitirdi · en iyi '+rows[0].name+' '+rows[0].time.toFixed(2).replace('.',',')+' sn'})
    boardTimer=setTimeout(()=>{table.hidden=true},BOARD_LIFE)
  }
  return {chat,open,close,peers,draw,board,get typing(){return !input.hidden}}
}
