// Present at most one decision, with a second shortcut only when it has a
// distinct purpose. Leave personal dates in the same civil day as Records.
import {healthDays,niceHours,brandStage} from './roomColumns.js'
import {nextPeople} from './pillarBrief.js'
import {openWork} from './roomScopes.js'
import {reminders,timedBlock,validDay} from './roomUtilities.js'

export const decisionRooms=new Set(['health','time','people','work','finance','brand'])
const date=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const join=(...words)=>words.filter(Boolean).join(' · ')
const latest=(a,b)=>b.date.localeCompare(a.date)
const byReview=(a,b)=>(a.fields.review||'9999').localeCompare(b.fields.review||'9999')||latest(a,b)
const count=(n,unit)=>n+' '+unit+(n===1?'':'s')
const item=(label,title,row)=>({label,title,action:'visit',id:row.id})
const add=(label,title)=>[{label,title,action:'add'}]

export function arrivalCues(key,entries,day,minutes){
 if(!decisionRooms.has(key))return []
 const rows=entries.filter(r=>r.pillar.toLowerCase()===key&&r.fields.filedAway!=='yes')
 const when=d=>!validDay(d)?'':d===day?'Today':Date.parse(d)-Date.parse(day)===86400000?'Tomorrow':date.format(Date.parse(d))
 const review=d=>{
   const text=when(d)
   if(!text)return ''
   if(d<day)return 'Overdue · '+text
   return 'Review '+(text==='Today'||text==='Tomorrow'?text.toLowerCase():text)
 }
 if(key==='health'){
   const sleep=healthDays(rows,'hours',day).get(day)
   const energy=healthDays(rows,'energy',day).get(day)
   if(!sleep&&!energy)return add('Today’s check-in','How did you sleep?')
   const title=join(sleep&&niceHours(sleep.value)+' sleep',energy&&'Energy '+energy.value+'/10')
   // Two measurements can belong to separate records. Show both in the
   // daily view instead of suggesting a single record contains both.
   if(sleep&&energy&&sleep.row.id!==energy.row.id)return [{label:'Recovery today',title,action:'insights'}]
   return [item('Recovery today',title,(sleep||energy).row)]
 }
 if(key==='time'){
   const planned=rows.filter(r=>r.fields.status!=='Done'&&r.date===day)
   const timed=planned.filter(r=>timedBlock(r.fields)).map(r=>{
     const [h,m]=r.fields.start.split(':').map(Number)
     return {r,start:h*60+m}
   }).filter(({r,start})=>start+Number(r.fields.minutes)>minutes).sort((a,b)=>a.start-b.start)
   if(timed.length){
     const {r,start}=timed[0]
     return [item(join(start<=minutes?'Now':'Up next',r.fields.start,r.fields.minutes+' min'),r.title,r)]
   }
   const flexible=planned.find(r=>!timedBlock(r.fields))
   return flexible?[item('Today · Flexible',flexible.title,flexible)]:add('No more blocks today','Plan a focus block')
 }
 if(key==='people'){
   const upcoming=nextPeople(rows,day)
   const first=upcoming[0]
   if(!first){
     const promise=rows.find(r=>r.fields.promise&&!r.fields.lastContact)
     if(promise)return [item(join(promise.title,'Promise'),promise.fields.promise,promise)]
     return rows.length?[{label:'Your people',title:'Choose someone to contact',action:'insights'}]:add('Your people','Remember someone')
   }
   const other=upcoming.find(e=>e.label!==first.label&&e.row.id!==first.row.id)
   return [first,other].filter(Boolean).map(({row,date,label})=>{
     const caption=join(label,date<day?'Overdue':when(date))
     return label==='Reach out'&&row.fields.promise
       ?item(join(row.title,caption),row.fields.promise,row)
       :item(caption,row.title,row)
   })
 }
 if(key==='work'){
   const pending=rows.filter(openWork).sort(byReview)
   const decisions=pending.filter(r=>r.fields.kind==='Decision')
   const top=decisions[0]||pending[0]
   const companies=new Set(rows.map(r=>r.fields.company?.trim().toLowerCase()).filter(Boolean))
   const map={label:companies.size===1?'1 company':companies.size+' companies',title:'Company map',action:'map'}
   if(!top)return companies.size?[map]:add('Boardroom','Add a company or decision')
   const cue=item(join(decisions.length?count(decisions.length,'decision'):'Open work',review(top.fields.review)),top.title,top)
   return companies.size?[cue,map]:[cue]
 }
 if(key==='finance'){
   // Keep all names, figures and dates out of the entrance DOM. A direct
   // visit still passes through the room's explicit reveal confirmation.
   const next=reminders(rows,day)[0]
   if(next)return [item('Private · Figures hidden',next.date<=day?'Goal review due':'Upcoming goal review',next.row)]
   return [{label:'Private · Figures hidden',title:'Review your goals',action:'insights'}]
 }
 const queue=rows.filter(r=>brandStage(r)!=='Published').sort(byReview)
 const next=queue[0]
 if(!next)return add('Creative studio','Capture an idea')
 return [item(join(brandStage(next),review(next.fields.review)||next.fields.channel),next.title,next)]
}
