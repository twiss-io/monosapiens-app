import {validDay,nextBirthday,timedBlock} from './roomUtilities.js'
import {fundedPercent,healthDays,niceHours} from './roomColumns.js'

const fmt=(opts)=>new Intl.DateTimeFormat('en-GB',{...opts,timeZone:'UTC'})
const short=fmt({day:'numeric',month:'short'})
const month=fmt({month:'long',year:'numeric'})
const dateName=d=>validDay(d)?short.format(Date.parse(d)):''
const dayAfter=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10)
const money=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2})
const title=r=>r.title||dateName(r.date)||'Untitled'
const chronology=(a,b)=>String(a||'9999-99-99').localeCompare(b||'9999-99-99')
const byDate=(a,b)=>chronology(b.date,a.date)
const earliest=(a,b)=>chronology(a.date,b.date)
const names={
 faith:'Reflection calendar',identity:'Principles in practice',health:'Daily trends',time:'Day plan',
 people:'Keep in touch',learning:'On your shelf',career:'Career path',brand:'Publishing queue',
 work:'Decisions to review',finance:'Goal progress',lifestyle:'Places & plans',legacy:'Family letters & stories'
}
const iconPaths={
 sunrise:'M4 17h24M7 21h18M10 25h12M9 17a7 7 0 1 1 14 0M16 3v3m-9 0 2 2m16-2-2 2M3 12l2 1m24-1-2 1',
 book:'M16 9Q11 5 3 7v18q8-2 13 2 5-4 13-2V7q-8-2-13 2v18',
 certificate:'M20 24H4V5h24v12M9 11h14M9 16h7m3 6a4 4 0 1 0 8 0 4 4 0 1 0-8 0m2 4v4l2-2 2 2v-4',
 course:'M2 12l14-7 14 7-14 7zM8 16v7q8 6 16 0v-7m5-3v9',
 practice:'M5 25l2-7L22 3l6 6-15 15zM19 6l6 6M6 29h20',
 letter:'M3 7h26v19H3zM4 8l12 10L28 8M4 25l9-9m6 0 9 9',
 Cycling:'M1 21a6 6 0 1 0 12 0 6 6 0 1 0-12 0M19 21a6 6 0 1 0 12 0 6 6 0 1 0-12 0M7 21l5-11 5 11H7m10 0 5-11H12m13 11L21 6h-3M9 7h5',
 'Food & dining':'M6 4v7q0 7 8 0V4M10 4v24M24 4q-6 3-6 14h6m0-14v24',
 'Movie nights':'M4 13h24v14H4zM4 13 3 8l24-4 1 5zM8 12l4-5m5 4 4-5m-8 11 7 3-7 4z',
 Travel:'M16 29S6 19 6 12A10 10 0 0 1 26 12Q26 19 16 29ZM12 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0',
 'Other hobbies':'M16 2l4 10 10 4-10 4-4 10-4-10-10-4 10-4z'
}
function icon(parent,key){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 32 32')
 svg.setAttribute('aria-hidden','true')
 const path=document.createElementNS(svg.namespaceURI,'path')
 path.setAttribute('d',Object.hasOwn(iconPaths,key)?iconPaths[key]:iconPaths.book)
 svg.append(path);parent.append(svg)
}

// Never infer a zero on a day without a reading. A second check-in on the
// same date replaces that day's reading, but training minutes accumulate.
export function dailySeries(rows,field,today){
 const values=healthDays(rows,field,today)
 const last=[...values.keys()].sort().at(-1)
 if(!last)return []
 return Array.from({length:7},(_,i)=>{const date=dayAfter(last,i-6);return {date,...values.get(date)}})
}
export function funding(row){
 const percent=fundedPercent(row)
 if(percent===null)return
 const f=row.fields,a=Number(f.amount),t=Number(f.target)
 return {amount:a,target:t,left:Math.max(0,Math.round((t-a)*100)/100),percent,currency:String(f.currency||'').trim()}
}
export function nextPeople(rows,day){
 const out=[]
 for(const row of rows){
   const f=row.fields||{}
   if(validDay(f.next))out.push({row,date:f.next,label:'Reach out',description:f.promise||f.group})
   const date=nextBirthday(String(f.birthday||''),day)
   if(date&&date<=dayAfter(day,29))out.push({row,date,label:'Birthday',description:f.favourite||f.promise})
 }
 return out.sort((a,b)=>earliest(a,b)||a.label.localeCompare(b.label))
}
export function pillarBrief({key,day,parent,pick,el,btn}){
 const root=el('section',parent,null,'wsBrief')
 root.setAttribute('aria-label',names[key])
 root.dataset.view=key
 const top=el('div',root,null,'pbTop')
 const body=el('div',root,null,'pbBody')
 const narrow=matchMedia('(max-width:740px)')
 const records=new Map()
 let rows=[],orderedCards=[],selected,page=0,metric='hours',currentDate='',cursor=0
 function reset(){orderedCards=[];page=0;currentDate='';cursor=0}
 function select(id){
   selected=id
   if(key==='faith'&&records.get(body.querySelector('.pbQuote'))?.id!==id){
     const target=rows.find(r=>r.id===id)
     if(validDay(target?.date)){currentDate=target.date.slice(0,7);paint();return}
   }
   if(key==='finance'||key==='identity'){
     const card=body.querySelector('.pbMoney,.pbPrinciple')
     if(card&&records.get(card)?.id!==id){
       const position=orderedCards.findIndex(r=>r.id===id)
       if(position!==-1&&position!==cursor){cursor=position;paint();return}
     }
   }
   for(const [control,row] of records)control.setAttribute('aria-pressed',String(row.id===id))
 }
 const line=(parent,text,cls='pbLabel')=>el('span',parent,text,cls)
 const bold=(parent,text)=>line(parent,text,'pbBold')
 function record(parent,row,cls,description){
   const button=btn(parent,'',()=>pick(row),cls)
   const label=description||title(row)
   button.dataset.recordId=row.id
   button.setAttribute('aria-label',label);button.title=label
   records.set(button,row)
   return button
 }
 function arrows(at,total,move,caption){
   const nav=el('div',top,null,'pbSteps')
   if(caption)line(nav,caption)
   if(total<2)return
   for(const dir of [-1,1]){
     const b=btn(nav,dir<0?'‹':'›',()=>{
       move(at+dir)
       paint()
       const buttons=top.querySelectorAll('.pbSteps button')
       const next=buttons[dir<0?0:1]
       ;(next?.disabled?buttons[dir<0?1:0]:next)?.focus({preventScroll:true})
     })
     b.setAttribute('aria-label',(dir<0?'Previous ':'Next ')+names[key].toLowerCase())
     b.disabled=at+dir<0||at+dir>=total
   }
 }
 function portion(all,n){
   const size=narrow.matches?Math.min(2,n):n
   const pages=Math.ceil(all.length/size)
   page=Math.max(0,Math.min(page,pages-1))
   arrows(page,pages,p=>page=p,pages>1?(page+1)+' / '+pages:'')
   return all.slice(page*size,(page+1)*size)
 }
 function dates(all,prefer,monthView=false){
   const list=[...new Set(all)].sort()
   if(!list.includes(currentDate))currentDate=list.includes(prefer)?prefer:list.find(d=>d>prefer)||list.at(-1)
   const index=list.indexOf(currentDate)
   arrows(index,list.length,p=>currentDate=list[p],monthView?month.format(Date.parse(currentDate+'-01')):currentDate===day?'Today':dateName(currentDate)+' '+currentDate.slice(0,4))
   return currentDate
 }
 const when=d=>d===day?'Today':d===dayAfter(day,1)?'Tomorrow':dateName(d)
 function faith(){
   const dated=rows.filter(r=>validDay(r.date))
   if(!dated.length)return
   const period=dates(dated.map(r=>r.date.slice(0,7)),day.slice(0,7),true)
   const entries=dated.filter(r=>r.date.startsWith(period)).sort(byDate)
   const last=entries.find(r=>r.id===selected)||entries[0],first=new Date(period+'-01')
   const calendar=el('div',body,null,'pbCalendar')
   const start=(first.getUTCDay()+6)%7
   const count=new Date(Date.UTC(first.getUTCFullYear(),first.getUTCMonth()+1,0)).getUTCDate()
   for(let i=0;i<count;i++){
     const d=dayAfter(period+'-01',i),row=entries.find(r=>r.date===d)
     const dot=row?record(calendar,row,'pbDay',dateName(d)+' · Read reflection'):el('span',calendar)
     dot.textContent=String(i+1)
     if(!i)dot.style.gridColumnStart=start+1
   }
   const quote=record(body,last,'pbQuote')
   line(quote,(last===entries[0]?'Latest · ':'Reflection · ')+dateName(last.date))
   const text=last.text||last.excerpt
   const shortened=text&&!last.text&&text.length>=78&&!/[.!?…]$/.test(text)
   bold(quote,shortened?text.slice(0,75).trimEnd()+'…':text||'Read this reflection')
 }
 function identity(){
   const order=[...rows].sort((a,b)=>chronology(a.fields.review,b.fields.review)||byDate(a,b))
   orderedCards=order
   cursor=Math.min(cursor,order.length-1)
   const row=order[cursor],f=row.fields
   arrows(cursor,order.length,p=>cursor=p,(cursor+1)+' / '+rows.length)
   const q=record(body,row,'pbPrinciple')
   line(q,[f.chapter,validDay(f.review)?'Reflect '+when(f.review):''].filter(Boolean).join(' · ')||'Personal principle')
   bold(q,title(row))
   line(q,f.example?'Next time · '+f.example:row.text,'pbText')
 }
 function health(){
   const views=[['hours','Sleep',' h'],['energy','Energy',' / 10'],['duration','Training',' min']]
     .map(([id,label,unit])=>({id,label,unit,series:dailySeries(rows,id,day)})).filter(v=>v.series.length)
   if(!views.length)return
   const data=views.find(v=>v.id===metric)||views[0]
   const choices=el('div',top,null,'pbSegments')
   for(const v of views){
     const b=btn(choices,v.label,()=>{metric=v.id;paint();top.querySelector('[aria-pressed=true]')?.focus({preventScroll:true})})
     b.setAttribute('aria-pressed',String(v===data))
   }
   const points=data.series,last=points.at(-1)
   const lead=el('div',body,null,'pbReadout')
   line(lead,dateName(last.date)+' · '+data.label)
   const measurement=(n,compact=false)=>data.id==='hours'?niceHours(n,compact):n+(compact?'':data.unit)
   bold(lead,measurement(last.value))
   const graph=el('div',body,null,'pbTrend')
   const peak=Math.max(data.id==='energy'?10:0,...points.map(p=>p.value||0))
   for(const p of points){
     const label=p.row?dateName(p.date)+' · '+measurement(p.value):''
     const bar=p.row?record(graph,p.row,'pbMeasure',label):el('div',graph,null,'pbMeasure missing')
     line(bar,p.row?measurement(p.value,true):'—')
     const track=el('div',bar,null,'pbTrack')
     if(p.row)line(track,'').style.height=(peak?p.value/peak*100:0)+'%'
     line(bar,p.date.slice(-2),'pbTick')
   }
   // Keep the newest observation visible on very narrow screens.
   requestAnimationFrame(()=>{if(graph.isConnected)graph.scrollLeft=graph.scrollWidth})
 }
 function time(){
   const timed=rows.filter(r=>validDay(r.date)&&timedBlock(r.fields))
   if(!timed.length)return
   const d=dates(timed.map(r=>r.date),day)
   const list=timed.filter(r=>r.date===d).sort((a,b)=>a.fields.start.localeCompare(b.fields.start))
   const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3))
   const start=Math.min(360,...list.map(r=>minutes(r.fields.start))),end=Math.max(1320,...list.map(r=>minutes(r.fields.start)+Number(r.fields.minutes)))
   const agenda=el('div',body,null,'pbAgenda')
   for(const r of list){
     const f=r.fields,b=record(agenda,r,'pbBlock',f.start+' · '+f.minutes+' min · '+title(r))
     line(b,f.start);bold(b,title(r))
     const lane=el('div',b,null,'pbLane'),block=line(lane,'',f.status==='Done'?'pbComplete':'pbPlanned')
     block.style.left=((minutes(f.start)-start)/(end-start)*100)+'%'
     block.style.width=(Number(f.minutes)/(end-start)*100)+'%'
     line(b,f.minutes+' min')
   }
 }
 function people(){
   const events=nextPeople(rows,day)
   const agenda=events.length?events:rows.map(row=>({row,label:row.fields.group||'Contact',description:row.fields.promise,date:''}))
   const wrap=el('div',body,null,'pbContacts')
   for(const {row,date,label,description} of portion(agenda,3)){
     const b=record(wrap,row,'pbContact',title(row)+' · '+label+' '+dateName(date))
     b.dataset.initials=title(row).trim().split(/\s+/).slice(0,2).map(w=>Array.from(w)[0]).join('').toUpperCase()
     line(b,[label,date&&when(date)].filter(Boolean).join(' · '))
     bold(b,title(row))
     line(b,description||row.fields.group,'pbText')
   }
 }
 function learning(){
   for(const row of portion([...rows].sort(byDate),4)){
     const cover=record(body,row,'pbBook')
     const spine=el('div',cover,null,'pbSpine')
     icon(spine,row.kind)
     line(spine,String(row.kind||'Learning').toUpperCase())
     bold(cover,title(row));line(cover,row.skill||row.issuer||dateName(row.date))
   }
 }
 function career(){
   const year=row=>String(row.fields.year||row.date?.slice(0,4)||'')
   const ordered=[...rows].sort((a,b)=>year(a).localeCompare(year(b))||chronology(a.date,b.date))
   const windowSize=narrow.matches?2:4
   if(!currentDate){
     const active=ordered.findIndex(r=>r.fields.stage==='In progress')
     page=Math.floor((active<0?ordered.length-1:active)/windowSize);currentDate='path'
   }
   for(const row of portion(ordered,4)){
     const f=row.fields,b=record(body,row,'pbMilestone')
     line(b,[year(row),f.stage].filter(Boolean).join(' · '))
     line(b,'','pbNode').dataset.state=f.stage||''
     bold(b,title(row))
     line(b,[f.company,f.location].filter(Boolean).join(' · '),'pbText')
   }
 }
 function brand(){
   const stages=['Idea','Draft','Ready','Published']
   if(rows.some(r=>!stages.includes(r.fields.status)))stages.push('Other')
   for(const status of stages){
     const items=rows.filter(r=>status==='Other'?!stages.slice(0,4).includes(r.fields.status):r.fields.status===status)
       .sort((a,b)=>chronology(a.fields.review,b.fields.review)||byDate(a,b))
     const first=items[0],tile=first?record(body,first,'pbStage',status+' · '+title(first)):el('div',body,null,'pbStage muted')
     line(tile,status);bold(tile,items.length)
     line(tile,first?title(first):'—','pbText')
   }
 }
 function work(){
   const todo=rows.filter(r=>!['Closed','Decided'].includes(r.fields.status)&&r.fields.kind==='Decision')
   const items=todo.length?todo:rows
   if(!todo.length)top.firstChild.textContent='Work by review date'
   const list=[...items].sort((a,b)=>chronology(a.fields.review,b.fields.review)||byDate(a,b))
   const agenda=el('div',body,null,'pbAgenda')
   for(const row of list){
     const f=row.fields,b=record(agenda,row,'pbDecision')
     line(b,f.review?when(f.review):f.status||'—')
     bold(b,title(row))
     line(b,[f.company,f.location].filter(Boolean).join(' · '),'pbText')
     line(b,f.owner||'Unassigned')
   }
 }
 function finance(){
   const list=rows.filter(r=>funding(r)).sort((a,b)=>chronology(a.fields.review,b.fields.review)||byDate(a,b))
   if(!list.length)return
   orderedCards=list
   cursor=Math.min(list.length-1,cursor)
   const row=list[cursor],v=funding(row)
   arrows(cursor,list.length,p=>cursor=p,(cursor+1)+' / '+list.length)
   const detail=record(body,row,'pbMoney')
   const ring=line(detail,v.percent+'%','pbRing')
   ring.style.setProperty('--fill',v.percent+'%')
   const block=el('div',detail,null,'pbGoal')
   const display=n=>[v.currency,money.format(n)].filter(Boolean).join(' ')
   line(block,title(row))
   bold(block,v.left?display(v.left)+' to go':'Goal reached')
   line(block,display(v.amount)+' of '+display(v.target),'pbText')
   const bars=el('div',body,null,'pbFunding')
   for(const goal of list){
     const info=funding(goal)
     const b=record(bars,goal,'pbFund',title(goal)+' · '+info.percent+'%')
     line(b,title(goal));line(b,info.percent+'%')
     line(line(b,'','pbProgress'),'').style.width=info.percent+'%'
   }
 }
 function lifestyle(){
   const ordered=[...rows].sort((a,b)=>chronology(a.fields.planned,b.fields.planned)||byDate(a,b))
   for(const r of portion(ordered,3)){
     const f=r.fields,b=record(body,r,'pbPlace')
     icon(b,f.activity||'Travel')
     line(b,[f.trip,dateName(f.planned)].filter(Boolean).join(' · ')||f.activity)
     bold(b,title(r));line(b,f.place||f.with,'pbText')
   }
 }
 function legacy(){
   const ordered=[...rows].sort((a,b)=>chronology(a.fields.revisit,b.fields.revisit)||byDate(a,b))
   for(const row of portion(ordered,2)){
     const f=row.fields,b=record(body,row,'pbLetter')
     line(b,[f.to?'For '+f.to:f.kind,dateName(row.date)].filter(Boolean).join(' · '))
     bold(b,title(row))
     line(b,row.text||f.kind||'Read story','pbText')
   }
 }
 const views={faith,identity,health,time,people,learning,career,brand,work,finance,lifestyle,legacy}
 function paint(){
   const scrollTop=body.querySelector('.pbFunding')?.scrollTop
   records.clear();top.replaceChildren();body.replaceChildren()
   el('h3',top,names[key])
   if(rows.length)views[key]()
   root.hidden=!records.size
   if(scrollTop&&body.querySelector('.pbFunding'))body.querySelector('.pbFunding').scrollTop=scrollTop
   for(const [control,row] of records)control.setAttribute('aria-pressed',String(row.id===selected))
 }
 function draw(items,id){rows=items;selected=id;paint()}
 const resize=()=>{reset();paint()}
 narrow.addEventListener('change',resize)
 return {draw,select,reset,dispose:()=>narrow.removeEventListener('change',resize)}
}
