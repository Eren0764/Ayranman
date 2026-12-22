// Every tunable number of the solo contract and upgrade economy.
// Times are seconds, collateral and shield are percentages.
export const RANKS=['C','B','A','S']

const time=(S,A,B)=>({S,A,B})
export const BALANCE={
 contracts:[
  {id:'cargo_harbor',type:'cargo',difficulty:'easy',base:150,title:'Liman Hattı',
   summary:'2 teslimat: bir çatı, sonra yavaş bir tekneden iskeleye ya da kuleye.',legs:2,time:time(75,105,140)},
  {id:'cargo_express',type:'cargo',difficulty:'medium',base:300,title:'Şehir Ekspresi',
   summary:'3 teslimat: tekne ile gökdelen çatısı arasında, sonra Meridian’a.',legs:3,time:time(130,175,230)},
  {id:'cargo_storm',type:'cargo',difficulty:'hard',base:500,title:'Fırtına Kuryesi',
   summary:'4 teslimat: hareketli tekneler ve yüksek çatılar, daha ağır yük.',legs:4,time:time(195,255,330)},
  {id:'signal_short',type:'signal',difficulty:'easy',base:150,title:'Kısa Dalga',
   summary:'3 verici: açık çatılar ve iskele çevresi, geniş radar.',boxes:3,time:time(90,135,195)},
  {id:'signal_bridge',type:'signal',difficulty:'medium',base:300,title:'Köprü Yankısı',
   summary:'4 verici: köprü ayakları, sokak arası ve bir tekne.',boxes:4,time:time(150,210,285)},
  {id:'signal_deep',type:'signal',difficulty:'hard',base:500,title:'Derin Tarama',
   summary:'5 verici: Meridian çevresi, dar aralıklar ve hareketli bir tekne.',boxes:5,time:time(225,300,390)},
  {id:'demo_single',type:'demo',difficulty:'easy',base:150,title:'Tek Blok',
   summary:'1 hedefin en az %75’ini yık. Korunan binada hasar %25’i geçerse görev başarısız.',
   targets:1,targetPct:75,protectedCount:1,fail:25,time:time(70,105,150),collateral:time(5,10,20)},
  {id:'demo_narrow',type:'demo',difficulty:'medium',base:300,title:'Dar Aralık',
   summary:'1 yüksek hedefin en az %80’ini yık. 2 korunan bina, sınır %18.',
   targets:1,targetPct:80,protectedCount:2,fail:18,time:time(95,140,195),collateral:time(4,8,14)},
  {id:'demo_double',type:'demo',difficulty:'hard',base:500,title:'Çift Alan',
   summary:'2 hedefin en az %85’ini yık. Bitişik korunan binalar, sınır %12.',
   targets:2,targetPct:85,protectedCount:2,fail:12,time:time(150,210,285),collateral:time(3,6,10)},
  {id:'defense_s1',type:'defense',difficulty:'easy',base:200,title:'Sektör I: Demir Kubbe',
   summary:'Dalga 1–5. Kuleyi koru; 5. dalgada boss.',waves:[1,5]},
  {id:'defense_s2',type:'defense',difficulty:'medium',base:350,title:'Sektör II: Fırtına Dokuyucu',
   summary:'Dalga 6–10. Kuleyi koru; 10. dalgada boss.',waves:[6,10]},
  {id:'defense_s3',type:'defense',difficulty:'hard',base:550,title:'Sektör III: Yarık Ağzı',
   summary:'Dalga 11–15. Kuleyi koru; 15. dalgada boss.',waves:[11,15]},
  {id:'defense_s4',type:'defense',difficulty:'extreme',base:800,title:'Sektör IV: Kıyamet Monoliti',
   summary:'Dalga 16–20. Kuleyi koru; 20. dalgada son boss.',waves:[16,20]}
 ],
 // Remaining tower shield, ranked from the top. 0% fails the run.
 shield:{S:80,A:55,B:30},
 payout:{
  completion:{C:.6,B:.8,A:1,S:1.2},
  firstClear:1,
  milestones:{B:.3,A:.6,S:1}
 },
 // Local co-op (one screen, 2–3 pilots). Distances in metres. Pilots merge
 // into one shared view at mergeDist and split again past splitDist; the gap
 // and the settle time keep the screen from flickering at the edge.
 LOCAL_COOP:{
  mergeDist:70,splitDist:115,aimDivergeDeg:110,settle:.35,
  // A pilot this close to the shared view's edge (NDC, 0 centre, 1 edge)
  // gets its own pane at once, without waiting for splitDist or settle.
  edgeNdc:.8,
  // Render scale while two or three panes draw (never saved).
  splitScale:.8,
  // Keyboard pilots only: a gentle pull toward a target in a small cone.
  AIM_ASSIST:{coneDeg:9,pull:.45,range:420}
 },
 upgrades:{
  costs:[200,450,850,1350,1950],
  tracks:{
   boost:[1,1.08,1.16,1.25,1.35,1.45],
   // Top speed stays at or below 1.2x so collision substeps still hold.
   speed:[1,1.04,1.08,1.12,1.16,1.2],
   weapon:[1,1.12,1.25,1.4,1.55,1.7],
   shield:[1,1.1,1.2,1.32,1.45,1.6]
  }
 }
}
export const CONTRACTS=new Map(BALANCE.contracts.map(c=>[c.id,c]))
export const TRACKS=Object.keys(BALANCE.upgrades.tracks)
export const MAX_LEVEL=BALANCE.upgrades.costs.length
