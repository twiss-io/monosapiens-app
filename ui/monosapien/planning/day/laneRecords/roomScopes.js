import {validDay} from './roomUtilities.js'
import {healthDays,readingAverage,funding} from './roomColumns.js'

// Derived facets are attached only for a drill-down. Recompute on edits, and
// leave "Clear" available to return to the entire room.
export function openWork(row){
 return row.fields?.kind!=='Company'&&!['Closed','Decided'].includes(row.fields?.status)
}
export function timedSession(row,day){
 const minutes=Number(row.fields?.duration)
 const delta=Date.parse(day)-Date.parse(row.date)
 return validDay(row.date)&&delta>=0&&delta<28*86400000&&Number.isInteger(minutes)&&minutes>0&&minutes<=1440
}
export function hasHours(row){
 const hours=String(row.fields?.hoursTogether??'').trim()
 return !!hours&&Number(hours)>=0&&Number(hours)<=8784
}
const scopes={
 work:['Open work',openWork],
 health:['Training · 28 days',timedSession],
 people:['Yearly hours',hasHours],
 lifestyle:['Enjoyed',row=>row.fields?.trip==='Enjoyed']
}
export function roomScope(key,day){
 if(!Object.hasOwn(scopes,key))return
 const [name,match]=scopes[key]
 return {id:'scope',label:'All records',name,value:row=>match(row,day)?name:''}
}

// A number on the room's glass opens its source rows. Use the same rule
// for counting and filtering, including after a record is edited. No snapshot
// of a user's records travels between the dashboard and the table.
export function summaryMetrics(key,day){
 const all=name=>({name,measure:rows=>rows.length})
 const subset=(name,test,sort)=>({name,test,sort,measure:rows=>rows.filter(test).length})
 const group=(name,sort,get=r=>r.fields?.[sort])=>{
   const value=r=>String(get(r)??'').trim()
   return {name,sort,test:r=>!!value(r),measure:rows=>new Set(rows.map(value).filter(Boolean)).size}
 }
 const reading=(name,field)=>{
   // A second check-in on the same day can replace an earlier reading.
   // Keep just the row that actually contributes to each daily average.
   let days
   return {name,prepare:rows=>{days=healthDays(rows,field,day)},
     measure:()=>readingAverage(days,field),test:r=>days.get(r.date)?.row===r}
 }
 const revisited=subset('Revisited',r=>validDay(r.fields?.lastRead),'lastRead')
 switch(key){
   case 'faith':return [all('Reflections'),subset('Last 7 days',r=>validDay(r.date)&&r.date<=day&&Date.parse(day)-Date.parse(r.date)<7*86400000),
     group('Months','date',r=>validDay(r.date)?r.date.slice(0,7):'')]
   case 'identity':return [all('Principles'),group('Chapters','chapter'),revisited]
   case 'health':return [all('Check-ins'),reading('Overall sleep','hours'),reading('Overall energy','energy')]
   case 'time':return [all('Blocks'),...['Planned','Done'].map(s=>subset(s,r=>r.fields?.status===s))]
   case 'people':return [subset('Promises',r=>!!r.fields?.promise,'next'),
     subset('Due now',r=>validDay(r.fields?.next)&&r.fields.next<=day,'next'),
     subset('Unscheduled',r=>!validDay(r.fields?.next),'lastContact')]
   case 'learning':return [all('Entries'),group('Skills','skill',r=>r.skill),subset('Certificates',r=>r.kind==='certificate')]
   case 'career':return [all('Milestones'),group('Companies','company'),group('Locations','location')]
   case 'brand':return [all('Pieces'),group('Channels','channel'),
     subset('Due for review',r=>r.fields?.status!=='Published'&&validDay(r.fields?.review)&&r.fields.review<=day,'review')]
   case 'work':return [group('Companies','company'),group('Locations','location'),group('Owners','owner')]
   case 'finance':return [all('Entries'),...['In progress','Reached'].map(s=>subset(s,r=>funding(r)===s))]
   case 'lifestyle':return [all('Experiences'),group('Activities','activity'),group('Places','place')]
   case 'legacy':return [all('Memories'),group('Collections','kind'),revisited]
 }
}
