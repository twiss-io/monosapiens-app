import {weekChart,weekSeries} from './weekBrief.js'
import {names} from './roomData.js'
import {listenOnly} from './roomContext.js'
import {validDay} from './roomUtilities.js'

const pillars=names.map(name=>name.toLowerCase())
const title=key=>names[pillars.indexOf(key)]
const clean=v=>String(v||'').trim().replace(/\s+/g,' ').slice(0,190)
const datePlus=(date,n)=>new Date(Date.parse(date)+86400000*n).toISOString().slice(0,10)
const question={
 faith:'What from this reflection would you like to carry into tomorrow?',
 identity:'Which decision this week would put that principle to the test?',
 health:'How did your energy change after a night like this?',
 time:'What could you move to protect this time?',
 people:'Is there a promise you want to follow through on?',
 learning:'Where will you try this, and how will you know it helped?',
 career:'What would tell you this milestone is working in practice?',
 brand:'What would you like your audience to do differently?',
 work:'What evidence would change your decision?',
 finance:'When would you like to review this goal?',
 lifestyle:'What part of this experience would you repeat?',
 legacy:'Who would you like to share this memory with?'
}
const join=(...parts)=>parts.map(clean).filter(Boolean).join(' · ').slice(0,280)
function outline(key,r){
 const f=r.fields||{}
 if(key==='finance')return {key,id:r.id,title:'Private goal',date:'',summary:'Open Finance to view this entry.',review:'',status:''}
 const label=clean(r.title)||title(key)+' · '+r.date
 const summary={
  learning:join(r.skill,r.apply||r.learnt,r.changed),
  time:join(f.start,f.minutes&&f.minutes+' min',f.status,r.text),
  work:join(f.company,f.owner,f.step||r.text),
  career:join(f.company,f.stage,f.step||r.text),
  people:join(f.group,f.promise,f.next),
  identity:join(f.chapter,f.example,r.text),
  brand:join(f.status,f.channel,f.review),
  lifestyle:join(f.activity,f.place,f.trip,f.planned),
  legacy:join(f.kind,f.to,f.revisit),
  health:join(f.hours&&f.hours+' h sleep',f.energy&&f.energy+'/10 energy',f.training,f.milestone)
 }[key]
 // Journal text and financial details stay behind the source room's controls.
 return {key,id:r.id,title:label,date:r.date,kind:r.kind,apply:clean(r.apply),summary:summary||'',review:f.review||f.next||f.revisit||f.planned||'',status:f.status||f.stage||''}
}
const tokens=s=>new Set(s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu)?.filter(w=>!['with','from','that','this','next','your','their','them','what','when','into','about','time','review','will','have','week','take','would','could','should','make'].includes(w))||[])

// A board is a set of references, not a new collection of notes. Rank by
// words in the actual records. Never represent similarity as a verified link.
export function reviewItems(groups,key,source,day,search='',weekly=false){
 const first=groups[key]||[],seen=new Set(),items=[]
 if(!first.length&&weekly)return []
 const add=r=>{if(r&&!seen.has(r.key+'|'+r.id)){items.push(r);seen.add(r.key+'|'+r.id)}}
 function score(r,terms){
   const f=tokens(r.title+' '+r.summary)
   let affinity=0
   for(const t of terms)if(f.has(t))affinity+=1
   const due=validDay(r.review)&&r.review<=datePlus(day,6)&&!['Closed','Decided','Done','Published','Achieved'].includes(r.status)
   const recent=r.date>=datePlus(day,-6)&&r.date<=day
   const ahead=r.key==='time'&&r.date>=day&&r.date<=datePlus(day,6)
   return 5*affinity+(weekly&&due?4:0)+(ahead?2:0)+(recent?1:0)
 }
 const best=(list,terms)=>list.map(r=>[r,score(r,terms)]).sort((a,b)=>b[1]-a[1]||String(b[0].date||'').localeCompare(a[0].date||''))[0]?.[0]
 const start=first.find(r=>r.id===source?.id)||best(first,tokens(search))
 add(start)
 const terms=tokens(join(search,start?.title,start?.summary))
 for(const [k,rows] of Object.entries(groups)){
   if(k===key)continue
   const row=best(rows,terms)
   if(!weekly||row&&score(row,terms)>0)add(row)
 }
 if(!weekly)for(const row of first)if(items.length<4)add(row)
 return items.slice(0,6)
}
const routes={
 faith:['identity'],identity:['career','work'],health:['time','lifestyle'],
 time:['work','people'],people:['time','lifestyle'],learning:['career','work','identity'],
 career:['work','learning','time'],brand:['work','time'],work:['career','time','learning'],
 lifestyle:['people','time'],legacy:['people','identity'],finance:[]
}
let ui,panel,plan,epoch=0
const saved=new Map()
export function rememberSave(key,row){
 saved.set(key,row.id)
 return ()=>{if(saved.get(key)===row.id)saved.delete(key)}
}
function hide(){
 panel?.remove();document.getElementById('reviewShade')?.remove();panel=null;plan=null;epoch++
}
export function installReview(api){
 ui=api
 window.addEventListener('keydown',e=>{
   if(panel&&e.key==='Escape'){e.stopImmediatePropagation();e.preventDefault();hide()}
 },true)
 window.addEventListener('pagehide',hide)
 const observer=new MutationObserver(()=>{
   if(panel&&(ui.open()!==plan.key||document.querySelector('dialog[open]')||document.body.matches('.talking,.touring,.looking,.resting,.meditating')))hide()
 })
 observer.observe(document.body,{attributes:true,attributeFilter:['class']})
 for(const d of document.querySelectorAll('dialog'))observer.observe(d,{attributes:true,attributeFilter:['open']})
}
async function snapshot(key,mode,text,selected){
 const specified=pillars.filter(k=>k!==key&&new RegExp('\\b'+k+'\\b').test(text))
 const others=specified.length?specified:routes[key]||[]
 const keys=[key,...(key==='finance'?[]:others.filter(k=>!['finance','faith'].includes(k)))]
 const groups={}
 let localRows=[]
 for(const k of keys){
   if(ui.open()!==key)return []
   const rows=k==='learning'?ui.entries():k==='faith'?ui.days():await ui.rooms.dashboardRows(k)
   if(k===key)localRows=rows.filter(r=>r.fields?.filedAway!=='yes')
   groups[k]=rows.filter(r=>r.fields?.filedAway!=='yes').map(r=>outline(k,r))
   if(k==='learning'&&rows.length){
     // The archive index omits the application and reflection. Read only
     // the chosen entry and never request the image for a comparison.
     const selectedRow=rows.find(r=>r.id===selected?.id)||rows[0]
     const lesson=await ui.read(selectedRow)
     const i=groups[k].findIndex(r=>r.id===selectedRow.id)
     if(i>=0)groups[k][i]=outline(k,lesson)
   }
 }
 const day=ui.today()
 return {refs:reviewItems(groups,key,selected,day,text,mode==='week'),
    bins:key==='finance'?[]:weekSeries(day,localRows,key==='health'?'energy':null)}
}
function schedule(key,ref){
 const day=datePlus(ui.today(),7)
 hide()
 if(ui.workspace.open)ui.workspace.close()
 const show=()=>{
   if(ui.open()!=='time'||document.querySelector('dialog[open]'))return
   ui.rooms.edit('time','',null,{pillar:'Time',date:day,title:'Review · '+ref.title.slice(0,130),
     text:join(title(key),ref.date,ref.apply||question[key],ref.apply?'What changed when you tried this?':''),fields:{status:'Planned',checkIn:day}})
 }
 if(key==='time')show()
 else ui.nav.jump('time',show)
}
// Only include the same visible records that the contextual assistant can
// discuss. Sensitive journal and finance records stay behind their own views.
export function reviewContext(key,close=false){
 if(!panel||plan?.key!==key||['finance','faith'].includes(key))return
 const data=plan.refs.map(r=>({id:r.id,pillar:title(r.key),title:r.title,date:r.date,text:r.summary}))
 if(close)hide()
 return {selected:data[0],rows:data.slice(1)}
}
function present(key,refs,bins){
 hide()
 plan={key,refs}
 const root=panel=document.createElement('section')
 root.id='rvReview';root.setAttribute('aria-label','Weekly review')
 const shade=document.createElement('div')
 shade.id='reviewShade';shade.onclick=hide
 document.body.append(shade,root)
 const add=(parent,tag,text)=>{const el=document.createElement(tag);el.textContent=text;parent.append(el);return el}
 const action=(parent,text,fn)=>{const button=add(parent,'button',text);button.type='button';button.onclick=fn;return button}
 const head=add(root,'header','')
 add(head,'small','WEEKLY REVIEW')
 action(head,'×',hide).setAttribute('aria-label','Close weekly review')
 const content=add(root,'section','');content.className='reviewBody'
 const lead=add(content,'section','')
 add(lead,'h2',title(key)+' this week')
 weekChart(lead,bins,'Room entries')
 const primary=refs[0]
 const followup=key==='health'&&bins[0]?.average?'Your average energy was '+bins[0].average+' out of 10. What helped on your best day, and could you repeat it next week?':primary?.apply?'You wrote “'+primary.apply+'” Have you tried it yet? What changed?':question[key]
 add(lead,'small','FOR DISCUSSION')
 const intro=add(lead,'p',followup)
 intro.setAttribute('role','status')
 const list=add(content,'div','')
 add(list,'small','RECORDS TO REVIEW  ·  '+refs.length)
 for(const r of refs){
   const row=action(list,'',()=>{hide();ui.visit(r.key,r.id)})
   const date=r.review||r.date
   const stamp=validDay(date)?new Date(date+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):date
   add(row,'small',join(title(r.key),r.review?'Review '+stamp:stamp))
   add(row,'strong',r.title)
   if(r.summary)add(row,'span',r.summary)
 }
 const foot=add(root,'footer','')
 if(refs.length>1)action(foot,'Compare on board',()=>{hide();ui.openBoard('',null,false,refs)})
 action(foot,'Plan a check-in',()=>schedule(key,refs[0]))
 return followup
}
export async function reviewCommand({text,key,current,form}){
 if(!ui||form||ui.open()!==key||listenOnly(text))return
 const line=text.toLowerCase().replace(/^(?:can you |please |could you )+/,'').replace(/[.!?]+$/,'').trim()
 if(panel){
   const {refs}=plan
   if(/^(?:close|dismiss|not now|back|later)$/.test(line)){hide();return ''}
   if(/^(?:compare(?: on (?:a |the )?board)?|(?:yes,? )?show me|open (?:the )?board)$/.test(line)){
     hide();ui.openBoard('',null,false,refs);return ''
   }
   if(/^(?:plan (?:a |the )?check.in|(?:follow up|check in|remind me) (?:on this )?next week)$/.test(line)){
     schedule(key,refs[0]);return ''
   }
 }
 const simple=/^(?:(?:open|show|start)(?: me)? (?:my |a |the )?(?:miro ?|conversation |visual )?board|take (?:some )?notes|jot this down)$/.test(line)
 const connect=/^(?:help me )?(?:(?:connect|link|map) (?:this |my |the |.+ (?:to|with) )|(?:compare|put|show|see|open) .+(?:board|mind ?map)$)/.test(line)
 const week=/^(?:(?:start|open|show|do|give)(?: me)? (?:a |the |my )?)?(?:weekly review|review (?:my |the |this )?week|week in review)$/.test(line)
 const period=/^(?:show|open|find|view|see|pull up)(?: me)? (?:everything|all|records|my records|my entries|history|all records)?\s*(?:from |in |for )?(?:(q[1-4]) )?((?:19|20)\d\d|this year|last year)(?: (q[1-4]))?$/.exec(line)
 const analysis=/^(?:analyse|analyze|review) (?:this|my |the )/.test(line)&&!week&&/ (?:progress|growth|learning|records|history|numbers|training|sleep|energy|activity|dashboard|results|trends|pillar|room)$/.test(line)
 const follow=/^(?:follow up|check in|remind me) (?:on (?:this|that|it) )?next week$/.test(line)
 if(!(simple||connect||week||period||analysis||follow))return
 if(document.querySelector('#page[open] form.stack'))return
 if((week||period||analysis||follow)&&document.querySelector('#page[open]')){
   ui.dismiss()
   if(document.querySelector('#page[open]'))return 'Finish the open entry first so your changes are safe.'
 }
 if(analysis||period){
   if(ui.workspace.open)ui.workspace.close()
   const filter={}
   if(period){
     filter.periodYear=period[2].endsWith('year')?String(+ui.today().slice(0,4)-(period[2]==='last year'?1:0)):period[2]
     filter.quarter=(period[1]||period[3]||'').toUpperCase()
   }
   hide();ui.expand({room:key,inRoom:true,filter});return ''
 }
 if(simple&&!current&&!document.querySelector('#page[open]')){hide();ui.openBoard();return ''}

 const turn=++epoch
 const selected=current||{id:saved.get(key)}
 try{
   const result=await snapshot(key,week?'week':'board',line,selected)
   if(turn!==epoch||ui.open()!==key||!result.refs)return ''
   const {refs,bins}=result
   if(!refs.length||follow&&refs[0].id!==selected.id){
     const message='Select or save a '+title(key)+' entry first.'
     ui.notify(message);return message
   }
   if(follow){schedule(key,refs[0]);return ''}
   if(week){
     if(ui.workspace.open)ui.workspace.close()
     const prompt=present(key,refs,bins)
     return document.querySelector('#roomDesk[data-voice="working"],.learningDesk[data-voice="working"]')?prompt:''
   }
   hide();ui.openBoard('',null,false,refs);return ''
 }catch{
   const message='I couldn’t open all the requested records. Please try again.'
   ui.notify(message);return message
 }
}
