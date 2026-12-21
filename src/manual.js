import {mountPin,tabs} from './sl/controls.js'
import {diagram} from './maneuvers.js'

// Match the actual active move, never raw keyboard events. A blocked move
// (altitude, busy pilot, cooldown) must not trigger practice feedback.
// Titles are Turkish; the eighth field is the English move name the game reports.
const moves=[
 ['loop','Dikey takla','U','Uçarken','Açık havada U tuşuna bas. Zırh tam bir çember çizip düzleşir.', 'Nehrin üzerinde 500 m altında başla. Tepende 65 m boşluk bırak. Daha küçük bir takla için yavaşlayıp havada dur.','Açık havada U tuşuna bas. Tepende 65 m boşluk bırak.','Vertical loop'],
 ['roll','Fıçı dönüşü','A A / D D','Uçarken','Shift ile hızlan ve sola ya da sağa dönerek kendiliğinden yuvarlan.', 'A ya da D, ok tuşları veya fareyle yön ver. Yana kaçmak için A ya da D tuşuna 0,32 sn içinde iki kez bas; havada dururken de olur.','Hızlan ya da A veya D tuşuna iki kez bas.','Barrel roll'],
 ['screw','Burgu','A / D + V','Uçarken','Sola dönmek için A tuşunu basılı tutup V tuşuna bas. Sağa dönmek için D tuşunu basılı tutup V tuşuna bas.', 'O tarafta 12 m boşluk bırak. Bu hareket havada dururken bile rotanı kaydırır.','A ya da D tuşunu basılı tut, sonra V tuşuna bas. Yanında 12 m boşluk bırak.','Corkscrew'],
 ['kick','Duvar tekmesi','Space','Duvarda','Bir duvara doğru uç ve temas anında Space tuşuna basarak sekip uzaklaş.', 'Tırmanıyorsan temastan önce Space tuşunu bırak. Çarpmadan sonra 0,32 sn süren var. Duvardan uzağa yön ver.','Duvara doğru uç. Çarparken Space tuşuna bas.','Wall kick'],
 ['flip','Öne takla','V','Yerde ya da havada','Yön tuşlarını bırak ve öne takla atmak için V tuşuna bas.', 'Yayayken takla seni uçuşa geçirir. Havadayken A ya da D tuşunu basılı tutarsan hareket burguya dönüşür.','Yön tuşlarını bırak ve V tuşuna bas.','Flip'],
 ['vault','Geri sıçrama','S + V','Yayayken','Sağlam zeminde dur. S tuşunu basılı tutup V tuşuna basarak geriye doğru havaya sıçra.', 'Arkanda boşluk bırak. Yön vermeden önce botların yerden kesilmesini bekle. Bunu kalkış güvertesinde dene.','Yayayken S tuşunu basılı tut ve V tuşuna bas.','Back vault'],
 ['reverse','Geri dönüş','Z','Uçarken','Z tuşuna basarak 180° dön ve geldiğin yöne uç.', 'Geri dönüş ile hava atılımı aynı bekleme süresini paylaşır. B tuşuna bastıktan sonra bir saniyeden biraz fazla bekle.','Geri dönmek için Z tuşuna bas. Atılımdan sonra bir saniye bekle.','Reversal'],
 ['skid','Kayarak iniş','W + C','Alçak uçuş','Boş bir yol boyunca en az 40 km/sa hızla düz uç. W ve C tuşlarını birlikte basılı tut.', 'Botlar yere değerken iki tuşu da bırak. Diz çökerek inmek için bunun yerine havada dururken alçal.','40+ km/sa hızla alçaktan uç. Yere değene kadar W + C basılı tut.','Skid']
]
const pages=[null,
 [
  ['Hareket',['W A S D','Yerde ya da havada hareket et.'],['Fare / ↑ ↓ ← →','Yön ver ve nişan al.'],['Space','Havalanmak için bas. Tırmanmak için basılı tut.'],['C / Sol Ctrl','Alçal. İnmek için basılı tutmaya devam et.'],['Shift','Koş ya da hızlan. Yuvarlanmak için hızlanırken dön.'],['F','Uçuşu aç/kapat. Serbest düşüş için iticileri kapat.']],
  ['Uçuş teknikleri',['7','Bulutların üstündeki Meridian’ı ziyaret et. Duraklatma menüsünden de açılır.'],['G','Northstar İskelesi. Girişte Y ile bir oyuncak seç. Enter ile bin ya da in. Etrafa bakmak için fareyi oynat.'],['I / Home','AyranMan Kulesi’ne dön. Açık platforma da inebilirsin.'],['W + Shift','Kule güvertesinde basılı tutarak öne eğil ve tünelden fırla.'],['Bırak','Havada durmak için hareket ve hız tuşlarını bırak. 140+ km/sa hızda fren yapmak için tüm kontrolleri bırak.'],['Alt','Hızlıyken yön verirken basılı tutarak drift yap. Bırak ve virajdan hızlanarak çık.'],['B','Nişangaha doğru hava atılımı. Z ile aynı bekleme süresini paylaşır.'],['C','Yolun 20 m üstünde havada dur. Yön vermeden ve ateş etmeden C tuşunu basılı tutarak tek diz üstüne in.']]
 ],
 [
  ['Yakın dövüş',['Tab','Şehir Devriyesi’nde bir hedefe kilitlen.'],['J','Üç vuruş için basılı tut. Üçüncüden önce W eklersen aparkat atarsın.'],['J + S','Görünen bir düşmana 19 m kadar yaklaş. J tuşunu basılı tut. İkinci vuruşta W yerine S tuşunu basılı tut. Dizi isabet ettirip geriye takla at.'],['2 / Sağ tık','J ve S tuşlarını bırak. Devam vuruşu için takla boyunca saldırılardan birini basılı tut.'],['K','Saldırganına dön. Korunmak için basılı tut ya da savuşturmak için darbeden hemen önce bas.'],['A / D + L','Bir yönü basılı tutup kaçmak için L tuşuna bas.'],['S + L','Yayayken geriye yuvarlan. Fırlamak için yuvarlanırken Space tuşunu basılı tut.']],
  ['Zırh yetenekleri',['Sol tık / Sağ tık','Sol tık avuç atışı yapar. İkiz ışın için sağ tıkı basılı tut.'],['1 / 2','Göğüs ışını / omuz salvosu.'],['3 / 4','Ateş jetleri için 3 tuşunu basılı tut. Güneş taraması için 4 tuşuna bas. Ateş ederken hızlanmak için Shift basılı kalsın.'],['5','Kalkan alanı 3,2 sn içinde en fazla üç saldırıyı emer. Her isabet hızlanma gücünün %20’sini doldurur.'],['6','Akı halatı. 155 m içindeki bir binaya nişan al ve kendini çekmek için basılı tut. Süzülmek için bırak.'],['Q / X','Şok dalgası / yarık.'],['E','Uçarken dalış darbesi. Space iptal eder. Q ile 3,6 sn bekleme süresini paylaşır.'],['T','Bir arabaya dön. Kaldırmak için bas, fırlatmak için tekrar bas. Uçarken bırakmak için E tuşuna bas.'],['Shift','Devriyede bir düşmanın 2 m yakınında 120+ km/sa hızlanarak çarp.']]
 ],
 [
  ['Oyun',['H','Bu kılavuzu aç. Geri dönmek için tekrar H tuşuna bas.'],['Esc / P','Duraklat. Devam etmek için P tuşuna bas. Esc bu kılavuzu kapatıp menüye döner.'],['R','Başlangıca dön ya da karşılaşmayı yeniden dene. İstila, onarılmış şehirle yeniden başlar.'],['0','Kontrat panosu: görevler, krediler ve zırh geliştirmeleri. Menüde ya da duraklatınca açılır.'],['M','Oyun sesini aç/kapat.'],['F3','FPS, kare süresi ve çizim çözünürlüğünü göster.'],['N','Gündüz ile gün batımı arasında geçiş yap.'],['O','Hava durumu · Otomatik, açık, bulutlu, yağmurlu ya da sisli.']],
  ['Hangar',['G','Platformda önizlemek için bir zırha tıkla. G ya da Esc menüye döner.'],['← / →','Hangardaki 27 zırh arasında gezin. Kuşanmak için Enter tuşuna bas.'],['1 – 9','Hangardaki ilk dokuz zırhtan birini önizle.'],['Sürükle','Zırhı platformda döndür. Ana menüde incelemek için çift tıkla.'],['Y','Zırh kuşanma animasyonunu yeniden oynat.']],
  ['Zırhlar',['Seraph','Uçuşta uzun kanatlar açılır. Süzülmek için hızlanmayı bırak.'],['Barrage','Sol tık patlayan bir küre atar. Hızlı omuz ateşi için sağ tıkı basılı tut.'],['Vector','Daha hızlı dolum için 115 km/sa üstünde süzül.'],['Bastion','Sert inişler yakındaki arabaları ve düşmanları iter.'],['Pulsar','Her üçüncü avuç atışı iki kez ateşler.'],['Manta','Süzülmek için W tuşunu basılı tutup Shift tuşunu bırak. Fren yapmak için W tuşunu bırak.'],['Citadel','Güçlendirilmiş kollar %35 daha güçlü yumruk atar. Önden gelen hasarın çoğunu emmek için K tuşunu basılı tut.'],['Comet','Sıçrama jetleri daha hızlı ivmelenir. Yayayken ağır bacaklar koşu hızını %25 düşürür.']]
 ]
]
const by=id=>document.getElementById(id)
const keys=text=>text.split(' ').map(k=>['/','+'].includes(k)?k:'<kbd>'+k+'</kbd>').join(' ')
export function makeManual({mode,pause,play,click,alive}){
 const dialog=by('guide'),list=by('trickList'),coach=by('coach'),ref=by('reference')
 let selected=0,pinned=-1,resume=false,lastMove='',pulse=0,message=''
 const pin=mountPin(by('pinMove').parentNode,{onChange:({pinned:on})=>{setPin(on?selected:-1);click()}})
 function setPin(index){
   pinned=index
   pulse=0
   message=''
   coach.hidden=index<0
   pin.setPinned(selected===index)
   coach.classList.remove('lit')
   coach.textContent=''
   if(index>=0){
     coach.innerHTML='<strong>'+moves[index][1]+'</strong><span></span><small><kbd>H</kbd> Kılavuz</small>'
   }
 }
 function update(dt,move,air,onFoot){
   if(pinned<0)return
   const [id,title,,where,,,hint,match=title]=moves[pinned]
   const needFoot=id==='vault'&&!onFoot
   const needLift=!air&&where!=='Yerde ya da havada'&&id!=='vault'
   if(move===match&&move!==lastMove){
     pulse=1.6
     coach.classList.add('lit')
   }
   lastMove=move
   if(pulse>0){
     pulse=Math.max(0,pulse-dt)
     if(!pulse)coach.classList.remove('lit')
   }
   const next=pulse?'✓ '+title+' başladı':needFoot?'İnmek için C tuşunu basılı tut. Sonra S tuşunu basılı tutup V tuşuna bas.':needLift?'Havalanmak için Space tuşuna bas. '+hint:hint
   if(message!==next){coach.querySelector('span').textContent=next;message=next}
 }
 list.innerHTML=moves.map(([,title,code],i)=>'<button role="tab" id="trick'+i+'" aria-controls="trickDetail"><b>'+title+'</b><span>'+keys(code)+'</span></button>').join('')
 const group=tabs(list,i=>{choose(i);click()},true)
 const top=tabs(by('manualTabs'),i=>{show(i);click()})
 function choose(i){
   selected=i
   group.paint(i)
   const [id,title,,where,method,tip]=moves[i]
   by('trickDetail').setAttribute('aria-labelledby','trick'+i)
   by('plot').innerHTML=diagram(id)
   by('moveTitle').textContent=title
   by('where').textContent=where
   by('method').textContent=method
   by('tip').textContent=tip
   pin.setPinned(pinned===selected)
 }
 function show(i){
   top.paint(i)
   by('manualPage').setAttribute('aria-labelledby','manualTab'+i)
   by('stuntDeck').hidden=i!==0
   ref.hidden=i===0
   if(!i){choose(selected);return}
   by('plot').replaceChildren()
   ref.innerHTML=pages[i].map(([label,...rows])=>'<section><h3>'+label+'</h3>'+rows.map(([code,text])=>'<div><kbd>'+code+'</kbd><span>'+text+'</span></div>').join('')+'</section>').join('')
   if(i===3)ref.insertAdjacentHTML('beforeend','<section class="projectCredits"><h3>Kaynakça</h3><span>AyranMan, AEGIS by Mnilax oyununun değiştirilmiş bir sürümüdür. Mnilax tarafından onaylanmamıştır.<br>AEGIS by Mnilax &nbsp; <a href="https://github.com/Mnilax/aegis" rel="noopener noreferrer" target="_blank">github.com/Mnilax/aegis</a> &nbsp; <a href="https://x.com/mnilax" rel="noopener noreferrer" target="_blank">x.com/mnilax</a></span></section>')
   ref.scrollTop=0
 }
 function hide(){
   if(!dialog.open)return
   dialog.close()
   dialog.hidden=true
   by('plot').replaceChildren()
 }
 function dismiss(back=false){
   hide()
   if(back&&resume)play()
 }
 function open(){
   if(mode()==='boot')return
   if(dialog.open){dismiss(true);return}
   resume=mode()==='play'
   if(resume)pause()
   if(pinned>=0)selected=pinned
   dialog.hidden=false
   dialog.showModal()
   by('practice').disabled=!alive()
   by('practice').title=mode()==='home'?'Bu hareketi sabitle ve sokak seviyesinde çalış':'Bu hareketi sabitle ve buradan devam et'
   show(0)
   by('manualTab0').focus({preventScroll:true})
   dialog.querySelector('.sheet').scrollTop=0
 }
 by('practice').onclick=()=>{setPin(selected);hide();play(false,false,false,true)}
 by('help').onclick=open
 by('dismiss').onclick=()=>dismiss(true)
 dialog.addEventListener('cancel',e=>{e.preventDefault();dismiss()})
 dialog.addEventListener('click',e=>{if(e.target===dialog)dismiss()})
 return {open,hide,dismiss,update,get pinned(){return pinned>=0}}
}
