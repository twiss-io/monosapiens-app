import {weeklyDecisions,meetingAgenda,reviewRows} from './weeklyDecisions.js'
import {names} from './roomData.js'
import {weekSeries,weekChart} from './weekBrief.js'

// Aggregate dates only. Private record titles and amounts stay in the rooms.
export function mindOverview({go,ask,emit}){
 const el=(tag,host,text,id)=>{
   const node=document.createElement(tag)
   if(text)node.textContent=text
   if(id)node.id=id
   host.append(node)
   return node
 }
 const panel=el('dialog',document.body,'','mindOverview')
 panel.setAttribute('aria-labelledby','mindTitle')
 const head=el('section',panel,'','mindHeading')
 el('small',head,'MONOSAPIENS    /    WEEKLY REVIEW')
 const close=el('button',head,'×','mindDismiss')
 close.setAttribute('aria-label','Close room overview')
 close.onclick=()=>panel.close()
 panel.onclose=emit
 const outside=e=>e.target===panel&&(()=>{const b=panel.getBoundingClientRect();return e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom})()
 let down
 panel.onpointerdown=e=>{down=outside(e)&&e}
 panel.onpointercancel=()=>{down=null}
 panel.onclick=e=>{
  if(down&&outside(e)&&Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)<8)panel.close()
  down=null
 }
 const report=el('section',panel,'','mindReport')
 const summary=el('section',report)
 el('h2',summary,'Your week','mindTitle')
 const subtitle=el('p',summary,'','mindSub')
 const focus=el('section',summary,'','mindFocus')
 const chat=el('button',summary,'Ask Monosapiens','mindAsk')
 chat.onclick=()=>{panel.close();ask()}
 const decisions=el('div',summary,'','weekDecisions')
 const list=el('section',report)
 const chart=el('div',list,'','mindChart')
 el('small',list,'ROOM ACTIVITY')
 const map=el('div',list,'','mindMap')
 const nodes=names.map(name=>{
   const button=el('button',map)
   button.dataset.destination=name.toLowerCase()
   el('strong',button,name)
   const when=el('span',button)
   button.onclick=()=>{panel.close();go(button.dataset.destination)}
   return {name,button,when}
 })
 function update(records,day){
   const counts=new Map(),{week:rows}=reviewRows(records,day)
   for(const row of rows){
     const name=row.pillar||(row.kind==='reflection'?'Faith':'Learning')
     if(!names.includes(name)||name==='Finance')continue
     counts.set(name,(counts.get(name)||0)+1)
   }
   subtitle.textContent=counts.size?counts.size+(counts.size===1?' room':' rooms')+' with entries in the past seven days.':'No entries to review from the past seven days.'
   chart.replaceChildren()
   weekChart(chart,weekSeries(day,rows),'Entries')
   decisions.replaceChildren()
   const [lead,...agenda]=meetingAgenda(weeklyDecisions(records,day))
   const calendar=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
   const localDates=text=>text.replace(/\b\d{4}-\d\d-\d\d\b/g,d=>Number.isFinite(Date.parse(d))?calendar.format(Date.parse(d)).replaceAll(' ','\u00a0'):d)
   const visit=({room,id})=>{panel.close();go(room.toLowerCase(),id)}
   focus.replaceChildren()
   if(lead){
     el('small',focus,lead.label)
     el('p',focus,localDates(lead.text))
     const refs=el('div',focus)
     for(const ref of [lead,lead.other].filter(Boolean)){
       const source=el('button',refs,ref.room+'  ↗')
       source.setAttribute('aria-label','Open '+ref.room+(ref.id?' record':' room'))
       source.onclick=()=>visit(ref)
     }
   }else{
     el('small',focus,'Looking ahead')
     el('p',focus,'What would you like to make time for next week?')
   }
   if(agenda.length)el('small',decisions,'Also on the agenda')
   for(const {label,text,room,id} of agenda){
     const item=el('button',decisions)
     el('small',item,label+'  ↗')
     el('span',item,localDates(text))
     item.onclick=()=>visit({room,id})
   }
   chat.textContent=lead?'Talk through next week':'Ask Monosapiens'
   for(const {name,button,when} of nodes){
     const n=counts.get(name)
     button.classList.toggle('recent',!!n)
     when.textContent=name==='Finance'?'Private':n?n+(n===1?' entry':' entries'):'No entries'
   }
 }
 update([])
 let request=0
 return {update,get open(){return panel.open},async show(read){
   if(panel.open)return
   const ticket=++request
   report.scrollTop=0
   panel.showModal();emit()
   if(!read)return
   report.setAttribute('aria-busy','true')
   subtitle.textContent='Checking this week across rooms…'
   decisions.replaceChildren();chart.replaceChildren();focus.replaceChildren()
   chat.textContent='Ask Monosapiens'
   for(const {when,button} of nodes){when.textContent='…';button.classList.remove('recent')}
   try{
     const {records,day}=await read()
     if(panel.open&&ticket===request)update(records,day)
   }catch{
     if(panel.open&&ticket===request){
       subtitle.textContent='The review couldn’t load all rooms. Reopen it to try again.'
       for(const {when} of nodes)when.textContent='Unavailable'
     }
   }finally{if(ticket===request)report.removeAttribute('aria-busy')}
 }}
}
