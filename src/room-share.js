// Small pieces every room contract mode shares: who a peer is, where it was
// last seen, the mission clock a guest follows, and the split format.

// A guest's clock follows the host's heartbeat: small drift bleeds in, a
// large one (a stall, a late join) jumps.
export const reconcile=(local,remote)=>Math.abs(remote-local)>1.5?remote:local+(remote-local)*.35

// Peer names and last positions, remembered after a pilot leaves so a
// departure can still be announced and placed. room: the net37 room.
export function roomPeers(room){
 const names=new Map(),seen=new Map()
 function nameOf(id){
  if(!id)return ''
  if(id===room.id)return room.name||'Sen'
  const n=room.remotes.get(id)?.name
  if(n&&n!=='Pilot')names.set(id,n)
  return names.get(id)??n??'Pilot'
 }
 // Call once a frame.
 function track(){for(const [id,r] of room.remotes){const t=r.target;seen.set(id,[t.x,t.y,t.z]);nameOf(id)}}
 return {nameOf,track,seen,rootOf:id=>room.remotes.get(id)?.hero.root??null}
}

export const fmtTime=t=>(Math.round(t*10)/10).toLocaleString('tr-TR',{minimumFractionDigits:1})+' sn'
