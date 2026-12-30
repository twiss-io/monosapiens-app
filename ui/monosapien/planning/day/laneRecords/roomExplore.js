import {catalog} from './roomData.js'
import {arrivalCues,decisionRooms} from './arrivalCues.js'

const byId=id=>document.getElementById(id)
const arrow='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>'
const plus='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M12 5v14"/></svg>'
const graph='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19v-6m7 6V4m7 15V8"/></svg>'
const compass='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m16 8-2.6 5.4L8 16l2.6-5.4Z"/></svg>'

// A viewpoint opens the same editor, record or tool as its physical object.
// All writes still happen through the normal preview / confirmation forms.
export function roomExplore({nav,rooms,today,timezone,btn,el,reflect,quiet,journal,reading,expand}){
 const body=document.body
 const make=(parent,label,html,fn)=>{
   const b=btn(parent,'',fn)
   b.innerHTML=html
   b.setAttribute('aria-label',label)
   b.title=label
   return b
 }
 const bar=el('section',body,null,'rvBar')
 bar.setAttribute('aria-label','Room controls')
 const home=make(bar,'Back to all rooms',arrow,()=>rooms.directory())
 home.className='rvBack'
 const name=el('strong',bar,null,'rvName')
 const tabs=el('div',bar,null,'rvViews')
 const scene=make(tabs,'Explore',compass+'<span>Explore</span>',()=>inspect(false))
 const data=make(tabs,'Insights',graph+'<span>Insights</span>',()=>inspect(true))
 scene.title='Return to the room'
 data.title='Open the dashboard'
 data.querySelector('span').textContent='Dashboard'
 data.setAttribute('aria-labelledby','roomDashboardLabel')
 data.querySelector('span').id='roomDashboardLabel'
 const add=make(bar,'Add',plus,create)
 add.className='rvAdd'
 const rail=el('section',body,null,'rvRail')
 rail.setAttribute('aria-label','Explore this room')
 make(rail,'Previous view',arrow,()=>step(-1)).className='rvPrev'
 const use=btn(rail,'',activate,'rvUse')
 const heading=el('strong',use),caption=el('span',use)
 const progress=el('div',use,null,'rvProgress')
 progress.setAttribute('aria-hidden','true')
 make(rail,'Next view',arrow,()=>step(1))
 let key='',index=0,list=[],insights=false
 const brief=el('aside',body,null,'rvBrief')
 brief.setAttribute('aria-label','Room summary')
 brief.hidden=true
 let moved=false,timer=0,shown=''
 function hideBrief(){
   clearTimeout(timer)
   shown=''
   brief.hidden=true
   brief.replaceChildren()
 }
 function localMinutes(){
   const now=new Date(),zone=timezone?.()
   if(zone)try{
     const t=now.toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone})
     const [h,m]=t.split(':').map(Number)
     return 60*h+m
   }catch{}
   return 60*now.getHours()+now.getMinutes()
 }
 function refresh(){
   clearTimeout(timer)
   // The existing room store calls this on load, edits, archive and undo.
   // Never show a previous room's records while its successor is loading.
   if(bar.hidden||moved||index||insights||!decisionRooms.has(key)||rooms.count()===null)return hideBrief()
   const cues=arrivalCues(key,rooms.entries(),today(),localMinutes())
   if(key==='time')timer=setTimeout(refresh,60100-Date.now()%60000)
   const stamp=JSON.stringify([key,cues])
   if(stamp===shown)return
   shown=stamp
   brief.dataset.key=key
   brief.replaceChildren()
   for(const {action,id,label,title} of cues){
     const open=()=>{
       if(action==='visit')return rooms.visit(key,id)
       if(action==='map')return rooms.office.openCommand('places','')
       if(action==='add')return create()
       inspect(true)
     }
     const button=btn(brief,'',open)
     button.dataset.action=action
     button.title=label+' · '+title
     const words=el('span',button)
     el('small',words,label)
     el('strong',words,title)
     const mark=el('i',button)
     mark.innerHTML=action==='add'?plus:arrow
   }
   brief.hidden=!cues.length
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()})
 function leaveEntrance(){
   moved=true
   hideBrief()
 }
 function create(){
   if(key==='faith')return reflect()
   if(key)rooms.touch('add')
 }
 function inspect(on){
   if(!key)return
   if(!on&&body.matches('.dashboard:not(.spatial)'))byId('compass')?.querySelector('.unfold')?.click()
   if(insights!==on)byId('receipt').hidden=true
   const focused=tabs.contains(document.activeElement)
   insights=on
   body.classList.toggle('roomExplore',!on)
   body.classList.toggle('roomInsights',on)
   scene.setAttribute('aria-pressed',String(!on))
   data.setAttribute('aria-pressed',String(on))
   if(focused)(on?scene:data).focus({preventScroll:true})
   if(on){
     nav.stopTour()
     if(!['career','work','faith'].includes(key))rooms.showDashboard(true)
   }
   refresh()
   nav.emit()
 }
 function show(next,busy){
   const active=next!=='lane'&&next!=='learning'&&!busy
   bar.hidden=rail.hidden=!active
   if(active)byId('expandDesk').title='Open all records'
   if(!active){
     if(next!==key)key=''
     hideBrief()
     body.classList.remove('roomExplore','roomInsights')
     return
   }
   const changed=next!==key
   if(changed||!body.matches('.roomExplore,.roomInsights')){
     key=next
     const info=catalog[key]
     name.textContent=info?.name||'Faith'
     const label=info?.action||'Reflect today'
     add.title=label;add.setAttribute('aria-label',label)
     list=nav.roomStops()
     if(changed){index=0;moved=false}
     inspect(changed?false:insights)
   }
   sync()
 }
 function sync(){
   if(!key||!list.length)return
   index=Math.max(0,nav.currentStop)
   refresh()
   const stop=list[index]
   if(!stop)return
   heading.textContent=stop.name
   const action=actions()[index]
   const label=action?.[0]||'Open records'
   caption.textContent=label+'  ↗'
   use.setAttribute('aria-label',stop.name+' · '+label)
   use.title=stop.description
   progress.replaceChildren(...list.map((_,i)=>{
     const mark=document.createElement('i')
     if(i===index)mark.className='rvOn'
     return mark
   }))
 }
 function actions(){
   const insights=['View insights',()=>inspect(true)]
   const records=['All records',()=>expand({room:key,inRoom:true})]
   const add=[catalog[key]?.action||'Reflect today',create]
   const take=(label,fields)=>[label,()=>rooms.edit(key,'',null,{pillar:catalog[key].name,date:today(),title:'',text:'',fields})]
   const work=(label,pane)=>[label,()=>rooms.office.openCommand(pane)]
   switch(key){
     case 'faith':return [['Today’s reading',reading],add,['Open journal',journal],['Meditate',quiet]]
     case 'health':return [add,insights,take('Log training',{}),add,records]
     case 'identity':return [insights,add,records,records,add]
     case 'time':return [add,insights,records,add]
     case 'people':return [add,records,add,insights]
     case 'career':return [insights,...[0,1,2,3].map(i=>rooms.office.exhibit(i)?
       ['Open milestone',()=>rooms.touch('archive',i)]:add)]
     case 'brand':return [insights,add,take('Start a draft',{status:'Draft'}),records]
     case 'work':return [insights,work('Explore locations','places'),work('Review decisions','primary'),records]
     case 'finance':return [insights,insights,add,records]
     case 'lifestyle':return [insights,take('Save a ride',{activity:'Cycling'}),take('Remember a meal',{activity:'Food & dining'}),
       take('Save a movie night',{activity:'Movie nights'}),take('Plan a trip',{activity:'Travel',trip:'Planned'})]
     case 'legacy':return [add,records,take('Write a letter',{kind:'Letters'}),insights,records]
     default:return [insights]
   }
 }
 function activate(){
   const action=actions()[index]
   if(action)action[1]()
   else expand({room:key,inRoom:true})
 }
 const browsing=()=>key&&!insights&&body.matches('.roomExplore')&&
   !body.matches('.looking,.talking,.touring,.writing,.details,.hasWindows,.courtMode,.resting,.meditating')&&!document.querySelector('dialog[open]')
 let last=0,delta=0,at=0,pointer
 function step(direction){
   if(!browsing())return
   if(nav.viewStop(index+direction)){moved=false;sync()}
 }
 window.addEventListener('wheel',e=>{
   if(!browsing()||e.ctrlKey||e.metaKey||e.defaultPrevented||!(rail.contains(e.target)||e.target===byId('space')))return
   e.preventDefault()
   const now=performance.now()
   if(last&&now-last<460)return
   let d=Math.abs(e.deltaY)>Math.abs(e.deltaX)?e.deltaY:e.deltaX
   if(now-at>250||delta*d<0)delta=0
   at=now
   delta+=d*(e.deltaMode?18:1)
   if(Math.abs(delta)>=32){last=now;step(Math.sign(delta));delta=0}
 },{passive:false,capture:true})
 window.addEventListener('keydown',e=>{
   if(!browsing()||e.ctrlKey||e.altKey||e.metaKey||e.defaultPrevented||e.target.closest('input,textarea,select,[contenteditable]'))return
   if(/^(?:Key[WASD]|ArrowUp|ArrowDown)$/.test(e.code))leaveEntrance()
   if(!['ArrowRight','ArrowLeft'].includes(e.key))return
   e.preventDefault()
   if(!e.repeat)step(e.key==='ArrowRight'?1:-1)
 },true)
 byId('space').addEventListener('pointerdown',()=>{if(browsing())leaveEntrance()})
 rail.onpointerdown=e=>{pointer={x:e.clientX,y:e.clientY}}
 window.addEventListener('pointerup',e=>{
   if(!browsing())return
   if(pointer){
     const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y
     pointer=null
     if(Math.abs(dx)>35&&Math.abs(dx)>1.3*Math.abs(dy)){
       step(dx<0?1:-1)
       const cancel=e=>{e.preventDefault();e.stopPropagation()}
       rail.addEventListener('click',cancel,{capture:true,once:true})
       setTimeout(()=>rail.removeEventListener('click',cancel,true),240)
       return
     }
   }
   if(e.target===byId('space'))sync()
 })
 window.addEventListener('pointercancel',()=>pointer=null)
 window.addEventListener('keyup',e=>{if(browsing()&&/^(?:Key[WASD]|ArrowUp|ArrowDown)$/.test(e.code))sync()})
 // Lenses reached from a 3D object and expanded company windows must always
 // be visible. Leaving that lens returns to the same free camera.
 new MutationObserver(()=>{
   if(key&&!insights&&body.matches('.roomExplore.dashboard:not(.spatial)'))inspect(true)
 }).observe(body,{attributes:true,attributeFilter:['class']})
 // Consume an outside tap without walking the camera behind the dashboard.
 let away
 const space=byId('space')
 const clearArea=target=>target===space||target.matches('.roomScene,.sPanels')
 window.addEventListener('pointerdown',e=>{
   away=null
   if(!body.matches('.roomInsights')||!clearArea(e.target)||!e.isPrimary||e.button!==0||
      document.querySelector('dialog[open],#rvReview')||body.matches('.writing,.talking,.looking,.details'))return
   away={x:e.clientX,y:e.clientY}
   e.stopPropagation()
 },true)
 window.addEventListener('pointercancel',()=>away=null,true)
 window.addEventListener('click',e=>{
   const start=away;away=null
   if(!start||!clearArea(e.target)||Math.hypot(e.clientX-start.x,e.clientY-start.y)>9)return
   e.stopPropagation();inspect(false)
 },true)
 installGlassDepth()
 // This is the same path used by the on-screen rail. Never treat words
 // spoken inside a draft as navigation and never write the selected record.
 function command(text){
   if(!browsing())return
   const phrase=text.toLowerCase().replace(/[.?!]+$/,'').trim()
   if(/^(?:show |open |view )?(?:my )?(?:insights|dashboard)$/.test(phrase)){inspect(true);return ''}
   let i
   if(/^(?:next|forward|go forward)(?: view| stop| spot)?$/.test(phrase))i=index+1
   else if(/^(?:previous|back|go back)(?: view| stop| spot)$/.test(phrase))i=index-1
   else if(/^(?:first view|room entrance|back to the entrance)$/.test(phrase))i=0
   else if(/^(?:take me to|show me|go to|look at) /.test(phrase)){
     const strip=s=>s.toLowerCase().replace(/^the /,'')
     const name=strip(phrase.replace(/^(?:take me to|show me|go to|look at) /,''))
     const target=list.findIndex(stop=>strip(stop.name)===name)
     if(target<0)return
     i=target
   }else return
   if(!nav.viewStop(i))return
   moved=false
   sync()
   return list[index].name+'. '+list[index].description+'.'
 }
 return {show,inspect,sync,command,refresh}
}

function installGlassDepth(){
 const enabled=matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)')
 let active,frame=0,x=0,y=0
 const clear=()=>{active?.classList.remove('rvDepth');active=null}
 enabled.addEventListener('change',clear)
 document.addEventListener('pointerleave',clear)
 document.addEventListener('pointermove',e=>{
   if(!enabled.matches||e.buttons||e.pointerType!=='mouse')return clear()
   const panel=e.target.closest('.roomScene .sPanel,#reading,.wsBrief,.wsBreakdown,.wsSide,.wsList')
   if(!panel)return clear()
   if(active!==panel){clear();active=panel;active.classList.add('rvDepth')}
   x=e.clientX;y=e.clientY
   if(frame)return
   frame=requestAnimationFrame(()=>{
     frame=0
     if(!active)return
     const r=active.getBoundingClientRect()
     const dx=(x-r.left)/r.width-.5,dy=(y-r.top)/r.height-.5
     active.style.setProperty('--rv-angle',(-dy*2.3)+'deg')
     active.style.setProperty('--rv-pan',(dx*2.5)+'deg')
     active.style.setProperty('--rv-light',((dx+.5)*100)+'%')
   })
 },{passive:true})
}
