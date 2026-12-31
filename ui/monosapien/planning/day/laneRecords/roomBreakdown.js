import {validDay,timedBlock} from './roomUtilities.js'

const dimensions={
 faith:['Reflections by month',null,'Undated'],
 identity:['Principles by chapter','chapter','No chapter'],
 health:['Training minutes by activity','training','No activity listed'],
 time:['Scheduled minutes by status','status','No status'],
 people:['People by group','group','No group'],
 learning:['Entries by skill','skill','No skill listed'],
 career:['Milestones by company','company','No company listed'],
 brand:['Entries by channel','channel','No channel'],
 work:['Entries by company','company','No company listed'],
 finance:['Entries by currency','currency','No currency'],
 lifestyle:['Experiences by activity','activity','No activity listed'],
 legacy:['Memories by collection','kind','No collection']
}
const month=new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric',timeZone:'UTC'})
const amount=new Intl.NumberFormat('en-GB')

// Group just the visible records. Keep the original objects for drill-down,
// even if a record doesn't contribute minutes to its bar.
export function roomBreakdown(key,rows,day){
 if(!Object.hasOwn(dimensions,key))throw Error('Unknown room')
 const [label,field,fallback]=dimensions[key]
 const buckets=new Map()
 for(const row of rows){
   let name
   if(key==='faith')name=validDay(row.date)?row.date.slice(0,7):''
   else name=String((key==='learning'?row.skill:row.fields?.[field])??'').trim()
   if(key==='finance')name=name.toUpperCase()
   const id=(name||fallback).toLowerCase()
   if(!buckets.has(id))buckets.set(id,{name:name||fallback,rows:[]})
   buckets.get(id).rows.push(row)
 }
 const groups=Array.from(buckets.values())
 for(const group of groups){
   let value=group.rows.length
   if(key==='time'||key==='health'){
     value=0
     for(const row of group.rows){
       if(!validDay(row.date))continue
       const f=row.fields||{}
       const duration=key==='time'?f.minutes:f.duration
       if(typeof duration!=='number'&&typeof duration!=='string')continue
       if(key==='time'){
         // Use the same rule as the day planner. Flexible plans have no length.
         if(timedBlock(f))value+=Number(f.minutes)
       }else{
         const minutes=Number(f.duration)
         if(row.date<=day&&Number.isInteger(minutes)&&minutes>=1&&minutes<=1440)value+=minutes
       }
     }
     group.display=value?amount.format(value)+' min':'—'
   }else group.display=amount.format(value)
   group.value=value
 }
 if(key==='faith'){
   // Sort the civil year-month before formatting. Undated entries come last.
   groups.sort((a,b)=>Number(a.name===fallback)-Number(b.name===fallback)||b.name.localeCompare(a.name))
   for(const group of groups)if(group.name!==fallback)group.name=month.format(Date.parse(group.name+'-01'))
 }else groups.sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name,'en'))
 return {label,groups}
}
