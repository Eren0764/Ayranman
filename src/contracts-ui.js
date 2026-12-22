// Contract board (contracts and suit upgrades) and the mission-end summary.
// Both are <dialog>s filled from BALANCE and the saved profile, so new
// contract modes only register a launcher in contracts.js.
import {BALANCE,CONTRACTS,TRACKS,MAX_LEVEL} from './contracts-balance.js'
import {progress} from './progress.js'
import {hasContractLauncher,launchContract,onContractEnd} from './contracts.js'

const TYPES={cargo:'Kargo',signal:'Sinyal',demo:'Yıkım',defense:'Savunma'}
const LEVELS={easy:'Kolay',medium:'Orta',hard:'Zor',extreme:'Çok zor'}
const TRACK_NAMES={boost:['Takviye','Takviye kapasitesi ve dolum'],speed:['Hız','Azami hız ve ivme'],
 weapon:['Silah','Atış ve yapısal hasar'],shield:['Kalkan','Savunma ve enerji yedeği']}
const sec=v=>v==null?'–':(Math.round(v*10)/10).toLocaleString('tr-TR',{minimumFractionDigits:1})+' sn'
const pct=v=>v==null?'–':'%'+(Math.round(v*10)/10).toLocaleString('tr-TR')
const cr=v=>v.toLocaleString('tr-TR')+' Cr'
const mult=v=>v.toFixed(2).replace('.',',')+'×'

function el(tag,props={},...kids){
 const e=document.createElement(tag)
 for(const [k,v] of Object.entries(props)){
  if(k==='class')e.className=v
  else if(k==='text')e.textContent=v
  else if(k.startsWith('on'))e[k]=v
  else if(v!==false&&v!=null)e.setAttribute(k,v===true?'':v)
 }
 e.append(...kids.flat().filter(k=>k!=null))
 return e
}
function closeOutside(dialog){
 dialog.addEventListener('click',e=>{
  if(e.target!==dialog)return
  const r=dialog.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()
 })
}
const goals=c=>c.type==='defense'
 ?`S ≥ %${BALANCE.shield.S} · A ≥ %${BALANCE.shield.A} · B ≥ %${BALANCE.shield.B} kalkan`
 :['S','A','B'].map(r=>`${r} ≤ ${c.time[r]} sn`+(c.collateral?` ve %${c.collateral[r]}`:'')).join(' · ')
function best(c,rec){
 if(!rec?.bestRank)return 'Henüz tamamlanmadı'
 const parts=c.type==='defense'?[pct(rec.bestShield)+' kalkan']:[sec(rec.bestTime)]
 if(c.type==='demo')parts.push(pct(rec.bestCollateral)+' yan hasar')
 return 'En iyi: '+parts.join(' · ')+' · '+rec.clears+' kez'
}

export function contractBoard({click,onChange,canLaunch=()=>true,onLaunch,netRole=()=>'solo',crew=()=>null}={}){
 const board=document.getElementById('contractBoard'),end=document.getElementById('contractEnd')
 let tab='contracts',filter='all',resetArmed=false,last=null
 closeOutside(board);closeOutside(end)
 board.addEventListener('close',()=>{resetArmed=false})

 function render(){
  const s=progress.state
  board.replaceChildren(
   el('div',{class:'logTop'},
    el('h2',{id:'boardTitle',text:'Kontratlar'}),
    el('div',{class:'logScope',role:'group','aria-label':'Pano bölümü'},
     ...[['contracts','Kontratlar'],['upgrades','Geliştirmeler']].map(([id,label])=>
      el('button',{type:'button','aria-pressed':String(tab===id),text:label,onclick:()=>{click?.();tab=id;render()}}))),
    el('button',{type:'button',class:'boardClose','aria-label':'Panoyu kapat',onclick:()=>board.close()},closeIcon())),
   el('p',{class:'boardBalance'},'Bakiye ',el('b',{text:cr(s.credits)})),
   tab==='contracts'?contracts(s):upgrades(s))
 }
 function contracts(s){
  const list=BALANCE.contracts.filter(c=>filter==='all'||c.type===filter),role=netRole()
  return el('div',{class:'boardBody'},
   role==='solo'?null:el('p',{class:'boardNet','data-role':role,role:'status',
    text:role==='host'?'Oda kurucusu — görevleri sen başlatırsın':'Oda kurucusunun görev başlatması bekleniyor'}),
   el('div',{class:'boardPills',role:'group','aria-label':'Kategori'},
    ...[['all','Tümü'],...Object.entries(TYPES)].map(([id,label])=>
     el('button',{type:'button','aria-pressed':String(filter===id),text:label,onclick:()=>{click?.();filter=id;render()}}))),
   el('ul',{class:'boardCards'},...list.map(c=>{
    const rec=s.records[c.id],ready=hasContractLauncher(c.id),allowed=ready&&canLaunch(c.id)
    return el('li',{class:'contract'+(ready?'':' soon'),'data-type':c.type},
     el('div',{class:'cardTop'},
      el('span',{class:'tag',text:TYPES[c.type]}),
      el('span',{class:'level '+c.difficulty,text:LEVELS[c.difficulty]}),
      el('span',{class:'rank'+(rec?.bestRank?' r'+rec.bestRank:''),text:rec?.bestRank??'–','aria-label':'En iyi derece'})),
     el('h3',{text:c.title}),
     el('p',{text:c.summary}),
     el('p',{class:'goals',text:goals(c)}),
     el('footer',{},
      el('span',{class:'pay',text:cr(c.base)}),
      el('small',{text:best(c,rec)}),
      el('button',{type:'button',disabled:!allowed,text:!ready?'Yakında':role==='client'?'Kurucu başlatır':allowed?'Başlat':'Yalnız tek kişilik',
       title:!ready?'Bir sonraki güncellemede hazır':role==='host'&&!allowed?'Çok oyunculu eşitleme yakında':'',
       onclick:()=>{if(!allowed||!canLaunch(c.id))return;click?.();board.close();onLaunch?.(c.id);launchContract(c.id)}})))
   })))
 }
 function upgrades(s){
  const m=progress.getSuitMultipliers()
  return el('div',{class:'boardBody'},
   el('ul',{class:'tracks'},...TRACKS.map(t=>{
    const level=s.upgrades[t],values=BALANCE.upgrades.tracks[t],max=level>=MAX_LEVEL
    const cost=max?null:BALANCE.upgrades.costs[level]
    return el('li',{},
     el('div',{},el('h3',{text:TRACK_NAMES[t][0]}),el('small',{text:TRACK_NAMES[t][1]})),
     el('div',{class:'pips','aria-label':`Seviye ${level} / ${MAX_LEVEL}`},
      ...Array.from({length:MAX_LEVEL},(_,i)=>el('i',{class:i<level?'on':''}))),
     el('span',{class:'preview',text:max?mult(values[level])+' · en yüksek':mult(values[level])+' → '+mult(values[level+1])}),
     el('button',{type:'button',disabled:max||s.credits<cost,text:max?'Tamam':'Geliştir · '+cr(cost),
      onclick:()=>{const r=progress.purchaseUpgrade(t);if(r.ok){click?.();onChange?.()}render()}}))
   })),
   el('div',{class:'boardFoot'},
    el('label',{class:'stock'},
     el('input',{type:'checkbox',checked:s.stockSpec,onchange:e=>{progress.setStockSpec(e.target.checked);click?.();onChange?.();render()}}),
     el('span',{text:'Fabrika ayarı'}),
     el('small',{text:m.boost===1&&m.speed===1&&m.weapon===1&&m.shield===1?'Tüm çarpanlar 1,00×':'Geliştirmeler etkin'})),
    resetArmed
     ?el('span',{class:'reset'},'Tüm kredi, rekor ve geliştirmeler silinsin mi? ',
       el('button',{type:'button',class:'danger',text:'Evet, sıfırla',onclick:()=>{progress.resetProgress();resetArmed=false;click?.();onChange?.();render()}}),
       el('button',{type:'button',text:'Vazgeç',onclick:()=>{resetArmed=false;render()}}))
     :el('button',{type:'button',class:'reset',text:'İlerlemeyi sıfırla',onclick:()=>{resetArmed=true;render()}})))
 }
 function closeIcon(){
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),use=document.createElementNS('http://www.w3.org/2000/svg','use')
  svg.setAttribute('aria-hidden','true');use.setAttribute('href','#i-x');svg.append(use);return svg
 }

 function summary(r){
  last=r
  const c=CONTRACTS.get(r.contractId),m=r.metrics??{}
  const rows=[]
  if(Number.isFinite(m.time))rows.push(['Süre',sec(m.time)])
  if(Array.isArray(m.splits))m.splits.forEach((s,i)=>rows.push([(c?.type==='signal'?'Kutu ':'Ayak ')+(i+1),sec(s)+((m.legNames??m.scanNames)?.[i]?' · '+(m.legNames??m.scanNames)[i]:'')]))
  if(Number.isFinite(m.collateral))rows.push(['Yan hasar',pct(m.collateral)])
  if(Array.isArray(m.targets)&&m.targets.length>1)m.targets.forEach((v,i)=>rows.push(['Hedef '+(i+1),pct(v)]))
  else if(Number.isFinite(m.destroyed))rows.push(['Hedef yıkımı',pct(m.destroyed)])
  if(Array.isArray(m.protected)&&m.protected.length>1)m.protected.forEach((v,i)=>rows.push(['Korunan '+(i+1),pct(v)]))
  if(Number.isFinite(m.shield))rows.push(['Kalan kalkan',pct(m.shield)])
  if(Number.isFinite(m.waves)&&Number.isFinite(m.totalWaves))rows.push(['Dalga',m.waves+'/'+m.totalWaves])
  if(Number.isFinite(m.kills))rows.push(['Düşürülen',String(m.kills)])
  const team=crew?.()
  if(team)rows.push(['Ekip',team])
  const p=r.payout
  // After a cleared sector, offer the next one.
  const sectors=BALANCE.contracts.filter(x=>x.type==='defense'),at=sectors.findIndex(x=>x.id===r.contractId)
  const next=!r.failed&&at>=0&&at<sectors.length-1?sectors[at+1].id:null
  const launch=id=>{end.close();click?.();if(canLaunch(id)){onLaunch?.(id);launchContract(id)}}
  end.replaceChildren(
   el('div',{class:'endTop'},
    el('span',{class:'rank big'+(r.failed?' failed':' r'+r.rank),text:r.failed?'BAŞARISIZ':r.rank}),
    el('div',{},el('small',{text:TYPES[c?.type]??''}),el('h2',{id:'endTitle',text:r.title}),
     r.isNewBest?el('span',{class:'newBest',text:'Yeni rekor!'}):null)),
   el('dl',{class:'endStats'},...rows.map(([k,v])=>el('div',{},el('dt',{text:k}),el('dd',{text:v})))),
   el('dl',{class:'endPay'},
    ...[['Görev ödemesi',p.basePay],['İlk tamamlama',p.firstClearBonus],['Derece primi',p.milestoneBonus]]
     .map(([k,v])=>el('div',{},el('dt',{text:k}),el('dd',{text:'+'+cr(v)}))),
    el('div',{class:'total'},el('dt',{text:'Toplam'}),el('dd',{text:cr(p.total)})),
    el('div',{},el('dt',{text:'Yeni bakiye'}),el('dd',{text:cr(r.credits)}))),
   el('div',{class:'endActions'},
    el('button',{type:'button',text:'Kapat',onclick:()=>end.close()}),
    el('button',{type:'button',class:'primary',text:netRole()==='client'?'Kurucu başlatır':'Tekrar dene',disabled:!hasContractLauncher(r.contractId)||!canLaunch(r.contractId),
     onclick:()=>launch(r.contractId)}),
    next&&hasContractLauncher(next)&&canLaunch(next)?el('button',{type:'button',class:'primary',text:'Sonraki sektör',onclick:()=>launch(next)}):null))
  if(!end.open)end.showModal()
 }
 onContractEnd(r=>{if(r&&!r.aborted&&r.payout)summary(r);onChange?.()})

 return {
  get open(){return board.open||end.open},
  refresh(){if(board.open)render()},
  show(){if(board.open)return;click?.();render();board.showModal();board.scrollTop=0},
  close(){if(board.open)board.close()},
  summary,
  get last(){return last}
 }
}

// A small pill for a pilot who joined a room mid-contract. text null hides it.
export function waitPill(){
 const e=el('output',{id:'contractWait',role:'status',hidden:true})
 document.body.append(e)
 return text=>{e.textContent=text??'';e.hidden=!text}
}
