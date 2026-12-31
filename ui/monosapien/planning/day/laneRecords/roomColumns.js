// A projection of the saved records, shared by the table and its detail pane.
// Personal notes live on row.text. Faith and Learning use the archive schema.
import {validDay,nextBirthday,birthdayLabel,timedBlock} from './roomUtilities.js'

export const searchable=value=>String(value??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
// Search what the user can see and what they typed. Formatting "42000" as
// "SGD 42,000" or a follow-up date as "3 Jan 2027" must not hide the row.
// Only index known display fields, never the full record, photo or source ID.
export function recordIndex(model,row){
 const values=new Set([row.date,row.text])
 for(const c of model.columns){
   values.add(c.value(row))
   if(c.kind==='date')values.add(c.sort(row))
   if(c.kind==='number'||c.id==='birthday')values.add(row.fields?.[c.id])
 }
 for(const f of model.filters)if(f.id!=='metric'&&!model.columns.includes(f))values.add(f.value(row))
 return searchable([...values].filter(Boolean).join(' '))
}

const text=value=>String(value??'').trim()
const field=id=>row=>text(row.fields?.[id])
const number=value=>text(value)&&Number.isFinite(Number(value))?Number(value):null
const dayFormat=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const monthFormat=new Intl.DateTimeFormat('en-GB',{month:'long',timeZone:'UTC'})
const day=value=>validDay(value)?dayFormat.format(Date.parse(value)):''
const decimal=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2})
const col=(id,label,width,value=field(id),kind,sort)=>({id,label,width,value,kind,sort})
const title=label=>col('title',label,210,row=>text(row.title))
const date=(id,label)=> {
 const raw=id==='date'?row=>text(row.date):field(id)
 return col(id,label,144,row=>day(raw(row)),'date',raw)
}
const status=(id='status',label='Stage')=>col(id,label,138,field(id),'status')
// Unstaged captures start as ideas, just as they do in the publishing queue.
export const brandStage=row=>text(row.fields?.status)||'Idea'
const numeric=(id,label,unit='')=>col(id,label,114,row=>{
 const n=number(field(id)(row))
 return n===null?'':text(n)+unit
},'number',row=>number(field(id)(row))??'')
const filter=(id,label,value=field(id))=>({id,label,value})
const unique=(rows,value)=>new Set(rows.map(value).filter(Boolean)).size
const count=(rows,id,value)=>rows.filter(row=>field(id)(row)===value).length
const notes=col('text','Notes',320,row=>text(row.text))
const recorded=date('date','Recorded')
const review=date('review','Review on')
const company=col('company','Company',170)
const region=col('location','Location',142)
const revisited=date('lastRead','Last read')
const step=col('step','Next step',260)
const attachment=filter('attachment','Attachment',row=>row.imageUnavailable?'Photo unavailable':
 row.photo||row.image||row.hasImage||row.attachment?'With photo':'')

function table(columns,filters,metrics,details=columns.slice(1)){
 return {columns,filters:filters.map(f=>typeof f==='string'?columns.find(c=>c.id===f):f),
   facts:row=>details.filter(c=>c.id!=='text').map(c=>[c.label,c.value(row)]).filter(([,v])=>v!==''),
   metrics:rows=>metrics(rows).map(([label,value])=>[label,text(value)])
 }
}
// Room summaries and the trend view must count the same observations.
// Keep every check-in in the table even when it supersedes an earlier reading.
export function healthDays(rows,field,today){
 const values=new Map()
 const [min,max]=field==='energy'?[1,10]:field==='duration'?[1,1440]:[0,24]
 for(const row of rows){
   const d=row.date,v=number(row.fields?.[field])
   if(!validDay(d)||d>today||v===null||v<min||v>max)continue
   const old=values.get(d)
   if(field==='duration')values.set(d,{row:old?.row||row,value:(old?.value||0)+v})
   else if(!old||updateTime(row.updated)>updateTime(old.row.updated))values.set(d,{row,value:v})
 }
 return values
}
function updateTime(value){
 return number(value)??(Date.parse(value)||0)
}
export function niceHours(value,compact=false){
 const m=Math.round(value*60),h=Math.floor(m/60)
 return compact?h+':'+String(m%60).padStart(2,'0'):h+'h'+(m%60?' '+m%60+'m':'')
}
export function readingAverage(values,id){
 if(!values.size)return '—'
 const mean=Array.from(values.values()).reduce((sum,p)=>sum+p.value,0)/values.size
 return id==='hours'?niceHours(mean):mean.toFixed(1)+' / 10'
}
function endMinutes(row){
 const f=row.fields
 if(!f||!timedBlock(f))return ''
 const [hour,min]=f.start.split(':').map(Number)
 return 60*hour+min+Number(f.minutes)
}
function endTime(row){
 const end=endMinutes(row)
 if(end==='')return ''
 const pad=n=>String(n).padStart(2,'0')
 return pad(Math.floor(end/60)%24)+':'+pad(end%60)+(end>=1440?' +1 day':'')
}
function money(id,label,read=row=>number(field(id)(row))){
 return col(id,label,162,row=>{
   const value=read(row)
   return value===null?'':[field('currency')(row),decimal.format(value)].filter(Boolean).join(' ')
 },'number',row=>read(row)??'')
}
const remaining=money('remaining','Still needed',row=>{
 if(progress(row)===null)return null
 return Math.max(0,Number(row.fields.target)-Number(row.fields.amount))
})
function progress(row){
 if(row.fields?.kind&&row.fields.kind!=='Goal')return null
 const amount=number(row.fields?.amount),target=number(row.fields?.target)
 return amount!==null&&amount>=0&&target>0?amount/target:null
}
// Share the displayed percentage with the ring. Reserve 100% for reached goals.
export function fundedPercent(row){
 const ratio=progress(row)
 if(ratio===null)return null
 return ratio>=1?100:Math.min(99.9,Math.round(ratio*1000)/10)
}
export function funding(row){
 const ratio=progress(row)
 return ratio===null?'':ratio>=1?'Reached':'In progress'
}

export function roomColumns(key,today){
 // Work with the vault's civil day rather than the device clock.
 const offset=rowDay=>validDay(rowDay)&&validDay(today)?(Date.parse(rowDay)-Date.parse(today))/86400000:NaN
 const due=id=>row=>{
   const days=offset(row.fields?.[id])
   if(!Number.isFinite(days))return ''
   return days<0?'Overdue':days===0?'Today':days<=7?'Next 7 days':'Later'
 }
 const upcoming=row=>validDay(today)&&nextBirthday(field('birthday')(row),today)||''
 const birthdayMonth=filter('birthdayMonth','Birthday month',row=>{
   const birthday=upcoming(row)
   return birthday?monthFormat.format(Date.parse(birthday)):''
 })
 const reviewTime=due('review')
 const reviews=filter('due','Review due',row=>{
   const f=row.fields||{}
   if(f.stage==='Achieved'||['Published','Closed','Decided'].includes(f.status)||key==='finance'&&funding(row)==='Reached')return ''
   return reviewTime(row)
 })
 const month=filter('month','Month',row=>validDay(row.date)?monthFormat.format(Date.parse(row.date)):'')
 switch(key){
 case 'faith': {
   const dayName=new Intl.DateTimeFormat('en-GB',{weekday:'long',timeZone:'UTC'})
   const weekday=col('weekday','Day',135,row=>validDay(row.date)?dayName.format(Date.parse(row.date)):'')
   return table([
     {...date('date','Reflection date'),width:190},col('reflection','Reflection',460,row=>text(row.text)||text(row.excerpt)),weekday
   ],[month,'weekday'],rows=>[
     ['Reflections',rows.length],['Last 7 days',rows.filter(r=>offset(r.date)>=-6&&offset(r.date)<=0).length],
     ['Months',unique(rows,r=>validDay(r.date)&&r.date.slice(0,7))]
   ],[weekday])
 }
 case 'identity':
   return table([title('Principle'),col('chapter','Chapter',160),col('example','Next time',275),date('review','Reflect on'),revisited,recorded,notes],
     ['chapter',filter('due','Reflection',due('review')),attachment],rows=>[
       ['Principles',rows.length],['Chapters',unique(rows,field('chapter'))],['Revisited',rows.filter(r=>validDay(r.fields?.lastRead)).length]
     ])
 case 'health':
   return table([title('Check-in'),date('date','Date'),{...numeric('hours','Sleep'),value:row=>{
       const n=number(row.fields?.hours)
       return n===null||n<0||n>24?'':niceHours(n)
     }},numeric('energy','Energy',' / 10'),col('training','Training',160),
     numeric('duration','Duration',' min'),col('milestone','Milestone',200),notes],
     ['training',month,attachment],rows=>[
       ['Check-ins',rows.length],['Avg. sleep',readingAverage(healthDays(rows,'hours',today),'hours')],['Avg. energy',readingAverage(healthDays(rows,'energy',today),'energy')]
     ])
 case 'time':
   return table([title('Focus'),date('date','Day'),col('start','Start',100),col('end','End',126,endTime,undefined,endMinutes),numeric('minutes','Duration',' min'),
     status('status','Status'),col('from','From',135),notes],['status','from'],rows=>[
       ['Blocks',rows.length],['Planned',count(rows,'status','Planned')],['Done',count(rows,'status','Done')]
     ])
 case 'people':
   return table([title('Name'),col('group','Group',135),date('lastContact','Last in touch'),date('next','Reach out on'),
     col('birthday','Birthday',155,row=>birthdayLabel(field('birthday')(row)),'date',upcoming),
     col('promise','Promise',275),col('favourite','Favourite dish',186),numeric('hoursTogether','Hours / year'),col('budget','Budget / year',155),
     col('nextBirthday','Next birthday',155,row=>day(upcoming(row)),'date',upcoming),
     col('company','Company',170),col('region','Based in',136),col('introducedBy','Introduced by',160),col('metAt','Met at',170),
     col('cadence','Keep in touch',144),date('promiseDue','Promise due'),col('promiseFrom','They promised',210),
     col('tags','Circles & tags',180),col('aliases','Other names',164),col('occupation','Occupation',208),col('recreation','Recreation',197),
     col('family','Family',196),col('dreams','Dreams',212),recorded,notes],
     ['group',filter('due','Reach out',due('next')),birthdayMonth,attachment,'company','region','introducedBy','cadence',filter('pledges','Promises',row=>row.fields?.promise?'I promised':row.fields?.promiseFrom?'They promised':'')],rows=>[
       ['People',rows.length],['Groups',unique(rows,field('group'))],['Birthdays in 30 days',rows.filter(r=>offset(upcoming(r))<30).length]
     ])
 case 'learning': {
   const kind=col('kind','Type',138,r=>text(r.kind).replace(/^./,c=>c.toUpperCase()),'status')
   const columns=[title('Learning'),kind,col('skill','Skill',167,r=>text(r.skill)),col('issuer','Source',200,r=>text(r.issuer)),date('date','Date'),
     col('learnt','What I learnt',285,r=>text(r.learnt)),col('changed','What changed',285,r=>text(r.changed)),col('apply','How I’ll use it',285,r=>text(r.apply)),
     col('frame','Original frame',158,r=>Number.isInteger(r.slot)&&r.slot>=0&&r.slot<9?'Frame '+(r.slot+1):''),
     col('attachment','Attachment',170,attachment.value)]
   return table(columns,['kind','skill','issuer','attachment'],rows=>[
     ['Entries',rows.length],['Skills',unique(rows,r=>text(r.skill))],['Certificates',rows.filter(r=>r.kind==='certificate').length]
   ])
 }
 case 'career':
   return table([title('Milestone'),company,status('stage'),numeric('year','Year'),region,col('role','My role',150),step,review,recorded,notes],
     ['company','stage','location',reviews,attachment],rows=>[
       ['Milestones',rows.length],['In progress',count(rows,'stage','In progress')],['Achieved',count(rows,'stage','Achieved')]
     ])
 case 'brand':
   return table([title('Headline'),{...status(),value:brandStage},col('channel','Channel',140),date('review','Review draft'),col('audience','Audience',190),recorded,{...notes,label:'Draft'}],
     ['status','channel',reviews,attachment],rows=>[
       ['Ideas & drafts',rows.filter(r=>['Idea','Draft'].includes(brandStage(r))).length],['Ready',count(rows,'status','Ready')],['Published',count(rows,'status','Published')]
     ])
 case 'work':
   return table([title('Entry'),company,col('kind','Type',145),status(),col('owner','Owner',155),review,region,step,col('role','My role',154),numeric('year','Year'),recorded,notes],
     ['company','kind','status','location','owner',reviews,attachment],rows=>[
       ['Companies',unique(rows,field('company'))],['Locations',unique(rows,field('location'))],['Owners',unique(rows,field('owner'))]
     ])
 case 'finance':
   return table([title('Entry'),col('kind','Type',132,r=>r.fields?.kind||'Goal'),money('amount','Amount'),col('account','Account or category',182),money('target','Target'),
     col('progress','Progress',116,row=>{
       const percent=fundedPercent(row)
       return percent===null?'':percent+'%'
     },'number',row=>progress(row)??''),remaining,review,col('currency','Currency',125),recorded,notes],
     ['kind','currency','account',filter('funding','Progress',funding),reviews],rows=>[
       ['Entries',rows.length],['In progress',rows.filter(r=>funding(r)==='In progress').length],['Reached',rows.filter(r=>funding(r)==='Reached').length]
     ])
 case 'lifestyle':
   return table([title('Experience'),col('activity','Collection',165),status('trip'),date('planned','Planned for'),col('place','Place or route',180),
     col('with','With',150),col('favourite','Favourite detail',245),recorded,notes],['activity','trip',attachment],rows=>[
       ['Wishlist',count(rows,'trip','Wishlist')],['Planned',count(rows,'trip','Planned')],['Enjoyed',count(rows,'trip','Enjoyed')]
     ])
 case 'legacy':
   return table([title('Memory'),col('kind','Collection',165),col('to','For',158),date('revisit','Read again'),revisited,recorded,{...notes,label:'Story'}],
     ['kind','to',filter('due','Read again',due('revisit')),attachment],rows=>[
       ['Memories',rows.length],['Collections',unique(rows,field('kind'))],['Revisited',rows.filter(r=>validDay(r.fields?.lastRead)).length]
     ])
 default: throw Error('Unknown room')
 }
}
