import {installInstruments} from './roomInstruments.js'
import {brandStage,niceHours} from './roomColumns.js'
import {fundingRing,energyTrend} from './cardForms.js'
import {svg,path} from './gauge.js'
import {dailySeries,funding,nextPeople} from './pillarBrief.js'
import {validDay,timedBlock} from './roomUtilities.js'
import {openWork} from './roomScopes.js'

const monthDay=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const longDate=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})
const cash=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2})
const fmt=d=>validDay(d)?monthDay.format(Date.parse(d)):''
const join=(...items)=>items.filter(Boolean).join('  ·  ')
const latest=(a,b)=>String(b.date||'').localeCompare(a.date||'')||Number(b.updated||0)-Number(a.updated||0)
const order=field=>(a,b)=>(a.fields[field]||'9999').localeCompare(b.fields[field]||'9999')||latest(a,b)
const count=(rows,field)=>new Set(rows.map(row=>row.fields[field]).filter(Boolean)).size
const art={
 search:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6',grid:'M3 4h18v16H3zM3 9h18M3 14.5h18M10 4v16',
 moon:'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM17 2v6m-3-3h6',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 pulse:'M2 12h5l3-8 4 16 3-8h5',plus:'M12 4v16M4 12h16',expand:'M5 5h14v14M19 5 5 19',
 book:'M12 6Q8 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 certificate:'M16 19H3V4h18v10M7 9h10M7 13h5m2 3a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0m2 3v4l1.5-1.5L19 23v-4',
 course:'M1 9l11-5 11 5-11 5zM5 11v6q7 5 14 0v-6m3-1v8',
 practice:'M4 19l1-5L17 2l5 5-12 12zM14 5l5 5M4 22h16',
 letter:'M2 5h20v14H2zM2 5l10 8L22 5M2 19l7-8m6 0 7 8',
 pin:'M12 22S4 14 4 9a8 8 0 1 1 16 0c0 5-8 13-8 13ZM9 9a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
 target:'M12 3a9 9 0 1 1-9 9M12 7a5 5 0 1 1-5 5m5 0L3 3M6 2v4H2',
 lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
 insights:'M3 20h18M5 16v-4m7 4V4m7 12V8',
 clear:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 people:'M8 3a4 4 0 1 0 0 8 4 4 0 1 0 0-8M1 21v-2q0-5 7-5t7 5v2m0-17a4 4 0 0 1 0 7m2 3q5 1 5 6',
 next:'M9 6l6 6-6 6',clock:'M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0M12 6v6l4 2',
 briefcase:'M2 7h20v13H2zM9 7V4h6v3M2 11q10 6 20 0m-10 2v3',
 pen:'M4 19l2-6 11-11 5 5-11 11-7 1zM14 5l5 5M4 22h16',
 cake:'M3 21h18V11H3zm0-6q3 3 6 0 3 3 6 0 3 3 6 0M8 11V7m4 4V7m4 4V7M12 2l-1 2m5-2-1 2M8 2 7 4',
 'Food & dining':'M3 3v5q0 6 6 0V3M6 3v18M19 3q-6 3-6 11h6m0-11v18',
 'Movie nights':'M2 10h20v11H2zM2 10 1 6l20-4 1 4zM6 9l3-4m4 3 3-5m-6 10 5 3-5 3z',
 Cycling:'M1 16a5 5 0 1 0 10 0 5 5 0 1 0-10 0M14 16a5 5 0 1 0 10 0 5 5 0 1 0-10 0M6 16l4-9 4 9H6m8 0 3-9H9m10 9-3-13h-3M7 5h5'
}
function icon(parent,key){path(svg(parent),Object.hasOwn(art,key)?art[key]:art.pin)}
export function scene({key,container,rows,day,el,btn,open,action,create,tools,privacy,toggle,expand,plan,readLesson}){
 const root=el('div',container,null,'roomScene')
 root.dataset.key=key
 const title=el('div',root,null,'sTitle')
 el('span',title,longDate.format(Date.parse(day)))
 el('div',title,key[0].toUpperCase()+key.slice(1))
 const stack=el('div',root,null,'sStack'),left=el('section',stack,null,'sPanel sLeft')
 const right=el('section',stack,null,'sPanel sRight')
 const label=(parent,text)=>el('div',parent,text,'sLabel')
 const lead=(parent,text)=>el('div',parent,text,'sLead')
 const copy=(parent,text)=>text&&el('p',parent,text,'sCopy')
 const when=d=>d===day?'Today':d&&Date.parse(d)-Date.parse(day)===86400000?'Tomorrow':fmt(d)
 const due=d=>validDay(d)&&d<day?'Overdue · '+fmt(d):when(d)
 const review=d=>validDay(d)?d<day?due(d):'Review '+when(d):''
 const from=row=>()=>open(row)
 const all=[...rows].sort(latest)
 // The lead is a record the user can act on. Keep the supporting lists
 // independent, so pinning the lead never changes a chart or archive sort.
 function step(parent,text,caption='Next'){
   if(!text)return
   const line=el('div',parent,null,'sNext')
   el('span',line,caption)
   el('strong',line,text)
 }
 const hero=(row,kicker,name,sub)=>{
   const b=btn(left,'',from(row),'sHero')
   b.title=name||kicker
   label(b,kicker);lead(b,name);copy(b,sub);icon(b,'expand')
   return b
 }
 function rowLink(parent,r,symbol,name,sub,tail){
   const b=btn(parent,'',from(r),'sLink')
   b.title=join(name,sub,tail)
   if(r.photo&&typeof r.photo==='string'&&r.photo.startsWith('data:image/')){
     const img=el('img',b);img.src=r.photo;img.alt=''
   }else if(symbol){
     const im=el('span',b,null,'sSymbol')
     if(symbol==='initials')im.textContent=name.trim().split(/\s+/).slice(0,2).map(v=>Array.from(v)[0]).join('').toUpperCase()
     else icon(im,symbol)
   }
   const text=el('span',b,null,'sInfo')
   el('strong',text,name||'Untitled')
   if(sub)el('span',text,sub)
   if(tail)el('span',b,tail,'sTail')
   else icon(b,'next')
   return b
 }
 function strip(parent,values){
   const wrap=el('div',parent,null,'sStrip')
   for(const [name,value,symbol,click] of values){
     const card=click?btn(wrap,'',click):el('div',wrap)
     if(symbol)icon(card,symbol)
     el('strong',card,String(value));el('span',card,name)
   }
 }
 function foot(parent,text,fn,symbol){
   const b=btn(parent,'',fn,'sFoot');icon(b,symbol);el('span',b,text)
   return b
 }
 function list(heading,items,details){
   if(!items.length)return
   label(right,heading)
   for(const r of items.slice(0,3))rowLink(right,r,...details(r))
 }
 function health(){
   const sleep=dailySeries(all,'hours',day),energy=dailySeries(all,'energy',day),training=dailySeries(all,'duration',day)
   const last=energy.at(-1),night=sleep.at(-1)
   const total=training.filter(d=>Date.parse(day)-Date.parse(d.date)<604800000).reduce((n,d)=>n+(d.value||0),0)
   if(last){
     const b=btn(left,'',from(last.row),'sDial')
     label(b,'Energy  ·  '+when(last.date))
     energyTrend(b,energy,el)
     b.setAttribute('aria-label','Energy on '+fmt(last.date)+', '+last.value+' out of 10. Open check-in. Seven days, '+energy.map(d=>fmt(d.date)+' '+(d.row?d.value:'no reading')).join(', '))
     const previous=energy.slice(0,-1).filter(p=>p.row)
     if(previous.length){
       const diff=+(last.value-previous.reduce((n,p)=>n+p.value,0)/previous.length).toFixed(1)
       copy(b,diff===0?'Level with your recent average':Math.abs(diff)+(diff>0?' above':' below')+' your recent average')
       b.title='Compared with '+previous.length+' previous '+(previous.length===1?'day':'days')+' with readings in this seven-day period'
     }else copy(b,last.row.title)
   }else if(night)hero(night.row,'Sleep  ·  '+when(night.date),niceHours(night.value),night.row.title)
   else hero(all[0],'Latest check-in',all[0].title,all[0].fields.milestone||all[0].fields.training)
   const points=night?sleep:last?energy:training
   if(points.length){
     const present=points.filter(p=>p.row)
     const mean=present.reduce((n,p)=>n+p.value,0)/present.length
     label(right,(night?'Avg sleep':last?'Avg energy':'Avg training')+'  ·  '+fmt(points[0].date)+' – '+fmt(points.at(-1).date))
     lead(right,night?niceHours(mean):mean.toFixed(1)+(last?' / 10':' min'))
     const graph=el('div',right,null,'sBars')
     const peak=Math.max(!night&&last?10:1,...present.map(p=>p.value))
     for(const item of points){
       const lane=item.row?btn(graph,'',from(item.row)):el('span',graph)
       lane.title=fmt(item.date)+' · '+(item.row?night?niceHours(item.value):item.value+(last?' / 10':' min'):'No reading')
       lane.setAttribute('aria-label',lane.title)
       if(night)el('small',lane,item.row?niceHours(item.value,true):'—','sNightHours')
       const bar=el('i',lane)
       if(item.row)bar.style.setProperty('--level',item.value/peak*100+'%')
       el('small',lane,item.date.slice(-2))
     }
     strip(right,[['Last sleep',night?niceHours(night.value):'—','moon',night&&from(night.row)],['Training · 7d',total?total+'m':'—','pulse',total?expand:null]])
   }else list('Health history',all,r=>['pulse',r.title,fmt(r.date)])
 }
 function finance(){
   if(privacy){
     icon(left,'lock');lead(left,'Private view')
     copy(left,'Your balances and goals stay covered until you reveal them.')
     foot(left,'Reveal figures',toggle,'clear')
     return
   }
   const goals=all.filter(r=>funding(r)).sort(order('review'))
   if(goals.length){
     const r=goals.find(row=>funding(row).left>0)||goals[0],f=funding(r),b=btn(left,'',from(r),'sDial')
     label(b,r.title);fundingRing(b,f.percent,f.left?'funded':'reached',el)
     copy(b,f.currency+' '+cash.format(f.left)+' to go')
     label(right,'Savings goals')
     for(const goal of goals.slice(0,3)){
       const info=funding(goal)
       const item=rowLink(right,goal,null,goal.title,info.currency+' '+cash.format(info.amount)+' / '+cash.format(info.target),info.percent+'%')
       const line=el('i',item,null,'sProgress');line.style.setProperty('--level',info.percent+'%')
     }
   }else hero(all[0],'Goal',all[0].title,'Add a target and amount set aside to see progress.')
   foot(left,'Hide figures',toggle,'lock')
 }
 function people(){
   const events=nextPeople(all,day),birthdays=events.filter(e=>e.label==='Birthday')
   label(left,events.length?'Keep in touch':'Your people')
   if(events.length)for(const e of events.slice(0,3)){
     const item=rowLink(left,e.row,'initials',e.row.title,e.label==='Reach out'&&e.row.fields.promise?e.description:join(e.label,e.description),due(e.date))
     if(e.date<=day)item.classList.add('dueNow')
   }
   else for(const r of all.slice(0,3))rowLink(left,r,'initials',r.title,r.fields.group||r.fields.promise)
   if(birthdays.length){
     const {row,date}=birthdays[0]
     const birthdayText=[row.fields.favourite&&'Loves '+row.fields.favourite,row.fields.group].filter(Boolean).join('  ·  ')
     label(right,'Next birthday')
     const b=btn(right,'',from(row),'sBirthday')
     const d=el('span',b,null,'sDate')
     el('small',d,fmt(date).split(' ')[1]);el('strong',d,String(+date.slice(-2)))
     const block=el('div',b)
     lead(block,row.title);copy(block,birthdayText)
   }else label(right,'Your circles')
   strip(right,[['People',all.length,'people',expand],['Circles',count(all,'group'),'target'],['Birthdays · 30d',birthdays.length,'cake']])
 }
 function time(){
   const todays=all.filter(r=>r.date===day),date=todays.length?day:all.filter(r=>r.date>day).at(-1)?.date||all[0].date
   const agenda=all.filter(r=>r.date===date).sort(order('start'))
   label(left,'Schedule  ·  '+when(date))
   const priority=[...agenda].sort((a,b)=>Number(a.fields.status==='Done')-Number(b.fields.status==='Done'))
   for(const r of priority.slice(0,3)){
     const f=r.fields
     rowLink(left,r,'clock',r.title,join(f.start||'Flexible',f.status),f.minutes?f.minutes+'m':'')
   }
   const blocks=agenda.filter(r=>timedBlock(r.fields))
   const minutes=blocks.reduce((n,r)=>n+Number(r.fields.minutes),0)
   const overview=el('div',right,null,'sTimeOverview')
   const face=svg(overview,'-100 -100 200 200')
   const summary=el('div',overview,null,'sTimeSummary')
   label(summary,'Planned time  ·  '+when(date));lead(summary,niceHours(minutes/60))
   copy(summary,agenda.filter(r=>r.fields.status==='Done').length+' of '+agenda.length+' blocks completed')
   // The same minutes drive the dial and the interactive day line. One SVG
   // path per grade of marks keeps even the quarter-hour ticks lightweight.
   const marks=['','','']
   const coord=(i,r)=>[Math.sin(i*Math.PI/48)*r,-Math.cos(i*Math.PI/48)*r].map(v=>v.toFixed(2))
   for(let i=0;i<96;i++){
     const grade=i%4?0:i%24?1:2
     marks[grade]+='M'+coord(i,97)+'L'+coord(i,[94,90,87][grade])
     if(grade===2){
       const [x,y]=coord(i,57),number=document.createElementNS(face.namespaceURI,'text')
       number.setAttribute('x',x);number.setAttribute('y',y)
       number.textContent=String(i/4).padStart(2,'0')
       face.append(number)
     }
   }
   marks.forEach((d,i)=>path(face,d,{class:'sEtch'+i}))
   const circle='M0 -77a77 77 0 1 1 0 154a77 77 0 1 1 0 -154'
   path(face,circle,{class:'sHoursRail'})
   path(face,'M-3 0h6M0 -3v6',{class:'sEtch1'})
   const axis=el('div',right,null,'sTimeAxis')
   const line=el('div',axis,null,'sDayline')
   for(const r of blocks){
     const [h,m]=r.fields.start.split(':').map(Number)
     const start=60*h+m,duration=Number(r.fields.minutes)
     // One complete dash cycle wraps overnight blocks through midnight.
     path(face,circle,{class:'sHoursBlock',pathLength:1440,'stroke-dasharray':duration+' '+(1440-duration),'stroke-dashoffset':-start})
     const segment=face.lastElementChild
     const b=btn(line,'',from(r))
     b.style.left=start/14.4+'%';b.style.width=duration/14.4+'%'
     b.title=r.fields.start+' · '+r.title;b.setAttribute('aria-label',b.title)
     const highlight=()=>segment.classList.toggle('lit',b.matches(':hover,:focus-visible'))
     for(const event of ['mouseenter','mouseleave','focus','blur'])b.addEventListener(event,highlight)
   }
   const ticks=el('div',axis,null,'sTicks')
   for(const t of ['00','06','12','18','24'])el('span',ticks,t)
 }
 function career(){
   const path=[...all].sort((a,b)=>Number(b.fields.year||b.date.slice(0,4))-Number(a.fields.year||a.date.slice(0,4))||latest(a,b))
   const active=path.filter(r=>r.fields.stage!=='Achieved').sort(order('review'))
   const now=active.find(r=>validDay(r.fields.review)&&r.fields.review<=day)||active.find(r=>r.fields.stage==='In progress')||active[0]||path[0]
   const card=hero(now,join(now.fields.stage||'Latest milestone',active.length&&review(now.fields.review)),now.title,join(now.fields.company,now.fields.location))
   if(active.length)step(card,now.fields.step)
   label(right,'Career path')
   for(const r of path.slice(0,3)){
     const item=rowLink(right,r,null,r.title,join(r.fields.company,r.fields.stage),r.fields.year||r.date.slice(0,4))
     item.classList.add('sStep')
   }
 }
 function work(){
   const pending=all.filter(openWork).sort(order('review'))
   const decisions=pending.filter(r=>r.fields.kind==='Decision')
   const urgent=pending.find(r=>validDay(r.fields.review)&&r.fields.review<=day)
   const next=urgent||decisions[0]||pending[0]||all[0],f=next.fields
   const card=hero(next,join(f.kind||'Latest entry',pending.length?due(f.review):f.status),next.title,join(f.company,f.location))
   if(f.owner)copy(card,'Owner · '+f.owner)
   if(pending.length)step(card,f.step)
   const others=decisions.filter(r=>r!==next)
   const other=others.length?others:all.filter(r=>r!==next)
   if(others.length===1){
     const item=other[0],f=item.fields
     label(right,join('Next review',due(f.review)))
     rowLink(right,item,'briefcase',item.title,join(f.company,f.owner))
     if(item.text)copy(right,item.text)
     if(f.step)copy(right,f.step)
   }else list(others.length?'Also due for review':'Other records',other,r=>['briefcase',r.title,join(r.fields.company,r.fields.owner),openWork(r)?due(r.fields.review):r.fields.status])
 }
 function learning(){
   const r=all[0]
   const cover=hero(r,join(r.kind?r.kind[0].toUpperCase()+r.kind.slice(1):'Latest',fmt(r.date)),r.title,join(r.skill,r.issuer))
   // A vault index only contains headings. Resolve the featured lesson
   // without waiting on the photos, or replacing a card that's in focus.
   if(readLesson)readLesson(r).then(entry=>{
     if(!cover.isConnected||entry.id!==r.id)return
     if(!cover.querySelector('.sCopy'))copy(cover,join(entry.skill,entry.issuer))
     step(cover,entry.apply,'Apply')
   }).catch(()=>{/* Keep the index link usable if the note is offline. */})
   if(r.photo&&r.photo.startsWith('data:image/')){const img=el('img',cover);img.src=r.photo;img.alt='';cover.prepend(img)}
   else{const book=el('span',cover,null,'sCover');icon(book,r.kind||'book');cover.prepend(book)}
   list('In your collection',all.slice(1),r=>[r.kind||'book',r.title,join(r.skill||r.kind,fmt(r.date))])
   foot(right,'What to learn next',plan,'target')
 }
 function brand(){
   const stages=['Idea','Draft','Ready','Published']
   const items=all.filter(r=>brandStage(r)!=='Published').sort(order('review'))
   const r=items[0]||all[0]
   hero(r,join(brandStage(r),r.fields.channel),r.title,join(r.fields.audience,items.length&&review(r.fields.review)))
   label(right,'Publishing queue')
   const grid=el('div',right,null,'sPipeline')
   for(const stage of stages){
     const size=all.filter(r=>brandStage(r)===stage).length
     const b=size?btn(grid,'',()=>expand({room:key,inRoom:true,filter:{status:stage}})):el('div',grid)
     if(size)b.title='Show all in '+stage
     el('strong',b,size);el('span',b,stage)
   }
 }
 function identity(){
   const ordered=[...all].sort(order('review')),r=ordered[0]
   hero(r,r.fields.chapter||'Principle',r.title,r.fields.review&&'Reflect again  ·  '+when(r.fields.review))
   if(r.fields.example||r.text){label(right,'In practice');lead(right,r.fields.example||r.text)}
   if(ordered[1])rowLink(right,ordered[1],'pen',ordered[1].title,ordered[1].fields.chapter)
 }
 function lifestyle(){
   const planned=all.filter(r=>r.fields.trip==='Planned').sort(order('planned'))
   const r=planned.find(entry=>validDay(entry.fields.planned)&&entry.fields.planned>=day)||planned.find(entry=>!validDay(entry.fields.planned))||all[0]
   const b=hero(r,join(r.fields.activity,r.fields.planned?when(r.fields.planned):r.fields.trip),r.title,join(r.fields.place,r.fields.with))
   if(r.photo&&r.photo.startsWith('data:image/')){const img=el('img',b);img.src=r.photo;img.alt='';b.prepend(img)}
   list('Places & experiences',all.filter(i=>i!==r),r=>[r.fields.activity,r.title,join(r.fields.place,r.fields.trip)])
 }
 function faith(){
   const r=all[0],month=r.date.slice(0,7)
   label(left,'Journal  ·  '+new Date(month+'-01').toLocaleString('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}))
   const calendar=el('div',left,null,'sCalendar')
   for(const w of 'MTWTFSS')el('small',calendar,w)
   const first=new Date(month+'-01'),total=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
   const dates=new Map(all.map(r=>[r.date,r]))
   for(let n=1;n<=total;n++){
     const date=month+'-'+String(n).padStart(2,'0'),entry=dates.get(date)
     const d=entry?btn(calendar,n,from(entry)):el('span',calendar,n)
     if(n===1)d.style.gridColumnStart=(first.getUTCDay()+6)%7+1
     if(entry)d.setAttribute('aria-label','Read reflection for '+fmt(date))
   }
   rowLink(left,r,'book','Last reflection',r.excerpt||fmt(r.date))
 }
 function legacy(){
   const r=[...all].sort(order('revisit'))[0],f=r.fields
   const b=hero(r,join(f.kind,f.to&&'For '+f.to,f.revisit&&'Read again '+when(f.revisit))||'Family memory',r.title,r.text||fmt(r.date))
   if(r.photo&&r.photo.startsWith('data:image/')){const img=el('img',b);img.src=r.photo;img.alt='';b.prepend(img)}
   list('Family archive',all.filter(entry=>entry!==r),r=>['letter',r.title,join(r.fields.to,fmt(r.date))])
 }
 const views={health,finance,people,career,work,time,identity,learning,legacy,brand,faith,lifestyle}
 if(all.length)views[key]()
 else{
   label(left,'Start here')
   lead(left,({faith:'What stayed with you today?',identity:'What do you stand for?',health:'How is your energy today?',time:'What deserves your time?',people:'Who do you want to see?',learning:'What did you learn?',career:'Where did you get your start?',brand:'What do you want to say?',work:'What needs a decision?',finance:'What are you saving for?',lifestyle:'What would you love to do?',legacy:'Which story would you keep?'})[key])
 }
 if(key!=='faith')foot(left,action,create,'plus')
 if(tools)foot(right,({health:'Explore trends',people:'Browse circles',time:'View week',finance:'Review goals',identity:'Browse chapters',legacy:'Browse collections',brand:'Browse drafts',lifestyle:'Browse activities'})[key]||'Insights',tools,'insights')
 if(!right.children.length)right.hidden=true
 installInstruments({key,rows:all,day,root,title,stack,left,right,el,btn,icon,open,expand,masked:key==='finance'&&privacy})
 return root
}
