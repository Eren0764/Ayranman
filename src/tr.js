// Turkish display names for labels the game also uses as logic keys
// (move names, stances, weather modes). Unknown labels pass through.
const names={
 'Vertical loop':'Dikey takla','Barrel roll':'Fıçı dönüşü','Corkscrew':'Burgu','Wall kick':'Duvar tekmesi','Flip':'Öne takla',
 'Back vault':'Geri sıçrama','Reversal':'Geri dönüş','Skid':'Kayma','Air dash':'Hava atılımı','Drift':'Drift',
 'Jet rebound':'Jet sekmesi','Solar sweep':'Güneş taraması','Core burst':'Göğüs ışını','Salvo':'Salvo','Fire jets':'Ateş jetleri',
 'Evade':'Kaçış','Back roll':'Geri yuvarlanma','Riposte':'Karşı saldırı','Lift':'Kaldır','Carry':'Taşı','Throw':'Fırlat',
 'Air drop':'Havadan bırak','Guard':'Koruma','Hit':'Darbe','Uppercut':'Aparkat','Cross':'Kroşe','Jab':'Direkt','Kick':'Tekme',
 'Offline':'Devre dışı','Tether':'Halat','Diving':'Dalış','Glide':'Süzülme','Boost':'Hızlanma','Flight':'Uçuş','Hover':'Havada',
 'Ground':'Yerde','Free fall':'Serbest düşüş',
 'Auto':'Otomatik','Clear':'Açık','Cloudy':'Bulutlu','Rain':'Yağmur','Mist':'Sis'
}
export const tr=text=>names[text]??text
