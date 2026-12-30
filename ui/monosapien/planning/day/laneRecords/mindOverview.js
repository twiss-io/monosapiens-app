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
 const report=el('section',panel,'','mindReport')
 const summary=el('section',report)
 el('h2',summary,'Your week','mindTitle')
 const subtitle=el('p',summary,'','mindSub')
 const chart=el('div',summary)
 const focus=el('p',summary,'','mindFocus')
 const chat=el('button',summary,'Ask Monosapiens','mindAsk')
 chat.onclick=()=>{panel.close();ask()}
 const list=el('section',report)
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
   const today=Date.parse(day),counts=new Map(),rows=[]
   for(const row of records){
     const age=(today-Date.parse(row.date))/86400000
     if(!(age>=0&&age<7)||row.fields?.filedAway==='yes')continue
     const name=row.pillar||(row.kind==='reflection'?'Faith':'Learning')
     if(!names.includes(name)||name==='Finance')continue
     counts.set(name,(counts.get(name)||0)+1)
     rows.push(row)
   }
   subtitle.textContent=counts.size?counts.size+(counts.size===1?' room':' rooms')+' with entries in the past seven days.':'Choose a room to start your review.'
   chart.replaceChildren()
   weekChart(chart,weekSeries(day,rows),'Entries')
   const top=[...counts].sort((a,b)=>b[1]-a[1])
   focus.textContent=top.length&&top[0][1]>(top[1]?.[1]||0)?top[0][0]+' had the most entries. Does that match what mattered to you this week?':'What would you like to make time for next week?'
   for(const {name,button,when} of nodes){
     const n=counts.get(name)
     button.classList.toggle('recent',!!n)
     when.textContent=name==='Finance'?'Private':n?n+(n===1?' entry':' entries'):'No entries'
   }
 }
 update([])
 return {update,get open(){return panel.open},show(){panel.showModal();emit()}}
}
