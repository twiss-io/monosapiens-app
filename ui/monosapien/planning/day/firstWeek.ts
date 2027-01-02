import {peopleQuestion} from './laneRecords/peopleProfile.js'
import {roomWindow} from './roomWindow'
import {weekChart} from './laneRecords/weekBrief.js'
import {openRecords} from './laneRecords/records.js'
import {openArchive} from './laneRecords/archive.js'
import {createDailyMemory,memoryQuestion} from './laneRecords/dailyMemory.js'
import {suggestRoom} from './laneRecords/roomDraft.js'
import {names} from './laneRecords/roomData.js'
import {nativeVoice,voiceLoop,askLocal} from './laneRecords/voiceLoop.js'

// The regular Main chat owns the draft, log, routing, keyboard and voice controls.
// Memory adds actions to a specific reply, never a second conversation surface.
export function createFirstWeek({host,field,dialog,local,turn,history,refresh,enterLane,laneRequest,
 available,react,today,api,showChat,say,settled,updated=()=>{}}:any){
 const style=document.createElement('style')
 style.textContent=[
 '.cockpit [data-act="memory-lane"][hidden]{display:none!important}',
 '.cockpit .dcTab[data-act="memory-lane"]{white-space:nowrap}',
 '.cockpit #desktop .liveDock:has([data-act="memory-lane"]:not([hidden])){grid-template-columns:repeat(5,minmax(0,1fr))}',
 '.mainComposer .resumeNote{grid-column:1/-1;justify-self:start;max-width:100%;min-height:36px;padding:6px 14px;border:1px solid #cbd2d94a;border-radius:22px;background:#c6cdd408;color:var(--pt-accent);font:inherit;font-size:14px;cursor:pointer}',
 '.wfLog article .laneActions{display:flex;flex-wrap:wrap;gap:9px;margin:12px 0 3px;align-items:center}',
 '.wfLog article .laneActions button,.mainComposer .laneVoice button{border:1px solid #cbd2d94a;border-radius:24px;padding:10px 16px;min-height:41px;font:inherit;font-size:14px;line-height:1.3;color:var(--pt-accent);background:#c6cdd408;cursor:pointer;max-width:100%;white-space:normal;overflow-wrap:anywhere;text-align:left}',
 '.wfLog article .laneActions .primary{background:var(--pt-face);color:var(--pt-ink);box-shadow:var(--pt-edge)}',
 '.wfLog article .laneActions button:hover,.mainComposer .laneVoice button:hover{border-color:var(--pt-accent)}',
 '.wfLog article .laneActions button:focus-visible,.mainComposer .laneVoice button:focus-visible{outline:2px solid var(--pt-accent);outline-offset:2px}',
 '.wfLog article .laneActions .laneLink{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:14px;border-radius:16px;width:100%;padding:13px 17px;background:linear-gradient(112deg,#afb6bd18,#d3dae105)}',
 '.wfLog article .laneLink span{font-size:12px;color:var(--pt-soft);letter-spacing:.035em;grid-column:1}',
 '.wfLog article .laneLink strong{font-size:15px;line-height:1.4;font-weight:500;color:var(--pt-light);margin-top:4px;grid-column:1}',
 '.wfLog article .laneLink:after{content:"↗";grid-area:1 / 2 / 3 / 3;font-size:18px}',
 '.wfLog .laneActions p{margin:0;width:100%;font-size:14px;color:var(--pt-light);white-space:pre-line}',
 '.weeklyChat details{width:100%;min-width:0;overflow-wrap:anywhere}.weeklyChat summary{cursor:pointer;line-height:1.4;padding:13px 0;color:var(--pt-accent)}.weeklyChat details button{margin-top:6px}',
 '.mainComposer .laneVoice{display:flex;gap:12px;align-items:center;justify-content:space-between;margin:0 0 9px;color:var(--pt-accent);font-size:14px;overflow-wrap:anywhere}',
 '.mainComposer .laneVoice button{flex-shrink:0}',
 '@media(min-width:981px) and (max-width:1370px){.cockpit #desktop.commandDeck[inert] .dcHeader nav,.cockpit .workspaceJump{gap:12px}.cockpit .workspaceJump .dcTab{font-size:13px}}'
 ].join('\n')
 document.head.append(style)
 const el=(parent,tag,text='',cls='')=>{
  const node=document.createElement(tag);node.textContent=text;node.className=cls;parent.append(node);return node
 }
 const button=(parent,label,fn,cls='')=>{
  const b=el(parent,'button',label,cls);b.type='button'
  b.onclick=e=>{e.preventDefault();e.stopPropagation();fn()}
  return b
 }
 let quickSaves=false
 let memory,seenKey='',last,reminder,epoch=0,pending,active=false,speaking=false,spoken,openingTimer,historySize=0
 let sessionTurns:any[]=[]
 let form:HTMLFormElement|null=null
 let statusText='',voiceOn=false
 const question='What’s one thing you’d like off your mind this week?'
 function reset(){
  epoch++;pause();cancelOpening();memory?.cancel();memory=null;form=null
  active=false;last=reminder=null;historySize=0;sessionTurns=[];delete host.dataset.weekMic
 }
 function prepare(ctx){
  const scope='lane.first.v1.'+(local?'browser':ctx.workspace||'desk')
  // Polling Overview must not replace an in-flight draft or its undo receipt.
  if(memory&&seenKey===scope)return
  if(memory)reset()
  const db=local?null:ctx
  quickSaves=false
  memory=createDailyMemory({rooms:openRecords(db),archive:openArchive(db),today,quickSaves:()=>quickSaves,canDiscuss:!local||nativeVoice})
  seenKey='lane.first.v1.'+(local?'browser':ctx.workspace||'desk')
  if(local&&nativeVoice)host.dataset.weekMic=''
 }
 function seen(){
  try{localStorage.setItem(seenKey,'seen');if(!local)localStorage.setItem('monosapiens.arrival.v1','seen')}catch{}
 }
 async function start(first,invite=true){
  if(local)try{
   if(sessionStorage.getItem('lane.returnChat')==='1'){
    sessionStorage.removeItem('lane.returnChat');showChat();return
   }
   if(document.documentElement.hasAttribute('data-demo'))return
  }catch{}
  const id=epoch
  let fresh=local||first
  try{if(localStorage.getItem(seenKey)==='seen')fresh=false}catch{}
  // Let the original type-anywhere shortcut focus the composer on the first
  // keystroke. Focusing on page load makes compact layouts hide their dock.
  try{
   const check=await memory.brief()
   if(id!==epoch||active||!dialog.hidden||!available()||field.value||last)return
   if(check)reminder=check
   if(check||(fresh&&invite))say(check?.message||question,'chat-main')
  }catch{if(id===epoch&&dialog.hidden)say('I couldn’t open your saved notes. Try again.','refresh')}
 }
 // An explicit tool command still uses the original navigation and editors.
 function handles(text){
  if(!memory||laneRequest(text))return false
  if(peopleQuestion(text)||local&&memoryQuestion(text,today()))return true
  if(memory.pending||last?.plan&&/^save|^review for career/i.test(text))return true
  if(/^(?:review my week|what does .+ like|what did I save|show my .+ notes|remember that|save in |undo my last save)/i.test(text))return true
  if(local&&nativeVoice&&/\b(?:90|ninety)[ -]?days?\b/i.test(text))return true
  if(local&&!nativeVoice&&/^(?:save |add |file |log |keep |reflect(?:ion)?[:,]|journal[:,])/i.test(text))return false
  return !!suggestRoom(text,today())||/^(?:i (?:learnt|learned|slept|meditated|prayed|need to protect|want to protect)|(?:my )?energy |i['’]m grateful|(?:daily |my )?reflection[:,])/i.test(text)
 }
 function cancelOpening(){clearTimeout(openingTimer);pending=null}
 function open(text){
  if(!memory||!available()||!dialog.hidden||active||pending)return false
  pending={text}
  openingTimer=setTimeout(cancelOpening,15000)
  showChat()
  return true
 }
 // The desktop vault stores entries directly. These local confirmations are
 // session-only on connected desktops. Never submit them as extra AI requests.
 async function chatApi(...args){
  const response=await api(...args)
  if(local||args[0]!=='/api/chats/main/messages'||!memory||!Array.isArray(response.messages))return response
  historySize=response.messages.length
  if(!sessionTurns.length)return response
  const messages=[...response.messages]
  for(const {at,pair} of [...sessionTurns].reverse())messages.splice(at,0,...pair)
  return {...response,messages}
 }
 function input(){return form?.querySelector('textarea')}
 function submit(text,voice=false){
  const box=input()
  if(!form?.isConnected||dialog.hidden||!box||!available()||active||box.value.trim())return false
  if(!voice)pause()
  box.value=text
  box.dispatchEvent(new Event('input',{bubbles:true}))
  form.requestSubmit()
  return true
 }
 function decorate(log,items){
  const articles=Array.from(log.querySelectorAll(':scope > article')) as HTMLElement[]
  const offset=items.length-articles.length
  articles.forEach((article,j)=>{
   const index=offset+j,m=items[index]
   if(!m||m.role!=='assistant')return
   // Keep the destination in view during the write, even as the pending user turn is appended.
   const submitting=last?.preview&&index===items.length-2&&items[index+1]?.role==='user'
   const live=(index===items.length-1||submitting)&&last?.message===m.content?last:null
   const row=article.querySelector('.laneActions')
   if(row&&row.hasAttribute('data-live')===!!live)return
   row?.remove()
   const links=m.links||live?.entries?.filter(v=>v.id)||[]
   if(!links.length&&!live?.actions?.length&&!live?.entries?.length)return
   const buttons=el(article,'div','','laneActions')
   if(live)buttons.dataset.live=''
   let moreRecords
   if(live?.week){
    buttons.classList.add('filingGlass','weeklyChat')
    const header=el(buttons,'strong','Weekly review','filingHead')
    weekChart(buttons,live.week)
    // The message above already states the lead decision. Keep the receipts
    // and the rest of the meeting in reach, without a second wall of text.
    const [, ...rest]=live.decisions||[]
    if(rest.length||links.length>2){
     moreRecords=el(buttons,'details')
     el(moreRecords,'summary',rest.length?'Full agenda and records':'More records')
     for(const point of rest){
      const line=el(moreRecords,'p','','weekDecision')
      el(line,'strong',point.label)
      el(line,'span',point.text)
     }
    }
    if(live.pillarCount)el(header,'small',live.pillarCount+(live.pillarCount===1?' pillar':' pillars'))
   }else if(live?.preview?.length){
    buttons.classList.add('filingGlass')
    const banner=el(buttons,'div','','filingHead')
    el(banner,'span','Review before saving')
    el(banner,'small','Draft').setAttribute('role','status')
    const contents=el(buttons,'div','','filingContents')
    for(const item of live.preview){
     const piece=el(contents,'section')
     if(item===live.preview[0])roomWindow(piece,item.pillar,'draft',item.title)
     else{el(piece,'div','Atrium  ›  '+item.pillar,'filingDestination');el(piece,'strong',item.title)}
     const fields=el(piece,'dl')
     for(const [k,v] of item.details){el(fields,'dt',k);el(fields,'dd',String(v))}
    }
    const editor=el(buttons,'div','','filingEdit')
    editor.hidden=true
    const field=(text)=>{const label=el(editor,'label',text);const box=document.createElement('input');box.autocomplete='off';label.append(box);return box}
    const before=field('Original words'),after=field('Replace with')
    const apply=()=>{
     if(!before.value.trim()||!after.value.trim()){(!before.value.trim()?before:after).focus();return}
     if(!submit('Change '+before.value.trim()+' to '+after.value.trim()))input()?.focus()
    }
    button(editor,'Update draft',apply)
    editor.addEventListener('keydown',event=>{
     if(event.key==='Enter'){event.preventDefault();event.stopPropagation();if(event.target===before)after.focus();else apply()}
    })
    const toggle=button(buttons,'Change',()=>{
     if(active||last!==live)return
     editor.hidden=!editor.hidden
     toggle.textContent=editor.hidden?'Change':'Cancel edit'
     buttons.querySelectorAll('button.primary,button[data-file]').forEach(b=>{b.hidden=!editor.hidden})
     if(!editor.hidden){before.focus();editor.scrollIntoView({block:'nearest'})}
    },'filingChange')
   }else if(live?.saved&&links.length){
    buttons.classList.add('filingGlass','filingSaved')
    const banner=el(buttons,'div','','filingHead')
    el(banner,'span','Open record')
    el(banner,'small','✓ Saved').setAttribute('role','status')
   }else if(!links.length&&live?.entries?.length>1){
    for(const e of live.entries)el(buttons,'p',e.pillar+' · '+e.title+(e.detail?'\n'+e.detail:''))
   }
   for(const dest of links){
    if(!names.includes(dest?.pillar)||!dest?.id)continue
    const b=button(moreRecords&&links.indexOf(dest)>=2?moreRecords:buttons,'',()=>{
     if(!active){pause();enterLane(dest.pillar.toLowerCase(),'',dest)}
    },'laneLink')
    const title=dest.title||'Daily reflection'
    if(live?.saved&&dest===links[0])roomWindow(b,dest.pillar,'saved',title)
    else{el(b,'span','Atrium  ›  '+dest.pillar);el(b,'strong',title)}
    b.setAttribute('aria-label','Open in '+dest.pillar+' · '+title)
   }
   if(live?.quickOption||quickSaves&&live?.saved&&links.some(l=>l.pillar==='People')){
    const option=el(buttons,'label','','interestOption')
    const toggle=document.createElement('input')
    toggle.type='checkbox';toggle.checked=quickSaves
    toggle.onchange=()=>{if(live===last)quickSaves=toggle.checked}
    option.append(toggle,'Quick saves this session for “Remember that…” when a known contact has no interests yet.')
   }
   for(const action of live?.actions||[])button(buttons,action,()=>{
    if(last!==live||active)return
    if(!submit(action))input()?.focus()
   },/^(Save(?! without)|Review for|Mark reviewed)/.test(action)?'primary':'').toggleAttribute('data-file',/^Save/.test(action))
  })
 }
 function draftControl(){
  if(!form?.isConnected)return
  form.querySelector('.resumeNote')?.remove()
  if(!memory?.paused||voiceOn)return
  const chip=button(form,'Resume draft',()=>{if(!active&&!input()?.value.trim())submit('Resume draft')},'resumeNote')
  form.prepend(chip)
 }
 function pauseDraft(){
  if(active)return
  memory?.pauseDraft()
  draftControl()
 }
 function mount(original,root,initial,updateLog){
  form=root.querySelector('.mainComposer')
  const log=root.querySelector('.wfLog')
  let items=initial
  decorate(log,items)
  original.mount(root,initial,next=>{items=next;updateLog(items);decorate(log,items)})
  if(!memory)return
  // The directory adds older pages directly, outside the live send cycle.
  const logChanges=new MutationObserver(()=>decorate(log,items))
  logChanges.observe(log,{childList:true})
  const scope=form
  const leave=new MutationObserver(()=>{
   if(scope?.isConnected&&!dialog.hidden)return
   logChanges.disconnect();leave.disconnect()
   if(scope===form){pause();form=null}
  })
  leave.observe(dialog,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']})
  input()?.addEventListener('input',ev=>{if(ev.isTrusted)pause()})
  showVoice();draftControl()
  if(reminder&&!last){
   const check=el(form,'div','','chatGuide laneReminder')
   el(check,'p',reminder.message)
   for(const act of reminder.actions)button(check,act,()=>{if(submit(act))check.remove()})
  }
  const request=pending;cancelOpening()
  if(request)queueMicrotask(()=>{
   const box=input()
   if(scope!==form||!scope?.isConnected||dialog.hidden||!box||!available()||box.value.trim()!==request.text)return
   scope.requestSubmit()
  })
 }

 async function send(text,fallback){
  if(!memory)return fallback()
  const id=epoch,voice=spoken,via=voice?'voice':'hud'
  const current=form
  spoken=null
  active=true
  seen()
  form?.querySelector('.laneReminder')?.remove()
  reminder=null
  let result
  try{
   if(last?.plan&&!memory.pending&&voice&&/^(?:yes(?: please)?|keep it|save(?: it| this| the plan| this plan)?)[.!?]*$/i.test(text)){
    result=await memory.keepPlan(last.plan,last.message)
   }else if(last?.plan&&!memory.pending&&/^(?:save(?: it| this| the plan| this plan)?|review for career)[.!?]*$/i.test(text)){
    result=memory.plan(last.plan,last.message)
   }else if(local&&!nativeVoice&&!last&&!memory.pending&&/^(?:i[’']?m not sure|not sure|i (?:don't|don’t|do not) know)[.?!]*$/i.test(text)){
    result={message:'Tell me one thing you’d like me to remember about someone. For example, “Maya loves spicy noodles.”'}
   }else if(local&&!memory.pending&&/^(?:my name is|call me) [\p{L}][\p{L} ’'-]{0,38}[.!]?$/iu.test(text)){
    const name=text.replace(/^(?:my name is|call me) /i,'').replace(/[.!]$/,'').trim()
    localStorage.setItem('lane.nickname',name);void refresh()
    result={message:'Good to meet you, '+name+'. '+question}
   }else{
    const pendingCard=dialog.querySelector<HTMLElement>('.filingGlass[data-live]')
    const state=pendingCard?.querySelector<HTMLElement>('.filingHead small')
    if(state&&last?.preview){
     state.textContent=/^(save|file|confirm|yes|keep|go ahead)\b/i.test(text)?'Saving…':'Updating…'
     pendingCard.setAttribute('aria-busy','true')
    }
    react('think')
    try{result=await memory.handle(text,{voice:!!voice})}finally{
     pendingCard?.removeAttribute('aria-busy')
     if(id===epoch)react('idle')
    }
    if(state?.isConnected&&last?.preview)state.textContent=result?.saved?'Saved':result?.preview?'Draft':'Closed'
   }
   if(id!==epoch)return
   if(!result&&memory.pending)result={...last,message:'Your draft is still here. Say “save”, “discard” or tell me what to change.'}
   if(!result&&local&&nativeVoice){
    const line=await askLocal(text,await history())
    const plan=/\bcareer\b/i.test(text)&&/\b(?:90|ninety)[ -]?days?\b/i.test(text)&&/\b(?:plan|roadmap|strategy)\b/i.test(text)&&/\b60\b/.test(line)
    result={message:line,...(plan?{plan:'Career',actions:['Review for Career']}:{})}
   }
   if(!result){
    last=null;active=false
    return await fallback()
   }
   if(id!==epoch)return
   last=result
   const links=(result.entries||[]).filter(r=>r.id).map(({pillar,id,title})=>({pillar,id,title:title||'Daily reflection'}))
   if(local)await turn(text,result.message,'main',via,[],links)
   else{
    const ts=new Date().toISOString()
    sessionTurns.push({at:historySize,pair:[{role:'user',content:text,via,ts},{role:'assistant',content:result.message,via,ts,links}]})
   }
   if(result.saved){
    if(result.entries?.length)updated(result.entries.map(r=>r.pillar.toLowerCase()))
    void refresh()
   }
   react(result.saved||result.preview?'confirm':'idle')
   return result.message
  }catch{
   if(id!==epoch)return
   return result?.message||'I couldn’t get a reply. Check the connection and try again.'
  }finally{
   if(id===epoch){active=false;draftControl()}
   if(current!==form&&form?.isConnected&&id===epoch)settled()
   voice?.(readback(result))
  }
 }
 function readback(result){
  if(result?.spoken)return result.spoken
  const text=result?.message||''
  // Keep a complete transcript, but don't narrate dates and navigation labels.
  if(result?.saved&&result.entries?.length)return text.split(/\.\s/)[0].replace(/\.$/,'')+'.'
  if(result?.plan)return 'Your plan is ready. '+text.split('\n')[0].replace(/[*#]/g,'')+' Shall I keep the plan in Career?'
  if(result?.entries?.length===1){
   const row=result.entries[0]
   if(text.startsWith('On ')&&row.pillar==='People')return text.replace(/^On .+?, you noted /,'')
   if(result.actions?.[0]==='Save'&&!/couldn’t|nothing saved/i.test(text)){
    const description=['People','Faith'].includes(row.pillar)?row.detail.split(' · ').slice(1).join(' '):''
    const due=row.detail.match(/Review (\d{1,2} [A-Z][a-z]{2} \d{4})/)
    const check=result.actions.includes('Save without check-in')
    return (description&&description.length<65?description:row.title)+(due?', by '+due[1]:'')+'. Save in '+row.pillar+(check?' and check back tomorrow':'')+'?'
   }
  }
  return text
 }
 function showVoice(){
  if(!form||!local)return
  form.querySelector('.laneVoice')?.remove()
  if(!voiceOn&&!statusText)return
  const row=el(form,'div','','laneVoice')
  form.prepend(row)
  el(row,'span',statusText).setAttribute('role','status')
  button(row,voiceOn?'Stop voice':'Dismiss',()=>{if(voiceOn)pause();else{statusText='';showVoice()}})
 }
 const loop=voiceLoop({
  available:()=>available()&&!document.hidden&&(dialog.hidden||!!form?.isConnected||speaking),
  status(state,text=''){
   statusText=state==='working'?'Working on your reply…':text;voiceOn=state!=='off'
   host.dataset.weekState=state
   showVoice();draftControl()
  },
  submit:text=>new Promise<string>(resolve=>{
   const dest=laneRequest(text)
   if(dest){pause();enterLane(dest);resolve('');return}
   spoken=resolve
   if(!submit(text,true)||spoken){spoken=null;resolve('')}
  })
 })
 function pause(){
  speaking=false
  if(loop.active)loop.stop()
  spoken?.('');spoken=null
 }
 document.addEventListener('click',ev=>{
  const target=(ev.target as Element).closest('#dcSpeak,.mainComposer [data-voice]')
  if(!target||!local||!memory||field.value.trim()||(!nativeVoice&&target.id==='dcSpeak'))return
  if(!available())return
  ev.stopImmediatePropagation();ev.preventDefault()
  if(loop.active){pause();return}
  if(active)return
  speaking=true
  if(dialog.hidden)showChat()
  loop.toggle()
 },true)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 window.addEventListener('pagehide',pause)
 new MutationObserver(()=>{if(dialog.hidden){cancelOpening();pause()}}).observe(dialog,{attributes:true,attributeFilter:['hidden']})
 return {prepare,start,reset,open,handles,chatApi,mount,send,pauseDraft,draftPillar:()=>memory?.draftPillar,busy:()=>active}
}
