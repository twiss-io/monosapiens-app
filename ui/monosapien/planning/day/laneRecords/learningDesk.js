import {voiceLoop,nativeVoice} from './voiceLoop.js'
import {photoCopy} from './capture.js'
import {desktopRequest} from './request.js'
import {askModel} from './companion.js'
import {listenOnly,roomContext} from './roomContext.js'
import {requestedCertificate,certificateCommand} from './certificateIntent.js'
import {reviewCommand,reviewContext} from './roomReview.js'

const $=id=>document.getElementById(id)
const norm=s=>String(s||'').normalize('NFKC').trim().toLowerCase().replace(/\s+/g,' ')
const fields={title:'Title',skill:'Skill',apply:'Where I’ll use it',issuer:'From',learnt:'What I learnt',changed:'What changed',date:'Date',kind:'Type'}
const compact=o=>Object.fromEntries(Object.keys(fields).filter(k=>o[k]).map(k=>[k,o[k].slice(0,k==='title'?320:k==='issuer'||k==='skill'?160:1600)]))
const paths={mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0ZM5 10v2a7 7 0 0 0 14 0v-2M12 19v3',plus:'M5 12h14M12 5v14',send:'M5 11l7-7 7 7m-7-6v15',close:'M6 6l12 12M18 6 6 18',stop:'M7 7h10v10H7Z'}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
const prompt='Ask about this wall…'
const availableLocal=()=>nativeVoice&&document.querySelector('meta[name="learning-hermes"]')

// Select the same limited, relevant evidence as the connected coach from the
// isolated demo. The browser never sends an attachment, path or vault credential.
function demoEvidence(selected,rows,text){
 const pack=r=>({id:r.id,pillar:r.pillar||'Learning',title:r.title,summary:r.pillar?
   [r.text,r.fields?.step,r.fields?.owner,r.fields?.status].filter(Boolean).join(' · ').slice(0,320):
   Object.entries(compact(r)).map(([k,v])=>fields[k]+' · '+v).join('\n').slice(0,660)})
 const bag=s=>new Set(norm(s).split(/[^\p{L}\d]+/u).filter(t=>t.length>3&&!['next','this','will','what','from','with','have','into','that','lead'].includes(t)))
 const focus=bag([text,selected?.skill,selected?.apply,selected?.learnt].join(' '))
 const out=selected?[pack(selected)]:[]
 const matches=rows.filter(r=>['Career','Work','Time'].includes(r.pillar)&&!r.fields?.filedAway)
   .map(pack).map(r=>({r,score:[...bag(r.title+' '+r.summary)].filter(t=>focus.has(t)).length}))
   .filter(x=>x.score).sort((a,b)=>b.score-a.score)
 for(const {r} of matches)if(!out.some(x=>x.pillar===r.pillar))out.push(r)
 return out
}
async function request(payload,selected,rooms,today,embedded,signal){
 if(!embedded&&!availableLocal())throw Error('Live coaching needs the connected app. You can still add a frame here.')
 const body=embedded?payload:{payload,today,evidence:demoEvidence(selected,rooms.entries(),payload.input)}
 const response=await desktopRequest('/api/learning/coach',{method:'POST',mode:'same-origin',credentials:'same-origin',redirect:'error',
   signal,headers:{'Content-Type':'application/json',...(!embedded?{'X-Lane':'1'}:{})},body:JSON.stringify(body)})
 const data=await response.json().catch(()=>null)
 if(!response.ok||!data?.ok||data.source!=='hermes')throw Error(response.status===409?'This frame changed. Open it again to review the latest version.':data?.message||'Hermes is unavailable. Your draft is still here.')
 if(data.selected?.id!==payload.selected?.id||data.selected?.version!==payload.selected?.version)
   throw Error('The frame changed. Select it again.')
 return data
}
export function learningDesk({nav,gallery,workspace,entries,rooms,embedded,today,el,btn,detail,expand,storage,read,save,showSaved,undoSave,canUndo,add,open,closePage}){
 const page=$('page'),sheet=$('roomWorkspace'),body=document.body
 const root=el('section',body,null,'learningDesk')
 root.hidden=true;root.setAttribute('aria-label','Learning assistant')
 const card=el('div',root,null,'ldCard'),head=el('div',card,null,'ldHead')
 const label=el('span',head,'Learning')
 const dismiss=btn(head,'',()=>clear(),'ldClose')
 dismiss.innerHTML=icon('close');dismiss.setAttribute('aria-label','Dismiss reply')
 const said=el('div',card,null,'ldSaid');said.id='learnSaid'
 const reply=el('div',card,null,'ldReply');reply.id='learnReply';reply.setAttribute('role','status')
 const preview=el('div',card,null,'ldPreview'),tools=el('div',card,null,'ldTools')
 const strip=el('form',root,null,'ldBar')
 const portrait=$('host').querySelector('img').cloneNode()
 const focus=btn(strip,'',()=>input.focus(),'ldPortrait')
 focus.setAttribute('aria-label','Type a message')
 focus.append(portrait)
 const input=el('input',strip)
 input.placeholder=prompt;input.autocomplete='off';input.maxLength=2400
 input.setAttribute('aria-label','Ask Monosapiens in Learning')
 const file=el('input',strip)
 file.type='file';file.hidden=true;file.id='learnUpload'
 file.accept='image/jpeg,image/png,image/heic,image/heif,image/webp,image/avif'
 const plus=btn(strip,'',()=>file.click(),'ldAttach')
 plus.innerHTML=icon('plus')
 plus.title='Attach certificate or photo';plus.setAttribute('aria-label',plus.title)
 const talk=btn(strip,'',()=>input.value.trim()?send():voice.toggle(),'ldTalk');talk.id='learnTalk'
 const name=$('guideName')
 let live=false,pending=false,draft,photo='',source,editForm,saveBtn,activeRow,controller,seq=0,reading=false
 let voiceState='off'
 const connected=!!embedded
 const voice=voiceLoop({connected,available:()=>live&&open()&&!root.hidden&&!document.hidden,submit,status(state,line){
   voiceState=state
   root.dataset.voice=state
   if(state==='working'&&line)said.textContent=line
   if(state==='off'&&line&&line!=='Voice off'){
     if(draft){paintDraft();reply.textContent=line}
     else{showLine(line,'error');photoThumb()}
   }
   refresh()
 }})
 function refresh(){
   const on=voice.active,writing=input.value.trim().length>0
   const captions={starting:'Starting microphone…',listening:'Listening…',recognising:'Transcribing…',reply:'Preparing voice…',speaking:'Speaking…',working:'Working…'}
   input.placeholder=captions[voiceState]||(matchMedia('(max-width:480px)').matches?(draft?'Change…':'Ask here…'):draft?'Tell me what to change…':prompt)
   talk.innerHTML=icon(writing?'send':on?'stop':'mic')
   talk.setAttribute('aria-pressed',String(on))
   talk.title=writing?'Send':on?'Stop voice':'Talk to Monosapiens'
   talk.setAttribute('aria-label',talk.title)
   talk.disabled=!on&&(pending||reading)
   plus.disabled=!!(reading||pending||editForm||draft)
   dismiss.hidden=!!draft||root.dataset.phase==='saving'
   strip.classList.toggle('ldActive',on)
 }
 function showLine(text,phase='answer',heading){
   root.dataset.phase=phase;card.hidden=false
   label.textContent=heading||name?.textContent||'Monosapiens'
   reply.textContent=text
   preview.replaceChildren();tools.replaceChildren()
   card.scrollTop=0
   refresh()
   return text
 }
 function reset(){
   draft=photo=source=undefined
   said.textContent='';reply.textContent=''
   tools.replaceChildren();preview.replaceChildren()
   root.dataset.phase='idle';card.hidden=true
   refresh()
 }
 function clear(){
   if(root.dataset.phase==='saving')return
   ++seq;controller?.abort();pending=false
   if(voice.active)voice.stop()
   reset()
 }
 function place(){
   const target=page.open?page:sheet.open?sheet.querySelector('.wsBottom'):body
   if(!target)return
   if(root.parentNode!==target)target.prepend(root)
   if(sheet.open)sheet.classList.toggle('ldInRecords',live)
   root.hidden=!live||(page.open&&!activeRow&&!editForm)
   page.classList.toggle('ldWithDesk',!root.hidden&&page.open)
   root.classList.toggle('ldCompact',page.open||sheet.open)
 }
 new MutationObserver(place).observe(sheet,{attributes:true,attributeFilter:['open']})
 page.addEventListener('close',place)
 function release(){
   if(activeRow||editForm){
     activeRow=editForm=saveBtn=null
     if(!draft&&!pending)reset()
   }
   if(root.parentNode===page)body.append(root)
   page.classList.remove('ldWithDesk')
 }
 function attach(row,form,button){
   if(!live)return
   activeRow=row;editForm=form;saveBtn=button
   place()
 }
 function show(){
   const on=open()
   if(live!==on){
     live=on;body.classList.toggle('learningPilot',live)
     if(!live){
       if(voice.active)voice.stop()
       if(root.dataset.phase!=='saving'){
         if(draft||photo){
           ++seq;controller?.abort();pending=false
           if(draft)paintDraft()
           else{showLine('Certificate attached. What did you learn?','photo');photoThumb()}
         }else clear()
       }
     }
   }
   place()
 }
 const current=()=>activeRow||(workspace.open?entries().find(r=>r.id===workspace.selection):gallery.current())
 function photoThumb(){
   if(!photo)return
   const img=el('img',preview);img.id='learnPhoto';img.alt='Certificate preview';img.src=photo
 }
 file.onchange=async()=>{
   const f=file.files[0];file.value=''
   if(!f||reading||pending||draft)return
   if(voice.active)voice.stop()
   const token=++seq
   reading=true
   showLine('Preparing photo…','working')
   try{
     const jpeg=await photoCopy(f)
     if(token!==seq||!live)return
     photo=jpeg
     showLine('What did you learn? Say the title and where you’ll use it.','photo','Certificate attached')
     photoThumb()
     if(!connected&&!availableLocal())btn(tools,'Add details',()=>{const src=photo;clear();add('certificate','',src)})
   }catch(e){showLine(e.message,'error')}
   finally{reading=false;refresh()}
 }
 function paintDraft(){
   const updating=!!source?.id
   showLine(updating?'Check the changes before saving.':'Check your new frame before hanging it.','draft',updating?'Edit · '+source.title:'New '+draft.kind)
   photoThumb()
   const facts=el('div',preview,null,'ldFacts')
   for(const [key,caption] of Object.entries(fields)){
     if(!draft[key]||updating&&draft[key]===source[key])continue
     const group=el('label',facts)
     el('span',group,caption)
     const field=el(key==='kind'?'select':key==='date'?'input':'textarea',group)
     if(key==='kind')for(const v of ['certificate','book','course','practice'])field.add(new Option(v,v))
     else if(key==='date'){field.type='date';field.max=today()}
     else{field.rows=Math.min(4,Math.max(1,Math.ceil(draft[key].length/30)));field.maxLength=key==='title'?320:2000}
     field.value=draft[key]
     field.oninput=()=>{draft[key]=field.value;if(voice.active)voice.stop()}
   }
   btn(tools,'Discard',clear)
   btn(tools,updating?'Save changes':'Hang in Learning',()=>{if(voice.active)voice.stop();void submit('Save it')},'ldPrimary')
   return updating?'Save these changes?':'Ready to hang '+draft.title+'. Say save it, or tell me what to change.'
 }
 function showReceipt(saved,old){
   showLine(old?'Updated “'+saved.title+'”.':'Saved “'+saved.title+'” in Learning.','saved',saved.skill||'Learning')
   if(saved.apply)el('div',preview,saved.apply,'ldApply')
   btn(tools,'View frame',()=>{if(sheet.open)workspace.close();if(page.open)closePage();gallery.goto(saved.id)})
   btn(tools,'Reflect',()=>detail(saved))
   offerUndo(saved)
 }
 function offerUndo(saved){
   if(!canUndo(saved))return
   btn(tools,'Undo',async()=>{
     // The coach may still be considering a question for this frame.
     const turn=++seq
     controller?.abort()
     if(voice.active)voice.stop()
     pending=true
     showLine('Undoing…','saving')
     try{
       const restored=await undoSave(saved)
       if(turn===seq&&live)showLine(restored?'Previous version restored.':'Save undone.')
     }catch(e){if(turn===seq&&live)showLine(e.message,'error')}
     finally{if(turn===seq){pending=false;refresh()}}
   })
 }
 function refs(res){
   if(!res.evidence?.length)return
   const notes=el('details',preview,null,'ldBasis')
   el('summary',notes,'Why this question?')
   for(const note of res.evidence)el('div',notes,note.pillar+' · '+note.title)
 }
 async function model(intent,text,item,values){
   const period=gallery.period()
   const packet={intent,input:text,period:[period.year,period.quarter&&'Q'+period.quarter,period.skill,period.query].filter(Boolean).join(' · ').slice(0,120)}
   if(item?.version)packet.selected={id:item.id,version:item.version}
   if(values)packet.draft=compact(values)
   controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),90000)
   try{return await request(packet,item,rooms,today(),connected,controller.signal)}finally{clearTimeout(timer)}
 }
 async function commit(turn,speak){
   if(!draft?.title?.trim())return reply.textContent='Give this frame a title first.'
   if(!draft.date||draft.date>today())return reply.textContent='Choose today or an earlier date.'
   const old=source
   if(!old){
     const duplicate=entries().find(r=>r.kind===draft.kind&&norm(r.title)===norm(draft.title)&&r.date===draft.date)
     if(duplicate){
       paintDraft()
       reply.textContent='You already have this title on that date. Change the title or open the existing frame.'
       btn(tools,'Open existing',()=>{clear();detail(duplicate)})
       return reply.textContent
     }
   }
   showLine(old?'Updating this frame…':'Saving in Learning…','saving')
   const saved=await save(draft)
   draft=photo=source=undefined
   if(turn!==seq||!live)return ''
   if(page.open)closePage()
   showReceipt(saved,old)
   speak?.(old?'Updated in Learning.':saved.title+' is in your Learning gallery.')
   const receipt=speak?'':reply.textContent
   try{await showSaved(saved,old,true)}
   catch{
     if(turn!==seq||!live)return ''
     showLine('Saved in Learning. Reopen the gallery to refresh the frame.','saved')
     offerUndo(saved)
     return reply.textContent
   }
   if(old||!saved.skill&&!saved.apply||turn!==seq||!live)return receipt
   try{
     const result=await model('challenge','Where could I test this learning in practice? Ask one specific question.',saved)
     if(turn!==seq||!live||!['challenge','question'].includes(result.action))return receipt
     showLine(result.text,'challenge','Saved · '+saved.title)
     refs(result)
     btn(tools,'View & reflect',()=>detail(saved))
     btn(tools,'Later',clear)
     offerUndo(saved)
     return receipt?receipt+' '+result.text:result.text
   }catch{
     if(turn===seq&&live)el('span',preview,'Coaching unavailable right now.','ldQuiet')
     return receipt
   }
 }
 async function submit(text,speak){
   text=text.trim()
   if(!text||!live||pending||reading)return ''
   const turn=++seq
   const accept=/^(?:yes[ ,]+)?(?:save|hang|confirm|save changes|save (?:it|this|that)|hang (?:it|this|that)|go ahead)[.! ]*$/i.test(text)
   if(/^(?:cancel|discard|stop|later|not now|dismiss)[.! ]*$/i.test(text)){clear();return ''}
   const listen=listenOnly(text)
   if(!listen&&!draft&&!editForm){
     const review=await reviewCommand({text,key:'learning',current:current()})
     if(review!==undefined){refresh();return review}
   }
   if(!draft&&!editForm){
     if(/^(?:open |show (?:me )?)?(?:my )?(?:insights|dashboard)[.! ]*$/i.test(text)){if(sheet.open)workspace.close();gallery.insights(true);return 'Here are your learning insights.'}
     if(/^(?:open |show (?:me )?)?(?:my )?(?:collection|records)[.! ]*$/i.test(text)){if(!page.open&&!sheet.open)expand();return 'Here are your learning records.'}
     if(/^(?:show |back to )?(?:the )?(?:wall|gallery)[.! ]*$/i.test(text)){if(page.open)closePage();if(sheet.open)workspace.close();gallery.insights(false);return 'Here’s your gallery.'}
   }
   pending=true
   refresh()
   try{
     if(accept&&draft)return await commit(turn,speak)
     if(accept&&editForm&&saveBtn&&!saveBtn.disabled){
       const form=editForm
       if(!form.reportValidity())return 'Check the highlighted field.'
       const saved=await form.saveFromVoice()
       return saved?'Saved in Learning.':form.querySelector('[role=alert]')?.textContent||'Check the details before saving.'
     }
     if(accept)return showLine('There’s no pending change to save.','answer')
     const question=listen||/^(?:how|what|why|where|when|which|compare|explain|tell me|help me|should|did|do|is|are)\b/i.test(text)
     const editing=!question&&/\b(?:update|change|correct|revise|rename|edit|replace|instead|amend|make it|add (?:this )?to (?:my )?reflection)\b/i.test(text)
     const adding=!question&&!draft&&!editForm&&!!(photo||!editing&&/\b(?:add|save|hang|record|log|finished|learnt|learned|completed)\b/i.test(text))
     const target=source||(!adding&&!draft&&!editForm&&current())
     const selected=listen?null:target?.id?await read(target):editForm?activeRow:null
     if(turn!==seq||!live)return ''
     const intent=adding?'add':editing&&(selected||draft||editForm)?'edit':/challenge me|what (?:should|can) i (?:learn|apply|try)/i.test(text)?'challenge':'ask'
     const values=editForm?Object.fromEntries(new FormData(editForm)):draft
     said.textContent=text
     showLine(intent==='edit'?'Checking this frame…':adding?'Preparing your frame…':'Looking at your learning…','working')
     photoThumb()
     if(adding&&photo&&!certificateCommand.test(text))speak?.('I have the photo. I’m checking the details.')
     // Everyday questions belong to the same Hermes thread as Overview.
     // Filing, corrections and proactive challenges still use the verified
     // coach protocol with its record-version and field checks.
     if(listen||embedded&&intent==='ask'&&(!draft&&!editForm||question)){
       const p=gallery.period()
       const period=[p.year,p.quarter&&'Q'+p.quarter,p.skill,p.query].filter(Boolean).join(' · ')
       const review=reviewContext('learning',true)
       const answer=embedded?await askModel(text,roomContext('learning',text,{selected:selected||review?.selected,draft:values,
         rows:review?.rows||[...entries(),...rooms.entries()],period,review:!!review})):'I’m listening.'
       if(turn!==seq||!live)return ''
       const line=showLine(answer,'answer')
       if(draft)btn(tools,'Review draft',paintDraft)
       return line
     }
     const res=await model(intent,text,selected,values)
     if(turn!==seq||!live)return ''
     if(!['add','edit'].includes(res.action)){
       const line=showLine(res.text,res.action==='challenge'?'challenge':'answer')
       refs(res)
       if(draft)btn(tools,'Review draft',paintDraft)
       return line
     }
     const patch=compact(res.patch||{})
     if(!Object.keys(patch).length)throw Error('Tell me which detail to change.')
     if(editForm){
       for(const [key,value] of Object.entries(patch)){
         const node=editForm.elements.namedItem(key)
         if(node){node.value=value;node.dispatchEvent(new Event('input',{bubbles:true}));if(node.closest('details'))node.closest('details').open=true}
       }
       return showLine('I’ve filled in the draft. Check the details and say “save it”.','draft')
     }
     if(res.action==='edit'&&!draft){
       if(!selected?.id||selected.readOnly||current()?.id!==selected.id)throw Error('Choose an editable frame first.')
       const original=await read(selected,true)
       if(turn!==seq||!live)return ''
       if(original.version!==selected.version||current()?.id!==original.id)throw Error('This frame changed. Open it again first.')
       source=original
     }
     if(turn!==seq||!live)return ''
     const base=draft||source||{date:today(),kind:photo?'certificate':'practice',slot:0,image:photo||''}
     draft={...base,...patch}
     if(!draft.title){draft.title=draft.skill||'';if(!draft.title){draft=null;return showLine('What title should I use for this frame?','answer')}}
     if(speak&&adding&&photo&&!source&&res.action==='add'&&requestedCertificate(text,patch)){
       return await commit(turn,speak)
     }
     return paintDraft()
   }catch(e){
     if(turn!==seq||!live)return ''
     const message=e.message||'I couldn’t complete that request.'
     if(draft){paintDraft();reply.textContent=message;return message}
     const line=showLine(message,'error')
     photoThumb()
     if(photo)btn(tools,'Add details',()=>{const src=photo;clear();add('certificate','',src)})
     return line
   }finally{if(seq===turn){pending=false;refresh()}}
 }
 function send(){
   if(pending||!input.value.trim())return
   if(voice.active)voice.stop()
   const text=input.value;input.value=''
   void submit(text)
 }
 strip.onsubmit=e=>{e.preventDefault();send()}
 input.oninput=()=>{if(voice.active)voice.stop();refresh()}
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&voice.active)voice.stop()})
 window.addEventListener('pagehide',()=>voice.stop())
 window.addEventListener('beforeunload',e=>{if(draft||photo){e.preventDefault();e.returnValue=''}})
 reset()
 return {show,release,attach,resumeVoice(){
   if(connected&&live&&!root.hidden&&!voice.active&&!input.value.trim()&&!pending&&!reading)voice.toggle()
 }}
}
