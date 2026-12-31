import {recordCompare} from './recordCompare.js'
import {roomScope,summaryMetrics} from './roomScopes.js'
import {catalog,names} from './roomData.js'
import {symbol,voiceSession,words} from './contentControls.js'
import {dashboardRequest} from './dashboardRequest.js'
import {personPanel,personIndex,personMatches,personQuery,personWhy} from './peopleProfile.js'
import {roomColumns,searchable,recordIndex} from './roomColumns.js'
import {pillarBrief} from './pillarBrief.js'
import {roomBreakdown} from './roomBreakdown.js'
import {entryYear,inPeriod} from './roomUtilities.js'

const size=20
const label={people:'Add person',learning:'Add learning',faith:'Write reflection',health:'Check in',career:'Add milestone',work:'Add entry'}
const compare=new Intl.Collator('en',{sensitivity:'base',numeric:true})
const archived=r=>r.fields?.filedAway==='yes'
const initials=name=>name.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toUpperCase()

// This is another view of the room. Forms, version checks and undo still belong
// to the original record handlers. No second address book or copy of the vault.
export function roomWorkspace({el,btn,nav,today,rooms,page,receipt,chat,detail,add,reflect,list,read,readText,board,navigate,desk,connected}){
 const modal=el('dialog',document.body)
 modal.id='roomWorkspace'
 modal.setAttribute('aria-labelledby','wsTitle')
 const narrow=matchMedia('(max-width: 850px)')
 let key,name,model,rows,items,facets,index,order,selected,query,terms,archive,personal
 let queryBox,filters,grid,meter,body,side,pager,clearBtn,focusId
 let columnTools,prev,next,stops=[],filterToggle,summary=true
 let groupLimit,groupPage=0
 const widthsByRoom=new Map()
 // Never steal text editing, list scrolling or horizontal table gestures.
 modal.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||
     modal.classList.contains('wsDiscuss')||!['/','c'].includes(e.key)||
     e.target.closest('input,textarea,select,[contenteditable]')||!queryBox?.isConnected)return
   if(e.key==='c'){
     const trigger=side?.querySelector('.wsCompare summary')
     if(!trigger||!trigger.offsetWidth||e.repeat)return
     e.preventDefault();trigger.focus();trigger.click();return
   }
   e.preventDefault()
   if(narrow.matches)modal.classList.remove('inspecting')
   queryBox.focus();queryBox.select()
 })
 function addDivider(){
   // Span both rows to resize the breakdown and detail column together.
   const grip=el('div',body,null,'wsDivider')
   grip.tabIndex=0
   grip.setAttribute('role','separator')
   grip.setAttribute('aria-orientation','vertical')
   grip.setAttribute('aria-label','Resize record details')
   grip.setAttribute('aria-valuemin','30')
   grip.setAttribute('aria-valuemax','49')
   function change(percent){
     const value=Math.max(30,Math.min(49,Math.round(percent)))
     body.style.setProperty('--detail-width',value+'%')
     grip.setAttribute('aria-valuenow',String(value))
     widthsByRoom.set(key,value)
   }
   change(widthsByRoom.get(key)??35)
   grip.onpointerdown=e=>{
     if(!e.isPrimary||e.button!==0)return
     e.preventDefault()
     grip.focus({preventScroll:true})
     grip.setPointerCapture(e.pointerId)
   }
   grip.onpointermove=e=>{
     if(!grip.hasPointerCapture(e.pointerId))return
     const box=body.getBoundingClientRect()
     if(box.width)change(100*(box.right-e.clientX)/box.width)
   }
   grip.ondblclick=()=>change(35)
   grip.onkeydown=e=>{
     const current=widthsByRoom.get(key)
     const value={ArrowLeft:current+2,ArrowRight:current-2,Home:30,End:49,Enter:35}[e.key]
     if(value!==undefined){e.preventDefault();change(value)}
   }
 }
 const resize=new ResizeObserver(()=>{
   fitColumns()
   if(distribution?.isConnected&&breakdown&&groupLimit!==groupsPerPage())drawGroups()
 })
 let request=0,preview=0,speech,mic,feedback,firstQuery,remembered
 let brief
 let sessionView,selectedDetail
 let distribution,breakdown,groupName,jump,scopeLabel,expand,reads
 let allText,loadText,textStatus
 const partialIndex=()=>archive&&!!readText
 const beforeReceipt=receipt.nextElementSibling
 const close=()=>{
   if(!modal.open)return
   // Keep a single in-memory visit. Nothing about the user's search or
   // selection survives leaving the room, and Finance never participates.
   sessionView=key!=='finance'&&grid?{key,query,facets:{...facets},index,selected,groupName,groupPage,
     order:order&&{column:order.col.id,dir:order.dir},company:rooms.office.active(),
     table:modal.classList.contains('onlyTable'),inspecting:modal.classList.contains('inspecting')}:null
   selectedDetail=null
   speech?.stop();speech=null
   brief?.dispose();brief=null
   reads?.abort();distribution=breakdown=groupName=jump=scopeLabel=expand=reads=null
   allText?.abort();allText=loadText=textStatus=null
   ++request;++preview
   resize.disconnect()
   beforeReceipt.before(receipt)
   modal.close()
   modal.replaceChildren()
   modal.className=''
   rows=items=index=grid=side=body=filters=meter=pager=queryBox=clearBtn=columnTools=prev=next=filterToggle=null
   focusId=selected=null
 }
 function returnList(){
   modal.classList.remove('inspecting')
   grid.querySelector('.chosen button')?.focus({preventScroll:true})
 }
 modal.oncancel=e=>{
   e.preventDefault()
   if(modal.classList.contains('wsDiscuss')){collapseAssistant();return}
   if(narrow.matches&&modal.classList.contains('inspecting'))returnList()
   else close()
 }
 page.addEventListener('close',()=>{if(modal.open&&!page.open)refresh()})
 function collapseAssistant(){
   modal.classList.remove('wsDiscuss')
   modal.querySelector('.wsAsk')?.focus({preventScroll:true})
 }
 function openAssistant(voice=false){
   if(!modal.open||page.open||document.hidden||key==='learning')return
   speech?.stop()
   modal.classList.add('wsDiscuss')
   desk(voice)
 }
 function show(room,search='',speaking=false,inRoom=false,initial){
   if(modal.open)return
   key=room
   name=names.find(n=>n.toLowerCase()===key)
   if(!name||modal.open)return
   archive=key==='faith'||key==='learning'
   personal=key!=='finance'
   model=roomColumns(key,today())
   facets={};order=null;query=search;firstQuery=!!search;selected=focusId=null;index=0
   const resume=sessionView?.key===room&&!search&&!initial&&!remembered&&
     (!['career','work'].includes(room)||sessionView.company===rooms.office.active())?sessionView:null
   sessionView=null
   if(resume){
     initial=resume.facets;inRoom=true
     query=resume.query;index=resume.index;selected=resume.selected
     modal.classList.toggle('onlyTable',resume.table)
   }
   // Carry a record from its detail sheet into this visit only. A new
   // search, an explicit company filter and the finance lock take priority.
   if(!search&&personal&&key===remembered?.room)focusId=remembered.id
   remembered=null;groupPage=0
   if((!search||inRoom)&&(key==='work'||key==='career')&&rooms.office.active())facets.company=rooms.office.active()
   if(inRoom&&initial){
     const scope=initial.scope&&roomScope(key,today())
     if(scope){model.filters.push(scope);facets.scope=scope.name}
     const metric=initial.metric&&summaryMetrics(key,today()).find(m=>m.test&&m.name===initial.metric)
     if(metric){
       model.filters.unshift({id:'metric',label:'All records',name:metric.name,
         prepare:metric.prepare,value:row=>metric.test(row)?metric.name:''})
       const col=model.columns.find(c=>c.id===metric.sort)
       if(col)order={col,dir:1}
     }
     for(const {id} of model.filters)if(typeof initial[id]==='string')facets[id]=initial[id]
     if(initial.periodYear)facets.periodYear=initial.periodYear
     if(initial.quarter)facets.quarter=initial.quarter
   }
   if(Object.keys(facets).length)focusId=null
   if(resume){
     facets={...resume.facets};groupName=resume.groupName;groupPage=resume.groupPage
     const col=model.columns.find(c=>c.id===resume.order?.column)
     if(col&&resume.order)order={col,dir:resume.order.dir}
   }
   modal.dataset.room=key
   const top=el('div',modal,null,'wsHead')
   let start
   top.onpointerdown=e=>{
     if(!narrow.matches||e.pointerType==='mouse'||!e.isPrimary||e.target.closest('button,input,a,select'))return
     start=e;top.setPointerCapture(e.pointerId)
   }
   top.onpointercancel=()=>{start=null}
   top.onpointerup=e=>{
     const down=start;start=null
     if(!down||down.pointerId!==e.pointerId||e.clientY-down.clientY<72||Math.abs(e.clientX-down.clientX)>48)return
     if(modal.classList.contains('wsDiscuss'))collapseAssistant()
     else if(modal.classList.contains('inspecting'))returnList()
     else close()
   }
   const back=btn(top,'Back to room',close,'wsExit')
   symbol(back,'close','Close records',true)
   // Mobile browsers may suppress the click immediately after a swipe.
   // Only accept an actual tap on Back, never a drag across the header.
   let origin
   back.ontouchstart=e=>{origin=e.touches.length===1?e.touches[0]:null}
   back.ontouchcancel=()=>{origin=null}
   back.ontouchend=e=>{
     const end=e.changedTouches[0],start=origin
     origin=null
     if(!start||start.identifier!==end.identifier||Math.hypot(end.clientX-start.clientX,end.clientY-start.clientY)>10)return
     if(e.cancelable)e.preventDefault()
     close()
   }
   const title=el('div',top,null,'wsIntro')
   const id=el('div',title,null,'wsIdentity')
   el('h1',id,name).id='wsTitle'
   if(document.documentElement.hasAttribute('data-demo'))el('span',id,'Demo','wsDemo')
   meter=el('div',title,null,'wsMeter')
   const actions=el('div',top,null,'wsTools')
   body=el('div',modal,null,'wsBody')
   const bottom=el('div',modal,null,'wsBottom')
   const ask=btn(bottom,'Ask Monosapiens',()=>{if(desk)openAssistant();else{close();chat()}},'wsAsk')
   const dock=el('div',bottom,null,'wsDock')
   dock.append(ask)
   mic=symbol(btn(dock,'',null,'wsMic voiceInput'),'mic','Voice commands')
   feedback=el('output',modal,null,'wsResponse')
   feedback.hidden=true
   if(board)symbol(btn(dock,'',()=>openBoard(false),'wsMap'),'map','Map ideas around this entry')
   speech=voiceSession(mic,{
     available:()=>modal.open&&!page.open&&!!grid&&personal&&!document.querySelector('#ideaBoard[open]'),
     start:()=>tell('Listening · Try “Find '+(key==='people'?'Maya':'an entry')+'” or “Stop listening”.'),
     partial:text=>tell(text),
     accept:command,
     ended:msg=>tell(msg)
   })
   mic.disabled=true
   if(connected&&desk&&key!=='learning')mic.onclick=()=>openAssistant(true)
   ask.setAttribute('aria-label','Ask Monosapiens')
   ask.prepend(document.querySelector('#host img').cloneNode())
   columnTools=el('div',bottom,null,'wsColumns')
   columnTools.hidden=true
   prev=btn(columnTools,'‹',()=>stepColumns(-1))
   prev.setAttribute('aria-label','Previous columns')
   summary=true
   jump=el('select',columnTools,null,'wsJump')
   jump.setAttribute('aria-label','Jump to a field')
   jump.add(new Option(model.columns.length+' fields',''))
   jump.add(new Option('List view','list'))
   model.columns.forEach((c,i)=>jump.add(new Option(c.label,String(i))))
   jump.onchange=()=>{
     if(jump.value==='')return
     summary=jump.value==='list'
     fitColumns()
     if(summary){grid.scrollLeft=0;jump.value='';return}
     const col=Number(jump.value)
     const head=grid.querySelector('thead tr')?.cells[col]
     if(!head)return
     const scroll=col?head.offsetLeft-head.parentNode.cells[0].offsetWidth:0
     grid.scrollLeft=scroll
     focusColumn(col)
     jump.value=''
   }
   next=btn(columnTools,'›',()=>stepColumns(1))
   next.setAttribute('aria-label','Next columns')
   pager=el('div',bottom,null,'wsPager')
   modal.append(receipt)
   modal.showModal()
   function unlock(){
     // Restore focus before replacing the unlock button so keyboard events
     // still reach the dialog when the financial records finish loading.
     if(!personal)back.focus({preventScroll:true})
     personal=true
     if(key==='finance')btn(actions,'Hide',()=>{rooms.mask();receipt.hidden=true;close();show('finance')})
     const caption=label[key]||catalog[key].action
     symbol(btn(actions,caption,()=>{speech.stop();key==='faith'?reflect():key==='learning'?add():rooms.edit(key)},'wsNew'),'add',caption)
     const original=mic
     void refresh().then(()=>{
       if(!modal.open||!original.isConnected||room!==key)return
       if(resume?.inspecting&&narrow.matches&&items?.length)modal.classList.add('inspecting')
       if(speaking&&!mic.disabled&&!document.hidden){
         if(connected&&desk&&key!=='learning')openAssistant(true)
         else speech.toggle()
       }
     })
   }
   if(personal)unlock()
   else{
     speaking=false
     const wrap=message(body,'Your financial records are hidden.')
     btn(wrap,'Reveal dashboard',unlock,'wsNew')
   }
 }
 function tell(line){
   feedback.textContent=line||''
   feedback.hidden=!line
 }
 function openBoard(voice){
   speech.stop()
   board('',personal&&items?.find(row=>row.id===selected)||null,voice)
 }
 function command(line){
   const text=words(line)
   if(/^(?:please )?compare(?: these| two| the)? (?:entries|records|check ins|contacts|blocks)$/.test(text)){
     const toggle=side?.querySelector('.wsCompare')
     if(!toggle)return tell('Show at least two records to compare them.')
     if(narrow.matches)modal.classList.add('inspecting')
     toggle.open=true
     toggle.scrollIntoView({block:'start'})
     return tell('Comparing the selected entry with another result.')
   }
   if(board&&/^(?:please )?(?:take (?:some )?notes|start taking notes|jot this down)$/.test(text)){openBoard(true);return false}
   if(/^(?:back to (?:the )?room|close dashboard|exit dashboard)$/.test(text)){close();return false}
   if(board&&/^(?:open|show|start) (?:a |the |my )?(?:miro |conversation )?board$/.test(text)){openBoard(true);return false}
   const route=dashboardRequest(text,key)
   if(route&&route.room!==key){close();navigate(route,true);return false}
   if(/^(?:open|read|view)(?: the| this| that)? (?:entry|record|contact|person)$/.test(text)){
     if(!items.length)return
     if(items.length!==1)return tell('More than one match. Say a name or add another detail.')
     speech.stop();side.querySelector('.wsFooter button')?.click();return false
   }
   if(/^(next|previous) (columns|page)$/.test(text)){
     const target=text.endsWith('page')?pager:columnTools
     if(!target.hidden)target.querySelector('button:'+(text.startsWith('next')?'last-child':'first-of-type'))?.click()
     return
   }
   const showAll=/^(?:reset|clear(?: search| filters)?|show (?:everyone|everything|all|all records)|back to list)$/.test(text)
   const search=route?.query??(showAll?'':text.replace(/^(?:find|search(?: for)?|show|look up|filter by|open)(?: me)? /,''))
   reset()
   queryBox.value=query=search
   modal.classList.remove('inspecting')
   filter()
   if(search&&items.length===1&&narrow.matches)grid.querySelector('.wsSelect')?.click()
 }
 function message(parent,text){
   const wrap=el('div',parent,null,'wsNotice')
   el('p',wrap,text).setAttribute('role','status')
   return wrap
 }
 function focusColumn(col){
   grid.querySelectorAll('.wsEmphasis').forEach(cell=>cell.classList.remove('wsEmphasis'))
   for(const row of grid.querySelectorAll('tr'))row.cells[col]?.classList.add('wsEmphasis')
 }
 async function refresh(retry=false){
   if(!modal.open||!personal)return
   const token=++request
   reads?.abort()
   allText?.abort();allText=null
   const priorScroll=[grid?.scrollLeft||0,grid?.scrollTop||0]
   const filterOpen=filters?.classList.contains('revealed')
   if(!body.childElementCount)message(body,'Opening your records…')
   let data
   try{data=await list(key,retry)}catch(e){
     if(token!==request)return
     body.replaceChildren();pager.replaceChildren();meter.replaceChildren()
     columnTools.hidden=true;mic.disabled=true
     btn(message(body,e.message||'Couldn’t load these records.'),'Try again',()=>refresh(true))
     return
   }
   if(token!==request)return
   // Connected archive rows are an index shared with the room scene. Keep
   // any loaded bodies and private answers inside this dashboard's lifetime.
   const current=partialIndex()?data.map(row=>({...row})):data
   for(const f of model.filters)if(f.prepare)f.prepare(current.filter(row=>!archived(row)))
   rows=current.map(row=>{
     const search=recordIndex(model,row)
     return {row,search,person:key==='people'?personIndex(row,search):null}
   })
   resize.disconnect();body.replaceChildren()
   brief?.dispose()
   brief=pillarBrief({key,day:today(),parent:body,pick:pickRow,el,btn})
   distribution=el('section',body,null,'wsBreakdown')
   resize.observe(distribution)
   const left=el('div',body,null,'wsList')
   const bar=el('div',left,null,'wsBar')
   scopeLabel=el('strong',bar,null,'wsScope')
   const field=el('label',bar,null,'wsFind')
   queryBox=el('input',field)
   queryBox.type='search';queryBox.value=query
   queryBox.placeholder=partialIndex()?'Search index & loaded text…':key==='people'?'Find anyone…':key==='learning'?'Search learning…':'Search '+name.toLowerCase()+'…'
   queryBox.setAttribute('aria-label','Search '+name)
   queryBox.oninput=()=>{query=queryBox.value;filter(true)}
   queryBox.onkeydown=e=>{
     if(e.key==='Enter'&&items.length===1){e.preventDefault();grid.querySelector('.wsSelect')?.click()}
   }
   filterToggle=btn(bar,'Filters',()=>{
     filterToggle.setAttribute('aria-expanded',String(filters.classList.toggle('revealed')))
   },'wsToggle')
   clearBtn=btn(bar,'Clear',()=>{reset();filter()},'wsClear')
   expand=btn(bar,'Table only',()=>{
     const full=modal.classList.toggle('onlyTable')
     expand.textContent=full?'Dashboard':'Table only'
     expand.setAttribute('aria-pressed',String(full))
     fitColumns()
   },'wsExpand')
   if(modal.classList.contains('onlyTable'))expand.textContent='Dashboard'
   expand.setAttribute('aria-pressed',String(modal.classList.contains('onlyTable')))
   filters=el('div',bar,null,'wsFilters')
   if(filterOpen)filters.classList.add('revealed')
   filterToggle.setAttribute('aria-expanded',String(!!filterOpen))
   const addFacet=(id,caption,values)=>{
     if(facets[id]&&!values.includes(facets[id])&&!(id==='filing'&&facets[id]==='all')){
       const equivalent=values.find(v=>v.toLowerCase()===facets[id].toLowerCase())
       if(equivalent)facets[id]=equivalent
       else delete facets[id]
     }
     const choose=el('select',filters)
     choose.dataset.filter=id
     choose.setAttribute('aria-label',caption)
     choose.add(new Option(id==='filing'?'Active records':caption,''))
     if(id==='filing')choose.add(new Option('All incl. archived','all'))
     for(const v of values)choose.add(new Option(v,v))
     choose.value=facets[id]||''
     choose.onchange=()=>{facets[id]=choose.value;filter()}
   }
   for(const f of model.filters){
     // Keep an empty selection if the last matching record was updated.
     // Otherwise marking the final task done would silently expose all tasks.
     const values=f.id==='metric'?[f.name]:[...new Set(current.map(f.value).filter(Boolean))].sort(compare.compare)
     if(values.length)addFacet(f.id,f.label,values)
     else delete facets[f.id]
   }
   const years=[...new Set(data.map(entryYear))].sort().reverse()
   if(facets.periodYear&&/^\d{4}$/.test(facets.periodYear)&&!years.includes(facets.periodYear)){
     years.push(facets.periodYear);years.sort().reverse()
   }
   if(years.length>1||facets.periodYear)addFacet('periodYear','Year',years)
   else delete facets.periodYear
   if(years.length)addFacet('quarter','Quarter',['Q1','Q2','Q3','Q4'])
   else delete facets.quarter
   if(data.some(archived))addFacet('filing','Filing status',['Archived'])
   else delete facets.filing
   filterToggle.hidden=!filters.childElementCount
   if(partialIndex()&&rows.length){
     const controls=el('div',left,null,'wsLimited')
     textStatus=el('small',controls,'Search includes the index and loaded text.')
     loadText=btn(controls,'Load all text',loadArchiveText,'wsLoadText')
   }
   grid=el('div',left,null,'wsGrid')
   grid.tabIndex=0;grid.setAttribute('role','region');grid.setAttribute('aria-label',name+' records')
   grid.onscroll=columnStatus
   resize.observe(grid)
   side=el('div',body,null,'wsSide')
   addDivider()
   // A saved record can acquire a new ID or move out of the current filters.
   apply()
   if(focusId){
     selected=focusId
     let pos=items.findIndex(r=>r.id===focusId)
     if(pos<0){
       reset();apply()
       pos=items.findIndex(r=>r.id===focusId)
     }
     if(pos>=0)index=Math.floor(pos/size)
   }
   paint()
   mic.disabled=false
   if(firstQuery&&items.length===1&&narrow.matches)grid.querySelector('.wsSelect')?.click()
   firstQuery=false
   grid.scrollLeft=priorScroll[0]
   if(focusId)grid.querySelector('.chosen')?.scrollIntoView({block:'center'})
   else grid.scrollTop=priorScroll[1]
   focusId=null
 }
 function reset(){
   facets={};queryBox.value=query='';groupName=null
   for(const select of filters.querySelectorAll('select'))select.value=''
 }
 function matches({row,search,person}){
   return (facets.filing==='all'||archived(row)===!!facets.filing)&&(person?personMatches(person,terms):terms.every(term=>search.includes(term)))&&
     inPeriod(row,facets.periodYear,facets.quarter?.slice(1))&&
     model.filters.every(f=>!facets[f.id]||f.value(row)===facets[f.id])
 }
 function apply(){
   terms=key==='people'?personQuery(query):searchable(query.trim()).split(/\s+/)
   items=rows.filter(matches).map(i=>i.row)
   if(key==='people'&&query.trim()&&!terms.via){
     const q=searchable(query.trim())
     const byName=items.filter(r=>searchable(r.title)===q||searchable(r.title).startsWith(q+' '))
     if(byName.length)items=byName
     else items.sort((a,b)=>Number(searchable(b.title).startsWith(q))-Number(searchable(a.title).startsWith(q)))
   }
   breakdown=roomBreakdown(key,items,today())
   const current=breakdown.groups.find(g=>g.name===groupName)
   if(groupName)items=current?current.rows.slice():[]
   const active=Object.values(facets).filter(Boolean).length
   const archivedCount=rows.reduce((sum,item)=>sum+Number(archived(item.row)),0)
   filterToggle.textContent=facets.metric&&active===1?facets.metric:active?'Filters · '+active:'Filters'
   filterToggle.setAttribute('aria-label',facets.metric?'Filters · '+facets.metric:filterToggle.textContent)
   filterToggle.title=archivedCount?'Includes '+archivedCount+' archived':'Filter records'
   clearBtn.hidden=!query&&!active&&!groupName
   const noun=({people:'people',faith:'reflections',learning:'entries',career:'milestones',time:'blocks',health:'check-ins',finance:'entries',legacy:'memories'})[key]||'records'
   scopeLabel.textContent=(items.length===rows.length?'All '+noun+' · '+items.length:items.length+' of '+rows.length+' '+noun)
   const context=[groupName,...Object.values(facets)].filter(Boolean).join(' · ')
   scopeLabel.title=context||scopeLabel.textContent
   for(const field of filters.children)field.classList.toggle('active',!!field.value)
   if(order){
     const {col,dir}=order,value=col.sort||col.value
     items.sort((a,b)=>{
       const x=value(a),y=value(b)
       if(x===''||y==='')return Number(x==='')-Number(y==='')
       return dir*(typeof x==='number'&&typeof y==='number'?x-y:compare.compare(String(x),String(y)))
     })
   }
   index=Math.max(0,Math.min(index,Math.ceil(items.length/size)-1))
 }
 function filter(keepGroup=false){
   if(!keepGroup){groupName=null;groupPage=0}
   index=0;selected=null;grid.scrollTop=0
   brief.reset()
   apply();paint()
 }
 function groupsPerPage(){
   if(narrow.matches)return Infinity
   // Reserve header, gap and card padding before paginating. A touch
   // laptop has desktop columns but still needs full-height controls.
   const space=distribution.clientHeight-83
   return Math.max(1,Math.min(5,Math.floor(space/44)))
 }
 function drawGroups(){
   const prior=distribution.querySelector('.wsGroups')
   const top=prior?.scrollTop||0,left=prior?.scrollLeft||0
   distribution.replaceChildren()
   distribution.hidden=!breakdown.groups.length
   if(distribution.hidden)return
   const head=el('div',distribution,null,'wsGroupHead')
   distribution.setAttribute('aria-label',breakdown.label)
   el('h3',head,breakdown.label)
   const previousLimit=groupLimit
   groupLimit=groupsPerPage()
   if(groupLimit!==previousLimit)groupPage=0
   const count=Math.ceil(breakdown.groups.length/groupLimit)
   groupPage=Math.max(0,Math.min(groupPage,count-1))
   if(count>1){
     const pages=el('div',head,null,'wsGroupPages')
     for(const dir of [-1,1]){
       const title=dir===1?'Next groups':'Previous groups'
       const move=btn(pages,dir===1?'›':'‹',()=>{
         groupPage=(groupPage+dir+count)%count
         drawGroups()
         distribution.querySelector('[aria-label="'+title+'"]')?.focus({preventScroll:true})
       })
       move.setAttribute('aria-label',title)
       if(dir===-1)el('span',pages,(groupPage+1)+' / '+count)
     }
   }
   const show=btn(head,'All',()=>{groupName=null;filter()},'wsGroupReset')
   show.setAttribute('aria-pressed',String(!groupName))
   const groups=el('div',distribution,null,'wsGroups')
   const peak=breakdown.groups.reduce((max,g)=>Math.max(max,g.value),1)
   const start=groupPage?groupPage*groupLimit:0
   for(const group of breakdown.groups.slice(start,start+groupLimit)){
     const active=group.name===groupName
     const control=btn(groups,'',()=>{
       groupName=active?null:group.name
       filter(true)
       const target=distribution.querySelector('.wsGroups [aria-pressed=true], .wsGroupReset[aria-pressed=true]')
       target?.focus({preventScroll:true})
     },'wsGroup')
     control.setAttribute('aria-pressed',String(active))
     control.title=group.name+' · '+group.rows.length+' '+(group.rows.length===1?'record':'records')
     el('span',control,group.name)
     const track=el('i',control)
     el('i',track).style.width=(100*group.value/peak)+'%'
     el('strong',control,group.display)
   }
   groups.scrollTop=top;groups.scrollLeft=left
 }
 function pickRow(row){
   const position=items.indexOf(row)
   if(position<0)return
   const target=Math.floor(position/size)
   if(index!==target){index=target;selected=row.id;paint()}
   const tr=grid.querySelector('tbody')?.rows[position%size]
   if(!tr)return
   tr.scrollIntoView({block:'nearest',inline:'nearest'})
   tr.click()
 }
 function avatar(parent,row){
   const icon=el('span',parent,initials(row.title),'wsAvatar')
   icon.setAttribute('aria-hidden','true')
   icon.dataset.tone=(row.fields?.group||row.title).charCodeAt(0)%4
 }
 // Give a whole set of columns the available width, including when the
 // viewport changes. Native scrolling and the two arrows use the same table.
 function fitColumns(){
   const table=grid?.querySelector('table')
   if(!table||!grid.clientWidth)return
   const mobile=matchMedia('(max-width:740px)').matches
   modal.classList.toggle('summaryList',mobile&&summary)
   jump.options[0].text=mobile&&summary?'Fields':model.columns.length+' fields'
   jump.options[1].hidden=!mobile||summary
   const heads=[...table.rows[0].cells]
   const widths=model.columns.map(c=>c.width)
   let offset=0
   const fixed=Math.min(widths[0],Math.round(grid.clientWidth*.46))
   heads[0].style.width=fixed+'px'
   grid.style.scrollPaddingLeft=fixed+'px'
   const space=grid.clientWidth-fixed
   stops=[]
   for(let start=1;start<heads.length;){
     stops.push(offset)
     let end=start,total=0
     while(end<heads.length&&(end===start||total+widths[end]<=space*1.11))total+=widths[end++]
     const len=end===heads.length&&start>1?Math.min(space,total):space
     for(let j=start;j<end;j++)heads[j].style.width=(widths[j]*len/total)+'px'
     offset+=len
     start=end
   }
   table.style.width=(offset+fixed)+'px'
   columnTools.hidden=!items.length||stops.length<2
   columnStatus()
 }
 function columnStatus(){
   if(!grid)return
   grid.classList.toggle('scrolled',grid.scrollLeft>1)
   prev.disabled=grid.scrollLeft<=1
   next.disabled=grid.scrollLeft>=grid.scrollWidth-grid.clientWidth-1
 }
 function stepColumns(dir){
   if(modal.classList.contains('summaryList')){summary=false;fitColumns();return}
   const x=grid.scrollLeft
   const pos=dir>0?stops.find(s=>s>x+2):stops.findLast(s=>s<x-2)
   grid.scrollLeft=pos??(dir>0?grid.scrollWidth:0)
   columnStatus()
 }
 function subtitle(row){
   const f=row.fields||{}
   const detail={
     identity:f.example,health:f.milestone,time:row.text,people:personWhy(row,query)||f.promise||row.text,
     learning:row.learnt||row.apply,career:f.step,work:[f.location,f.step].filter(Boolean).join(' · '),
     brand:f.audience,finance:[f.kind,f.account,row.text].filter(Boolean).join(' · '),lifestyle:f.with||f.favourite,legacy:row.text
   }
   // A quick capture may use the same words as its title and note.
   // Keep that row to a single line, including after the full note loads.
   const hint=String(detail[key]||'').trim()
   return hint===model.columns[0].value(row)?'':hint
 }
 function addAnswers(item,full){
   for(const id of ['text','learnt','changed','apply'])item.row[id]=full[id]
   item.row.loaded=true
   item.search=recordIndex(model,item.row)
 }
 // The connected archive exposes one document per read. Do not pull years
 // of private text or any attachments just because the dashboard was opened.
 async function loadArchiveText(){
   if(allText){
     allText.abort();allText=null
     textStatus.textContent='Stopped. Search includes the index and loaded text.'
     loadText.textContent='Load remaining text'
     filter(true)
     return
   }
   const pending=rows.filter(item=>!item.row.loaded)
   allText=new AbortController()
   const {signal}=allText
   let cursor=0,remaining=pending.length,failed=0
   loadText.textContent='Stop'
   const progress=()=>{textStatus.textContent='Reading '+name+' · '+(rows.length-remaining)+' of '+rows.length}
   progress()
   async function next(){
     while(cursor<pending.length&&!signal.aborted){
       const item=pending[cursor++]
       try{
         const full=await readText(item.row,signal)
         if(signal.aborted)return
         addAnswers(item,full)
       }catch{if(signal.aborted)return;failed++}
       remaining--;progress()
     }
   }
   await Promise.all([next(),next(),next()])
   if(signal.aborted)return
   allText=null
   filter(true)
   if(failed){
     textStatus.textContent='Couldn’t read '+failed+' of '+rows.length+' entries.'
     loadText.textContent='Retry missing text'
   }else{
     textStatus.textContent='Searching full text across '+rows.length+' entries.'
     loadText.hidden=true
     queryBox.placeholder='Search '+name.toLowerCase()+'…'
   }
 }
 async function loadAnswers(row,tr,signal){
   if(!partialIndex()||row.loaded)return
   const cells=model.columns.map((c,i)=>[c,tr.cells[i]]).filter(([c])=>['reflection','learnt','changed','apply'].includes(c.id))
   for(const [,td] of cells)td.firstChild.textContent='Loading…'
   try{
     const full=await readText(row,signal)
     if(signal.aborted||!tr.isConnected)return
     const item=rows.find(x=>x.row===row)
     if(!item)return
     addAnswers(item,full)
     for(const [c,td] of cells){
       const value=c.value(row)
       td.title=value;td.firstChild.textContent=value||'—'
       td.firstChild.classList.toggle('wsNone',!value)
     }
     const hint=tr.querySelector('.wsHint')
     if(hint)hint.textContent=subtitle(row)
     if(row.id===selected&&key==='faith')brief.draw(items,selected)
   }catch{
     if(!signal.aborted)for(const [,td] of cells)td.firstChild.textContent='Open to retry'
   }
 }
 function paint(){
   ++preview
   reads?.abort()
   reads=new AbortController()
   const start=index*size,slice=items.slice(start,start+size)
   if(!slice.some(r=>r.id===selected))selected=slice[0]?.id
   brief.draw(items,selected)
   drawGroups()
   meter.replaceChildren()
   for(const [label,value] of model.metrics(items)){
     const metric=el('div',meter)
     el('strong',metric,value);el('span',metric,label)
   }
   grid.replaceChildren();pager.replaceChildren();side.replaceChildren()
   const count=el('span',pager,items.length>size?(start+1)+'–'+(start+slice.length)+' of '+items.length:
     items.length+' '+(items.length===1?'record':'records'))
   count.setAttribute('aria-live','polite')
   if(items.length>size){
     for(const dir of [-1,1]){
       const b=btn(pager,dir<0?'‹':'›',()=>{index+=dir;selected=null;grid.scrollTop=0;paint();grid.focus({preventScroll:true})})
       b.disabled=dir<0?!index:start+size>=items.length
       b.setAttribute('aria-label',dir<0?'Previous page':'Next page')
     }
   }
   const table=el('table',grid)
   const head=table.createTHead().insertRow()
   const columns=model.columns
   table.style.width=columns.reduce((sum,c)=>sum+c.width,0)+'px'
   for(const col of columns){
     const th=el('th',head);th.scope='col';th.style.width=col.width+'px'
     const active=order?.col===col
     th.setAttribute('aria-sort',!active?'none':order.dir>0?'ascending':'descending')
     const sort=btn(th,col.label,()=>{
       const x=grid.scrollLeft
       order={col,dir:active?-order.dir:1}
       filter(true);grid.scrollLeft=x
       grid.querySelector('[aria-sort]:not([aria-sort=none]) button').focus({preventScroll:true})
     })
     el('span',sort,active?(order.dir>0?'↑':'↓'):'↕').setAttribute('aria-hidden','true')
   }
   if(!slice.length){
     columnTools.hidden=true
     modal.classList.remove('inspecting')
     const archivedOnly=rows.length&&clearBtn.hidden
     const wrap=message(grid,archivedOnly?'All entries are archived.':clearBtn.hidden?'No entries here yet.':'No matching entries.')
     const filing=filters.querySelector('[data-filter=filing]')
     if(filing&&!facets.filing)btn(wrap,'Show archived',()=>{
       reset()
       filing.value=facets.filing='Archived'
       filters.classList.add('revealed')
       filterToggle.setAttribute('aria-expanded','true')
       filter()
     })
     if(!clearBtn.hidden)btn(wrap,'Clear filters',()=>{reset();filter()})
     message(side,archivedOnly?'You can restore an archived entry from its record.':clearBtn.hidden?'Add your first entry above to see its details here.':'Select a record to see its details.')
     return
   }
   const tbody=table.createTBody()
   for(const row of slice){
     const tr=tbody.insertRow()
     tr.dataset.recordId=row.id
     tr.classList.toggle('chosen',row.id===selected)
     tr.onclick=()=>{
       if(modal.classList.contains('onlyTable')){
         modal.classList.remove('onlyTable')
         expand.textContent='Table only'
         expand.setAttribute('aria-pressed','false')
       }
       selected=row.id
       brief.select(selected)
       tbody.querySelector('.chosen')?.classList.remove('chosen')
       tr.classList.add('chosen')
       if(narrow.matches)modal.classList.add('inspecting')
       inspect(row)
       if(narrow.matches)side.querySelector('.wsReturn').focus({preventScroll:true})
     }
     columns.forEach((col,i)=>{
       const td=tr.insertCell(),value=col.value(row)
       if(i===0){
         const b=btn(td,'',null,'wsSelect')
         if(key==='people')avatar(b,row)
         const labelBox=el('span',b,null,'wsRowLabel')
         el('span',labelBox,value||'Untitled','wsName')
         el('small',labelBox,subtitle(row),'wsHint')
         b.setAttribute('aria-label','View '+(value||'entry'))
       }else{
         const cell=el('span',td,value||'—',value?col.kind:'wsNone')
         if(col.kind==='status')cell.dataset.state=value
       }
       td.title=value
     })
     if(partialIndex())void loadAnswers(row,tr,reads.signal)
   }
   fitColumns()
   inspect(slice.find(row=>row.id===selected))
 }
 async function inspect(row){
   const token=++preview
   selectedDetail=row
   side.replaceChildren();side.scrollTop=0
   const top=el('div',side,null,'wsSideTitle')
   btn(top,'‹  List',returnList,'wsReturn')
   el('div',top,archived(row)?'Archived':key==='people'?'Contact details':'Entry details','wsEyebrow')
   const scroll=el('div',side,null,'wsDetails')
   const heading=el('div',scroll,null,'wsDisplay')
   if(key==='people')avatar(heading,row)
   el('h2',heading,model.columns[0].value(row)||'Untitled')
   const actions=el('div',side,null,'wsFooter')
   const open=()=>{speech.stop();archive?detail(row):rooms.detail(row,()=>page.querySelector('.close').click(),'Back to dashboard')}
   btn(actions,archive?'Open entry':'Open record',open)
   if(!archive&&!row.readOnly&&!archived(row))btn(actions,'Edit',()=>{speech.stop();rooms.edit(key,'',row)},'wsEdit')
   let full=row
   if(archive){
     const waiting=el('p',scroll,'Opening…')
     try{full=partialIndex()?(row.loaded?row:await readText(row,reads.signal)):await read(row)}
     catch(e){
       if(token===preview)waiting.textContent=e.message||'Couldn’t read this entry.'
       return
     }
     if(token!==preview)return
     waiting.remove()
   }
   if(full.image||full.photo){
     const photo=el('img',key==='learning'?heading:scroll,null,'wsPhoto')
     photo.src=full.image||full.photo;photo.alt=full.title||name
   }
   if(key==='people')personPanel(scroll,row,rows.map(x=>x.row),target=>{
     reset();queryBox.value=query='';filter();pickRow(target)
   })
   recordCompare({key,row,items,model,el,scroll})
   const notes=full.text||full.excerpt
   if(notes&&notes!==full.fields?.promise){
     const note=el('div',scroll,null,'wsNote')
     el('div',note,key==='faith'?'Reflection':key==='people'?'What matters to them':key==='brand'?'Draft':key==='legacy'?'Story':'Notes','wsEyebrow')
     el('p',note,notes)
   }
   selectedDetail=full
   let pairs=model.facts(full)
   if(key==='learning'){
     const prompts=['What I learnt','What changed','How I’ll use it']
     for(const [label,value] of pairs)if(prompts.includes(label)){
       const note=el('div',scroll,null,'wsLesson')
       el('div',note,label,'wsEyebrow')
       el('p',note,value)
     }
     pairs=pairs.filter(([label])=>!prompts.includes(label))
   }
   const facts=el('dl',scroll)
   if(key==='people')pairs=pairs.filter(([k])=>!['Occupation','Family','Recreation','Dreams','Promise','They promised','Promise due','Met at','Based in','Company','Introduced by'].includes(k))
   for(const [field,value] of pairs){
     el('dt',facts,field);el('dd',facts,value)
   }
 }
 return {show,close,get open(){return modal.open},get selection(){return modal.open?selected:null},saved(id){if(modal.open)focusId=id},refresh,
   collapseAssistant,
   continueAssistant(room){
     // Transfer the current composer, without starting another recording.
     if(connected&&personal&&modal.open&&key===room&&key!=='learning'&&!page.open&&!document.hidden)
       modal.classList.add('wsDiscuss')
   },
   get current(){return modal.open&&personal&&selected&&selected===selectedDetail?.id?selectedDetail:null},
   get period(){return modal.open&&personal?[facets.periodYear,facets.quarter,query].filter(Boolean).join(' · '):''},
   tryCommand(line){
     if(!modal.open||!personal||!grid||!items)return false
     const clean=words(line)
     if(!/^(?:(?:please )?compare(?: these| two| the)? (?:entries|records|check ins|contacts|blocks)$|find |search |filter by |look up |show (?:all|everyone|everything)|(?:previous|next) (?:page|columns)|(?:read|open|view) (?:the |this |that )?(?:record|entry|contact|person)|clear(?: filters| search)?$|back to (?:the )?room|close dashboard|exit dashboard)/i.test(clean))return false
     command(line);return true
   },
   remember(room,id){if(!room)sessionView=null;if(!modal.open)remembered=id?{room,id}:null}}
}
