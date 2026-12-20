import * as T from 'three'
import {BEAM_HOLD} from './net37.js'

// Draws other pilots' pulses and beams. Shots start at the remote Titan's palm
// and end where the shooter's own aim ended (origin + direction × range), so
// the visual matches what the shooter saw. Visual only: no damage, no debris.
export function remoteFx(room,fx,{colorOf=()=>null}={}){
  const beams=new Map(),palm=new T.Vector3(),end=new T.Vector3()
  let clock=0
  const remote=id=>room.remotes.get(id)
  const color=id=>colorOf(remote(id)?.target.suit)
  // Remote Titans alternate hands like the local pilot does.
  function start(r,hand,fallback,out){
    const palms=r?.hero.palms
    if(palms?.length)return palms[hand%palms.length].getWorldPosition(out)
    return out.set(...fallback)
  }
  const target=(e,out)=>out.set(e.o[0]+e.d[0]*e.l,e.o[1]+e.d[1]*e.l,e.o[2]+e.d[2]*e.l)

  function handle(e){
    const r=remote(e.id)
    if(e.k==='pulse'){
      if(r&&!r.hero.root.visible)return
      const hand=r?(r.hand=(r.hand||0)+1):0
      fx.shot(start(r,hand,e.o,palm),target(e,end),false,color(e.id))
      return
    }
    let b=beams.get(e.id)
    if(e.k==='off'){if(b)b.until=0;return}
    if(!b){b={strands:[0,1].map(i=>fx.strand('Remote beam '+e.id+' '+i)),end:new T.Vector3(),until:0,since:clock};beams.set(e.id,b)}
    if(b.until<=clock)b.since=clock
    target(e,b.end);b.until=clock+BEAM_HOLD
  }
  function update(dt){
    clock+=dt
    for(const [id,b] of beams){
      const r=remote(id)
      const on=r&&r.hero.root.visible&&b.until>clock
      b.strands.forEach((s,i)=>{
        if(!on)return s.hide()
        s.draw(start(r,i,[0,0,0],palm),b.end,color(id),clock-b.since,i)
      })
      // shortcut: strands of a departed pilot are hidden and reused if they return,
      // not disposed. Fine for a handful of pilots per room.
    }
  }
  return {handle,update,beams}
}
