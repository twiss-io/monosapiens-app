// The ledger sits beside a room. Filters here operate on its records and
// on its physical displays without modifying the saved collection.
import {reminders,reached,timedBlock,validDay} from './roomUtilities.js'
import {roomInsights} from './roomInsights.js'
export const activities={cycling:'Cycling',film:'Movie nights',dining:'Food & dining',globe:'Travel',other:'Other hobbies'}
const health={training:'Training',recovery:'Recovery',metrics:'Milestones'}
const group={
 identity:['chapter','Life chapters'],people:['group','Your circles'],career:['stage','Professional timeline'],
 brand:['status','Editorial pipeline'],work:['status','Decision register'],lifestyle:['activity','Your collections'],
 legacy:['kind','Family collections']
}
export const lensLabel=key=>Object.hasOwn(activities,key)?activities[key]:Object.hasOwn(health,key)?health[key]:key
export function relevant(key,r,lens){
 if(!lens)return true
 if(key==='health'){
   if(lens==='training')return !!(r.fields.training||r.fields.duration)
   if(lens==='recovery')return !!(r.fields.energy||r.fields.hours)
   if(lens==='metrics')return !!r.fields.milestone
 }
 if(key==='time')return r.date===lens
 return group[key]&&(r.fields[group[key][0]]||(key==='brand'&&!r.readOnly?'Idea':'Other'))===(key==='lifestyle'?lensLabel(lens):lens)
}
export function prefill(key,lens){
 if(key==='time'&&lens)return {date:lens}
 if(group[key]&&lens&&lens!=='Other')return {fields:{[group[key][0]]:key==='lifestyle'?lensLabel(lens):lens}}
 return {}
}
const count=(rows,key)=>new Set(rows.map(r=>r.fields[key]).filter(Boolean)).size
import {ledger} from './ledger.js'
export function dashboard({key,meta,body,rows,lens,day,el,btn,select,open,add,fmt,summary,privacy,toggle}){
 const all=rows,visible=lens?rows.filter(r=>relevant(key,r,lens)):rows
 const fields=r=>r.fields||{}
 const heading=t=>el('h3',body,t)
 const fine=t=>el('p',body,t,'fine')
 const lead=el('div',body,null,'stats')
 function metric(value,label){
   const tile=el('div',lead)
   el('b',tile,String(value));el('span',tile,label)
 }
 function rec(r,container=body,label='',feat=false){
   const item=btn(container,'',()=>open(r),feat?'featured':'itemRow')
   if(r.photo){const im=el('img',item);im.src=r.photo;im.alt=''}
   const title=el('span',item,null,'cardName')
   el('strong',title,r.title)
   el('span',title,label||[validDay(r.date)&&fmt(r.date),summary(r,fmt)].filter(Boolean).join(' · '),'fine')
   return item
 }
 function byGroup(){
   const [field,title]=group[key]
   const options=meta.fields.find(x=>x[0]===field)?.[2]
   const values=Array.isArray(options)?options:[...new Set(all.map(r=>r.fields[field]).filter(Boolean))]
   const tags=key==='lifestyle'?Object.keys(activities):values
   if(!tags.length)return
   heading(title)
   const filters=el('div',body,null,'chips')
   const chip=(id,title,n)=>{const b=btn(filters,title+'  '+n,()=>select(id));b.setAttribute('aria-pressed',String(lens===id))}
   chip('','All',all.length)
   for(const id of tags.slice(0,8)){
     const n=all.filter(r=>relevant(key,r,id)).length
     chip(id,key==='lifestyle'?lensLabel(id):id,n)
   }
 }
 const desc={
  identity:'Keep a choice that shaped you. Group later entries by chapter to see what changed.',
  people:'Keep birthdays, favourite dishes and promises together. A profile opens from the album or a portrait.',
  lifestyle:'Pick a collection, or choose the bicycle, the movie snacks or the globe in the room.',
  career:'Add the next milestone or something you’ve achieved. Set a review date to bring it back.',
  legacy:'Add a photo, a family recipe, a story or a letter to revisit together.',
  brand:'Keep your first line, who it’s for and where it might go. Move drafts through to publication here.',
  work:'Keep a decision with its owner and review date. Open the folder on the table to follow up.',
  finance:'Track goals, balances and cash flow separately by currency. Figures stay hidden in the room until you reveal them.',
  health:'Start with sleep or energy. Choose the equipment to record training, or the bench for recovery.',
  time:'Plan a block here. You can download it for your calendar when you’re ready.'
 }
 if(document.documentElement.hasAttribute('data-concept'))Object.assign(desc,{
  people:'Select a place card to keep a birthday, a favourite dish or a promise alongside a name.',
  lifestyle:'Choose the bicycle, outdoor screen or fruit bowl to begin a collection.',
  brand:'Select the studio microphone to start a draft. Decide who it’s for and where to publish.',
  identity:'Choose the jacket to keep a principle. Open the mirror to see the choices you’ve made.',
  legacy:'Choose a photograph for a family memory or start a new story at the table.'
 })
 let label='Latest entries'
 const pending=all.filter(r=>!['Closed','Decided'].includes(r.fields.status)&&r.fields.stage!=='Achieved')
 const due=pending.filter(r=>r.fields.review&&r.fields.review<=day)
 if(key==='health'){
   const nights=new Map(),energy=new Map()
   for(const r of all){
     if(r.date>day)continue
     if(r.fields.hours&&+r.fields.hours>=0&&+r.fields.hours<=24&&!nights.has(r.date)&&nights.size<7)nights.set(r.date,r)
     if(+r.fields.energy>=1&&+r.fields.energy<=10&&!energy.has(r.date)&&energy.size<7)energy.set(r.date,r)
   }
   const mean=(map,k)=>map.size?([...map.values()].reduce((a,r)=>a+Number(r.fields[k]),0)/map.size).toFixed(1):'—'
   metric(mean(nights,'hours')+(nights.size?' h':''),'Avg sleep')
   metric(mean(energy,'energy')+(energy.size?'/10':''),'Avg energy')
   const sessions=all.filter(r=>r.date<=day&&Date.parse(day)-Date.parse(r.date)<604800000&&(r.fields.training||r.fields.duration))
   const minutes=sessions.reduce((sum,r)=>sum+(+r.fields.duration>0&&+r.fields.duration<=1440?+r.fields.duration:0),0)
   metric(minutes?minutes+' min':sessions.length,minutes?'Trained · 7 days':'Sessions · 7 days')
   const filters=el('div',body,null,'chips')
   for(const [id,title] of Object.entries({'':'All',...health})){
     const button=btn(filters,title,()=>select(id))
     button.setAttribute('aria-pressed',String(lens===id))
   }
   label=lens?health[lens]:'Health history'
 }else if(key==='time'){
   const date=lens||day
   const list=all.filter(r=>r.date===date).sort((a,b)=>(a.fields.start||'99').localeCompare(b.fields.start||'99'))
   const sum=list.reduce((a,r)=>a+(timedBlock(fields(r))?+fields(r).minutes:0),0)
   metric(list.length,'Blocks');metric(sum+' min','Scheduled')
   metric(list.filter(r=>fields(r).status==='Done').length,'Done')
   const strip=el('div',body,null,'weekdays')
   strip.dataset.graph='time'
   const start=Date.parse(date)-((new Date(date).getUTCDay()+6)%7)*86400000
   const week=Array.from({length:7},(_,i)=>{
     const iso=new Date(start+i*86400000).toISOString().slice(0,10)
     const blocks=all.filter(r=>r.date===iso)
     const timed=blocks.filter(r=>timedBlock(r.fields))
     const minutes=timed.reduce((n,r)=>n+Number(r.fields.minutes),0)
     const done=timed.reduce((n,r)=>n+(r.fields.status==='Done'?Number(r.fields.minutes):0),0)
     return {iso,minutes,done,count:blocks.length}
   })
   const peak=Math.max(1,...week.map(d=>d.minutes))
   week.forEach(({iso,minutes,done,count},i)=>{
     const b=btn(strip,'',()=>select(iso))
     b.title=fmt(iso)+' · '+count+(count===1?' block':' blocks')+' · '+done+' of '+minutes+' min complete'
     b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',String(iso===date))
     el('span',b,'MTWTFSS'[i])
     const track=el('span',b,null,'weekTrack')
     el('span',track,null,'weekPlan').style.height=100*minutes/peak+'%'
     el('span',track,null,'weekDone').style.height=100*done/peak+'%'
     el('strong',b,iso.slice(-2))
     if(count)b.classList.add('planned')
   })
   const total=week.reduce((n,r)=>n+r.minutes,0)
   const done=week.reduce((n,r)=>n+r.done,0)
   if(total){
     const legend=el('div',body,null,'weekLegend fine')
     el('span',legend,total+' min scheduled')
     el('span',legend,done+' min completed')
   }else fine('Select a day to plan a block. Timed blocks appear as bars.')
   const bar=el('div',body,null,'bar')
   btn(bar,'‹',()=>select(new Date(Date.parse(date)-604800000).toISOString().slice(0,10))).setAttribute('aria-label','Previous week')
   btn(bar,date===day?'Today · '+fmt(date):fmt(date)+' · Today',()=>select(day),'dateJump')
   btn(bar,'›',()=>select(new Date(Date.parse(date)+604800000).toISOString().slice(0,10))).setAttribute('aria-label','Next week')
   if(list.length){
     let last=0
     const section=el('div',body,null,'feed')
     for(const r of list){
       const [h,m]=(r.fields.start||'00:00').split(':').map(Number),start=h*60+m
       const clash=r.fields.start&&start<last
       if(r.fields.start)last=Math.max(last,start+(+r.fields.minutes||0))
       rec(r,section,(summary(r,fmt)||'Flexible')+(clash?' · Overlaps another block':''),true)
     }
   }else fine('No blocks planned for this day.')
   fine('These are your local plans. Open a timed block to export it.')
   return
 }else if(key==='finance'){
   metric(all.length,'Entries')
   metric(all.filter(r=>reached(r.fields)).length,'Reached')
   btn(body,privacy?'Reveal figures':'Hide figures',toggle,'privacy')
   if(privacy){fine(desc.finance);return}
   label='Recent entries'
   const fmtMoney=n=>n.toLocaleString('en-GB',{maximumFractionDigits:2})
   for(const g of ledger(visible,day)){
     heading(g.code+' · Recorded figures')
     if(g.balances)fine('Assets '+fmtMoney(g.Asset)+'  −  liabilities '+fmtMoney(g.Liability)+'  =  '+fmtMoney(g.Asset-g.Liability)+' net')
     if(g.flow)fine(day.slice(0,7)+'  ·  In '+fmtMoney(g.Inflow)+'  −  out '+fmtMoney(g.Outflow)+'  =  '+fmtMoney(g.Inflow-g.Outflow)+' net')
   }
 }else if(key==='people'){
   metric(all.length,'Entries');metric(count(all,'group'),'Circles');metric(all.filter(r=>r.fields.birthday).length,'Birthdays')
   label='People & memories'
 }else if(key==='work'){
   metric(pending.length,'Open');metric(due.length,'Due for review');metric(count(all,'company'),'Companies')
   label='Decisions'
 }else if(key==='career'){
   metric(all.filter(r=>r.fields.stage==='Achieved').length,'Achieved');metric(all.filter(r=>r.fields.stage==='In progress').length,'In progress');metric(due.length,'To review')
   label='Milestones'
 }else if(key==='brand'){
   for(const s of ['Idea','Draft','Ready','Published'])metric(all.filter(r=>relevant(key,r,s)).length,s==='Idea'?'Ideas':s==='Draft'?'Drafts':s)
   label='Your work'
 }else if(key==='lifestyle'){
   metric(all.length,'Experiences');metric(all.filter(r=>r.fields.trip==='Wishlist').length,'Wishlist');metric(count(all,'place'),'Places')
   label=lens?lensLabel(lens):'Recent favourites'
 }else if(key==='legacy'){
   metric(all.length,'Keepsakes');metric(all.filter(r=>r.photo).length,'Photos');metric(new Set(all.map(r=>r.date.slice(0,4))).size,'Years')
   label='Family album'
 }else{
   metric(count(all,'chapter'),'Chapters');metric(all.length,'Moments')
   label='Personal history'
 }
 if(visible.length)roomInsights({key,body,rows:visible,day,el,btn,fmt,open})
 const events=reminders(visible,day)
 const next=events.slice(0,2)
 if(next.length){
   heading(next[0].date<day?'To revisit':'Coming up')
   const section=el('div',body,null,'feed')
   for(const {row,date,label} of next){
     rec(row,section,label+' · '+(date===day?'Today':(date<day?'Overdue · ':'')+fmt(date)),true)
   }
 }
 if(group[key])byGroup()
 const recent=visible.filter(r=>!next.some(event=>event.row===r))
 if(!recent.length&&next.length)return
 heading(label)
 if(!visible.length){
   fine(lens?'Nothing here yet. '+(key==='lifestyle'?'Add a favourite to '+label+'.':meta.prompt):desc[key])
   return
 }
 const feed=el('div',body,null,'feed')
 for(const row of recent.slice(0,4)){
   const item=rec(row,feed,'',row===recent[0]&&!next.length)
   const f=row.fields
   if(key==='finance'&&f.amount&&+f.target>0){
     const meter=el('progress',item);meter.max=+f.target;meter.value=+f.amount;meter.setAttribute('aria-label','Set aside towards target')
   }
 }
}
