import {validDay} from './roomUtilities.js'

const dateFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const dateLabel=date=>dateFormat.format(Date.parse(date))
const join=(...parts)=>parts.filter(Boolean).join(' · ')
const newest=(a,b)=>String(b.date||'').localeCompare(a.date||'')||Number(b.updated||0)-Number(a.updated||0)
const count=(n,singular,plural=singular+'s')=>n+' '+(n===1?singular:plural)

// The archive can supply a lightweight index without private text or skill tags.
// Keep the original row for opening the full record, even on aggregate links.
function groups(rows,getLabel){
 const groups=new Map()
 for(const row of rows){
   const title=String(getLabel(row)||'').trim()
   if(!title)continue
   const key=title.toLowerCase()
   if(!groups.has(key))groups.set(key,{title,row,total:0})
   groups.get(key).total++
 }
 return [...groups.values()]
}

function distribution(title,buckets,empty){
 const total=buckets.reduce((sum,b)=>sum+b.total,0)
 return {
   type:'bars',title,
   subtitle:total?join(count(total,'entry','entries'),buckets.length>3&&'Top 3','Open latest'):empty,
   items:buckets.sort((a,b)=>b.total-a.total).slice(0,3).map(({title,total:n,row})=>({
     title,value:String(n),progress:n/total,meta:row.title,row
   }))
 }
}

function faith(rows,day){
 const seen=new Set()
 const entries=[]
 for(const row of rows){
   if(!validDay(row.date)||row.date>day||seen.has(row.date))continue
   seen.add(row.date)
   entries.push({row,age:(Date.parse(day)-Date.parse(row.date))/86400000})
 }
 // Reach further back than the latest calendar page, even in a busy journal.
 const older=entries.slice(1)
 const picks=new Set()
 for(const age of [7,30,365]){
   const entry=older.find(e=>e.age>=age)
   if(entry)picks.add(entry)
 }
 for(const entry of older){
   if(picks.size===3)break
   picks.add(entry)
 }
 const memories={
   type:'timeline',title:'From your journal',
   subtitle:older.length?'Reflections to revisit':'Earlier reflections will appear here.',
   items:[...picks].sort((a,b)=>a.age-b.age).map(({row})=>{
     const excerpt=(row.excerpt||row.text||'').trim()
     const date=dateLabel(row.date)
     return {title:excerpt||date,meta:excerpt?date:'Read reflection',row}
   })
 }
 const rhythm={
   type:'bars',title:'Reflection rhythm',subtitle:'Days with a reflection',
   items:entries.length?[0,7,14].map((start,i)=>{
     const week=entries.filter(e=>e.age>=start&&e.age<start+7)
     return {title:['Last 7 days','7–13 days ago','14–20 days ago'][i],value:week.length+' / 7',progress:week.length/7,row:week[0]?.row}
   }):[],
   stats:[{label:'Last 30 days',value:entries.filter(e=>e.age<30).length},{label:'All time',value:entries.length}]
 }
 return [memories,rhythm]
}

function learning(rows){
 const skills=groups(rows,r=>r.skill)
 const focus=skills.length?distribution('Skills explored',skills):distribution('Learning formats',groups(rows,r=>r.kind),'Save a book, course or certificate.')
 const quarters=groups(rows,r=>validDay(r.date)&&'Q'+Math.ceil(+r.date.slice(5,7)/3)+' '+r.date.slice(0,4))
 return [focus,{
   type:'timeline',title:'By quarter',subtitle:quarters.length?'Open a quarter to compare entries':'Dated milestones will appear here.',
   items:quarters.slice(0,3).map(({title,total,row})=>({title,filter:{periodYear:title.slice(3),quarter:title.slice(0,2)},meta:row.title,value:count(total,'entry','entries'),row})),
   stats:[{label:'Entries',value:rows.length},{label:'Formats',value:groups(rows,r=>r.kind).length},{label:'Certificates',value:rows.filter(r=>r.kind==='certificate').length}]
 }]
}

function schedule(rows,day,field,title,empty,details){
 const dates=rows.filter(r=>validDay(r.fields?.[field])).sort((a,b)=>a.fields[field].localeCompare(b.fields[field]))
 const past=dates.filter(r=>r.fields[field]<day).length
 const week=dates.filter(r=>r.fields[field]>=day&&Date.parse(r.fields[field])-Date.parse(day)<7*86400000).length
 return {
   type:'timeline',title,
   subtitle:dates.length?count(dates.length,'scheduled date'):empty,
   stats:rows.length?[{label:'Past due',value:past},{label:'Next 7 days',value:week},{label:'No date',value:rows.length-dates.length}]:[],
   items:dates.slice(0,3).map(row=>{
     const date=row.fields[field]
     return {...details(row),value:date===day?'Today':dateLabel(date),row}
   })
 }
}

function brand(rows,day){
 const queue=rows.filter(r=>r.fields?.status!=='Published')
 const published=rows.filter(r=>r.fields?.status==='Published')
 return [
   schedule(queue,day,'review','Review calendar',queue.length?'Set a review date on a draft.':'No pending reviews.',r=>({title:r.title,meta:join(r.fields.status,r.fields.channel,r.fields.audience)})),
   published.length?distribution('Published by channel',groups(published,r=>r.fields?.channel),'Add a channel to published work.')
     :distribution('Channels in progress',groups(queue,r=>r.fields?.channel),'Add a channel to a draft.')
 ]
}

function legacy(rows,day){
 return [
   schedule(rows,day,'revisit','Read again','Choose a date to revisit a memory.',r=>({title:r.fields.to?'For '+r.fields.to:r.title,meta:join(r.fields.kind,r.fields.to&&r.title)})),
   distribution('Collections',groups(rows,r=>r.fields?.kind),'Group memories by collection.')
 ]
}

const projections={faith,learning,brand,legacy}
export function reflectionPanels({key,rows=[],day}){
 return Object.hasOwn(projections,key)?projections[key]([...rows].sort(newest),day):[]
}
