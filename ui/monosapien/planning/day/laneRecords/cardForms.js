import {svg,path} from './gauge.js'

// These markings belong to the glass. Keep them separate from the controls
// so a keyboard, screen reader or pointer only encounters real records.
function engraving(host,viewBox){
 const mark=svg(host,viewBox)
 mark.classList.add('engraving')
 mark.setAttribute('focusable','false')
 return mark
}

export function fundingRing(parent,value,caption,el){
 const ring=el('div',parent,null,'sCoin')
 const drawing=svg(ring,'0 0 160 160')
 const circle='M80 10a70 70 0 1 1 0 140a70 70 0 1 1 0 -140'
 path(drawing,circle,{class:'sRail'})
 if(value>0)path(drawing,circle,{pathLength:100,'stroke-dasharray':Math.min(100,value)+' 100',class:'sLevel'})
 let marks=''
 for(let i=0;i<100;i++){
   const angle=i*Math.PI/50
   const point=r=>[80+r*Math.cos(angle),80+r*Math.sin(angle)].map(n=>n.toFixed(2)).join(' ')
   marks+='M'+point(60)+'L'+point(i%5?58:54)
 }
 path(drawing,marks,{class:'calibration'})
 el('b',ring,value+'%')
 el('span',ring,caption)
}

// A gap means no entry. Start a new segment rather than interpolating a day.
export function energyTrend(host,week,el){
 const current=el('span',host,null,'sEnergyValue')
 el('b',current,String(week.at(-1).value))
 el('span',current,' / 10')
 const graph=svg(host,'0 0 280 85')
 graph.classList.add('sEnergyLine')
 graph.setAttribute('preserveAspectRatio','none')
 for(const y of [5,42.5,80])path(graph,'M0 '+y+'H280',{stroke:'#ffffff47','stroke-width':1})
 let trace='',markers='',previous=false
 for(const [i,point] of week.entries()){
   if(!point.row){previous=false;continue}
   const xy=(20+40*i)+' '+(80-point.value*7.5)
   trace+=(previous?'L':'M')+xy
   markers+='M'+xy+'h.001'
   previous=true
 }
 path(graph,trace,{fill:'none',stroke:'#ddf4ff','stroke-width':2})
 path(graph,markers,{stroke:'white','stroke-width':7,'stroke-linecap':'round'})
 const ticks=el('span',host,null,'sEnergyDays')
 for(const d of week){
   const tick=el('span',ticks,d.date.slice(-2))
   tick.title=d.date+' · '+(d.row?d.value+' / 10':'No reading')
   tick.setAttribute('aria-hidden','true')
 }
}

function stairs(host){
 const mark=engraving(host,'0 0 124 104')
 for(let i=0;i<8;i++){
   const x=2+14*i,y=97-11*i
   path(mark,'M'+x+' 102V'+y+'h13v'+(102-y),{opacity:.28+i*.09})
 }
}

function grooves(host){
 // Nest the curves inside the right edge of the principle card.
 const mark=engraving(host,'0 0 120 172')
 for(let i=0;i<15;i++){
   const x=13+i*6
   path(mark,'M'+(x+20)+' 178C'+(x+72)+' 120 '+(x-31)+' 71 '+(x+34)+' 25Q'+(x+58)+' 9 '+(x+87)+' 24')
 }
}

function spine(host){
 const mark=engraving(host,'0 0 112 62')
 for(let i=0;i<11;i++){
   const y=12+i*2.7
   path(mark,'M4 '+y+'Q31 '+(y-9)+' 56 '+(y+8)+'Q81 '+(y-9)+' 108 '+y,{opacity:.95-i*.052})
 }
 path(mark,'M56 20V52')
}

export function shapeCards({key,left,right,icon}){
 const hero=left.querySelector('.sHero')
 if(key==='people'&&right.querySelector('.sBirthday')){
   const date=right.querySelector('.sDate')
   date.classList.add('occasion')
 }
 if(!hero)return
 const label=hero.querySelector('.sLabel')
 if(key==='career')stairs(hero)
 if(key==='identity')grooves(hero)
 if(key==='learning'&&!hero.querySelector('img'))spine(hero)
 if(key==='lifestyle'&&!hero.querySelector('img')){
   const stamp=document.createElement('span')
   stamp.className='sStamp'
   icon(stamp,label.textContent.split('·')[0].trim())
   hero.prepend(stamp)
 }
 if(key==='legacy'&&!hero.querySelector('img'))icon(label,'letter')
 if(key==='work')icon(label,'briefcase')
}
