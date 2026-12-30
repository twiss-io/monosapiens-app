import {validDay,nextBirthday} from './roomUtilities.js'

const short=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'})
const weekDay=new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'})
const plus=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
const labels={time:'Schedule',people:'Follow-ups & birthdays',work:'Work reviews',brand:'Draft reviews',
  career:'Milestone reviews',finance:'Funding reviews',identity:'Reflections due',legacy:'Read again',lifestyle:'Planned experiences'}
const fields={people:'next',legacy:'revisit',lifestyle:'planned'}

// Only show weeks with relevant records. Stored dates are local calendar days.
export function roomDates(key,rows,day){
 const days=new Map()
 function add(row,date,detail){
   if(!validDay(date))return
   if(!days.has(date))days.set(date,[])
   days.get(date).push({row,detail})
 }
 for(const row of rows){
   const f=row.fields||{}
   if(key==='work'&&['Decided','Closed'].includes(f.status)||key==='brand'&&f.status==='Published'||
     key==='career'&&f.stage==='Achieved'||key==='lifestyle'&&f.trip!=='Planned')continue
   if(key==='people')add(row,nextBirthday(String(f.birthday||''),day),'Birthday')
   const date=key==='time'||!labels[key]?row.date:f[fields[key]||'review']
   add(row,date,key==='people'?'Reach out':f.start||f.owner||f.company||f.channel||f.training||row.skill)
 }
 let title=labels[key]||({health:'Check-ins',learning:'Added to gallery'})[key]||'Recorded'
 const planned=!!labels[key]&&days.size>0
 if(!days.size){
   for(const row of rows)add(row,row.date)
   title='Recorded'
 }
 const dates=[...days.keys()].sort()
 const focus=planned?dates.find(d=>d>=day)||dates.at(-1):dates.at(-1)
 if(!focus)return
 const begin=planned&&focus>=day&&focus<plus(day,7)?day:planned?focus:plus(focus,-6)
 const weeks=new Map()
 for(const date of dates){
   const start=plus(begin,7*Math.floor((Date.parse(date)-Date.parse(begin))/604800000))
   if(!weeks.has(start))weeks.set(start,Array.from({length:7},(_,n)=>{
     const date=plus(start,n)
     return {date,items:days.get(date)||[]}
   }))
 }
 return {weeks:[...weeks.values()],index:[...weeks.keys()].indexOf(begin),title}
}

export function dateStrip({dock,key,rows,day,btn,el,icon,pick,onWeek}){
 const range=roomDates(key,rows,day)
 if(!range)return
 let cursor=range.index
 const field=el('div',dock,null,'sDates')
 const head=el('div',field,null,'sMonth')
 const caption=el('strong',head)
 const prev=btn(head,'',()=>{if(cursor>0){cursor--;draw()}},'sOlder')
 const when=el('span',head)
 const next=btn(head,'',()=>{if(cursor<range.weeks.length-1){cursor++;draw()}})
 icon(prev,'next');icon(next,'next')
 prev.setAttribute('aria-label','Previous week with entries')
 next.setAttribute('aria-label','Next week with entries')
 const dates=el('div',field,null,'sWeek')
 function draw(){
   const week=range.weeks[cursor]
   const a=week[0].date,b=week[6].date
   caption.textContent=range.title
   when.textContent=short.format(Date.parse(a))+' – '+short.format(Date.parse(b))+' '+b.slice(0,4)
   prev.disabled=!cursor;next.disabled=cursor===range.weeks.length-1
   prev.hidden=next.hidden=range.weeks.length===1
   dates.replaceChildren()
   for(const {date,items} of week){
     const name=short.format(Date.parse(date))+' '+date.slice(0,4)
     const node=items.length?btn(dates,'',()=>pick(items,name)):el('span',dates)
     if(date===day)node.setAttribute('aria-current','date')
     el('small',node,weekDay.format(Date.parse(date)))
     el('strong',node,Number(date.slice(-2)))
     const dots=el('i',node)
     for(let i=0;i<Math.min(3,items.length);i++)el('b',dots)
     if(items.length){
       node.title=name+' · '+items.length+(items.length===1?' item':' items')
       node.setAttribute('aria-label',node.title)
     }
   }
   onWeek?.(week,when.textContent)
 }
 draw()
}
