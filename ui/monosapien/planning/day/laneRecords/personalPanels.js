import {timedSession,hasHours} from './roomScopes.js'
import {validDay} from './roomUtilities.js'

const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const hours=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2})
const text=value=>String(value??'').trim()
const join=(...parts)=>parts.filter(Boolean).join(' · ')
const stat=(label,value)=>({label,value:String(value)})
const count=(n,noun)=>n+' '+noun+(n===1?'':'s')
const daysSince=(date,day)=>validDay(date)&&validDay(day)?(Date.parse(day)-Date.parse(date))/86400000:NaN
const dateText=date=>validDay(date)?dateLabel.format(Date.parse(date)):''
const dated=(date,day)=>daysSince(date,day)>=0
const newest=(a,b)=>text(b.date).localeCompare(text(a.date))||Number(b.updated||0)-Number(a.updated||0)
const title=row=>text(row.title)||'Untitled'

// Bars show each group's share of the whole, including groups beyond the first three.
// Only open the record directly if there is exactly one underlying entry.
function bars(rows,field,measure,display,describe){
 const groups=new Map()
 let total=0
 for(const row of rows){
   const name=text(row.fields?.[field])||'Uncategorised'
   const key=name.toLowerCase()
   if(!groups.has(key))groups.set(key,{name,records:[],amount:0})
   const group=groups.get(key),value=measure(row)
   group.records.push(row)
   group.amount+=value
   total+=value
 }
 const items=[...groups.values()].sort((a,b)=>b.amount-a.amount||a.name.localeCompare(b.name)).slice(0,3)
 return items.map(({name,records,amount})=>({
   title:name,filter:records.length>1&&name!=='Uncategorised'?{[field]:name,scope:true}:null,meta:describe(records),value:display(amount),progress:total?amount/total:0,
   row:records.length===1?records[0]:undefined
 }))
}

function health(rows,day){
 const past=rows.filter(r=>dated(r.date,day))
 const duration=r=>Number(r.fields?.duration)
 const sessions=past.filter(r=>timedSession(r,day))
 const minutes=sessions.reduce((sum,r)=>sum+duration(r),0)
 const milestones=past.filter(r=>text(r.fields?.milestone))
 return [
   {title:'Training mix',type:'bars',subtitle:sessions.length?'Last 28 days · Timed sessions':'No training times recorded in 28 days',
     stats:[stat('Sessions',sessions.length),stat('Minutes',sessions.length?minutes:'—'),stat('Active days',new Set(sessions.map(r=>r.date)).size)],
     items:bars(sessions,'training',duration,n=>n+' min',group=>count(group.length,'session'))},
   {title:'Personal milestones',type:'timeline',subtitle:milestones.length?milestones.length+' recorded':'Add a milestone to a health check-in',
     items:milestones.slice(0,3).map(row=>({row,title:text(row.fields.milestone),meta:join(row.fields.training,title(row)),value:dateText(row.date)}))}
 ]
}

function people(rows,day){
 const contact=r=>r.fields?.lastContact
 const contacts=rows.filter(r=>dated(contact(r),day)).sort((a,b)=>contact(a).localeCompare(contact(b)))
 const annual=r=>Number(r.fields?.hoursTogether)
 const plans=rows.filter(hasHours)
 return [
   {title:'Time since contact',type:'timeline',subtitle:contacts.length?'Longest gaps first · '+contacts.length+' of '+rows.length+' dated':'No last contact dates recorded',
     items:contacts.slice(0,3).map(row=>{
       const days=daysSince(contact(row),day)
       return {row,title:title(row),meta:join(row.fields.group,row.fields.promise||dateText(contact(row))),value:days?count(days,'day'):'Today'}
     })},
   {title:'Time by circle',type:'bars',subtitle:plans.length?'Yearly plans · '+plans.length+' of '+count(rows.length,'contact'):'Add yearly hours to a contact',
     items:bars(plans,'group',annual,n=>hours.format(n)+' h',group=>group.length===1?title(group[0]):group.length+' people')}
 ]
}

function identity(rows,day){
 const read=r=>dated(r.fields?.lastRead,day)
 const last=r=>read(r)?r.fields.lastRead:r.date
 const unscheduled=rows.filter(r=>!validDay(r.fields?.review)&&dated(last(r),day)).sort((a,b)=>last(a).localeCompare(last(b)))
 return [
   {title:'Principles by chapter',type:'bars',subtitle:rows.length?'Across '+count(rows.length,'principle'):'Add a principle to start a chapter',
     items:bars(rows,'chapter',()=>1,String,group=>group.filter(read).length+' revisited')},
   {title:'Worth revisiting',type:'timeline',subtitle:unscheduled.length?'No review scheduled · Oldest first':'Principles without a review date appear here',
     items:unscheduled.slice(0,3).map(row=>({row,title:title(row),meta:join(row.fields?.chapter,row.fields?.example),value:(read(row)?'Read ':'Added ')+dateText(last(row))}))}
 ]
}

function lifestyle(rows){
 const byStatus=status=>rows.filter(r=>r.fields?.trip===status)
 const wishlist=byStatus('Wishlist'),enjoyed=byStatus('Enjoyed')
 return [
   {title:'Experiences by activity',type:'bars',subtitle:enjoyed.length?'Share of experiences marked Enjoyed':'Mark a memory as Enjoyed to see the mix',
     items:bars(enjoyed,'activity',()=>1,String,group=>join(group[0].fields.place,dateText(group[0].date)))},
   {title:'Wishlist',type:'list',subtitle:wishlist.length?'Ideas to make time for':'Save an experience for later',
     stats:[stat('Wishlist',wishlist.length),stat('Planned',byStatus('Planned').length),stat('Enjoyed',enjoyed.length)],
     items:wishlist.slice(0,3).map(row=>({row,title:title(row),meta:join(row.fields.place,row.fields.with,row.fields.favourite),value:row.fields.activity}))}
 ]
}

export function personalPanels({key,rows=[],day}){
 if(!['health','people','identity','lifestyle'].includes(key))return []
 const sorted=[...rows].sort(newest)
 switch(key){
   case 'health':return health(sorted,day)
   case 'people':return people(sorted,day)
   case 'identity':return identity(sorted,day)
   case 'lifestyle':return lifestyle(sorted)
   default:return []
 }
}
