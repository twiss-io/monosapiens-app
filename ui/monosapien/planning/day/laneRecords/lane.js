import {symbol} from './contentControls.js'
import {atriumDock} from './atrium.js'
import {roomExplore} from './roomExplore.js'
import {roomDesk} from './roomDesk.js'
import {installReview,rememberSave,reviewCommand} from './roomReview.js'
import {roomContext} from './roomContext.js'
import {scene} from './roomScene.js'
import {learningWall} from './learningWall.js'
import {learningDesk} from './learningDesk.js'
import {openArchive} from './archive.js'
import {photoCopy} from './capture.js'
import {flowering} from './seasons.js'
import {practices} from './practice.js'
import {quietSession} from './meditation.js'
import {createRooms} from './roomContent.js'
import {roomWorkspace} from './roomWorkspace.js'
import {ideaBoard} from './ideaBoard.js'
import {memoryQuestion,recallEntries} from './dailyMemory.js'
import {roomInsights} from './roomInsights.js'
import {roomTour} from './roomTour.js'
import {companion,dictate,stopVoice,nextStep,embedded,post} from './companion.js'
export {connectHost,embedded} from './companion.js'
const $=id=>document.getElementById(id)
const kinds={certificate:'Certificate',book:'Book',course:'Course',practice:'Practice'}
const fmt=date=>new Date(date+'T12:00:00').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})
const dateNow=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const el=(tag,parent,text,cls='')=>{
 const node=document.createElement(tag)
 if(cls)node.className=cls
 if(text!=null)node.textContent=text
 parent.append(node)
 return node
}
const btn=(parent,text,fn,cls='')=>{
 const node=el('button',parent,text,cls);node.type='button';node.onclick=fn;return node
}
function field(parent,label,key,value='',type='text',placeholder=''){
 const wrap=el('label',parent,label)
 const input=el(type==='area'?'textarea':'input',wrap)
 if(type!=='area')input.type=type
 input.name=key;input.value=value||'';input.placeholder=placeholder
 input.maxLength=type==='area'?50000:160
 return input
}
function selectBox(parent,name,values,current){
 const box=el('select',parent);box.setAttribute('aria-label',name)
 for(const [k,v] of Object.entries(values))box.add(new Option(v,k))
 box.value=current
 return box
}
const newest=(a,b)=>b.date.localeCompare(a.date)
function wallsFor(rows){
 const pages=[Array(9).fill(null)]
 for(const row of rows){
   let wall=pages.at(-1)
   if(!wall.includes(null)){wall=Array(9).fill(null);pages.push(wall)}
   const slot=Number.isInteger(row.slot)&&!wall[row.slot]?row.slot:wall.indexOf(null)
   wall[slot]=row
 }
 return pages
}
export function createLane(nav){
 const page=$('page'),archive=$('collection'),receipt=$('receipt')
 const dock=atriumDock(nav)
 const initialDay=dateNow()
 const today=()=>{
   const local=dateNow()
   if(!context?.today)return local
   const shift=Date.parse(local)-Date.parse(initialDay)
   return new Date(Date.parse(context.today)+shift).toISOString().slice(0,10)
 }
 const storage=embedded?'your connected vault':'this browser'
 let context,db,rows=[],available=false,room='lane',walking=false,dirty=false,saving=false,readings
 let wallDeferred=false
 let wall=Array(9).fill(null),pageNumber=0,generation=0,timer,loadError,selectedYear='',selectedQuarter=''
 const meditation=quietSession({el,btn,notify,reflect,nav})
 const entries=()=>rows.filter(x=>x.kind!=='reflection')
 const days=()=>rows.filter(x=>x.kind==='reflection')
 const bloom=()=>{
   const records=[...rows,...rooms.entries().filter(r=>!r.readOnly)],day=today()
   nav.bloom(flowering(records,day),records,day)
   explorer.refresh()
 }
 const rooms=createRooms({nav,today,openPage,closePage,btn,el,field,selectBox,bind,warn,fmt,notify,dictation,backup,storage,bloom,
   available:()=>available,draft:()=>dirty=true,expand,collapse:()=>workspace.close(),remember:(key,id)=>workspace.remember(key,id),
   saved:id=>{workspace.remember(room,id);workspace.saved(id);roomPilot.saved(id);explorer.sync()},refreshDashboard:()=>workspace.refresh()})
 const sample=window.founderDemo
 const example=key=>sample?.story(key,[...rows,...rooms.entries()])
 const seeExample=key=>{
   const row=sample?.entry(key,[...rows,...rooms.entries()])
   if(!row)return notify('This entry is no longer available.')
   if(row.pillar)rooms.visit(key,row.id)
   else detail(row)
 }
 function recall(text){
   if(embedded||!available)return
   const q=memoryQuestion(text,today())
   if(q)return recallEntries(q,rooms.db(),db)
 }
 function followEntry(entry){
   const key=entry.pillar.toLowerCase()
   const open=()=>{
     if(nav.place!==key||page.open)return
     if(key!=='faith'&&key!=='learning')return rooms.visit(key,entry.id)
     const row=rows.find(r=>r.id===entry.id)
     if(row)detail(row)
     else notify('This entry is no longer available.')
   }
   if(nav.place===key)open()
   else nav.jump(key,open)
 }
 const guide=companion(nav,{rooms,today,reflect,add,plan,example,seeExample,recall,followEntry,reading:()=>readings?.reading(),library:()=>browse('learning'),browse,quiet,
   resumeVoice,context:text=>roomContext(room,text,{selected:room==='learning'?gallery.current():null,rows:room==='learning'?[...entries(),...rooms.entries()]:rooms.entries()}),
   tour:()=>tour.start(),tourCommand:text=>tour.command(text),pauseTour:()=>tour.pause(),expand,board:openBoard,notify})
 const hideGuide=guide.hide,chat=guide.chat
 const tour=roomTour({nav,rooms,guide,btn,el,notify,
   story:example,seeExample,
   count:key=>key==='learning'?(available?entries().length:null):key==='faith'?(available?days().length:null):rooms.count(),
   dashboard:key=>key==='learning'?browse('learning'):key==='faith'?journal():explorer.inspect(true),
   act:key=>key==='learning'?add():key==='faith'?quiet():rooms.edit(key)})
 const workspace=roomWorkspace({el,btn,nav,today,rooms,page,receipt,chat,detail,add,reflect,
   connected:embedded,desk:voice=>roomPilot.openAssistant(voice),
   board:openBoard,navigate:expand,
   read:row=>db.read(row),
   readText:embedded?(row,signal)=>db.readText(row,signal):null,
   list:async(key,retry)=>{
     if(key!=='faith'&&key!=='learning')return rooms.dashboardRows(key,retry)
     if(retry&&!available)await init()
     if(!available)throw new Error(loadError||'Your entries are still loading.')
     if(!embedded)return (await db.dashboardRows(key)).sort(newest)
     return key==='faith'?days():entries()
   }})
 function expand(request,voice=false){
   if(page.open||workspace.open||walking)return
   if(request?.room&&room!==request.room){
     tour.suspend()
     nav.jump(request.room,()=>{if(room===request.room)expand(request,voice)})
     return
   }
   if(room==='lane')return
   tour.suspend();nav.free();nav.stop();hideGuide();stopVoice();receipt.hidden=true
   workspace.show(room,request?.query||'',voice,request?.inRoom===true,request?.filter)
 }
 $('expandDesk').onclick=expand
 // The room and its records are two depths of the same view. Never steal a
 // scroll from a chart, list, conversation, form, tour or moving camera.
 let travel=0,lastWheel=0,touch,settle=0
 const sheet=$('roomWorkspace')
 sheet.addEventListener('close',()=>{settle=performance.now()+420;travel=0})
 function depth(target){
   if(room==='learning'||document.body.classList.contains('roomExplore'))return
   if(performance.now()<settle||walking||room==='lane'||page.open||document.querySelector('dialog[open]:not(#roomWorkspace)')||
      document.body.matches('.noCards,.talking,.looking,.touring,.hasWindows')||
      target.closest('input,textarea,select,button,#stick,#guide,#note,.sMatches,[contenteditable]'))return
   if(sheet.open)return target.closest('.wsHead,.wsMeter,.wsIntro')?'up':null
   if($('expandDesk').hidden)return
   for(let p=target;p&&p!==document.body;p=p.parentElement){
     if(/auto|scroll/.test(getComputedStyle(p).overflowY)&&p.scrollHeight>p.clientHeight+2)return
   }
   return 'down'
 }
 function reveal(direction){
   settle=performance.now()+650;travel=0
   if(direction==='down')expand({room,inRoom:true})
   else workspace.close()
 }
 window.addEventListener('wheel',e=>{
   if(e.ctrlKey||e.metaKey||e.defaultPrevented||Math.abs(e.deltaX)>=Math.abs(e.deltaY))return
   const direction=depth(e.target)
   if(!direction||(e.deltaY>0)!==(direction==='down')){travel=0;return}
   const now=performance.now()
   if(now-lastWheel>240)travel=0
   lastWheel=now
   travel+=Math.abs(e.deltaY)*(e.deltaMode?18:1)
   if(travel>=76)reveal(direction)
 },{passive:true})
 window.addEventListener('touchstart',e=>{
   const dir=e.touches.length===1&&depth(e.target)
   touch=dir&&e.target.closest('.roomScene,.wsHead,header')?{dir,x:e.touches[0].clientX,y:e.touches[0].clientY}:null
 },{passive:true})
 window.addEventListener('touchend',e=>{
   const start=touch;touch=null
   if(!start||start.dir!==depth(e.target))return
   const end=e.changedTouches[0],dy=start.y-end.clientY
   if(Math.abs(dy)>56&&Math.abs(dy)>1.5*Math.abs(start.x-end.clientX)&&(dy>0)===(start.dir==='down')){
     if(e.cancelable)e.preventDefault()
     reveal(start.dir)
   }
 },{passive:false})
 window.addEventListener('touchcancel',()=>{touch=null})
 // Refresh a connected view without replacing an editor or a recording.
 if(embedded){
   let revision='',checking=false
   const reconcile=async()=>{
     if(checking||!available||document.hidden||walking||page.open||document.querySelector('form:focus-within, [data-voice="working"], [data-voice="listening"]'))return
     checking=true
     try{
       const res=await fetch('/api/vault/room-revision',{cache:'no-store',signal:AbortSignal.timeout(10000)})
       if(!res.ok)return
       const next=(await res.json()).revision
       if(!next||next===revision||page.open||walking)return
       {
         const target=room
         if(!['lane','learning','faith'].includes(target))await rooms.load(target)
         const fresh=await db.list()
         if(page.open||target!==room)return
         rows=fresh.sort(newest)
         bloom();nav.book.display(days());header()
         if(room==='learning')await renderWall()
         if(workspace.open)await workspace.refresh()
         explorer.sync()
       }
       revision=next
     }catch{/* A temporary disconnect never discards the last good view. */}
     finally{checking=false}
   }
   const timer=setInterval(reconcile,5000)
   document.addEventListener('visibilitychange',reconcile)
   window.addEventListener('pagehide',()=>{clearInterval(timer);document.removeEventListener('visibilitychange',reconcile)},{once:true})
 }
 function openBoard(initial='',anchor,speaking=false,references){
   if(page.open&&!references||walking)return
   if(!available)return notify(loadError||'Your rooms are still opening. Please try again.')
   tour.suspend();nav.free();nav.stop();hideGuide();stopVoice();receipt.hidden=true
   ideaBoard({today,references,anchor,speaking,connected:embedded,room:room==='lane'?'':room,rooms:rooms.db(),archive:db,
     async refresh(){
       if(embedded)post({type:'ms-lane:changed'})
       if(!embedded||!['lane','faith','learning'].includes(room))await rooms.load(room)
       rows=(await db.list()).sort(newest)
       bloom();nav.book.display(days());header();await renderWall()
       await workspace.refresh()
     },
     visit(key,record){
       workspace.close()
       const reveal=()=>key==='learning'||key==='faith'?detail((key==='faith'?days():entries()).find(r=>r.id===record.id)||record):rooms.visit(key,record.id)
       if(room===key)reveal()
       else nav.jump(key,reveal)
     }
   },initial)
 }
 const entryParams=new URLSearchParams(location.hash.split('?')[1])
 const fromOverview=!embedded&&(document.documentElement.matches('[data-concept]:not([data-standalone])')||entryParams.get('via')==='overview')
 let returnConnections=fromOverview&&entryParams.get('from')==='connections'?location.hash.slice(1).split('?')[0]:''
 const exit=()=>{
   if(page.open)return
   workspace.close()
   tour.stop()
   hideGuide();stopTimer()
   if(fromOverview){
     input.value=''
     location.href='./Monosapiens-Executive.html'+(returnConnections?'?view=connections&pillar='+encodeURIComponent(returnConnections):'')
     return
   }
   post({type:'ms-lane:close'})
 }
 $('home').hidden=!embedded&&!fromOverview
 let returnChat=false
 if(fromOverview&&!returnConnections)try{returnChat=sessionStorage.getItem('lane.returnChat')==='1'}catch{}
 function notify(text,action,run,duration=7000){
   clearTimeout(timer)
   receipt.hidden=false;receipt.replaceChildren()
   el('span',receipt,text)
   if(action)btn(receipt,action,run)
   timer=setTimeout(()=>receipt.hidden=true,duration)
 }
 function closePage(){
   pilot.release()
   stopVoice();dirty=false;saving=false
   page.close();page.replaceChildren()
   document.body.classList.remove('writing')
 }
 function dismiss(){
   if(saving)return
   if(dirty){
     if($('confirmDismiss'))return
     const ask=el('div',page,'Discard this draft?','confirm row')
     ask.id='confirmDismiss'
     btn(ask,'Keep editing',()=>ask.remove()).focus()
     btn(ask,'Discard',closePage)
   }else closePage()
 }
 page.oncancel=e=>{e.preventDefault();dismiss()}
 // A backdrop tap follows the same close path as Escape, including dirty
 // draft checks. Never interpret the end of a scroll or drag as dismissal.
 function dismissInsights(){
   if(page.open||workspace.open||document.querySelector('dialog[open],#rvReview')||!$('guide').hidden)return false
   if(document.body.classList.contains('learningInsights'))gallery.insights(false)
   else if(document.body.classList.contains('roomInsights'))explorer.inspect(false)
   else return false
   settle=performance.now()+420;travel=0
   return true
 }
 let outside=null
 function backdrop(e){
   const d=e.target
   if(!(d instanceof HTMLDialogElement)||!d.open)return
   const box=d.getBoundingClientRect()
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)return d
 }
 document.addEventListener('pointerdown',e=>{
   outside=e.isPrimary&&e.button===0&&backdrop(e)?{d:e.target,x:e.clientX,y:e.clientY}:null
 },true)
 document.addEventListener('pointermove',e=>{
   if(outside&&Math.hypot(e.clientX-outside.x,e.clientY-outside.y)>9)outside=null
 },true)
 document.addEventListener('pointercancel',()=>outside=null,true)
 document.addEventListener('click',e=>{
   const tap=outside;outside=null
   if(!tap||tap.d!==backdrop(e)||Math.hypot(tap.x-e.clientX,tap.y-e.clientY)>9)return
   e.preventDefault();e.stopPropagation()
   const d=tap.d
   if(d.requestClose)d.requestClose()
   else if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close()
 },true)
 function openPage(label,title){
   pilot.release()
   tour.suspend()
   nav.free();nav.stop();hideGuide();stopVoice();receipt.hidden=true
   dirty=false;saving=false
   document.body.classList.add('writing')
   page.replaceChildren()
   const head=el('div',page,null,'bar')
   el('small',head,label)
   if(returnChat||returnConnections){
    const back=btn(head,returnConnections?'‹ Connections':'‹ Chat',()=>{
     if(dirty||saving){dismiss();return}
     closePage();leaveLane()
    },'link backToMain')
    back.setAttribute('aria-label',returnConnections?'Back to connections':'Back to chat')
   }
   btn(head,'×',dismiss,'close').setAttribute('aria-label','Close panel')
   const body=el('div',page,null,'body stack')
   el('h2',body,title).id='pageTitle'
   if(!page.open)page.showModal()
   body.scrollTop=0
   return body
 }
 function warn(body,e){
   const msg=body.querySelector('[role=alert]')||el('p',body,'','error')
   msg.setAttribute('role','alert')
   msg.textContent=e?.name==='QuotaExceededError'?'This browser is out of space. Keep a backup before freeing storage.':e.message||'I couldn’t open that. Please try again.'
   msg.scrollIntoView({block:'nearest'})
 }
 function ready(){
   if(available)return true
   const body=openPage('The Atrium','Your collection')
   body.dataset.loadingArchive=''
   el('p',body,loadError||'Opening your saved entries…')
   if(loadError)btn(body,'Try again',async()=>{closePage();await init()})
   return false
 }
 const archives=el('div',document.body,null,'archiveScene')
 const clearRoom=btn($('actions'),'',()=>setCards(document.body.classList.contains('noCards')))
 clearRoom.id='clearRoom'
 clearRoom.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12q10-16 20 0-10 16-20 0Z"/><circle cx="12" cy="12" r="3"/><path class="covered" d="M3 3l18 18"/></svg>'
 function setCards(visible){
   document.body.classList.toggle('noCards',!visible)
   nav.emit()
   clearRoom.title=visible?'Hide cards':'Show cards'
   clearRoom.setAttribute('aria-label',clearRoom.title)
 }
 setCards(true)
 const gallery=learningWall({nav,entries,readText:(row,signal)=>db.readText(row,signal),select,add:()=>add(),repaint:header,
   async change(year,quarter,index){selectedYear=year;selectedQuarter=quarter;pageNumber=index;await renderWall()}})
 const pilot=learningDesk({nav,gallery,workspace,entries,rooms,embedded,today,el,btn,detail,expand,storage,
   read:(r,photo=false)=>photo?db.read(r):db.readText(r),
   save:async r=>{
     const saved=await db.save(r)
     remember(saved)
     return saved
   },
   showSaved,undoSave,canUndo,add,closePage,open:()=>room==='learning'&&available
 })
 const explorer=roomExplore({nav,rooms,today,timezone:()=>context?.timezone,btn,el,reflect,quiet,journal,reading:()=>readings?.reading(),expand})
 const roomPilot=roomDesk({viewCommand:explorer.command,nav,rooms,workspace,expand,today,reflect,entries:days,detail,embedded,el,btn,
   open:()=>!walking&&(room!=='faith'||available)&&room!=='learning'&&room!=='lane'?room:''})
 installReview({nav,rooms,dismiss,workspace,expand,today,entries,days,detail,openBoard,explorer,open:()=>room,notify,
   read:r=>db.readText(r),
   visit(key,id){
     const show=()=>{
       if(key!=='learning'&&key!=='faith')return rooms.visit(key,id)
       const row=(key==='faith'?days():entries()).find(r=>r.id===id)
       if(row)return detail(row)
       notify('This entry is no longer available.')
     }
     if(room===key)show()
     else nav.jump(key,show)
   }})
 function resumeVoice(target){
   if(!embedded||!context?.desktop||document.hidden||walking||target!==room||document.querySelector('dialog[open]')||
     document.body.matches('.touring,.meditating,.resting,.looking,.hasWindows'))return
   if(room==='learning')pilot.resumeVoice()
   else if(room==='lane')guide.resumeVoice()
   else roomPilot.resumeVoice()
 }
 function header(){
   dock(room==='lane'&&!walking)
   gallery.show(room==='learning'&&!walking&&available,selectedYear,selectedQuarter)
   pilot.show()
   archives.replaceChildren()
   if(!walking&&available&&(room==='faith'||room==='learning')){
     scene({key:room,container:archives,day:today(),rows:room==='faith'?days():entries(),
       el,btn,expand,open:row=>detail(row),action:'Add learning',create:()=>add(),plan,readLesson:db.readText})
   }
   showReading()
   $('expandDesk').hidden=walking||room==='lane'
   archive.hidden=walking
   rooms.show(room)
   explorer.show(room,walking)
   roomPilot.show()
   archive.textContent=room==='faith'?'My reflections'+(days().length?' · '+days().length:''):room==='learning'?'Collection'+(entries().length?' · '+entries().length:''):'All rooms'
   archive.onclick=()=>room==='faith'?journal():room==='learning'?browse('learning'):rooms.directory()
 }
 function changeRoom(next,busy){
   if(next!==room||busy)workspace.close()
   if(next!==room){workspace.remember(null,null);setCards(true)}
   room=next;walking=busy;header()
   if(room==='learning'&&available&&wallDeferred){
     wallDeferred=false
     void renderWall().catch(()=>{wallDeferred=true;notify('Couldn’t load the gallery.','Retry',init)})
   }
   tour.room(next,busy)
   if(meditation.active&&!document.body.classList.contains('resting')&&!walking)stopTimer()
 }
 function filtered(mode,y,q,search=''){
   return (mode==='faith'?days():entries()).filter(v=>
     (!y||v.date.startsWith(y))&&(!q||Math.ceil(Number(v.date.slice(5,7))/3)===+q)&&
     (!search||[v.date,v.title,v.skill,v.kind,v.issuer,v.excerpt].join(' ').toLowerCase().includes(search.toLowerCase())))
 }
 async function renderWall(focus){
   wallDeferred=false
   const id=++generation
   const walls=wallsFor(gallery.filter(filtered('learning',selectedYear,selectedQuarter),focus))
   if(focus)pageNumber=Math.max(0,walls.findIndex(p=>p.some(x=>x?.id===focus)))
   pageNumber=Math.min(pageNumber,walls.length-1)
   wall=walls[pageNumber]
   const resolved=Array(9).fill(null)
   let error=false
   // Keep old years out of memory. Two decodes in flight at most.
   let ptr=0
   async function load(){
     while(ptr<9&&generation===id){
       const i=ptr++,row=wall[i]
       if(row)try{resolved[i]=await db.read(row)}catch{resolved[i]=row;error=true}
     }
   }
   await Promise.all([load(),load()])
   if(generation!==id)return
   await nav.wall.display(resolved)
   if(generation!==id)return
   gallery.sync({wall,pageNumber,pages:walls.length,resolved,focus})
   nav.emit()
   if(error)notify('Some previews couldn’t load. Open the collection to try again.')
 }
 // A receipt carries an ID only. Resolve it from this room's own store, never
 // from a title or a display string, and consume it once per visit.
 let firstVisit=true
 function takeFocus(){
   if(!firstVisit)return
   firstVisit=false
   let target=context?.focus
   if(!embedded)try{
     const stored=sessionStorage.getItem('lane.roomFocus')
     sessionStorage.removeItem('lane.roomFocus')
     if(fromOverview)target=JSON.parse(stored)
   }catch{}
   if(target?.key===room&&room!=='lane'&&location.hash.split('?')[0]==='#'+room&&
      typeof target.id==='string'&&!walking&&!page.open)return target.id
 }
 async function init(){
   try{
     context=await nav.host
     if(context?.returnChat)returnChat=true
     if(context?.returnConnections)returnConnections=context.returnConnections
     if(returnChat||returnConnections){
      $('home').title=returnConnections?'Back to connections':'Back to chat'
      $('home').setAttribute('aria-label',$('home').title)
     }
     guide.setup(context)
     if(!embedded)void rooms.load()
     const initialVisit=firstVisit,destination=room,id=takeFocus()
     let desk=initialVisit&&embedded&&context?.dashboard?.room===room&&typeof context.dashboard.query==='string'&&!id?context.dashboard:null
     if(!embedded&&fromOverview)try{
       const data=sessionStorage.getItem('lane.dashboard')
       sessionStorage.removeItem('lane.dashboard')
       const req=data&&JSON.parse(data)
       if(req?.room===room&&typeof req.query==='string'&&room!=='lane'&&!id)desk=req
     }catch{}
     if(id&&room!=='learning'&&room!=='faith')void rooms.visit(room,id)
     readings=practices({today,scope:context?.workspace|| (embedded?'desktop':'local'),reflect,meditate,openPage,notify})
     // People and the other record tables can open while the separate
     // journal and certificate store is slow or unavailable.
     const needsArchive=room==='learning'||room==='faith'
     const weekly=desk?.review==='week'||(initialVisit&&!embedded&&document.documentElement.hasAttribute('data-demo')&&entryParams.get('review')==='week')
     if(desk&&!needsArchive&&!weekly)expand(desk)
     db=await openArchive(context)
     rows=(await db.list()).sort(newest)
     available=true;loadError=''
     bloom()
     nav.book.display(days());header()
     let focus
     if(id&&room===destination&&(room==='faith'||room==='learning')&&!walking&&!page.open){
       const row=(room==='faith'?days():entries()).find(r=>r.id===id)
       if(!row)notify('This entry is no longer available.')
       else{
         if(room==='learning')focus=row.id
         void detail(row)
       }
     }
     if(desk&&needsArchive&&!weekly&&room===destination&&!page.open){
       expand(desk)
     }
     if(!desk&&fromOverview&&room==='learning'){
       try{
         if(!id)focus=sessionStorage.getItem('lane.visit')||localStorage.getItem('lane.recent')
         sessionStorage.removeItem('lane.visit')
         if(localStorage.getItem('lane.recent')===focus)localStorage.removeItem('lane.recent')
       }catch{}
     }
     // Avoid fetching and decoding up to nine private scans when the
     // visitor only needs another room. Keep the lightweight index loaded.
     wallDeferred=room!=='learning'
     if(!wallDeferred)await renderWall(focus)
     if(weekly&&room===destination&&room!=='lane'&&!page.open&&!walking)await reviewCommand({text:'review my week',key:room})
     const index=focus?wall.findIndex(item=>item?.id===focus):-1
     if(index>=0&&room==='learning'&&!walking&&(!page.open||id)){
       const piece=wall[index]
       nav.faceFrame(index)
       await nav.wall.hang(index,nav.reduced)
       if(!id&&room==='learning'&&!page.open)notify(piece.title,'View & reflect',()=>detail(piece))
     }
     if(page.open&&page.querySelector('[data-loading-archive]'))room==='faith'?journal():browse('learning')
   }catch(e){
     loadError='I can’t reach '+storage+'. '+e.message
     notify(loadError,'Retry',init,15000)
   }
 }
 const revertReview=new WeakMap()
 function remember(saved){
   revertReview.set(saved,rememberSave(saved.kind==='reflection'?'faith':'learning',saved))
   workspace.saved(saved.id)
   publishArchive(saved.id,saved)
 }
 function publishArchive(id,row){
   rows=rows.filter(x=>x.id!==id)
   if(row){
     const {kind,slot,skill,issuer,date,title,updated}=row
     rows=[{id,kind,slot,skill,issuer,date,title,updated,excerpt:row.text?.slice(0,106)},...rows].sort(newest)
   }
   post({type:'ms-lane:changed',room:(row?.kind==='reflection'||String(id).startsWith('journal/'))?'faith':'learning'})
   bloom()
   header();nav.book.display(days());nav.emit()
 }
 function canUndo(saved){return db.canUndo(saved)}
 async function undoSave(saved){
   const prior=await db.undoSave(saved)
   revertReview.get(saved)?.()
   publishArchive(saved.id,prior)
   if(saved.kind!=='reflection'){
     if(!prior&&!embedded)try{if(localStorage.getItem('lane.recent')===saved.id)localStorage.removeItem('lane.recent')}catch{}
     await renderWall(prior?.id)
   }
   if(workspace.open)await workspace.refresh()
   return prior
 }
 function archiveReceipt(saved,text,label,view){
   notify(text,label,view,12000)
   receipt.querySelector('button').classList.add('rvFiled')
   if(!canUndo(saved))return
   btn(receipt,'Undo',async()=>{
     for(const b of receipt.querySelectorAll('button'))b.disabled=true
     try{
       const restored=await undoSave(saved)
       notify(restored?'Previous version restored.':'Save undone.')
     }catch(e){notify(e.message,'Reload',init)}
   })
 }
 function backup(body){
   if(embedded)return
   const box=el('details',body,null,'tile')
   el('summary',box,'Back up or restore')
   el('p',box,'Local data can disappear if you clear browser storage or change browsers. A backup includes your private entries and photos. Store it somewhere safe.','fine')
   const area=el('div',box,null,'row')
   btn(area,'Export backup',async()=>{
     try{
       const data=JSON.parse(await db.backup())
       data.rooms=JSON.parse(await (await rooms.db()).backup())
       const blob=new Blob([JSON.stringify(data)],{type:'application/json'})
       const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='Memory-Lane-'+today()+'.json';link.click()
       setTimeout(()=>URL.revokeObjectURL(link.href),15000)
     }catch(e){warn(body,e)}
   })
   const file=el('input',box);file.type='file';file.accept='.json';file.hidden=true
   btn(area,'Restore missing entries',()=>file.click())
   file.onchange=async()=>{
      if(!file.files.length)return
      try{
       const data=await file.files[0].text(),bundle=JSON.parse(data)
       const n=await db.restore(data)
       const extra=bundle.rooms?await (await rooms.db()).restore(JSON.stringify(bundle.rooms)):0
       await init();closePage();notify((n+extra)+' added. Existing entries were kept.','All rooms',rooms.directory)
      }catch(e){warn(body,e)}
   }
 }
 function browse(mode='learning',year='',quarter='',query=''){
   if(!ready())return
   const faith=mode==='faith'
   const body=openPage('The Atrium  /  Archive',faith?'My reflections':'My learning')
   const tabs=el('div',body,null,'row tabs')
   for(const [key,label] of [['learning','Learning'],['faith','Reflections']])btn(tabs,label,()=>browse(key),key===mode?'on':'')
   el('p',body,(faith?'Daily Journal':'Learning')+' · Saved in '+storage+'.','fine')
   const all=faith?days():entries()
   const years=[...new Set([today().slice(0,4),...all.map(x=>x.date.slice(0,4)),year].filter(Boolean))].sort().reverse()
   const period=el('div',body,null,'row filters')
   const y=selectBox(period,'Year',{},''),q=selectBox(period,'Quarter',{},'')
   y.add(new Option('All years',''));years.forEach(n=>y.add(new Option(n,n)));y.value=year
   q.add(new Option('All quarters',''));for(let i=1;i<=4;i++)q.add(new Option('Q'+i,i));q.value=quarter
   const search=el('input',body);search.type='search';search.placeholder=faith?(all.some(r=>r.excerpt)?'Find a date or opening words':'Find a date, e.g. 2026-12'):'Find a title, date or skill'
   search.setAttribute('aria-label',search.placeholder)
   search.value=query
   const report=el('div',body)
   const view=row=>detail(row,()=>browse(mode,y.value,q.value,search.value))
   const results=el('section',body,null,'stack results')
   let offset=0
   function paint(){
     results.replaceChildren()
     const matches=filtered(mode,y.value,q.value,search.value.trim())
     report.replaceChildren();report.hidden=!matches.length
     if(matches.length)roomInsights({key:mode,body:report,rows:matches,day:today(),el,btn,fmt,open:view})
     const wallSize=faith?12:9, pages=Math.max(1,Math.ceil(matches.length/wallSize))
     const start=offset*wallSize
     el('small',results,matches.length+(faith?matches.length===1?' saved day':' saved days':matches.length===1?' piece':' pieces')+(pages>1?'  ·  '+(offset+1)+' / '+pages:''))
     const list=el('div',results,null,'list')
     for(const row of matches.slice(start,start+wallSize)){
       const item=btn(list,'',()=>view(row),'record')
       el('span',item,faith?fmt(row.date):row.title)
       el('span',item,faith?(row.excerpt?row.excerpt.replace(/\s+/g,' ').slice(0,54)+(row.excerpt.length>54?'…':''):'Open')+'  ›':kinds[row.kind]+' · '+fmt(row.date)+'  ›','fine')
     }
     if(!matches.length)el('p',list,all.length?'No entries match these filters.':faith?'One sentence is enough to begin.':'Start with something you’ve already learnt.')
     if(pages>1){
       const bar=el('div',results,null,'row')
       btn(bar,'Previous',()=>{offset--;paint()}).disabled=!offset
       btn(bar,'Next',()=>{offset++;paint()}).disabled=offset===pages-1
     }
     if(!faith&&matches.length&&!search.value.trim()){
       btn(results,'Visit this wall',async()=>{
         gallery.reset()
         selectedYear=y.value;selectedQuarter=q.value;pageNumber=offset
         closePage();await renderWall()
         nav.enter()
       })
     }
   }
   y.onchange=q.onchange=search.oninput=()=>{offset=0;paint()}
   const bar=el('div',body,null,'row')
   btn(bar,faith?'Reflect today':'Add learning',()=>faith?reflect():add(),'primary')
   btn(bar,faith?'Today’s reading':'What’s next?',()=>faith?readings.reading():plan())
   btn(body,'All rooms',rooms.directory,'link')
   backup(body);paint()
 }
 function journal(){
   if(!ready())return
   const body=openPage('Faith  /  My reflections','A moment to pause')
   el('blockquote',body,readings.prompt())
   const row=el('div',body,null,'row')
   btn(row,'Reading & prayer',()=>readings.reading())
   btn(row,'Meditate',quiet)
   btn(body,days().some(x=>x.date===today())?'Add to today’s reflection':'Reflect today',()=>reflect(),'primary')
   roomInsights({key:'faith',body,rows:days(),day:today(),el,btn,fmt,open:row=>detail(row,journal)})
   el('small',body,'Daily Journal  ·  '+days().length+(days().length===1?' day':' days'))
   el('p',body,'Saved in '+storage+'. Select a date to read it again.','fine')
   const list=el('div',body,null,'list')
   days().slice(0,4).forEach(day=>btn(list,fmt(day.date)+'  ›',()=>detail(day,journal),'record'))
   btn(body,'Browse all dates',()=>browse('faith'))
   btn(body,'Choose a reading tradition',()=>readings.settings(),'link')
   btn(body,'All rooms',rooms.directory,'link')
 }
 function dictation(body,area){
   const mic=btn(body,'Dictate',()=>dictate(mic,t=>{
     area.value+=(area.value?' ':'')+t
     area.dispatchEvent(new Event('input',{bubbles:true}));area.focus()
   },msg=>warn(body,new Error(msg))),'link')
   mic.classList.add('reflectionMic')
   symbol(mic,'mic','Dictate '+area.name,true)
 }
 function bind(form,button,save){
   form.oninput=()=>dirty=true
   async function commit(byVoice){
    if(saving||button.disabled)return
    stopVoice();saving=true;button.disabled=true
    const original=button.textContent
    button.textContent='Saving…'
    try{await save(byVoice);return true}catch(e){if(form.isConnected)warn(form,e);else notify(e.message);return false}
    finally{saving=false;button.disabled=false;button.textContent=original}
   }
   form.onsubmit=e=>{e.preventDefault();void commit(false)}
   form.saveFromVoice=()=>commit(true)
 }
 async function reflect(draft='',day=today(),editVersion=''){
   if(!ready())return
   const body=openPage('Faith  /  Daily Journal',fmt(day))
   const loading=el('p',body,'Opening journal…')
   let data
   try{data=await db.read({kind:'reflection',date:day})}catch(e){loading.remove();warn(body,e);return}
   if(!body.isConnected)return
   loading.remove()
   if(editVersion&&data.version!==editVersion){warn(body,new Error('This reflection changed. Reopen it to edit the latest version.'));btn(body,'Reopen',()=>detail(data,journal));return}
   if(data.text&&!editVersion){
     const previous=el('details',body,null,'tile')
     el('summary',previous,'Already saved for this day')
     el('p',previous,data.text,'written')
   }
   const form=el('form',body,null,'stack')
   const input=field(form,editVersion?'Edit this day’s reflection':data.text?'What would you like to add?':'What stayed with you today?','reflection',editVersion?data.text:draft,'area','One moment, one feeling or one thing to let go…')
   input.rows=6;input.required=true;dirty=!!draft
   dictation(form,input)
   el('p',form,'Daily Journal · '+storage+'. Find it under Faith → My reflections.','fine')
   const save=el('button',form,editVersion?'Save changes':'Save reflection','primary')
   bind(form,save,async()=>{
     const entry=input.value.trim()
     if(!entry)throw Error('Write one line to keep.')
     const saved=await db.save({...data,text:(data.text&&!editVersion?data.text.trimEnd()+'\n\n':'')+entry})
     remember(saved);closePage()
     if(nav.place==='faith')nav.ripple()
     archiveReceipt(saved,'Saved in '+storage+' · Daily Journal · '+fmt(day),'View entry',()=>detail(saved,journal))
   })
   if(matchMedia('(pointer:fine)').matches)input.focus()
 }

 function formPiece(slot,kind='certificate',title='',old=null,attached=''){
   if(!ready())return
   const body=openPage('Learning  /  Frame '+String(slot+1).padStart(2,'0'),old?'Edit your piece':'What did you learn?')
   const form=el('form',body,null,'stack')
   const type=selectBox(form,'Learning type',kinds,kinds[kind]?kind:'practice')
   type.name='kind'
   const pic=el('div',form,null,'tile stack imagePicker')
   const preview=el('img',pic);preview.alt='Selected photo'
   const opts=el('div',pic,null,'row')
   let image=old?.image??attached,decoding=0
   const choose=el('input',pic);choose.type='file';choose.accept='image/*';choose.hidden=true
   btn(opts,'Choose photo',()=>choose.click())
   const camera=choose.cloneNode()
   camera.setAttribute('capture','environment');pic.append(camera)
   btn(opts,'Take photo',()=>camera.click(),'take')
   const remove=btn(opts,'Remove',()=>{image='';dirty=true;choose.value=camera.value='';show()})
   const fileStatus=el('div',pic,'','fine')
   const name=field(form,'Title','title',old?.title||title,'text','Book, skill or certificate')
   name.required=true;name.maxLength=320
   const date=field(form,'When did this happen?','date',old?.date||today(),'date')
   date.required=true;date.max=today()
   field(form,'From','issuer',old?.issuer,'text','Author, teacher or organisation')
   field(form,'Skill','skill',old?.skill,'text','What did you practise?')
   const learning=el('details',form,null,'tile stack')
   el('summary',learning,'What changed for you?')
   for(const [key,label] of [['learnt','What I learnt'],['changed','How it changed me'],['apply','Where I’ll use it']]){
     const area=field(learning,label,key,old?.[key],'area');area.rows=3
     dictation(learning,area)
   }
   learning.open=!!old
   el('p',form,'Saved in '+storage+' · Learning. Photos are resized copies.'+(embedded?' Files are kept in Inbox files.':''),'fine')
   const save=el('button',form,old?'Save changes':'Hang in Learning','primary')
   function show(){
     preview.hidden=!image;remove.hidden=!image
     if(image)preview.src=image
     fileStatus.textContent=old?.imageUnavailable?'The photo can’t be previewed. The original link is kept.':image?'Ready to hang.':'Optional. I can make a cover from the title.'
   }
   show()
   choose.onchange=camera.onchange=async e=>{
     const file=e.target.files[0]
     if(!file)return
     const token=++decoding
     dirty=true;save.disabled=true;opts.inert=true;fileStatus.textContent='Preparing your photo…'
     try{
       const data=await photoCopy(file)
       if(token!==decoding||!form.isConnected)return
       image=data
       if(!name.value)name.value=file.name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,140)
       show()
     }catch(err){fileStatus.textContent=err.message;e.target.value=''}
     finally{save.disabled=false;opts.inert=false}
   }
   dirty=!old&&!!(title||attached)
   pilot.attach(old,form,save)
   bind(form,save,async byVoice=>{
     if(!name.value.trim()||!date.value||date.value>today())throw Error('Add a title and a date up to today.')
     const saved=await db.save({...old,...Object.fromEntries(new FormData(form)),kind:type.value,slot,image})
     remember(saved);closePage()
     await showSaved(saved,old,false,byVoice)
   })
 }
 async function showSaved(saved,old,fromPilot=false,byVoice=false){
     if(!gallery.matches(saved)){selectedYear=selectedQuarter='';gallery.reset()}
     if(!workspace.open)gallery.insights(false)
     await renderWall(saved.id)
     if(workspace.open){
       if(fromPilot||byVoice)await workspace.refresh()
       if(!fromPilot)archiveReceipt(saved,'Saved in Learning.','View',()=>detail(saved))
       return
     }
     const index=wall.findIndex(x=>x?.id===saved.id)
     if(index<0||nav.place!=='learning'){
       if(!fromPilot)archiveReceipt(saved,'Saved in Learning.','View',()=>detail(saved))
       return
     }
     if(!fromPilot)archiveReceipt(saved,'Saved in Learning · '+fmt(saved.date),'View',()=>detail(saved))
     nav.approach(index,async()=>{
       if(wall[index]?.id!==saved.id||nav.place!=='learning'||page.open)return
       if(!old||old.image!==saved.image)await nav.wall.hang(index,nav.reduced)
       if(fromPilot||wall[index]?.id!==saved.id||nav.place!=='learning'||page.open)return
       const line=old?'Your frame is up to date.':'I’ve hung “'+saved.title+'” in Learning.'
       if(!byVoice)guide.say(line)
       archiveReceipt(saved,line,'View & reflect',()=>detail(saved))
     },true)
 }
 function add(kind='certificate',title='',image){
   if(!ready())return
   const vacant=wall.findIndex((x,i)=>!x&&nav.wall.pages[i].userData.kind===kind)
   const index=vacant>=0?vacant:Math.max(0,wall.indexOf(null))
   formPiece(index,kind,title,null,image)
 }
 async function detail(row,back){
   const faith=row.kind==='reflection'
   workspace.remember(faith?'faith':'learning',row.id)
   const body=openPage(faith&&row.readOnly?'Faith  /  Hermes':faith?'Faith  /  Daily Journal':'Learning  /  '+kinds[row.kind],faith?fmt(row.date):row.title)
   const progress=el('p',body,'Opening…')
   let data
   try{data=await db.read(row)}catch(e){progress.remove();warn(body,e);return}
   if(!body.isConnected)return
   progress.remove()
   if(faith){
     body.roomRecord=data
     el('p',body,data.text,'written')
     if(!data.readOnly)btn(body,'Add a thought',()=>reflect('',data.date),'primary')
     if(data.version)btn(body,'Edit reflection',()=>reflect('',data.date,data.version),'link')
   }else{
     pilot.attach(data)
     el('p',body,[fmt(data.date),data.issuer,data.skill].filter(Boolean).join('  ·  '),'fine')
     if(data.image){
       const image=el('img',body);image.alt=data.title;image.src=data.image
       image.tabIndex=0;image.className='print'
       image.onclick=()=>image.classList.toggle('large')
       image.onkeydown=e=>{if(e.key==='Enter')image.click()}
     }
     if(data.imageUnavailable)el('p',body,'This photo is unavailable. Check your Inbox files.')
     for(const [key,label] of [['learnt','What I learnt'],['changed','How it changed me'],['apply','Where I’ll use it']]){
       if(data.readOnly&&!data[key])continue
       const block=el('section',body,null,'tile')
       el('small',block,label)
       el('p',block,data[key]||'Add a thought when you’re ready.',data[key]?'written':'fine')
     }
     if(!data.readOnly)btn(body,'Edit & reflect',()=>formPiece(data.slot,data.kind,data.title,data),'primary')
     btn(body,'Show on the wall',async()=>{
       selectedYear=selectedQuarter='';gallery.reset();closePage();workspace.close();gallery.insights(false)
       await renderWall(data.id)
       const i=wall.findIndex(x=>x?.id===data.id)
       if(i>=0)nav.approach(i,()=>notify(data.title,'Details',()=>detail(data)),true)
     })
   }
   btn(body,faith?'My reflections':'All learning',back||(()=>browse(faith?'faith':'learning')),'link')
 }
 function select(i){
   if(!ready())return
   const row=wall[i]
   nav.approach(i,()=>row?detail(row):formPiece(i,nav.wall.pages[i].userData.kind))
 }
 function plan(){
   const body=openPage('Learning  /  Next skill','What are you working towards?')
   const form=el('form',body,null,'stack')
   const goal=field(form,'My goal','goal',context?.goal,'text','e.g. Delegate more decisions to my team')
   goal.required=true
   el('button',form,'Suggest an experiment','primary')
   const result=el('div',body,null,'stack')
   form.onsubmit=e=>{
    e.preventDefault()
    const text=goal.value.trim()
    if(!text)return
    const [title,action,why]=nextStep(text,entries())
    result.replaceChildren()
    el('small',result,'One skill to test')
    el('h3',result,title)
    el('p',result,why);el('blockquote',result,action)
    if(context?.desktop)btn(result,'Discuss in chat',()=>{
     closePage();chat()
     $('ask').querySelector('input').value='My goal is '+text+'. Should I work on '+title+' next? Challenge that choice and give me one test for this week.'
    })
    el('p',result,'This suggestion uses a local guide. A book or certificate on your wall doesn’t establish proficiency.','fine')
   }
 }
 function quiet(){
   const body=openPage('Faith  /  Stillness','Sit by the water')
   el('p',body,'Let your attention settle on the water. Nothing is recorded. Stand up whenever you’re ready.')
   const sound=el('div',body,null,'row')
   let withMusic=false
   const silent=btn(sound,'Silence',()=>choose(false))
   const music=btn(sound,'Still Water · Piano',()=>choose(true))
   function choose(value){
    withMusic=value
    silent.setAttribute('aria-pressed',String(!value));music.setAttribute('aria-pressed',String(value))
   }
   choose(false)
   el('p',body,'Choose a length to begin.','fine')
   const bar=el('div',body,null,'row')
   for(const minutes of [1,3,5,10])btn(bar,minutes+' min',()=>meditate(minutes,withMusic))
 }
 function stopTimer(){
   meditation.stop()
 }
 function meditate(minutes,withMusic=false){
   closePage();stopVoice();meditation.start(minutes,withMusic)
 }

 // A reflection is appended only on an explicit Save, never on opening
 // the room. Leave the inline draft intact while looking around.
 const card=el('section',document.body,null,'stack')
 card.id='reading';card.hidden=true
 const topline=el('div',card,null,'bar')
 const dayName=el('small',topline)
 btn(topline,'Reading options',()=>readings.settings(),'link')
 const thought=el('blockquote',card)
 const source=el('div',card,'','fine')
 const prayer=el('p',card)
 const form=el('form',card,null,'stack')
 const input=el('textarea',form)
 input.setAttribute('aria-label','Today’s reflection');input.rows=2;input.required=true;input.maxLength=10000
 input.placeholder='What stayed with you today?'
 const actions=el('div',form,null,'row')
 const voice=btn(actions,'Dictate',()=>dictate(voice,t=>{
    input.value+=(input.value?' ':'')+t;input.dispatchEvent(new Event('input'))
 },msg=>notify(msg)),'link')
 voice.classList.add('reflectionMic')
 symbol(voice,'mic','Dictate reflection',true)
 btn(actions,'Meditate',quiet,'link')
 const save=el('button',actions,'Save reflection','primary')
 save.disabled=true
 input.oninput=()=>{save.disabled=!input.value.trim()}
 const recent=btn(card,'',()=>days().length?detail(days()[0],journal):journal(),'recent')
 form.onsubmit=async e=>{
   e.preventDefault()
   const text=input.value.trim(),date=today()
   if(!text||input.disabled)return
   stopVoice();input.disabled=save.disabled=voice.disabled=true
   try{
     const day=await db.read({kind:'reflection',date})
     const saved=await db.save({...day,text:(day.text?day.text.trimEnd()+'\n\n':'')+text})
     input.value='';input.blur()
     remember(saved);nav.ripple()
     archiveReceipt(saved,'Saved in '+storage+' · Daily Journal','View entry',()=>detail(saved,journal))
   }catch(e){notify(e.message)}
   finally{input.disabled=voice.disabled=false;save.disabled=!input.value.trim()}
 }
 function showReading(){
   card.hidden=room!=='faith'||walking||!available
   if(card.hidden)return
   const reading=readings.daily(today())
   dayName.textContent=new Date(today()+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'long'})
   thought.textContent=reading.text
   source.hidden=!reading.source;source.textContent=reading.source||''
   prayer.hidden=!reading.prayer;prayer.textContent=reading.prayer||''
   recent.textContent=days().length?'Journal  ·  Last saved '+fmt(days()[0].date):'Daily Journal  ·  '+storage
 }
 let activeDay
 function checkDay(){
   if(!available||document.hidden||today()===activeDay)return
   activeDay=today();header();bloom()
 }
 setInterval(checkDay,60000)
 document.addEventListener('visibilitychange',checkDay)
 page.addEventListener('close',showReading)
 window.addEventListener('beforeunload',e=>{
   if(dirty||input.value.trim()||saving){e.preventDefault();e.returnValue=''}
 })
 function leaveLane(){
   if(page.open)return
   if(input.disabled){notify('Finishing your journal entry…');return}
   if(input.value.trim()&&!confirm('Leave the Atrium and discard the unsaved reflection?'))return
   exit()
 }
 $('home').onclick=leaveLane
 // A handoff is ephemeral. Never re-enable the microphone from a bookmark,
 // reload, later return to this tab, or a stale navigation callback.
 const handoff=new AbortController()
 const cancelHandoff=()=>handoff.abort()
 for(const event of ['pointerdown','keydown','visibilitychange','pagehide'])
   window.addEventListener(event,cancelHandoff,{capture:true,signal:handoff.signal})
 const deadline=performance.now()+20000
 init().then(()=>{
   const [key,params]=location.hash.split('?')
   if(embedded&&context?.desktop&&context.resumeVoice===true&&available){
     const destination=key.slice(1)||'lane'
     nav.onArrival(()=>{
       const ok=!handoff.signal.aborted&&performance.now()<deadline
       cancelHandoff()
       if(ok)resumeVoice(destination)
     })
   }else cancelHandoff()
   if(key==='#map'&&nav.overview)nav.onArrival(nav.overview)
   if(key==='#meditation')nav.onArrival(()=>{
     if(room==='faith'&&!page.open&&$('guide').hidden)quiet()
   })
   if(key==='#tour'||new URLSearchParams(params).get('tour')==='1')nav.onArrival(()=>{
     if(room==='lane'&&!page.open&&$('guide').hidden)tour.start()
   })
 })
 // A weekly meeting must cover unvisited rooms too. Read once on demand,
 // instead of downloading every room on each Atrium entry or camera move.
 async function reviewSnapshot(){
   if(!available||!db)throw Error('Archive still opening')
   const [stored,archive]=await Promise.all([rooms.db().then(store=>store.list()),db.list()])
   return {records:[...stored,...archive],day:today()}
 }
 return {reviewSnapshot,followEntry,dismissInsights,room:changeRoom,directory:rooms.directory,chat,hideGuide,exit:leaveLane,fromOverview,reflect,add,select,journal,touch:rooms.touch,get speaking(){return guide.speaking}}
}
