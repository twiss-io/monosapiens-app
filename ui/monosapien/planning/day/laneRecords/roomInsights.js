// Read-only views over the records already loaded for a room. Keep references
// to the actual records so even two identically named entries open correctly.
import {entryYear,validDay} from './roomUtilities.js'

const dayMs=86400000
const number=new Intl.NumberFormat('en-GB',{maximumFractionDigits:2})
const monthName=new Intl.DateTimeFormat('en-GB',{month:'short',timeZone:'UTC'})
const countLabel=(count,singular)=>count+' '+singular+(count===1?'':'s')
const learningKinds={book:'Books',certificate:'Certificates',course:'Courses',practice:'Practice'}
const positive=(value,min=0,max=Infinity)=>value!=null&&String(value).trim()!==''&&Number.isFinite(+value)&&+value>=min&&+value<=max

function group(rows,by){
 const map=new Map()
 for(const row of rows){
   const label=String(by(row)||'').trim()
   if(!label)continue
   const id=label.toLowerCase()
   if(!map.has(id))map.set(id,{label,rows:[],value:0})
   const bucket=map.get(id)
   bucket.rows.push(row)
   bucket.value++
 }
 return [...map.values()]
}

const moreRecent=(a,b)=>b.label.localeCompare(a.label)
function months(rows){
 // Do not infer a quarter for a career milestone backdated by year only.
 const dated=rows.filter(r=>validDay(r.date)&&entryYear(r)===r.date.slice(0,4))
 const groups=group(dated,r=>r.date.slice(0,7)).sort(moreRecent)
 if(!groups.length)return
 const byMonth=new Map(groups.map(item=>[item.label,item]))
 const windows=[]
 let cursor=0
 // A six-month window always has a true time axis. Skip entirely empty
 // windows between periods, rather than drawing decades of empty history.
 while(cursor<groups.length){
   const end=groups[cursor].label
   const d=new Date(end+'-01')
   const points=[]
   for(let i=0;i<6;i++){
     const label=d.toISOString().slice(0,7)
     points.unshift({...byMonth.get(label),label:monthName.format(d),date:label})
     d.setUTCMonth(d.getUTCMonth()-1)
   }
   windows.push(points)
   while(cursor<groups.length&&groups[cursor].label>=points[0].date)cursor++
 }
 return {name:'History',type:'columns',windows,note:'Entries by date. Select a month to open its records.'}
}

function wellness(rows,day){
 const views=[]
 for(const [key,name,unit,min,max] of [['hours','Sleep',' h',0,24],['energy','Energy','/10',1,10],['duration','Training',' min',1,1440]]){
   const days=group(rows.filter(r=>r.date<=day&&validDay(r.date)&&positive(r.fields[key],min,max)),r=>r.date).sort(moreRecent)
   if(!days.length)continue
   const windows=[]
   for(let index=0;index<days.length;index+=7){
     windows.push(days.slice(index,index+7).reverse().map(({label,rows})=>{
       const chosen=key==='duration'?rows:rows.slice(0,1)
       const value=chosen.reduce((total,r)=>total+Number(r.fields[key]),0)
       return {date:label,label:label.slice(-2),rows:chosen,value,unit}
     }))
   }
   views.push({name,type:'columns',windows,max:key==='energy'?10:0,note:key==='duration'?'Minutes trained per recorded day.':'Latest '+name.toLowerCase()+' per recorded day'+(key==='energy'?' out of 10.':' in hours.')})
 }
 return views
}

export function insightViews(key,rows,day){
 const views=[]
 function distribution(name,by,order,note='',source=rows){
   const data=group(source,by)
   if(!data.length)return
   if(order)data.sort((a,b)=>order.indexOf(a.label)-order.indexOf(b.label))
   else data.sort((a,b)=>b.value-a.value)
   views.push({name,data,note})
 }
 switch(key){
  case 'faith':{
   const dates=group(rows.filter(r=>validDay(r.date)),r=>r.date.slice(0,7)).sort(moreRecent)
   if(dates.length)views.push({name:'Reflection days',type:'calendar',windows:dates})
   break
  }
  case 'learning':{
   distribution('Collection',r=>learningKinds[r.kind]||'Other')
   if(rows.some(r=>r.skill))distribution('Skills',r=>r.skill||'Unlabelled',null,'Pieces by skill, as you tagged them.')
   break
  }
  case 'identity':
   distribution('Principles',r=>r.fields.lastRead?'Revisited':r.fields.review?'Review planned':'Saved')
   if(rows.some(r=>r.fields.chapter))distribution('Chapters',r=>r.fields.chapter||'No chapter')
   break
  case 'health':views.push(...wellness(rows,day));break
  case 'people':{
   if(rows.some(r=>validDay(r.fields.lastContact))){
     const ranges=['Last 7 days','8–30 days','Over 30 days','No past date']
     distribution('Last in touch',r=>{
       const date=r.fields.lastContact
       const age=(Date.parse(day)-Date.parse(date))/dayMs
       return ranges[!validDay(date)||age<0?3:age<7?0:age<30?1:2]
     },ranges,'Based on the last contact date you saved.')
   }
   distribution('Circles',r=>r.fields.group||'No group')
   break
  }
  case 'career':{
   const data=group(rows,r=>entryYear(r)).sort(moreRecent)
   for(const item of data)item.part=item.rows.filter(r=>r.fields.stage==='Achieved').length
   if(data.length)views.push({name:'Milestones',data,note:'Achieved out of all milestones by year. Undated milestones use the year recorded.'})
   distribution('Stages',r=>r.fields.stage||'Unspecified',['Planned','In progress','Achieved','Unspecified'])
   break
  }
  case 'work':{
   const pending=rows.filter(r=>r.fields.kind!=='Company')
   distribution('Review queue',r=>{
     const f=r.fields
     if(['Decided','Closed'].includes(f.status))return f.status
     if(!validDay(f.review))return 'No review date'
     return f.review<=day?'Due now':'Upcoming'
   },['Due now','Upcoming','No review date','Decided','Closed'],'Excludes company profiles.',pending)
   distribution('Regions',r=>r.fields.location||'No location',null,'Work entries including company profiles.')
   break
  }
  case 'brand':
   distribution('Pipeline',r=>r.fields.status||(r.readOnly?'Unspecified':'Idea'),['Idea','Draft','Ready','Published','Unspecified'])
   if(rows.some(r=>r.fields.channel))distribution('Channels',r=>r.fields.channel||'No channel')
   break
  case 'finance':{
   const data=[]
   for(const row of rows){
     const {target,amount,currency}=row.fields
     if(!positive(target,.01)||!positive(amount))continue
     const value=100*Number(amount)/Number(target)
     if(!Number.isFinite(value))continue
     const ratio=value>0&&value<1?'<1':Math.floor(value)
     data.push({label:row.title,value,rows:[row],measure:ratio+'%',caption:[currency,number.format(amount),'of',number.format(target)].filter(Boolean).join(' ')})
   }
   if(data.length)views.push({name:'Goal progress',data,max:100,note:'Only goals with a target and an amount set aside.'})
   break
  }
  case 'lifestyle':
   distribution('Experiences',r=>r.fields.trip||'Unspecified',['Wishlist','Planned','Enjoyed','Unspecified'])
   distribution('Activities',r=>r.fields.activity||'Other')
   break
  case 'legacy':
   distribution('Keepsakes',r=>r.fields.kind||'Other')
   if(rows.some(r=>r.fields.to))distribution('For whom',r=>r.fields.to||'Family archive')
   break
 }
 const history=months(rows)
 if(history)views.push(history)
 return views
}

const empty={
 faith:'Your first reflection will light up a day here.',
 learning:'Each new book, course, practice or certificate adds to your collection.',
 health:'Log sleep, energy or training to see how your days change.',
 people:'Save a group or last contact date to see your circles.',
 brand:'Follow each idea from draft to publication.',
 career:'Add a milestone with a year to see your progress.',
 work:'Save a decision and a review date to start your queue.',
 finance:'Add a target and an amount to track a goal.',
 identity:'Mark a principle revisited to track what stays with you.',
 lifestyle:'Move favourites from your wishlist to enjoyed.',
 legacy:'Save a letter, recipe or story to grow your collection.'
}

export function roomInsights({key,body,rows,day,el,btn,fmt,open}){
 const views=insightViews(key,rows,day)
 const root=el('section',body,null,'roomGraph')
 root.dataset.graph=key
 root.setAttribute('aria-label','Room insights')
 const head=el('div',root,null,'graphHead')
 if(!views.length){
   el('span',head,'Your history')
   el('div',root,rows.length?'No dated entries to chart yet.':empty[key],'graphNote')
   return
 }
 let index=0,page=0,selection=null,start=0
 const title=el('span',head)
 if(views.length>1){
   const picker=el('select',head)
   picker.setAttribute('aria-label','Chart')
   views.forEach((v,i)=>picker.add(new Option(v.name,String(i))))
   picker.onchange=()=>{index=+picker.value;page=start=0;selection=null;draw()}
 }
 const content=el('div',root,null,'graphContent')
 function drill(point){
   if(point.rows.length===1){open(point.rows[0]);return}
   selection=point;start=0;draw()
   content.querySelector('button')?.focus({preventScroll:true})
 }
 function pager(count,current,change){
   if(count<=1)return
   const line=el('div',content,null,'graphPages')
   const prev=btn(line,'‹',()=>change(current-1))
   prev.disabled=current===0;prev.setAttribute('aria-label','Previous chart page')
   el('span',line,(current+1)+' / '+count)
   const next=btn(line,'›',()=>change(current+1))
   next.disabled=current===count-1;next.setAttribute('aria-label','Next chart page')
 }
 function dateLabel(point){
   if(!point.date)return point.label
   return point.date.length===7?point.label+' '+point.date.slice(0,4):fmt(point.date)
 }
 function bars(view){
   const max=view.max||view.data.reduce((top,p)=>Math.max(top,p.value),1)
   for(const point of view.data.slice(page*4,page*4+4)){
     const b=btn(content,'',()=>drill(point),'graphBand')
     const label=el('span',b,point.label)
     label.title=point.label
     el('b',b,point.measure??(point.part==null?point.value:point.part+' / '+point.value))
     const fill=el('span',el('span',b,null,'graphTrack'),null,'graphValue')
     fill.style.width=Math.min(100,100*(point.part??point.value)/(point.part==null?max:point.value))+'%'
     if(point.caption)el('span',b,point.caption,'graphCaption')
   }
   pager(Math.ceil(view.data.length/4),page,p=>{page=p;draw()})
 }
 function composition(view){
   const total=view.data.reduce((sum,item)=>sum+item.value,0)
   const plot=el('div',content,null,'graphSplit')
   const disc=el('div',plot,null,'graphDisc')
   el('span',disc,total)
   const labels=el('div',plot)
   const tones=['#f4f6f8','#b1c5ce','#839296','#d1c7bb']
   let sum=0
   const stops=view.data.map((point,i)=>{
     const colour=tones[i],start=sum/total
     sum+=point.value
     const b=btn(labels,'',()=>drill(point),'graphKey')
     b.style.setProperty('--swatch',colour)
     el('span',b,point.label).title=point.label
     el('b',b,point.value)
     return colour+' '+start+'turn '+sum/total+'turn'
   })
   disc.style.setProperty('--sectors','conic-gradient('+stops.join(',')+')')
   disc.setAttribute('aria-label',total+' entries')
 }
 function columns(view){
   const points=view.windows[page]
   const max=view.max||Math.max(1,...points.map(p=>p.value||0))
   const plot=el('div',content,null,'graphColumns')
   for(const point of points){
     const b=btn(plot,'',()=>drill(point))
     const value=point.value??0
     b.disabled=!point.rows
     b.title=dateLabel(point)+' · '+number.format(value)+(point.unit||'')
     b.setAttribute('aria-label',b.title)
     el('span',b,number.format(value))
     const track=el('span',b,null,'graphTrack')
     const fill=el('span',track,null,'graphValue')
     fill.style.height=100*value/max+'%'
     el('span',b,point.label)
   }
   const first=points[0],last=points.at(-1)
   title.textContent=dateLabel(first)+(first!==last?' – '+dateLabel(last):'')
 }
 function calendar(view){
   const {label,rows}=view.windows[page]
   const first=new Date(label+'-01')
   title.textContent=monthName.format(first)+' '+label.slice(0,4)
   const grid=el('div',content,null,'graphCalendar')
   const records=new Map(rows.map(row=>[row.date,row]))
   for(const day of 'MTWTFSS')el('span',grid,day)
   for(let i=0;i<(first.getUTCDay()+6)%7;i++)el('span',grid)
   for(let n=1;n<=31;n++){
     const date=label+'-'+String(n).padStart(2,'0')
     if(!validDay(date))break
     const row=records.get(date)
     if(row)btn(grid,n,()=>open(row)).setAttribute('aria-label','Read reflection for '+fmt(date))
     else el('span',grid,n)
   }
   el('div',content,countLabel(records.size,'reflection day')+' · Choose a lit date to read.','graphNote')
 }
 function draw(){
   const v=views[index]
   content.replaceChildren()
   title.textContent=views.length>1?'Breakdown':v.name
   if(selection){
     title.textContent=dateLabel(selection)
     btn(content,'‹ Back to chart',()=>{selection=null;draw()},'graphReturn')
     for(const row of selection.rows.slice(start*4,start*4+4)){
       const b=btn(content,'',()=>open(row),'graphRecord')
       el('span',b,row.kind==='reflection'?fmt(row.date):row.title)
       el('span',b,row.kind==='reflection'?'›':validDay(row.date)?fmt(row.date):'›')
     }
     pager(Math.ceil(selection.rows.length/4),start,n=>{start=n;draw()})
     return
   }
   if(v.type==='columns')columns(v)
   else if(v.type==='calendar')calendar(v)
   else if(['learning','lifestyle','legacy','people'].includes(key)&&v.data.length>1&&v.data.length<=4)composition(v)
   else bars(v)
   if(v.note)el('div',content,v.note,'graphNote')
   if(v.windows)pager(v.windows.length,page,n=>{page=n;draw()})
 }
 draw()
}
