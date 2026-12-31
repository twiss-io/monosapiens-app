import {visibleInAtrium} from './weeklyDecisions.js'
// A celebration for meaningful entries. Never count app opens, never
// penalise a gap and never write a fabricated milestone to the journal.
const oneDay=86400000
const day=d=>typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d
export function flowering(rows,today){
 const now=Date.parse(today)
 if(!day(today))return {level:0}
 rows=rows.filter(visibleInAtrium)
 const milestone=rows.find(r=>r.date===today&&(r.kind==='certificate'||r.fields?.stage==='Achieved'||r.fields?.milestone?.trim?.()))
 if(milestone)return {level:2,reason:'A milestone to remember today.'}
 const dates=[...new Set(rows.map(r=>r.date).filter(d=>day(d)&&d<=today))].sort()
 const monthDay=today.slice(5)
 const anniversary=dates.find(day=>day<today&&day.slice(5)===monthDay)
 if(anniversary)return {level:2,reason:'A memory from '+anniversary.slice(0,4)+' shares today’s date.'}
 if(['01-01','03-31','06-30','09-30','12-31'].includes(monthDay)){
   return {level:2,reason:monthDay==='01-01'?'A new year in the Atrium.':'A moment to look back on the quarter.'}
 }
 // Mark the third saved day, then each seven distinct days. The current
 // week need not be perfect. Let people see it on a later visit too.
 const count=dates.length,mark=count>=7?count-count%7:count>=3?3:0
 if(mark&&now-Date.parse(dates[mark-1])<3*oneDay)
   return {level:mark===3?1:2,reason:mark+' days with something worth remembering.'}
 // Keep a baseline of blossoms for established histories between celebrations.
 if(count>=3)return {level:Math.min(1,Math.sqrt(count/30)),reason:count+' distinct days remembered in the Atrium.'}
 return {level:0}
}
