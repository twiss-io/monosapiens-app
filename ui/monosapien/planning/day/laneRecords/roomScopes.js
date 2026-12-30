import {validDay} from './roomUtilities.js'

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
