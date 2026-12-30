import {voiceLoop} from './voiceLoop.js'
import {catalog,parseRoom} from './roomData.js'
import {suggestRoom,directRoom} from './roomDraft.js'
import {dashboardRequest} from './dashboardRequest.js'
import {stopVoice,askModel} from './companion.js'
import {roomContext,listenOnly} from './roomContext.js'
import {reviewCommand,reviewContext} from './roomReview.js'

const $=id=>document.getElementById(id)
const clean=s=>s.trim().replace(/[.!]+$/,'').replace(/\s+/g,' ').replace(/^please /i,'')
const norm=s=>clean(s).normalize('NFKC').toLowerCase()
const path={
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',
 stop:'M7 7h10v10H7Z',send:'M5 11l7-7 7 7m-7-6v15',add:'M5 12h14M12 5v14',edit:'M5 15l11-11 4 4-11 11-5 1zM14 6l4 4'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path[k]+'"/></svg>'
const labels={title:'title|name|goal|headline',text:'notes?|details|description',reflection:'reflection|thought',hours:'sleep|sleep hours',amount:'savings|amount saved',favourite:'favorite dish|favourite dish',step:'next step',group:'relationship',next:'follow up',minutes:'length|duration',to:'recipient',review:'review date'}
const save=/^(?:yes,? )?(?:save|save (?:it|this|changes|the changes|reflection)|confirm save)$/i
const edit=/^(?:edit|change|update|revise)(?: (?:it|this|that|this entry|this record|reflection))?$/i
const adding=/^(?:add|note|log|record|save|remember|reflect|journal|write down)(?: (?:this|a note|an entry|a reflection))?(?:[,: ]+|$)/i
const digits='zero one two three four five six seven eight nine ten eleven twelve'.split(' ')
function number(value){
 const index=digits.indexOf(value.toLowerCase())
 return index===-1?value:String(index)
}
// Speech recognition often spells out short numbers. Don't guess a unit or
// resolve homophones, and never rewrite words in a person's name or a note.
function measurements(key,text){
 if(key!=='health')return text
 return text.replace(/\b(slept|sleep for) (\w+) (hours?)/ig,(_,start,n,unit)=>start+' '+number(n)+' '+unit)
   .replace(/\b(energy(?: is| was| at)?) (\w+) (?:out of|over) (?:ten|10)\b/ig,(_,start,n)=>start+' '+number(n)+'/10')
}

// Only touch one named field on the open form. Native form validation, the
// record version and the existing confirmation path remain authoritative.
function applyField(form,key,words,today){
 const values=key==='faith'?[['reflection','Reflection']]:[
    ['title',catalog[key].label],['text','Note'],['date','Date'],...catalog[key].fields]
 const text=clean(words).replace(/^(?:change|update|set|replace|make|correct|edit) (?:my |the )?/i,'')
 const aliases=values.flatMap(([name,label])=>[
   name.replace(/[A-Z]/g,c=>' '+c.toLowerCase()),label.split(' · ')[0],...(labels[name]||'').split('|')
 ].filter(Boolean).map(a=>[a.toLowerCase(),name,label]))
 const match=aliases.sort((a,b)=>b[0].length-a[0].length).find(([a])=>text.toLowerCase().startsWith(a+' ')||text.toLowerCase().startsWith(a+':'))
 let field,value,title
 if(match){
   const [a,name,label]=match
   field=form.elements.namedItem(name)
   value=text.slice(a.length).trim().replace(/^[: ,]+/,'').replace(/^(?:to|is|with) /i,'')
   title=label.split(' · ')[0]
 }else if(/^append |^add (?:to )?(?:my )?(?:notes?|reflection)[:, ]/i.test(words)){
   field=form.elements.namedItem(key==='faith'?'reflection':'text')
   value=[field.value,words.replace(/^append |^add (?:to )?(?:my )?(?:notes?|reflection)[:, ]+/i,'')].filter(Boolean).join(' ')
   title=key==='faith'?'Reflection':'Note'
 }else if(!words.includes('?')&&key==='faith'&&!form.elements.reflection.value.trim()){
   field=form.elements.reflection;value=words;title='Reflection'
 }else if(!words.includes('?')&&key!=='faith'&&!form.elements.title.value.trim()){
   field=form.elements.title;value=words;title='Title'
 }else return key==='faith'?'Say “change reflection to…” or “append…”':'Name a field, like “change title to…” or “add a note…”'
 if(!field||!value)return 'Which value should I use?'
 if(field.type==='select-one'){
    value=Array.from(field.options).find(o=>norm(o.value)===norm(value))?.value
 }else if(field.type==='number'){
    if(field.name==='energy')value=value.replace(/(?: out of (?:ten|10)|\s*\/\s*10)$/i,'')
    if(['hours','hoursTogether'].includes(field.name))value=value.replace(/ hours?$/i,'')
    if(['minutes','duration'].includes(field.name))value=value.replace(/ minutes?$/i,'')
    value=number(value).replace(/^(\d{1,3}(?:,\d{3})+)(\.\d+)?$/,m=>m.replaceAll(',',''))
 }else if(field.type==='date'&&/^(?:today|tomorrow|yesterday)$/i.test(value)){
    const offset={today:0,yesterday:-1,tomorrow:1}[value.toLowerCase()]
    value=new Date(Date.parse(today)+offset*86400000).toISOString().slice(0,10)
 }else if(field.type==='time'){
    const m=value.match(/^(\d{1,2})(?::(\d\d))? *(am|pm)$/i)
    if(m&&+m[1]>0&&+m[1]<13)value=String(+m[1]%12+(/p/i.test(m[3])?12:0)).padStart(2,'0')+':'+(m[2]||'00')
 }
 const previous=field.value
 field.value=value||''
 const ok=field.value&&field.validity.valid&&(field.maxLength===undefined||field.maxLength<0||field.value.length<=field.maxLength)
 field.closest('details')?.setAttribute('open','')
 field.scrollIntoView({block:'center'})
 if(!ok){field.value=previous;return 'Please check '+title+'. I left the value unchanged.'}
 field.dispatchEvent(new Event('input',{bubbles:true}))
 return title+' updated in the draft. Say “save it” when ready.'
}

export function roomDesk({rooms,workspace,expand,today,reflect,detail,entries,embedded,el,btn,open,viewCommand}){
 const body=document.body,page=$('page'),sheet=$('roomWorkspace')
 const root=el('section',body);root.id='roomDesk';root.hidden=true
 const message=el('div',root,null,'rdMessage');message.hidden=true
 const reply=el('span',message);reply.setAttribute('role','status')
 const close=btn(message,'×',()=>tell(''))
 close.setAttribute('aria-label','Dismiss message')
 const strip=el('form',root,null,'rdStrip')
 const portrait=btn(strip,'',()=>{
   if(page.open||body.classList.contains('roomInsights')&&!workspace.open){input.focus();return}
   if(workspace.open){stop();workspace.collapseAssistant();return}
   chat()
 },'rdPortrait')
 portrait.append($('host').querySelector('img').cloneNode())
 const input=el('input',strip)
 input.autocomplete='off';input.maxLength=2400;input.id='roomAsk'
 const plus=btn(strip,'',()=>{stop();if(editButton)editButton.click();else void add('')})
 const mic=btn(strip,'',()=>{if(input.value.trim())send();else{stopVoice();voice.toggle()}},'rdMic')
 mic.id='roomTalk'
 let key='',form,editButton,selected,savedId,phase='off',working=false
 const voice=voiceLoop({connected:!!embedded,available:()=>!root.hidden&&open()===key,submit:run,
   status(state,line){
     phase=state;root.dataset.voice=state
     if(state==='off'&&line&&line!=='Voice off')tell(line)
     refresh()
   }})
 function stop(){if(voice.active)voice.stop()}
 function tell(line){reply.textContent=line;message.hidden=!line;return line}
 function title(button,text){button.title=text;button.setAttribute('aria-label',text)}
 function refresh(){
   const writing=!!input.value.trim(),name=catalog[key]?.name||'Faith'
   title(portrait,page.open?'Type a message':workspace.open?'Back to records':body.classList.contains('roomInsights')?'Type a message':'Open chat')
   input.placeholder=({starting:'Opening mic…',listening:'Listening…',recognising:'Transcribing…',reply:'Preparing voice…',working:'Working…',speaking:'Speaking…'})[phase]||
     (matchMedia('(max-width:480px)').matches&&page.open?(form||editButton?'Edit here…':'Ask here…'):
       form?'Change a field or save…':editButton?'Edit this entry…':'Ask about '+name+'…')
   input.setAttribute('aria-label','Ask Monosapiens in '+name)
   title(mic,writing?'Send':voice.active?'Stop voice':'Talk to Monosapiens')
   mic.innerHTML=icon(writing?'send':voice.active?'stop':'mic')
   mic.setAttribute('aria-pressed',String(voice.active))
   mic.disabled=working&&!voice.active
   plus.hidden=!!form||page.open&&!editButton||workspace.open&&!page.open
   plus.disabled=working
   title(plus,editButton?'Edit this entry':catalog[key]?.action||'Write a reflection')
   plus.innerHTML=icon(editButton?'edit':'add')
 }
 function show(){
   const next=open()||''
   const head=page.querySelector('.bar small')?.textContent.trim().split(/\s*\/\s*/)[0]?.toLowerCase()
   const inside=!!next&&page.open&&head===next&&!$('confirmDismiss')
   const candidate=inside&&page.querySelector('.body form.stack')
   const editor=candidate?.saveFromVoice&&(candidate.elements.title||candidate.elements.reflection)?candidate:null
   const button=inside&&[...page.querySelectorAll('.body>button')].find(b=>/^(?:Edit entry|Update savings or goal|Edit reflection)$/.test(b.textContent))
   const row=inside&&page.querySelector('.body')?.roomRecord
   const inPage=!!(editor||button||row)
   const dock=workspace.open&&sheet.classList.contains('wsDiscuss')&&sheet.querySelector('.wsBottom')
   const visible=!!next&&!document.hidden&&!body.matches('.talking,.touring,.looking,.resting,.overview,.hasWindows,.meditating')&&
     !document.querySelector('dialog[open]:not(#page,#roomWorkspace)')&&
     (page.open?inPage:workspace.open?!!dock:body.matches('.roomExplore,.roomInsights'))
   if(next!==key){savedId=null;stop()}
   if(!visible&&!working)stop()
   if(next!==key||form!==editor||editButton!==button||selected!==row||!visible){
     if(!working&&(!visible||next!==key))stop()
     input.value='';tell('')
   }
   key=next;form=editor;editButton=button;selected=row
   const where=inPage?page:dock||body
   if(root.parentElement!==where)where.append(root)
   root.hidden=!visible
   body.classList.toggle('rdActive',visible&&!inPage)
   if(visible)refresh()
 }
 function chat(text){
   stop()
   if($('guide').hidden)$('host').click()
   if(text){
     const ask=$('ask'),box=ask.querySelector('input')
     if(box.value.trim())return
     box.value=text;ask.requestSubmit()
   }
 }
 async function add(text,proposal){
   if(!key||page.open||open()!==key)return ''
   if(key==='faith')await reflect(text)
   else rooms.edit(key,text,null,proposal)
   show()
   if(!form)return ''
   return text?'Check the draft. Say “save it” or tell me what to change.':key==='faith'?'What stayed with you today?':catalog[key].prompt
 }
 async function command(line){
   const text=clean(line)
   const name=catalog[key]?.name||'Faith'
   const discuss=async()=>{
     if(!embedded)return listenOnly(line)?'I’m listening.':'Live conversation needs the connected app. Your draft is unchanged.'
     const here=selected,editor=form,origin=key,active=workspace.current
     const draft=editor?Object.fromEntries(new FormData(editor)):undefined
     const review=reviewContext(key,true)
     const rows=review?.rows||rooms.entries()
     const record=here||review?.selected||(!editor&&(workspace.open?active:savedId&&key!=='finance'&&rows.find(r=>r.pillar===name&&r.id===savedId)))
     tell('Thinking…')
     const answer=await askModel(line,roomContext(key,line,{selected:record,draft,rows,period:workspace.period,review:!!review}))
     return key===origin&&here===selected&&editor===form&&active?.id===workspace.current?.id&&!root.hidden?answer:''
   }
   if(listenOnly(line))return discuss()
   if(save.test(text)){
     if(!form)return 'Open a draft first.'
     if(!form.reportValidity())return 'Please check the highlighted field.'
     const saved=await form.saveFromVoice()
     return saved?'Saved in '+name+'.':form?.querySelector('[role=alert]')?.textContent||'Please check your draft.'
   }
   const current=page.open?selected:workspace.current
   const review=await reviewCommand({text,key,rooms,workspace,entries,expand,today,form,editButton,current})
   if(review!==undefined)return review
   if(!page.open&&workspace.tryCommand(line))return ''
   const question=/^(?:(?:please|can you|could you|would you) )?(?:how|what|when|why|where|which|who|compare|analyse|analyze|help|tell|advise|explain|challenge|suggest|should|is|are|do|did|does|am|could|can)\b/i.test(text)||line.includes('?')
   if(page.open){
     if(/^(?:cancel|discard|close|go back)$/.test(norm(text))){stop();page.querySelector('.bar .close').click();return ''}
     if(question)return discuss()
     if(editButton){
       if(!edit.test(text)&&!/^(?:edit|change|set|update|replace|append|add (?:to )?(?:my )?(?:notes?|reflection)) /i.test(text))return discuss()
       if(editButton.disabled)return 'This entry cannot be edited right now.'
       await editButton.onclick()
       show()
       if(edit.test(text)||!form)return 'Which field should I change?'
     }
     if(form)return applyField(form,key,line,today())
     return discuss()
   }
   const view=viewCommand?.(text)
   if(view!==undefined)return view
   const request=dashboardRequest(text,key)
   if(request||/^(?:(?:open|show|view) (?:my |all )?)?(?:records|entries|history|collection)$/i.test(text)){
     if(!embedded||request?.room&&request.room!==key)stop()
     expand(request||{room:key});return ''
   }
   if(edit.test(text)||/^(?:edit|update|change) /i.test(text)){
     if(workspace.open){
       if(!current||current.readOnly)return 'Choose an editable record first.'
       if(key==='faith')await detail(current)
       else rooms.detail(current)
       show()
       return command(line)
     }
     if(key==='faith'){
       const row=entries().find(r=>r.date===today())
       if(!row)return 'Choose a reflection from your journal first.'
       await detail(row)
       show()
       if(!editButton)return 'Open a reflection to change it.'
       return command(line)
     }
     const row=savedId&&rooms.entries().find(r=>r.id===savedId&&r.pillar===name&&!r.readOnly)
     if(!row||key==='finance')return 'Open the record you want to change, then choose Edit.'
     rooms.edit(key,'',row);show()
     if(form&&!edit.test(text))return applyField(form,key,line,today())
     return 'Which field should I change?'
   }
   if(question&&embedded)return discuss()
   const intent=parseRoom(measurements(key,line))
   if(intent?.action==='save'&&intent.key===key)return add(intent.text,directRoom(intent,today()))
   const proposal=suggestRoom(measurements(key,line),today())
   if(proposal?.pillar===name)return add(line,proposal)
   if(!intent&&adding.test(text)&&!text.includes('?')){
     const content=text.replace(adding,'')
     const suggested=suggestRoom(measurements(key,content),today())
     return add(content,suggested?.pillar===name?suggested:null)
   }
   if(embedded||workspace.open)return discuss()
   chat(line)
   return ''
 }
 async function run(text){
   if(!text.trim()||working||root.hidden||!key||open()!==key)return ''
   working=true
   const origin=key
   try{
     const line=await command(text)
     if(origin!==open())return ''
     if(voice.active&&workspace.open)workspace.continueAssistant(origin)
     show()
     // The normal receipt includes Undo or View entry. Speak confirmation
     // without obscuring the same receipt with a second copy.
     if(document.getElementById('rvReview')?.querySelector('p')?.textContent===line)return line
     if(line?.startsWith('Saved in ')&&!$('receipt').hidden){tell('');return line}
     return tell(line)
   }catch(e){return tell(e.message||'Please check this entry.')}
   finally{working=false;if(root.hidden)stop();refresh()}
 }
 function send(){
   if(working)return
   stop()
   const value=input.value;input.value=''
   void run(value)
 }
 strip.onsubmit=e=>{e.preventDefault();send()}
 input.oninput=()=>{stop();refresh()}
 page.addEventListener('input',e=>{if(e.isTrusted&&!root.contains(e.target))stop()})
 page.addEventListener('click',e=>{if(e.isTrusted&&!root.contains(e.target)&&e.target.closest('button'))stop()},true)
 // Reuse the room's own forms and validation for both voice and keyboard.
 // A detached record can never accept dictation after navigation.
 const changes=new MutationObserver(mutations=>{
   if(mutations.some(m=>!root.contains(m.target)))show()
 })
 changes.observe(body,{attributes:true,attributeFilter:['class']})
 changes.observe(page,{attributes:true,attributeFilter:['open'],subtree:true,childList:true})
 changes.observe(sheet,{attributes:true,attributeFilter:['open','class']})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();show()})
 window.addEventListener('pagehide',stop)
 return {show,saved:id=>{savedId=id},
   openAssistant(speaking){
     show()
     if(root.hidden)return
     if(speaking)voice.toggle()
     else input.focus({preventScroll:true})
   },
   resumeVoice(){if(embedded&&!root.hidden&&!working&&!voice.active&&!input.value.trim()&&key===open())voice.toggle()}}
}
