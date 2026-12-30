import {summaryMetrics} from './roomScopes.js'
import {dateStrip} from './roomDates.js'
import {shapeCards} from './cardForms.js'
import {roomColumns,recordIndex,searchable} from './roomColumns.js'
import {operatingPanels} from './operatingPanels.js'
import {personalPanels} from './personalPanels.js'
import {reflectionPanels} from './reflectionPanels.js'

const prompts={
 health:'Search check-ins or training',people:'Find a person, circle or promise',
 finance:'Find a goal or currency',brand:'Find a draft, channel or audience',
 learning:'Find a skill, book or certificate',work:'Search work, owners or regions',
 faith:'Search reflection previews',identity:'Find a principle or example',
 career:'Find a milestone, role or year',time:'Search blocks, sources or dates',
 lifestyle:'Find a place, person or activity',legacy:'Find a story or recipient'
}
const join=(...parts)=>parts.filter(Boolean).join(' · ')
const glyph={bars:'insights',timeline:'clock',list:'pin',ledger:'target'}

export function installInstruments({key,rows,day,root,title,stack,left,right,el,btn,icon,open,expand,masked}){
 const slides=[left,right].filter(n=>!n.hidden)
 if(!masked&&rows.length){
   const args={key,rows,day}
   const extra=[...operatingPanels(args),...reflectionPanels(args),...personalPanels(args)]
   root.classList.add('rich')
   shapeCards({key,left,right,icon})
   const a=el('div',stack,null,'sColumn sWest')
   const b=el('div',stack,null,'sColumn sEast')
   a.append(left);b.append(right)
   const model=roomColumns(key,day)
   const show=(query='',filter)=>expand({room:key,query,filter,inRoom:true})
   function render(panel,parent){
     if(!panel)return
     const box=el('section',parent,null,'sPanel sExtra')
     box.setAttribute('aria-label',panel.title)
     box.dataset.chart=panel.type||'list'
     slides.push(box)
     const header=el('div',box,null,'sCaption')
     icon(header,glyph[panel.type]||'book')
     el('strong',header,panel.title)
     if(panel.subtitle)el('div',box,panel.subtitle,'sNote')
     if(panel.stats?.length){
       const stats=el('div',box,null,'sTotals')
       stats.style.gridTemplateColumns='repeat('+panel.stats.length+',minmax(0,1fr))'
       for(const {label,value} of panel.stats){
         const stat=el('div',stats)
         el('strong',stat,value);el('small',stat,label)
       }
     }
     const lines=el('div',box,null,'sEntries')
     for(const item of panel.items){
       const action=item.filter?()=>show('',item.filter):item.row?()=>open(item.row):null
       const filterTitle=item.filter?'Show matching records':''
       const line=action?btn(lines,'',action,'sEntry'):el('div',lines,null,'sEntry')
       line.title=join(filterTitle,item.title,item.meta,item.value)
       if(panel.type==='timeline')el('i',line,null,'sMarker')
       const inside=el('span',line,null,'sItem')
       el('strong',inside,item.title)
       if(item.meta)el('small',inside,item.meta)
       if(item.value!=null)el('span',line,item.value,'sAmount')
       if(action)icon(line,item.filter?'expand':'next')
       if(Number.isFinite(item.progress)){
         const bar=el('div',line,null,'sMeasure')
         el('i',bar).style.width=Math.max(0,Math.min(100,item.progress*100))+'%'
       }
     }
   }
   render(extra[0],a);render(extra[1],b)
   const dock=el('section',root,null,'sPanel sLookup')
   dock.setAttribute('aria-label','Search saved records')
   // Reuse the calendar's week and the dashboard's formatters. The log lists
   // individual entries, including multiple check-ins for the same day.
   let log
   function healthWeek(week,period){
     if(!log){
       log=el('section',root,null,'sHealthLog')
       log.setAttribute('aria-label','Weekly check-in log')
     }
     log.replaceChildren()
     const title=el('div',log,null,'sMonth')
     el('strong',title,'Check-in log')
     el('span',title,period)
     const columns=['date','training','hours','energy','duration'].map(id=>model.columns.find(c=>c.id===id))
     const header=el('div',log,null,'sLogHead')
     for(const col of columns)el('span',header,col.id==='training'?'Activity':col.label)
     const list=el('div',log,null,'sLogRows')
     for(const {items} of [...week].reverse()){
       for(const {row} of items){
         const entry=btn(list,'',()=>open(row),'sLogRow')
         const values=columns.map(c=>c.value(row))
         entry.title=join(row.title,...values)
         entry.setAttribute('aria-label',entry.title)
         values[0]=values[0].replace(/ \d{4}$/,'')
         values[1]||=row.title||'Check-in'
         for(const v of values)el('span',entry,v||'—')
       }
     }
   }
   if(key!=='faith')dateStrip({dock,key,rows,day,btn,el,icon,onWeek:key==='health'?healthWeek:null,pick(items,date){
     input.value=''
     counter.textContent=total
     if(items.length===1){results.hidden=true;open(items[0].row);return}
     display(items,date)
   }})
   const summary=el('div',dock,null,'sSummary')
   summary.setAttribute('role','group')
   summary.setAttribute('aria-label','Explore records by measure')
   for(const metric of summaryMetrics(key,day)){
     metric.prepare?.(rows)
     const value=metric.measure(rows)
     const filter=metric.test?{metric:metric.name}:undefined
     const piece=btn(summary,'',()=>show('',filter))
     piece.disabled=value===0||value==='—'
     piece.title=piece.disabled?'No matching records':filter?'Show matching records · '+metric.name:'View all records'
     el('strong',piece,value);el('small',piece,metric.name)
   }
   const box=el('form',dock,null,'sField')
   box.setAttribute('role','search')
   icon(box,'search')
   const input=el('input',box)
   input.type='search';input.placeholder=prompts[key];input.autocomplete='off'
   input.setAttribute('aria-label',prompts[key])
   const go=btn(box,'',()=>show(input.value.trim()),'sShow')
   const total='All '+rows.length.toLocaleString('en-GB')
   const counter=el('span',go,total)
   go.title='Open records';go.setAttribute('aria-label',go.title)
   icon(go,'expand')
   box.onsubmit=e=>{e.preventDefault();show(input.value.trim())}
   const results=el('div',dock,null,'sMatches')
   results.hidden=true
   let index
   function suggest(){
     const term=searchable(input.value.trim())
     counter.textContent=term?'Find':total
     results.replaceChildren();results.hidden=!term
     if(!term)return
     if(!index)index=rows.map(row=>[row,recordIndex(model,row)])
     const parts=term.split(/\s+/)
     const hits=index.filter(([,s])=>parts.every(word=>s.includes(word)))
     display(hits.slice(0,3).map(([row])=>({row})),null,hits.length)
   }
   function display(items,date,count=items.length){
     results.replaceChildren();results.hidden=false
     const status=date?date+' · '+count+' items':count===1?'1 match':count?count+' matches':'No matches in this room'
     el('small',results,status).setAttribute('role','status')
     for(const {row,detail} of items){
       const button=btn(results,'',()=>{results.hidden=true;open(row)})
       const text=el('span',button)
       el('strong',text,key==='faith'?row.excerpt||row.date:row.title||row.date)
       el('small',text,date?detail||date:join(row.date,row.fields?.company||row.fields?.group||row.skill))
       icon(button,'next')
     }
     if(count>items.length)btn(results,'View all '+count+' matches',()=>show(input.value.trim()))
   }
   input.oninput=input.onfocus=suggest
   dock.onfocusout=e=>{if(e.relatedTarget&&!dock.contains(e.relatedTarget))results.hidden=true}
   dock.onfocusin=e=>{if(e.target.closest('.sMonth'))results.hidden=true}
   // WebKit doesn't focus a tapped button before the search field loses focus.
   root.addEventListener('pointerdown',e=>{if(!dock.contains(e.target))results.hidden=true})
   dock.addEventListener('keydown',e=>{
     if(e.key==='Escape'&&!results.hidden){e.stopPropagation();results.hidden=true}
   })
   input.onkeydown=e=>{
     if(e.key==='Escape'){e.stopPropagation();input.value='';suggest();input.blur()}
   }
   // Follow the same sequence on a phone: priority, context, dates, then history.
   slides.splice(right.hidden?1:2,0,dock)
 }
 if(slides.length<2){left.classList.add('showSlide');return}
 let active=0
 const page=el('div',title,null,'sPager')
 const back=btn(page,'',()=>turn(-1),'sFlip sPrev')
 const number=el('small',page)
 const next=btn(page,'',()=>turn(1),'sFlip')
 icon(back,'next');icon(next,'next')
 page.setAttribute('role','group');page.setAttribute('aria-label','Room panels')
 back.setAttribute('aria-label','Previous panel');next.setAttribute('aria-label','Next panel')
 function turn(step){
   active=(active+step+slides.length)%slides.length
   slides.forEach((item,i)=>item.classList.toggle('showSlide',i===active))
   root.classList.toggle('second',slides[active]===right)
   number.textContent=(active+1)+' / '+slides.length
   number.setAttribute('aria-live','polite')
 }
 turn(0)
 let start
 root.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true})
 root.addEventListener('touchend',e=>{
   if(!start||e.target.closest('input,textarea')||!page.offsetWidth)return
   const end=e.changedTouches[0],dx=end.clientX-start.clientX
   if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(end.clientY-start.clientY)*2)turn(dx<0?1:-1)
   start=null
 },{passive:true})
}
