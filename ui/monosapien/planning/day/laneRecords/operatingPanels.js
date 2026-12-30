import {openWork} from './roomScopes.js'
import {timedBlock,validDay} from './roomUtilities.js'
import {funding} from './pillarBrief.js'

// Use the vault's civil day for every window, including when the viewer travels.
const DAY=86400000
const shortDate=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const cash=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2})
const text=v=>String(v??'').trim()
const join=(...values)=>values.filter(Boolean).join(' · ')
const label=(n,noun)=>n+' '+noun+(n===1?'':'s')
const stat=(label,value)=>({label,value:String(value)})
const offset=(date,day)=>validDay(date)?(Date.parse(date)-Date.parse(day))/DAY:NaN
const review=row=>validDay(row.fields?.review)?row.fields.review:''
const sortReview=(a,b)=>(review(a)||'9999-99-99').localeCompare(review(b)||'9999-99-99')
function when(date,day){
 const delta=offset(date,day)
 if(!Number.isFinite(delta))return 'No date'
 if(!delta)return 'Today'
 if(delta===1)return 'Tomorrow'
 if(delta<0)return -delta+'d late'
 return shortDate.format(Date.parse(date))+(date.slice(0,4)===day.slice(0,4)?'':' '+date.slice(0,4))
}
function grouped(rows,get){
 const groups=new Map()
 for(const row of rows){
   const key=text(get(row)).toLowerCase()
   if(!groups.has(key))groups.set(key,[])
   groups.get(key).push(row)
 }
 return [...groups.values()]
}
const companies=rows=>grouped(rows,r=>r.fields?.company)
const company=row=>text(row.fields?.company)||'No company set'
const namedCount=(rows,key)=>new Set(rows.map(r=>text(r.fields?.[key]).toLowerCase()).filter(Boolean)).size

function career(rows,day){
 const at=stage=>rows.filter(r=>r.fields?.stage===stage).length
 const achieved=r=>r.fields?.stage==='Achieved'
 const active=rows.filter(r=>!achieved(r)).sort(sortReview)
 const firms=companies(rows).map(group=>{
   const earned=group.filter(achieved).length
   const next=group.filter(r=>!achieved(r)).sort(sortReview)[0]
   const row=next||group[0]
   const sites=namedCount(group,'location')
   return {title:company(row),filter:row.fields?.company?{company:row.fields.company}:null,meta:join(row.fields?.role,sites?label(sites,'location'):''),
     value:earned+' / '+group.length,progress:earned/group.length,row}
 }).sort((a,b)=>a.progress-b.progress||sortReview(a.row,b.row))
 return [
   {title:'Milestones by company',type:'bars',subtitle:'Achieved out of all recorded',
     stats:[stat('Achieved',at('Achieved')),stat('In progress',at('In progress')),stat('Planned',at('Planned'))],
     items:firms.slice(0,3)},
   {title:'Milestone reviews',type:'timeline',subtitle:active.length?label(active.length,'open milestone'):'No open milestones',
     items:active.slice(0,3).map(row=>({title:row.title||'Milestone',meta:row.fields?.step||join(company(row),row.fields?.location),
       value:when(review(row),day),row}))}
 ]
}

function work(rows,day){
 const open=rows.filter(openWork).sort(sortReview)
 const due=row=>review(row)&&review(row)<=day
 const firms=companies(open).sort((a,b)=>b.length-a.length||sortReview(a[0],b[0]))
 const projects=open.filter(r=>['Opportunity','Project'].includes(r.fields?.kind))
 const actions=projects.length?projects:open.filter(r=>r.fields?.step||!r.fields?.owner)
 return [
   {title:'Open work by company',type:'bars',subtitle:open.length?'Share of open items':'No open items',
     stats:[stat('Open',open.length),stat('Due now',open.filter(due).length),
       stat('Unassigned',open.filter(r=>!text(r.fields?.owner)).length)],
     items:firms.slice(0,3).map(group=>({title:company(group[0]),filter:group[0].fields?.company?{company:group[0].fields.company,scope:true}:null,row:group[0],value:String(group.length),
       meta:join(label(namedCount(group,'owner'),'owner'),group.filter(due).length+' due'),progress:group.length/open.length}))},
   {title:projects.length?'Projects & opportunities':'Next actions',type:'timeline',
     subtitle:actions.length?'By review date':'No outstanding actions',
     items:actions.slice(0,3).map(row=>({title:row.title||row.fields?.kind||'Action',
       meta:join(row.fields?.owner||'Unassigned',row.fields?.step||row.fields?.location),value:when(review(row),day),row}))}
 ]
}

function finance(rows,day){
 const goals=rows.map(row=>({row,goal:funding(row)}))
 const usable=goals.filter(g=>g.goal?.currency)
 const reached=usable.filter(g=>g.goal.percent===100).length
 const currencies=grouped(usable,g=>g.goal.currency)
 const reviews=goals.filter(g=>!g.goal?.currency||g.goal.percent<100).sort((a,b)=>sortReview(a.row,b.row))
 // An overfunded goal cannot cover a different goal without an explicit transfer.
 // Unknown currencies and incomplete targets are kept out of every total.
 const balances=currencies.map(group=>{
   const currency=group[0].goal.currency.toUpperCase()
   const funded=group.reduce((sum,{goal})=>sum+Math.min(goal.amount,goal.target),0)
   const target=group.reduce((sum,{goal})=>sum+goal.target,0)
   const progress=funded/target
   const percent=group.every(g=>g.goal.percent===100)?100:Math.min(99.9,Math.round(progress*1000)/10)
   return {filter:{currency},title:join(currency,label(group.length,'goal')),meta:cash.format(funded)+' of '+cash.format(target),
     value:percent+'%',progress,row:group.length===1?group[0].row:undefined}
 }).sort((a,b)=>a.progress-b.progress)
 return [
   {title:'Target coverage',type:'bars',subtitle:balances.length?'Each goal capped at its target':'Add currency, amount and target',
     stats:[stat('Reached',reached),stat('Funding',usable.length-reached),stat('Incomplete',goals.length-usable.length)],
     items:balances.slice(0,3)},
   {title:'Funding reviews',type:'ledger',subtitle:reviews.length?'Remaining by review date':'No outstanding goals',
     items:reviews.slice(0,3).map(({row,goal})=>({title:row.title||'Savings goal',row,
       meta:join('Review',when(review(row),day)),
       value:!goal?'Check amounts':!goal.currency?'Set currency':goal.currency+' '+cash.format(goal.left)}))}
 ]
}

const duration=n=>n>=60?Math.floor(n/60)+'h'+(n%60?' '+n%60+'m':''):n+'m'
function comingWeek(dated){
 // Include both boundary days when checking for overnight conflicts.
 const upcoming=dated.filter(({row,delta})=>delta>=0&&delta<=8&&row.fields?.status!=='Done')
   .sort((a,b)=>a.delta-b.delta||(text(a.row.fields?.start)||'99').localeCompare(text(b.row.fields?.start)||'99'))
 const clashes=new Set()
 let end=0,latest
 for(const {row,delta} of upcoming){
   if(!timedBlock(row.fields||{}))continue
   const [h,m]=row.fields.start.split(':').map(Number)
   const start=delta*1440+h*60+m
   if(start<end)clashes.add(latest).add(row)
   const finish=start+Number(row.fields.minutes)
   if(finish>end){end=finish;latest=row}
 }
 const future=upcoming.filter(({delta})=>delta>0&&delta<=7).map(item=>item.row)
 const count=future.filter(r=>clashes.has(r)).length
 return {future,clashes,count}
}
function time(rows,day){
 const dated=rows.map(row=>({row,delta:offset(row.date,day)})).filter(item=>Number.isFinite(item.delta))
 const recent=dated.filter(item=>item.delta>=-6&&item.delta<=0)
 const timed=recent.filter(({row})=>timedBlock(row.fields||{}))
 const minutes=items=>items.reduce((sum,{row})=>sum+Number(row.fields.minutes),0)
 const complete=items=>items.filter(({row})=>row.fields.status==='Done')
 const total=minutes(timed)
 const splits=[[90,Infinity,'90 min or more'],[30,90,'30–89 min'],[0,30,'Under 30 min']]
 const lengths=splits.flatMap(([min,max,title])=>{
   const group=timed.filter(({row})=>row.fields.minutes>=min&&row.fields.minutes<max)
   if(!group.length)return []
   return [{title,meta:join(label(group.length,'block'),complete(group).length+' done'),
     value:duration(minutes(group)),progress:minutes(group)/total,row:group.length===1?group[0].row:undefined}]
 })
 const {future,clashes,count}=comingWeek(dated)
 return [
   {title:'Past 7 days',type:'bars',subtitle:total?'Scheduled durations · includes overlaps':'No timed blocks recorded',
     stats:[stat('Scheduled',duration(total)),stat('Done',duration(minutes(complete(timed)))),stat('Untimed',recent.length-timed.length)],
     items:lengths},
   {title:'Next 7 days',type:'timeline',subtitle:future.length?join(label(future.length,'upcoming block'),count?count+' overlapping':''):'No upcoming blocks saved',
     items:future.slice(0,3).map(row=>({title:row.title||'Time block',row,
       meta:join(when(row.date,day),row.fields?.start||'Flexible',clashes.has(row)?'Overlap':''),
       value:timedBlock(row.fields||{})?duration(Number(row.fields.minutes)):'Untimed'}))}
 ]
}

export function operatingPanels({key,rows=[],day,privacy=false}){
 if(key==='finance'&&privacy)return []
 const views={career,work,finance,time}
 if(!Object.hasOwn(views,key))return []
 return views[key](rows.filter(r=>!r.archived&&r.fields?.filedAway!=='yes'),day)
}
