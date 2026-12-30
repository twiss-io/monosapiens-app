import {names,roomMapRequest} from './roomData.js'
import {nativeVoice} from './voiceLoop.js'

// Each stop uses the room's own dashboard and editor. No example records,
// progress scores or extra writes are created by the walkthrough.
const defaultStops={
 faith:['Meditate','Pause by the water. Your journal keeps each day’s reflection beside your readings.'],
 identity:['Add a value','Keep a principle and an example of when you lived by it. Pick a date to revisit that choice.'],
 health:['Check in','Compare sleep, energy and training. A short check-in gives you a starting point.'],
 time:['Plan a block','Protect a block of time, then see which plans you completed this week.'],
 people:['Add someone','Remember a favourite dish, a birthday or a promise. Check who you wanted to call next.'],
 learning:['Add learning','Choose a frame for a book, course or certificate. Add what changed and how you’ll use it.'],
 career:['Add milestone','Trace your milestones up the stairs. Choose a company to see its history and your next step.'],
 brand:['Add an idea','Keep an idea with its audience and channel. Follow each draft through to publication.'],
 work:['Add decision','Choose a company or location. See the decisions still open, who owns them and when to review them.'],
 finance:['Add a goal','Compare what you’ve set aside with a goal. Amounts stay hidden until you choose to reveal them.'],
 lifestyle:['Add experience','Keep a ride, meal or weekend away. See what you’ve enjoyed and what’s still on your wish list.'],
 legacy:['Add a story','Save a family recipe, lesson or letter. Choose who it’s for and when you’d like to read it again.']
}
const $=id=>document.getElementById(id)
export function roomTour({nav,rooms,guide,btn,el,notify,count,dashboard,act,story:demoLine,seeExample}){
 const body=document.body,menu=document.querySelector('header nav')
 const concept=document.documentElement.hasAttribute('data-concept')
 // Describe the actual object a visitor can use, even before a first save.
 const stops=concept?{
   faith:['Meditate','Want a quiet minute? I can put on music by the water. The journal holds your reflections.'],
   identity:['Add a value','Which principle helped you make a hard choice? Keep it with the jacket. The mirror brings it back.'],
   health:['Check in','How did you sleep? We can compare your energy on training days and rest days here.'],
   time:['Plan a block','What needs your full attention tomorrow? Let’s reserve some time. The clock holds your plans.'],
   people:['Add someone','Who would you invite to this table? Tell me their favourite dish or a promise you made.'],
   learning:['Add learning','What’s the last book that changed your mind? I’ll make a place for it on this wall.'],
   career:['Add milestone','Each landing marks a chapter. Tell me about a role you earned, or the one you want next.'],
   brand:['Add an idea','What would you tell your audience today? Start at the microphone. We can refine the draft later.'],
   work:['Add decision','Which decision is waiting on you? I’ll keep it with the right company and location on this map.'],
   finance:['Add a goal','What are you putting money aside for? We can track it here. You choose when to show amounts.'],
   lifestyle:['Add experience','A ride along the coast or a film with friends? Let’s keep a favourite or plan one for later.'],
   legacy:['Add a story','What’s a story you want your family to hear? Choose a frame and tell me who it’s for.']
 }:defaultStops
 let index=-1,playing=false,immersed=false,arrived=false,version=0,timer,statsTimer
 const current=()=>names[index]?.toLowerCase()
 const active=()=>index>=0
 const enter=btn(menu,'Guided tour',()=>{
   // A direct click authorises playback. A link stays quiet until asked.
   if(concept&&(nativeVoice||$('tourClips'))&&!active()&&!guide.muted)guide.sound(true)
   start()
 })
 enter.id='tourStart';enter.hidden=true
 menu.prepend(enter)
 const controls=el('div',menu)
 controls.id='tourControls';controls.hidden=true
 const audio=btn(controls,'Sound off',()=>{
   guide.sound(!guide.audio,true)
   if(guide.audio)narrate()
   sync()
 })
 audio.hidden=$('speak').hidden
 const play=btn(controls,'Pause',()=>{
   if(playing)playback(false)
   else if(arrived){playback(true);narrate()}
   else start(true)
 })
 btn(controls,'End tour',()=>stop())
 const card=el('section',body)
 card.id='roomTour';card.hidden=true
 card.setAttribute('aria-label','Guided room tour')
 const copy=el('div',card,null,'tourCopy')
 const ask=btn(copy,'',()=>{playback(false);guide.chat()})
 ask.setAttribute('aria-label','Ask your guide')
 ask.title='Ask your guide'
 ask.append($('host').querySelector('img').cloneNode())
 const story=el('div',copy)
 story.setAttribute('aria-live','polite')
 const topline=el('div',story,null,'tourTitle')
 const heading=el('h2',topline)
 const step=el('span',topline)
 const countLabel=el('span',topline)
 const description=el('p',story)
 const progress=concept?el('div',card,null,'routeLine'):null
 if(progress){
   progress.setAttribute('aria-hidden','true')
   for(const name of names)el('i',progress)
   copy.append(ask)
   ask.textContent='Ask me'
 }
 const bar=el('div',card,null,'tourActions')
 const previous=btn(bar,'‹',()=>move(-1))
 previous.setAttribute('aria-label','Previous room')
 const open=btn(bar,'Dashboard',()=>useRoom(true))
 const add=btn(bar,'',()=>useRoom(false))
 const next=btn(bar,'',()=>move(1))
 next.className='tourNext'

 function sync(){
   play.textContent=playing?'Pause':'Play'
   play.setAttribute('aria-label',playing?'Pause tour':'Play tour')
   audio.textContent=guide.audio?'Sound on':'Sound off'
   audio.setAttribute('aria-pressed',String(guide.audio))
   body.classList.toggle('touring',active()&&!immersed)
   body.classList.toggle('tourPaused',active()&&immersed)
   controls.hidden=card.hidden=!active()||immersed
   enter.hidden=active()?!immersed:nav.place!=='lane'
   enter.textContent=immersed?'Resume tour':'Guided tour'
 }
 function clear(){
   clearTimeout(timer);clearTimeout(statsTimer)
 }
 function report(attempt=0){
   clearTimeout(statsTimer)
   if(!active()||immersed)return
   const n=count(current())
   countLabel.textContent=n==null||concept&&!n?'':n+' saved'
   if(n==null&&attempt<20)statsTimer=setTimeout(()=>report(attempt+1),300)
 }
 function narrate(){
   if(active()&&arrived&&!immersed)guide.say(names[index]+'. '+description.textContent)
 }
 function playback(on){
   clearTimeout(timer)
   playing=on
   if(!on)guide.stop()
   sync()
   if(!playing||!arrived||immersed)return
   // Leave time to read each stop even on a silent tour, and never cut off
   // narration to advance. Opening chat or a native editor pauses the tour.
   function advance(){
     if(!playing||!active()||immersed)return
     if(document.hidden||$('page').open||!$('guide').hidden){playback(false);return}
     if(guide.speaking){timer=setTimeout(advance,500);return}
     move(1)
   }
   timer=setTimeout(advance,8800)
 }
 function visit(i){
   clear()
   const turn=++version
   const manual=!playing
   guide.hide()
   nav.free();nav.stop()
   index=i;immersed=arrived=false
   const key=current()
   const [action,text]=stops[key]
   heading.textContent=names[i]
   const example=demoLine?.(key)
   description.textContent=example||text
   step.textContent=(index+1)+' / '+names.length
   if(progress)Array.from(progress.children).forEach((mark,k)=>{mark.className=k===index?'here':k<index?'passed':''})
   countLabel.textContent=''
   add.textContent=example?'See entry':action
   open.textContent=key==='learning'?'Collection':key==='faith'?'Journal':'Dashboard'
   previous.disabled=index===0
   next.textContent=index===names.length-1?'Finish':'Next  ›'
   next.title=index===names.length-1?'Return to the tree':'Next room · '+names[index+1]
   sync()
   function landed(){
     if(version!==turn||immersed||arrived)return
     arrived=true
     report();playback(playing)
     if(playing||manual)narrate()
   }
   if(nav.place===key)landed()
   else nav.jump(key,landed)
   rooms.showDashboard(false)
   report()
 }
 function start(autoplay=!nav.reduced){
   if($('page').open)return
   playing=autoplay
   visit(active()?index:0)
 }
 function stop(){
   if(!active())return
   const wasOpen=immersed
   clear();version++;index=-1;playing=immersed=arrived=false
   guide.stop()
   sync()
   nav.stop()
   if(!wasOpen)rooms.showDashboard(true)
 }
 function move(delta){
   if(!active()||$('page').open)return
   if(index+delta>=names.length){
     guide.hide();stop()
     nav.jump('lane',()=>notify('You’re back at the tree. Ask me for a room any time.','All rooms',rooms.directory))
   }else visit(Math.max(0,index+delta))
 }
 function useRoom(show){
   const key=current()
   if(!key)return
   guide.hide();suspend()
   if(show)dashboard(key)
   else if(add.textContent==='See entry')seeExample(key)
   else act(key)
 }
 function suspend(){
   if(!active()||immersed)return
   clear();version++;immersed=true
   nav.stop();playback(false)
 }
 function room(key,busy){
   if(active()&&key!==current())stop()
   enter.hidden=busy||(active()?!immersed:key!=='lane')
 }
 function command(text){
   if(!active())return false
   const q=text.toLowerCase().trim().replace(/[.?!]+$/,'').replace(/^(?:please |can you |could you )/,'')
   if(roomMapRequest(q)){stop();return false}
   if(concept&&!immersed&&q===add.textContent.toLowerCase())useRoom(false)
   else if(concept&&!immersed&&q===open.textContent.toLowerCase())useRoom(true)
   else if(/^(next|skip)( room| stop)?$/.test(q))move(1)
   else if(/^(previous|back)( room| stop)?$/.test(q))move(-1)
   else if(/^(play|resume|continue)( the)?( tour)?$/.test(q))start(true)
   else if(/^(stop|end|exit|finish)( the)? tour$/.test(q)){guide.hide();stop()}
   else if(/^pause( the)?( tour)?$/.test(q)){guide.hide();playback(false)}
   else if(/^(?:(?:show|open)(?: me)? )?(?:the |my )?dashboard$/.test(q))useRoom(true)
   else if(q==='what can i do here'||q==='what is this room for')guide.chat(stops[current()][1])
   else return false
   return true
 }
 // Manual movement always wins. Esc returns control to the room without
 // propagating to the host, where a second Esc exits Memory Lane.
 window.addEventListener('keydown',e=>{
   if(!active()||immersed||e.defaultPrevented||$('page').open||$('roomWorkspace')?.open||!$('guide').hidden||e.ctrlKey||e.metaKey||e.altKey)return
   if(e.key==='Escape'){e.preventDefault();stop();return}
   if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
     e.preventDefault()
     if(!e.repeat)move(e.key==='ArrowRight'?1:-1)
   }else if(e.key==='Tab')playback(false)
   else if(['KeyW','KeyA','KeyS','KeyD','KeyF'].includes(e.code))suspend()
 },true)
 $('space').addEventListener('pointerdown',suspend,true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&active())playback(false)})
 window.addEventListener('pagehide',clear)
 return {start,room,command,stop,suspend,pause(){if(active()&&!immersed)playback(false)}}
}
