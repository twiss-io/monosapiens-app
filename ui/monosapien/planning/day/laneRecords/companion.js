import {companyFlow,previewSpeech,spokenReview} from './companyFlow.js'
import {captureReview} from './captureReview.js'
import {catalog,parseRoom,roomMapRequest} from './roomData.js'
import {suggestRoom,directRoom} from './roomDraft.js'
import {nativeVoice,askLocal,voiceLoop} from './voiceLoop.js'
import {localChats} from './localChats.js'
import {dashboardRequest} from './dashboardRequest.js'
import {noteRequest} from './boardData.js'
import {roomContext,listenOnly} from './roomContext.js'
const $=id=>document.getElementById(id)
export const embedded=window.parent!==window && /^https?:$/.test(location.protocol) && !document.documentElement.hasAttribute('data-demo')
const shared=nativeVoice&&!embedded?localChats(askLocal):null
export const post=data=>{
 if(embedded)parent.postMessage(data,location.origin)
 else if(data.type==='ms-lane:changed'&&data.room&&location.protocol==='file:'){
   // The offline preview uses full page navigation. Only carry room names.
   try{
     const last=(sessionStorage.getItem('lane.changed')||'').split(',').filter(Boolean)
     sessionStorage.setItem('lane.changed',[...new Set([data.room,...last])].slice(0,12).join(','))
   }catch{}
 }
}
const pending=new Map()
export function connectHost(){
 if(!embedded)return Promise.resolve(null)
 return new Promise(resolve=>{
   const timeout=setTimeout(()=>resolve({desktop:false}),12000)
   window.addEventListener('message',e=>{
     if(e.origin!==location.origin||e.source!==parent||!e.data)return
     const {type,id,text}=e.data
     if(type==='ms-lane:context'){clearTimeout(timeout);resolve(e.data)}
     if(type==='ms-lane:reply'&&typeof text==='string')pending.get(id)?.(text)
   })
   post({type:'ms-lane:ready'})
 })
}
export function askModel(text,guidance){
 if(!embedded)return Promise.resolve('Open the connected app for live conversation. Your draft is unchanged.')
 const id=crypto.randomUUID()
 return new Promise(resolve=>{
  const timer=setTimeout(()=>done('I haven’t received a reply. Check Chat before trying again.'),190000)
  const done=reply=>{clearTimeout(timer);pending.delete(id);resolve(reply)}
  pending.set(id,done)
  post({type:'ms-lane:ask',text,id,guidance})
 })
}
const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition
let active
export function finishVoice(){active?.finish()}
export function stopVoice(){
 const r=active;active=null
 r?.cancel()
}
// Keep interim speech ephemeral. A whole utterance is processed only once,
// after a speech pause or an explicit stop, never on a changing hypothesis.
export function dictate(button,done,error,live,timeout){
 if(active){active.finish();return}
 if(nativeVoice){
   const original=button.innerHTML
   const loop=voiceLoop({
     available:()=>button.isConnected&&!button.hidden,
     status:(phase,message)=>{
       if(phase==='off'){
         if(active===session)active=null
         button.innerHTML=original;button.setAttribute('aria-pressed','false');live?.('')
         if(message&&message!=='Voice off')error(message)
       }else{
         button.setAttribute('aria-pressed','true')
         if(live)live(message)
         else button.textContent=message
       }
     },
     submit:async text=>{loop.stop();done(text);return ''}
   })
   const session=active={finish:()=>loop.stop(),cancel:()=>loop.stop()}
   loop.toggle();return
 }
 if(!Recognition){error('This browser doesn’t support voice input. You can use keyboard dictation.');return}
 const r=new Recognition()
 r.lang='en-SG';r.interimResults=!!live;r.continuous=!!live;r.maxAlternatives=1
 const original=button.innerHTML
 let silence,limit,deadline,words='',finished=false,interim=false
 function restore(){
   clearTimeout(silence);clearTimeout(limit);clearTimeout(deadline)
   if(active===session)active=null
   button.innerHTML=original;button.setAttribute('aria-pressed','false')
   live?.('')
 }
 function end(){
   if(finished)return
   finished=true;restore()
   if(interim)error('The microphone stopped before the final words came through. Please repeat that or type it.')
   else if(words)done(words)
   else error('I didn’t catch that. Try again or type.')
 }
 function finish(){
   if(finished||deadline)return
   deadline=setTimeout(end,650)
   try{r.stop()}catch{end()}
 }
 const session={finish,cancel(){
   if(finished)return
   finished=true;restore()
   try{r.abort()}catch{}
 }}
 active=session
 button.textContent='Stop';button.setAttribute('aria-pressed','true')
 r.onend=end
 r.onerror=e=>{
   if(finished)return
   session.cancel()
   if(e.error!=='aborted')error(e.error==='not-allowed'?'Microphone permission was declined. Type instead or enable the microphone.':e.error==='network'?'Speech recognition could not connect. Try keyboard dictation.':'I didn’t catch that. Try again or type.')
 }
 r.onresult=e=>{
   if(finished)return
   const chunks=Array.from(e.results)
   interim=chunks.some(c=>c.isFinal===false)
   words=chunks.map(c=>c[0]?.transcript?.trim()).filter(Boolean).join(' ')
   if(!live){end();return}
   live(words);clearTimeout(silence)
   silence=setTimeout(finish,chunks.every(c=>c.isFinal!==false)?1150:2500)
 }
 limit=setTimeout(finish,timeout||(live?45000:20000))
 try{r.start()}catch{session.cancel();error('Voice input isn’t available here. You can still type.')}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVoice()})

// An offline suggestion must show its reasoning and stay within the evidence.
export function nextStep(goal,items){
 const paths=[
 [/sales|deal|clos(e|ing)|revenue|clients?|pipeline|sell/i,'Customer discovery','Ask one prospect what made the problem urgent. Record their exact words before you pitch.','A lost deal can expose a mismatch between your pitch and what the buyer values.'],
 [/team|delegat|manager|leader|hire|hiring|people/i,'Delegation','Give one person a decision, its constraints and an outcome. Ask them to explain what they own.','You can test whether ownership is clear before adding another meeting.'],
 [/speak|present|communicat|pitch|story|writ/i,'Storytelling','Record a one-minute pitch. Ask one listener to repeat the decision you want them to make.','Their answer tells you what actually came across.'],
 [/cash|profit|margin|budget|financ/i,'Scenario planning','Compare two realistic forecasts and identify the one assumption that would change your decision.','You can see which number is worth verifying first.'],
 [/cod(e|ing)|program|software|automation|build|product|app\b/i,'Rapid prototyping','Put a rough prototype in front of one person. Observe where they get stuck before explaining it.','A small test exposes assumptions that a course alone cannot verify.'],
 [/study|learn|read|book|exam|master/i,'Active recall','Explain a chapter from memory tomorrow, then check the gaps against the book.','This tests which ideas you can use without your notes.']
 ]
 const match=paths.find(([pattern])=>pattern.test(goal))
 const latest=items.find(x=>x.skill)
 if(!match)return [latest?.skill||'Deliberate practice','Choose one small result for “'+goal+'”. Try it once this week and ask for feedback on what changed.',latest?'Your archive mentions '+latest.skill+'. A real attempt can show whether it helps this goal.':'A first attempt gives you a baseline before committing to a course.']
 const [,skill,experiment,why]=match
 const known=items.find(x=>x.skill?.toLowerCase().includes(skill.toLowerCase()))
 return [skill,experiment,known?'You already recorded “'+known.title+'”. Try applying it before buying another course.':why]
}
export function companion(nav,actions){
 const panel=$('guide'),host=$('host'),log=$('messages'),input=$('ask').querySelector('input')
 const speak=$('speak'),voice=$('voice')
 let audio=false,busy=false,last='',canAsk=false,spoken=false,followTimer,review
 let muted=false
 // A hands-free visit uses the same connected speech service as a room.
 // Never switch silently to a browser cloud speech recogniser on handoff.
 const conversation=voiceLoop({connected:embedded,
   available:()=>embedded&&!panel.hidden&&!document.hidden&&!input.value.trim(),
   status(state,error){
     voice.setAttribute('aria-pressed',String(state!=='off'))
     voice.setAttribute('aria-label',state==='off'?'Start voice':'Stop voice')
     draft.hidden=state==='off'&&!error||error==='Voice off'
     draft.textContent=error||''
   },
   async submit(text){
     const before=log.lastElementChild
     spoken=true
     await ask(text)
     const row=log.lastElementChild
     return row&&row!==before&&row.classList.contains('theirs')?row.textContent:''
   }
 })
 const clips=$('tourClips')?JSON.parse($('tourClips').content.textContent):null
 const roomVoice=voiceLoop({available:()=>!document.hidden&&(!panel.hidden||document.body.classList.contains('touring')),status:(state,error)=>{
   if(state==='off'&&error){
     sound(false)
     actions.notify('Voice paused. You can keep reading or turn sound back on.')
   }
 },submit:async()=>''})
 const draft=document.createElement('div')
 draft.className='speechDraft';draft.hidden=true;draft.setAttribute('aria-live','polite')
 $('ask').before(draft)
 function stop(){
   spoken=false;clearTimeout(followTimer);stopVoice();window.speechSynthesis?.cancel()
   if(conversation.active)conversation.stop()
   if(roomVoice.active)roomVoice.stop()
 }
 function listen(follow=false){
   if(embedded){
     if(conversation.active){conversation.stop();return}
     if(!busy&&!input.value.trim()){stop();conversation.toggle()}
     return
   }
   if(voice.getAttribute('aria-pressed')==='true'){active?.finish();return}
   stop()
   dictate(voice,t=>{
     if(input.value.trim()){input.value+=' '+t;return}
     spoken=true;sound(true);ask(t)
   },t=>{spoken=false;draft.hidden=false;draft.textContent=t},text=>{
     draft.hidden=!text
     const names=text&&previewSpeech(text,actions.rooms.entries(),actions.rooms.office.active())
     draft.textContent=text+(names?'\n'+names:'')
   },follow===true?12000:45000)
 }
 const flow=companyFlow({
   today:actions.today,db:actions.rooms.db,change:actions.rooms.refreshPortfolio,
   context:()=>({place:nav.place,company:actions.rooms.office.active()}),
   open:(room,cmd,company,place)=>{
     hide()
     if(nav.place!==room)nav.jump(room)
     actions.rooms.office.openCommand(cmd,company,place)
   },
   hide:()=>{review?.remove();review=null;stop()},
   show:result=>{
     const next=spoken&&result.follow
     spoken=false;review?.remove()
     if(panel.hidden)chat()
     const msg=line(result.message,false,next&&result.records?spokenReview(result.records):result.message)
     review=captureReview(log,result,t=>line(t),stop)
     if(result.records)msg.title='Choose a draft below to correct it before saving.'
     log.scrollTop=log.scrollHeight
     if(next){
       // One bounded follow-up turn, only for a spoken draft.
       let waited=0
       const again=()=>{
         if(review?.isConnected&&flow.pending&&!panel.hidden&&!document.hidden&&!input.value){
           if((roomVoice.active||window.speechSynthesis?.speaking)&&waited++<300){followTimer=setTimeout(again,160);return}
           listen(true)
         }
       }
       followTimer=setTimeout(again,400)
     }
   }
 })
 input.addEventListener('input',stop)
 function sound(on,choice=false){
   if(choice)muted=!on
   audio=on&&(nativeVoice||!!window.speechSynthesis)
   speak.textContent=audio?'Sound on':'Sound off'
   speak.setAttribute('aria-pressed',String(audio))
   if(!audio)window.speechSynthesis?.cancel()
   if(!audio&&roomVoice.active)roomVoice.stop()
 }
 function say(text){
   if(!audio||document.hidden||conversation.active)return
   const clip=clips&&document.body.classList.contains('touring')&&Object.hasOwn(clips,text)?clips[text]:undefined
   if(nativeVoice||clip){roomVoice.narrate(text,clip);return}
   speechSynthesis.cancel()
   const u=new SpeechSynthesisUtterance(text.slice(0,500))
   u.lang='en-SG';u.rate=.98
   speechSynthesis.speak(u)
 }
 function line(text,me=false,read=text){
   const el=document.createElement('p');el.className=me?'mine':'theirs'
   el.textContent=text;log.append(el)
   if(log.children.length>30)log.firstChild.remove()
   log.scrollTop=log.scrollHeight
   if(!me)say(read)
   return el
 }
 function hide(){
   panel.hidden=true;host.setAttribute('aria-expanded','false')
   document.body.classList.remove('talking');stop();flow.discard()
   window.speechSynthesis?.cancel()
 }
 let transit
 function guideTo(room,after){
   transit?.abort()
   const handoff=transit=conversation.active&&!document.hidden?new AbortController():null
   if(handoff){
     const cancel=()=>handoff.abort()
     for(const type of ['pointerdown','keydown','visibilitychange','pagehide'])
       window.addEventListener(type,cancel,{capture:true,signal:handoff.signal})
     const limit=setTimeout(cancel,20000)
     handoff.signal.addEventListener('abort',()=>clearTimeout(limit),{once:true})
   }
   hide()
   const arrived=()=>{
     after?.()
     if(!handoff||handoff.signal.aborted)return
     handoff.abort()
     actions.resumeVoice?.(room)
   }
   if(room===nav.place){arrived();return}
   if(room==='learning')nav.enter(arrived)
   else if(room==='faith')nav.goFaith(arrived)
   else if(catalog[room])nav.jump(room,arrived)
   else nav.leave(arrived)
 }
 const greeting={
   career:'Tell me about a company you started, a role you took on, or a milestone you want to reach.',
   work:'Which companies are you working on? Tell me their names and cities, or a decision you need to make.',
   lane:'Which room would you like to open? You can also ask for saved entries, like “Show my Career notes”.',
   learning:'Choose an empty frame. I’ll hang your certificate, or make a cover for a book you finished.',
   faith:'The journal beside the water holds your saved days. You can also sit here without recording anything.'
 }
 function chat(message){
   actions.pauseTour?.()
   nav.free();panel.hidden=false;host.setAttribute('aria-expanded','true')
   document.body.classList.add('talking')
   const room=nav.place
   if(message)line(message)
   else if(last!==room)line(actions.example?.(room)||(room==='lane'&&window.founderDemo?'What would you like to know about Sam’s week? Ask me about a person, a goal or a room.':greeting[room]||catalog[room].prompt))
   last=room
   const choices=catalog[room]?[[catalog[room].action,()=>actions.rooms.edit(room)],['View entries',()=>actions.rooms.browse(room)],['All rooms',actions.rooms.directory]]:
     room==='lane'?[['Room tour',actions.tour],['All rooms',actions.rooms.directory],['Daily reflection',()=>actions.reflect()]]:
     room==='learning'?[['Add a book',()=>actions.add('book')],['Next skill',actions.plan],['My collection',actions.library]]:
     [['Today’s reading',actions.reading],['Reflect',()=>actions.reflect()],['Meditate',actions.quiet]]
   $('suggest').replaceChildren()
   if(actions.example?.(room))choices[0]=['See entry',()=>{hide();actions.seeExample(room)}]
   if(room==='lane'&&window.founderDemo&&actions.example('people'))choices[2]=['What does Maya like?',()=>ask('What does Maya like?')]
   for(const [t,fn] of choices){
    const btn=document.createElement('button');btn.textContent=t;btn.onclick=fn;$('suggest').append(btn)
   }
   if(matchMedia('(pointer:fine)').matches)input.focus({preventScroll:true})
   log.scrollTop=log.scrollHeight
 }
 function route(text){
   const q=text.toLowerCase().trim().replace(/[.?!]+$/,'')
   if(nav.overview&&roomMapRequest(q)){
     hide();nav.overview();return true
   }
   if(/^(?:please )?(?:give me a tour|tour|show me around|guide me|(?:start |take |show me )?(?:a |the )?(?:guided |(?:memory lane|(?:the )?atrium) )?tour(?: of (?:(?:memory lane|(?:the )?atrium)|(?:all )?(?:12 |twelve )?rooms))?|tour (?:(?:memory lane|(?:the )?atrium)|(?:all )?(?:12 |twelve )?rooms))$/.test(q)){actions.tour();return true}
   if(/^(?:(?:show|open|list)(?: me)? )?(?:all |my )?(?:12 |twelve )?rooms$/.test(q)){actions.rooms.directory();return true}
   const request=parseRoom(text)
   if(request){
     if(request.action==='visit')guideTo(request.key)
     else if(request.action==='list')actions.rooms.browse(request.key)
     else actions.rooms.edit(request.key,request.text,null,directRoom(request,actions.today()))
     return true
   }
   const suggestion=suggestRoom(text,actions.today())
   if(suggestion){actions.rooms.edit(suggestion.pillar.toLowerCase(),text,null,suggestion);return true}
   if(/^(?:please |can you |could you )?(?:open |show me |take me to |go to |show |visit |bring me to |walk to |back to )?(?:the |my )?(learning|gallery|learning gallery|certificates?|certificate wall|faith|faith room|faith sanctuary|sanctuary|(?:memory lane|(?:the )?atrium)|courtyard)$/.test(q)){
    const dest=/faith|sanctuary/.test(q)?'faith':/courtyard|(?:memory lane|(?:the )?atrium)/.test(q)?'lane':'learning'
    if(nav.place===dest){line(greeting[dest]);return true}
    say(dest==='learning'?'Opening your gallery.':dest==='faith'?'Opening the sanctuary.':'Returning to the Atrium.')
    guideTo(dest);return true
   }
   const year=q.match(/\b(19\d\d|20\d\d|21\d\d)\b/)?.[1]
   const quarter=q.match(/\bq([1-4])\b/)?.[1]
   if(/^(?:(?:show|open|find|review|revisit|read)(?: me)? )?(?:my |the )?(?:\d{4} |q[1-4] )*(reflections|journal|archive|skills|books|certificates|learning|collection)(?: (?:in |from |for )?(?:\d{4}|q[1-4]|of))*$/.test(q)){
    const faith=/reflections|journal/.test(q)
    actions.browse(faith?'faith':'learning',year||'',quarter||'')
    return true
   }
   if(/^(?:(?:start|open|show me|write|add) )?(?:a |my |the )?(?:daily )?reflection$|^i want to reflect$|^reflect$/.test(q)){actions.reflect();return true}
   const journal=text.match(/^(?:daily reflection|reflect|journal|save (?:this|a) reflection)[:, ]+(.+)$/i)
   if(journal){actions.reflect(journal[1]);return true}
   if(/^(?:show me |read |start |open )?(?:my |a |the )?(?:daily |usual |today.s )?(prayer|quote|reading|thought|verse)$/.test(q)){actions.reading();return true}
   if(/^(?:start |i want to |let.s )?(?:a |my )?(?:\d+ minutes? )?(?:meditate|meditation|quiet time)(?: for \d+ minutes?)?$/.test(q)){actions.quiet();return true}
   const book=text.match(/^(?:i (?:just )?(?:finished(?: reading)?|read)|add (?:the )?book|finished reading)[: ]+(.+)$/i)
   if(book){actions.add('book',book[1]);return true}
   if(/^(?:add|hang|upload|frame|record) (?:my |a |the )?(?:certificate|book|course|skill|learning)$/.test(q)){actions.add(q.split(' ').pop());return true}
   if(!embedded&&/^(?:what (?:skill )?should i (?:learn|study|pursue) next|next skill|suggest a skill)$/.test(q)){actions.plan();return true}
   return false
 }
 async function ask(text){
   text=text.trim()
   if(!text||busy)return
   input.value='';line(text,true);draft.hidden=true
   if(listenOnly(text)){
     busy=true;spoken=false
     try{line(embedded?await askModel(text,roomContext(nav.place,text)):'I’m listening.')}
     finally{busy=false}
     return
   }
   if(!flow.pending&&actions.board){
     const note=noteRequest(text,actions.today?.()||new Date().toISOString().slice(0,10))
     if(note!==undefined){const voice=spoken;spoken=false;hide();actions.board(note,null,voice);return}
     const match=text.match(/^(?:(?:please|can you|could you) )?(?:(?:open|show|start|draw|use) (?:me )?(?:my |the |a )?)?(?:(?:miro|conversation|thought|white) ?board|mind ?map|map this out|board(?=$|[.!?:]))[,.!?:\s–-]*(.*)$/is)
     if(match){const voice=spoken;spoken=false;hide();actions.board(match[1],null,voice);return}
   }
   // Route explicit view commands before a company or saved-entry lookup.
   if(!flow.pending&&actions.expand){
     const request=dashboardRequest(text,nav.place)
     if(request){
       const voice=spoken;spoken=false;hide();actions.expand(request,voice);return
     }
   }
   // A tour command belongs to the room in view, even if a company was
   // selected earlier. Never interrupt a draft awaiting confirmation.
   if(!flow.pending&&actions.tourCommand?.(text)){spoken=false;return}
   busy=true
   const via=spoken?'voice':'hud'
   try{
     const request=!flow.pending&&actions.recall?.(text)
     if(request){
       const outcome=await request
       if(panel.hidden)return
       const result=line(outcome.message)
       for(const row of outcome.entries||[]){
         const link=document.createElement('button')
         link.type='button';link.className='guideLink'
         link.textContent=row.pillar+'  ·  '+row.title+'  ↗'
         link.onclick=()=>{hide();actions.followEntry(row)}
         result.append(link)
       }
       log.scrollTop=log.scrollHeight
       return
     }
     if(await flow.handle(text,spoken))return
   }
   catch(e){line(e.message);return}
   finally{busy=false;spoken=false}
   if(flow.pending){line('Say “save” to keep the draft or “discard” to clear it.');return}
   flow.forget()
   if(route(text))return
   if(!canAsk){line('This preview can guide the rooms and find entries. Try “Show my 2026 learning” or “Daily reflection”. Open the Atrium from the connected app for full chat.');return}
   busy=true;voice.disabled=!conversation.active;input.placeholder='You can prepare your next question…'
   const status=line('');status.classList.add('working');status.textContent='•••'
   try{
     const reply=shared?await shared.request('/api/chat','POST',{input:text,via})
       .then(answer=>answer.text).catch(()=> 'The local assistant is unavailable. Please try again.'):await askModel(text,actions.context(text))
     status.remove();line(reply)
     if(panel.hidden)actions.notify('Your guide replied.','Read',()=>chat())
   }finally{busy=false;voice.disabled=false;input.placeholder='Ask me anything…'}
 }
 $('ask').onsubmit=e=>{e.preventDefault();ask(input.value)}
 host.onclick=()=>panel.hidden?chat():hide()
 $('hideGuide').onclick=hide
 voice.onclick=listen
 $('quickMic').onclick=()=>{if(panel.hidden)chat();listen()}
 speak.hidden=!nativeVoice&&!window.speechSynthesis
 speak.onclick=()=>{sound(!audio,true);if(audio)say(log.lastElementChild?.textContent||'')}
 window.addEventListener('pagehide',hide)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
 return {chat,hide,say,guideTo,stop,sound,get audio(){return audio},
   resumeVoice(){if(!embedded||conversation.active||document.hidden||busy||input.value.trim())return
     if(panel.hidden)chat()
     listen()
   },
   get muted(){return muted},
   get speaking(){return roomVoice.active||!!window.speechSynthesis?.speaking},
   setup (ctx){
   canAsk=nativeVoice||!!ctx?.desktop
   $('guideName').textContent=ctx?.name||'Monosapiens'
   host.querySelector('span').textContent='Ask '+$('guideName').textContent
   host.title=host.querySelector('span').textContent
   host.setAttribute('aria-label',host.title)
   if(!canAsk)input.placeholder='Ask for a room or a year…'
 }}
}
