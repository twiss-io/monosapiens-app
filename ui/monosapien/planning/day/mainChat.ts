import {roomWindow} from './roomWindow'
import {icon,names} from './craft';
import {waves} from './composer';
import {caption,modelLabels} from './modelPicker';
import {makeDictation,DICTATION_SECONDS,dictationStatus} from './dictate';
import {assistant} from './assistantIdentity';
import {makeLiveVoice} from './liveVoice';
import {directMic,pulse,spokenReplies} from './feedback';
import type {mountFigure} from './originalSculpture';
import type {appendJournal} from './journalCapture';

export type Message={role:string,content:string,ts?:string|number,via?:string,filed?:string[],unconfirmed?:boolean};
type JournalEntry={day:string,automatic:boolean,save:()=>ReturnType<typeof appendJournal>};
type Context={
 api:(path:string,method?:string,body?:object)=>Promise<any>
 field:HTMLTextAreaElement
 fig:ReturnType<typeof mountFigure>
 inputState:()=>void
 refresh:()=>unknown
 native:()=>boolean
 remote:()=>boolean
 busy:()=>boolean
 send:(text:string,preview:(draft:string)=>void,receiveGuide?:(guidance:unknown)=>void)=>Promise<string|undefined>
 guidance?:()=>unknown
 guidedReply?:(prompt:string,response:string,guidance:unknown,voice:boolean)=>boolean
 hasOffer?:()=>boolean
 dismissOffer?:()=>void
 planAhead?:(text:string)=>(()=>void)|undefined
 beforeVoice:()=>()=>void
 interrupted:()=>void
 heard:(text:string)=>void
 assistantName:(name:string)=>void
 guideRequest:(text:string,voice?:boolean,follow?:boolean)=>boolean
 answered:(text:string)=>void
};
export type MainChat=ReturnType<typeof makeMainChat>;
const control=(key:string,label:string,art:string)=>'<button type="button" data-'+key+' aria-label="'+label+'" title="'+label+'">'+art+'</button>';
export const mainComposer=()=>'<div class="chatPortrait" aria-hidden="true"></div>'+
 '<form class="mainComposer" aria-label="Reply to Main chat">'+
 '<button type="button" data-latest hidden>Latest '+icon('send',14)+'</button>'+
 '<div class="chatStatus" role="status" aria-live="polite"></div>'+
 '<div class="chatJournal" role="status" hidden><button type="button"></button></div>'+
 '<button data-approval type="button" data-act="queue" hidden>Review request '+icon('chev',15)+'</button>'+
 '<div class="chatGuide" aria-live="polite"></div>'+
 '<div class="chatEntry">'+
 '<textarea aria-label="Message Monosapiens" placeholder="Message Monosapiens…" rows="1" maxlength="6000" autocomplete="off" autocapitalize="sentences" enterkeyhint="enter"></textarea>'+
 caption+control('mic','Dictate into your message',icon('mic',21))+
 control('voice','Voice chat',waves)+
 '<button type="submit" aria-label="Send message" title="Send message" hidden>'+icon('send',22)+'</button></div>'+
 '<div class="chatReview" data-voice-review role="group" aria-label="Review this voice request" hidden>'+
 '<strong>Review this request</strong><p tabindex="0"></p>'+
 '<div><button type="button" data-deny>Deny</button><button type="button" data-allow>Allow once</button></div></div>'+
 '<div class="chatRecording" hidden>'+control('cancel','Cancel recording',icon('close',20))+
 '<div><div class="chatLevels" aria-hidden="true">'+'<i></i>'.repeat(23)+'</div><span role="status" aria-atomic="true"></span></div>'+
 '<button type="button" data-take-floor hidden aria-label="My turn, stop playback and listen">'+icon('mic',19)+'<span>My turn</span></button>'+
 control('stop','Send voice message',icon('send',22))+'</div></form>';

// Start typing from the transcript on a computer. Keep native editing,
// accessibility controls, message selections and the phone keyboard intact.
export function focusChat(input:HTMLTextAreaElement,signal:AbortSignal){
 const sheet=input.closest<HTMLElement>('.wfSheet')!;
 const desktop=matchMedia('(pointer:fine)');
 const ready=()=>desktop.matches&&!document.hidden&&!input.disabled&&!input.readOnly&&
  !input.closest('[hidden],[inert],[aria-hidden=true]')&&input.getClientRects().length>0&&
  !document.querySelector('dialog[open]')&&!window.getSelection()?.toString();
 const free=(node:Element|null)=>node===document.body||node===document.documentElement||
  !!node&&sheet.contains(node)&&!node.closest('button,a,input,textarea,select,summary,[contenteditable],[role=button],[role=menuitem],[tabindex]:not(.wfLog,#sheetTitle)');
 if(ready()&&free(document.activeElement))input.focus({preventScroll:true});
 document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.metaKey||event.ctrlKey||event.altKey||event.isComposing||event.keyCode===229||
   !event.key||[...event.key].length!==1||!event.key.trim()||!free(document.activeElement)||
   !(event.target instanceof Element)||!free(event.target)||!ready())return;
  const at=input.selectionStart;
  if(at!==input.selectionEnd||input.maxLength>=0&&input.value.length+event.key.length>input.maxLength)return;
  // The first key was directed at the transcript. Transfer it exactly once.
  event.preventDefault();
  input.focus({preventScroll:true});
  input.setRangeText(event.key,at,at,'end');
  input.dispatchEvent(new InputEvent('input',{bubbles:true,data:event.key,inputType:'insertText'}))
 },{signal})
}

export function makeMainChat(ui:Context){
 let view:{detach:()=>void,settled:()=>void,approval:(visible:boolean)=>void,journal:(entry?:JournalEntry)=>void}|undefined;
 // Reuse the overview draft so closing the drawer, switching input modes
 // and recovering after a local sign-in do not fork the shared conversation.
 function mount(root:HTMLElement,initial:Message[],updateLog:(items:Message[])=>void){
  view?.detach();
  const get=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
  const form=get<HTMLFormElement>('.mainComposer'),input=get<HTMLTextAreaElement>('textarea');
  const entry=get('.chatEntry'),status=get('.chatStatus'),log=get('.wfLog'),latest=get('[data-latest]');
  const approval=get('[data-approval]'),record=get('.chatRecording');
  const guide=get('.chatGuide');
  const review=get('[data-voice-review]'),deny=get<HTMLButtonElement>('[data-deny]'),allow=get<HTMLButtonElement>('[data-allow]');
  const request=get('[data-voice-review] p');
  const mic=get<HTMLButtonElement>('[data-mic]'),voice=get<HTMLButtonElement>('[data-voice]');
  const journalRow=get('.chatJournal'),journalLink=get<HTMLButtonElement>('.chatJournal button');
  const submit=get<HTMLButtonElement>('[type=submit]'),stop=get<HTMLButtonElement>('[data-stop]'),cancel=get('[data-cancel]');
  const takeFloor=get<HTMLButtonElement>('[data-take-floor]');
  const meter=get('.chatRecording span'),bars=Array.from(get('.chatLevels').children) as HTMLElement[];
  const dialog=root.closest<HTMLElement>('#dialog')!,sheet=root.closest<HTMLElement>('.sheet')!;
  const silk=document.getElementById('silk')!,home=silk.parentNode!,next=silk.nextSibling;
  const motion=document.getElementById('playArt'),toolbar=motion?.parentElement;
  if(motion)sheet.querySelector('.sheetTop')!.insertBefore(motion,sheet.querySelector('.sheetTop .disc'));
  const small=matchMedia('(max-width:980px)'),portrait=get('.chatPortrait');
  const life=new AbortController(),{signal}=life;
  const valid=()=>root.isConnected&&!signal.aborted;
  const {fig,field}=ui;
  let messages=initial,unconfirmed='',historyRevision=0,waiting=false,mode:'idle'|'dictate'|'voice'='idle';
  // An answer can already be on screen while its history read is pending.
  // Accept one immediate follow-up, only for this unchanged draft and view.
  let checkingReply=false,followup='';
  let sent=false,heard='',answered=false,follow=true,lastBar=0;
  let audible=false,answer='',commitVoice:(()=>void)|undefined;
  // Guidance belongs to exactly one locally submitted turn. Editing, changing
  // views or starting a new turn invalidates it, even if the draft is cleared.
  let guideVersion=0,voiceVersion=0,voiceGuide:unknown,followupFrom:number|undefined;
  function resetGuide(keepOffer=false){
   followupFrom=keepOffer?guideVersion:undefined;
   guideVersion++;voiceGuide=undefined;
   if(!keepOffer)guide.replaceChildren()
  }
  function dismissOffer(){
   resetGuide();ui.dismissOffer?.()
  }
  function presentGuide(version:number,prompt:string,response:string,packet:unknown,spoken:boolean){
   if(!packet||version!==guideVersion||!valid()||document.hidden||dialog.hidden||input.value.trim()||
      field.value.trim()||!approval.hidden||!review.hidden||currentEntry||mode!=='idle'||ui.busy())return false;
   return ui.guidedReply?.(prompt,response,packet,spoken)===true
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden){followup='';dismissOffer()}},{signal});
  const place=()=>{
   if(small.matches)portrait.append(silk);
   else if(silk.parentNode!==home)home.insertBefore(silk,next?.parentNode===home?next:null)
  };
  place();small.addEventListener('change',place,{signal});
  // Keep the sheet controls fixed. Only the message log scrolls, including
  // while the mobile keyboard changes the visual viewport.
  const row=get('.wfBar'),actions=row.nextElementSibling!;
  row.append(...Array.from(actions.children));actions.remove();
  const edge=32;
  const atEnd=()=>log.scrollHeight-log.scrollTop-log.clientHeight<edge;
  // Captions or the mobile keyboard can shrink the log before its resize
  // observer fires. A stationary scroll position is still following the
  // conversation. An upward scroll belongs to the reader.
  let pinnedAt=0;
  // The browser may clamp scrollTop as the composer briefly grows and
  // shrinks within one frame. Apply the same end tolerance to the anchor.
  // Do not move that anchor up during a series of small manual scrolls.
  const following=()=>atEnd()||follow&&log.scrollTop>pinnedAt-edge;
  function bottom(){latest.hidden=true;log.scrollTop=log.scrollHeight;pinnedAt=log.scrollTop;follow=true}
  function showAnswer(){
   const article=log.lastElementChild;
   if(!article?.querySelector('.replyProse')||article.clientHeight<=log.clientHeight){bottom();return}
   // Start long replies at the first line, never at the last paragraph.
   log.scrollTop+=article.getBoundingClientRect().top-log.getBoundingClientRect().top;
   follow=atEnd();latest.hidden=follow;pinnedAt=log.scrollTop
  }
  log.onscroll=()=>{follow=following();latest.hidden=follow;if(atEnd())pinnedAt=log.scrollTop};
  latest.onclick=bottom;
  const size=new ResizeObserver(()=>{if(follow)bottom()});
  size.observe(log);
  function paint(items:Message[]){
   // Scroll events may arrive a frame after a fast network response.
   const y=log.scrollTop;
   follow=following();
   updateLog(items);
   if(follow)showAnswer();else{log.scrollTop=y;latest.hidden=false}
  }
  function notice(message='',busy=false){
   const caption=status.hasAttribute('data-caption');
   const stick=caption&&following();
   status.removeAttribute('data-caption');
   status.textContent=message;status.classList.toggle('pending',busy);
   if(stick)bottom()
  }
  function captionPreview(text:string,sending=false){
   notice();
   const label=document.createElement('strong');
   label.textContent=sending?'Sending':'Live draft';
   status.dataset.caption=sending?'sending':'listening';
   status.append(label,document.createTextNode(text));
   status.scrollTop=status.scrollHeight
  }
  // Keep a single, live receipt next to the reply. Never derive a write or
  // a confirmation from rendered history, agent copy or partial dictation.
  let currentEntry:JournalEntry|undefined;
  function journal(item?:JournalEntry){
   currentEntry=item;
   journalLink.onclick=null;journalLink.removeAttribute('data-act');
   journalRow.querySelector('.roomWindow')?.remove()
   journalLink.replaceChildren();journalRow.hidden=!item||mode!=='idle';
   if(!item)return;
   async function save(entry:JournalEntry){
    if(!valid()||entry!==currentEntry)return;
    journalLink.onclick=null;journalLink.disabled=true;
    journalLink.textContent='Saving to your journal…';
    const view=roomWindow(journalRow,'Faith','filing','Daily reflection')
    const result=await entry.save().catch(()=>'unknown');
    if(!valid()||entry!==currentEntry)return;
    if(result==='cancelled'){journal();return}
    const saved=result==='saved'||result==='exists';
    if(view){if(saved)view.dataset.phase='saved';else view.remove()}
    const label=result==='saved'?'Saved to your journal':result==='exists'?'Already in your journal':
     result==='conflict'?'Entry changed · Check journal':'Save unconfirmed · Check journal';
    journalLink.innerHTML=icon(saved?'tick':'pen',16)+label+icon('chev',14);
    journalLink.disabled=false;journalLink.dataset.act='rec-day-'+entry.day;
    if(saved&&!entry.automatic)pulse('saved')
   }
   if(item.automatic){void save(item);return}
   journalLink.innerHTML=icon('pen',16)+'Save to journal';
   journalLink.disabled=false;
   journalLink.onclick=()=>void save(item)
  }
  function fit(){
   const h=window.visualViewport?.height||innerHeight;
   sheet.classList.toggle('chatShort',h<540);
   sheet.classList.toggle('chatTiny',h<390);
   if(input.hidden||!input.offsetWidth)return;
   input.setAttribute('aria-label','Message '+assistant());
   input.placeholder=input.clientWidth<105?'Ask…':input.clientWidth<205?'Message…':'Message '+assistant()+'…';
   input.style.height='0px';
   input.style.height=input.value?Math.min(Math.max(44,h*.19),Math.min(input.scrollHeight,152))+'px':'44px';
   if(input.selectionEnd===input.value.length)input.scrollTop=input.scrollHeight
  }
  window.visualViewport?.addEventListener('resize',fit,{signal});
  let measured=0;
  const textBox=new ResizeObserver(()=>{
   if(measured!==input.clientWidth){measured=input.clientWidth;fit()}
  });
  textBox.observe(input);
  signal.addEventListener('abort',()=>textBox.disconnect(),{once:true});
  window.addEventListener('resize',fit,{signal});
  let passiveFocus=false;
  function controls(){
   const has=!!input.value.trim(),busy=waiting||ui.busy();
   submit.hidden=!has;submit.disabled=!has||busy&&!checkingReply||!!followup;
   mic.hidden=!ui.native()||!has&&(passiveFocus||document.activeElement!==input&&document.activeElement!==mic);mic.disabled=busy;
   voice.hidden=has;voice.disabled=busy;
   entry.hidden=mode!=='idle';
   journalRow.hidden=!currentEntry||mode!=='idle';
   record.hidden=!review.hidden||(mode!=='dictate'&&mode!=='voice');
   form.toggleAttribute('data-speaking',mode==='voice');
   log.toggleAttribute('data-drafting',has);
   modelLabels();
   get<HTMLButtonElement>('.chatModel').disabled=busy||mode!=='idle';
   fit()
  }
  function sync(){
   field.value=input.value;ui.inputState();controls()
  }
  function draft(value:string){
   input.value=value;sync()
  }
  function problem(text:string){notice(text);fig.react('idle')}
  // The API returns the saved thread without message IDs. A confirmed reply
  // remains readable even if rereading history fails. Never repeat the POST.
  async function reconcile(question:string,response:string|undefined,via:'hud'|'voice',previous=messages){
   const revision=++historyRevision;
   const user={role:'user',content:question,via};
   let saved:Message[]|undefined;
   try{
    const data=await ui.api('/api/chats/main/messages');
    if(Array.isArray(data.messages))saved=data.messages
   }catch{}
   if(!valid()||revision!==historyRevision)return;
   const matched=saved?.some((m,n,history)=>m.role==='user'&&m.content.trim()===question.trim()&&history[n+1]?.role==='assistant'&&
    (!response||history[n+1].content.trim()===response.trim())&&
    (n>=previous.length||m.ts!==previous[n]?.ts||previous[n]?.content!==question||previous[n+1]?.content!==history[n+1].content));
   if(saved&&matched){messages=saved;notice('')}
   else if(response){
    // A history read may return just the question or a stale prefix. Avoid
    // showing a second copy or losing the preceding confirmed voice reply.
    const base=saved&&saved.length>=previous.length?saved:previous;
    const pending=base.length>previous.length&&base.at(-1)?.role==='user'&&base.at(-1)?.content.trim()===question.trim();
    messages=[...base,...(question&&!pending?[user]:[]),{role:'assistant',via,content:response}];
    notice('Reply received. Saved history couldn’t be confirmed.')
   }else{
    messages=saved||previous;
    if(via==='hud'){
     unconfirmed=question;
     if(!input.value)draft(question);
     // A user may have started the next message while this request was
     // pending. Keep the failed text available to copy without replacing it.
     else if(input.value!==question)messages=[...messages,{...user,unconfirmed:true}]
    }
    notice('No reply confirmed. Check the conversation before sending again.')
   }
   paint(messages)
   // A missing or lagging history read does not erase an authoritative
   // response. A different latest exchange does supersede its suggestion.
   if(!saved?.length)return true;
   const last=saved.at(-1);
   if(last?.role==='user'&&last.content.trim()===question.trim())return true;
   if(matched)return last?.role==='assistant'&&last.content.trim()===response?.trim()&&
    saved.at(-2)?.role==='user'&&saved.at(-2)?.content.trim()===question.trim();
   return saved.length<=previous.length&&saved.every((m,n)=>m.content===previous[n].content&&m.role===previous[n].role)
  }
  input.value=field.value;
  input.onfocus=controls;
  input.onpointerdown=()=>{if(passiveFocus){passiveFocus=false;controls()}};
  input.onblur=()=>{passiveFocus=false};
  form.addEventListener('focusout',()=>setTimeout(()=>{if(valid()&&mode==='idle')controls()},140),{signal});
  input.oninput=()=>{followup='';resetGuide();passiveFocus=false;if(!waiting&&!ui.busy()){notice();fig.typing()}sync()};
  input.onkeydown=ev=>{
   if(ev.key!=='Enter'||ev.shiftKey||ev.isComposing||ev.keyCode===229)return;
   if(ev.metaKey||ev.ctrlKey||!matchMedia('(pointer:coarse)').matches){ev.preventDefault();form.requestSubmit()}
  };
  submit.onpointerdown=e=>e.preventDefault();
  form.onsubmit=async e=>{
   e.preventDefault();
   const text=input.value.trim();
   if(!valid()||mode!=='idle'||!text||ui.busy())return;
   if(waiting){
    if(checkingReply){followup=text;controls()}
    return
   }
   if(unconfirmed===text&&!window.confirm('Your message may already have reached Monosapiens. Send it again?'))return;
   resetGuide();
   if(ui.guideRequest(text)){
    if(valid()&&input.value.trim()===text)draft('');
    return
   }
   const version=guideVersion;
   let suggestion:unknown;
   unconfirmed='';historyRevision++;
   waiting=true;draft('');notice('',true);
   fig.react('think')
   const pending=window.setTimeout(()=>{if(valid()&&waiting)notice('Thinking…',true)},400);
   paint([...messages,{role:'user',content:text,via:'hud'}]);
   const response=await ui.send(text,draft=>{
    if(!valid()||!waiting)return;
    clearTimeout(pending);notice('');
    paint([...messages,{role:'user',content:text,via:'hud'},{role:'assistant',content:draft,via:'hud'}])
   },packet=>{suggestion=packet});
   clearTimeout(pending);
   if(!valid())return;
   if(response){notice('');paint([...messages,{role:'user',content:text,via:'hud'},{role:'assistant',content:response,via:'hud'}])}
   else {fig.react('idle');paint([...messages,{role:'user',content:text,via:'hud'}]);notice('Checking this conversation…',true)}
   checkingReply=!!response;controls();
   const current=await reconcile(text,response,'hud');
   checkingReply=false;
   if(!valid())return;
   const nextText=followup;followup='';
   waiting=false;controls();
   if(nextText&&current&&input.value.trim()===nextText&&!document.hidden&&!dialog.hidden){
    form.requestSubmit();return
   }
   if(current&&response)presentGuide(version,text,response,suggestion,false)
  };
  function trace(value:number){
   if(!value||performance.now()-lastBar<45)return;
   lastBar=performance.now();
   const bar=bars.shift()!;
   bar.style.height=(3+Math.sqrt(Math.min(1,value))*22)+'px';
   bar.parentElement!.append(bar);bars.push(bar)
  }
  function level(value:number){fig.presence(value);trace(value)}
  function label(el:HTMLElement,caption:string,art:string){
   el.title=caption;el.setAttribute('aria-label',caption);el.innerHTML=icon(art,21)
  }
  function elapsed(sec:number){return Math.floor(sec/60)+':'+String(Math.floor(sec%60)).padStart(2,'0')}
  function begin(kind:'dictate'|'voice'){
   takeFloor.hidden=true;
   // The next utterance can answer an inline suggestion. Leave the buttons
   // usable as an alternative until that recording has actually been sent.
   resetGuide(kind==='voice'&&!!ui.hasOffer?.());voiceVersion=guideVersion;
   mode=kind;sent=false;heard=answer='';answered=audible=false;input.blur();notice();
   cancel.classList.toggle('toChat',kind==='voice');
   label(cancel,kind==='voice'?'Back to chat':'Cancel recording',kind==='voice'?'note':'close');
   if(kind==='voice')cancel.insertAdjacentHTML('beforeend','<span>Back to chat</span>');
   cancel.hidden=false;
   label(stop,kind==='voice'?'Send voice message':'Transcribe into draft',kind==='voice'?'send':'tick');
   if(kind==='voice')stop.insertAdjacentHTML('beforeend','<span>Send</span>');
   stop.hidden=false;stop.disabled=true;meter.textContent='Opening microphone…';
   bars.forEach(b=>b.style.height='3px');
   controls();cancel.focus({preventScroll:true});pulse('ready')
  }
  function closeReview(){
   review.hidden=true;request.textContent='';allow.onclick=deny.onclick=null
  }
  function idle(){
   takeFloor.hidden=true;
   closeReview();
   if(status.hasAttribute('data-caption'))notice();
   mode='idle';commitVoice=undefined;fig.presence(0);fig.output(0);fig.react('idle');
   if(valid()&&answer&&!audible)fig.speak(1.15,answer);
   if(valid())controls()
  }
  let from=0,to=0;
  const dictation=makeDictation({
   api:ui.api,level,
   state(state,sec,part,total){
    if(state==='idle'){idle();return}
    if(state==='opening')return;
    stop.disabled=state!=='listening';stop.hidden=state==='processing';
    meter.textContent=dictationStatus(state,sec,part,total);
    if(!sec||state==='processing'||sec>=DICTATION_SECONDS)fig.react(state==='processing'?'think':sec>=DICTATION_SECONDS?'idle':'listen')
   },
   result(text){
    if(!valid())return;
    const left=input.value.slice(0,from),right=input.value.slice(to);
    const part=(left&&!/\s$/.test(left)?' ':'')+text+(right&&!/^[\s,.!?]/.test(right)?' ':'');
    if((left+part+right).length>input.maxLength){notice('This won’t fit. Copy the transcript first. '+text);return}
    input.setRangeText(part,from,to,'end');sync();input.focus({preventScroll:true});pulse('ready')
   },
   error:problem
  });
  mic.onclick=()=>{
   if(mode!=='idle'||ui.busy()||waiting||!ui.native())return;
   from=input.selectionStart;to=input.selectionEnd;begin('dictate');void dictation.start()
  };
  let quiet=false,handsFree=false,inText=false;
  // Automatic navigation waits for both playback and conversation history.
  // A preview is safe to show after playback while history catches up.
  function voiceHandoff(){
   if(!voiceGuide||mode!=='idle')return;
   // Clarifications and discussion only carry context. Remember it for
   // the next utterance without making hands-free mode wait for history.
   const {action,explicit}=voiceGuide as {action?:unknown,explicit?:unknown};
   const preview=handsFree&&!quiet&&ui.hasOffer&&(action==='plan'||explicit!==true);
   if(waiting&&!preview&&action!=='clarify'&&action!=='discuss')return;
   const packet=voiceGuide;voiceGuide=undefined;
   if(presentGuide(voiceVersion,heard,answer,packet,handsFree&&!quiet))handsFree=false
  }
  const live=makeLiveVoice({
   planAhead:ui.planAhead,
   guidance:ui.guidance,
   discardGuide:dismissOffer,
   assistantName:name=>{if(valid())ui.assistantName(name)},
   // Only a direct connection can return a decision to a live run.
   // Keep the chat mounted while the user considers this request.
   approval:ui.remote()?undefined:(description,decide)=>{
    if(!valid())return;
    dismissOffer();
    request.textContent=description;review.hidden=false;record.hidden=true;
    const choose=(ok:boolean)=>{
     if(!valid()||review.hidden)return;
     closeReview();controls();cancel.focus({preventScroll:true});
     decide(ok)
    };
    deny.onclick=()=>choose(false);allow.onclick=()=>choose(true);
    deny.focus({preventScroll:true})
   },
   approvalClosed(){
    if(valid()){closeReview();controls();cancel.focus({preventScroll:true})}
   },
   commit(){
    if(status.dataset.caption==='listening')captionPreview(status.lastChild?.textContent||'',true);
    guide.replaceChildren();
    sent=true;commitVoice?.();commitVoice=undefined;pulse('sent')
   },
   resume(){
    if(!valid()||!handsFree||voiceGuide||ui.busy()||input.value.trim()||document.hidden)return false;
    begin('voice');commitVoice=ui.beforeVoice();return true
   },
   unavailable(){if(valid())notice('Audio unavailable. Your reply is in this chat.')},
   canTakeFloor(){
    if(!valid()||!handsFree||inText||mode!=='voice'||!answered||!review.hidden)return;
    // Revealing the button can wrap the voice controls before the next
    // ResizeObserver callback. Keep the last line above them immediately.
    const stick=following();
    takeFloor.hidden=false;
    if(stick)bottom()
   },
   phase(state){
    if(state==='idle'){
     if(inText&&!answered)waiting=false;
     const navigate=answered&&voiceVersion===guideVersion&&!inText&&valid()&&!document.hidden&&!input.value.trim()&&heard;
     inText=false;idle();
     if(navigate&&ui.guideRequest(navigate,true,handsFree&&audible&&!quiet)){
      handsFree=false;voiceGuide=undefined;return
     }
     if(navigate)voiceHandoff();else voiceGuide=undefined;
     if(sent&&!answered){dismissOffer();ui.interrupted();if(valid())notice('Check the conversation before sending again.')}
     return
    }
    if(state==='listen'){
     stop.disabled=false;fig.react('listen');
     // The first Enter after opening voice should send, not discard the turn.
     if(document.activeElement===cancel)stop.focus({preventScroll:true})
    }else{
     stop.hidden=true;
     meter.textContent=state==='speak'?'Speaking…':'Transcribing…';
     if(state==='think'){fig.react('think');if(quiet)live.textOnly()}
    }
   },
   recording(sec,limit,full){
    const next=full?'Recording stopped · Tap Send':handsFree?(quiet?'Text only · Pause to send':'Listening · Pause to send'):'Tap Send · '+elapsed(sec);
    if(meter.textContent!==next)meter.textContent=next;
    if(full)fig.react('idle')
   },
   level,output:v=>{if(v>.01)audible=true;fig.output(v);trace(v)},
   transcript(text,final){
    if(!valid())return;
    if(heard||!text.trim())return;
    if(!final){captionPreview(text);return}
    // A slow history fetch from the previous spoken answer must never
    // paint over a new question, even if playback was skipped.
    historyRevision++;
    guide.replaceChildren();heard=text;ui.heard(text);notice('');
    paint([...messages,{role:'user',via:'voice',content:text}])
   },
   status(text){if(valid()&&!inText)meter.textContent=text},
   preview(text){
    if(!valid())return;
    fig.cue(text);
    paint([...messages,...(heard?[{role:'user',content:heard,via:'voice'}]:[]),{role:'assistant',via:'voice',content:text}])
   },
   reply(text,packet,openPillar){
    if(!valid())return;
    const version=voiceVersion;
    const pillar=openPillar&&names[Number(openPillar)-1];
    if(version===guideVersion)voiceGuide=pillar?{action:'open',explicit:true,pillar}:packet;
    answered=true;waiting=true;answer=text;fig.cue(text);ui.answered(text);
    const previous=messages;
    if(text){
     messages=[...previous,...(heard?[{role:'user',content:heard,via:'voice'}]:[]),{role:'assistant',content:text,via:'voice'}];
     paint(messages)
    }
    void reconcile(heard,text,'voice',previous).then(current=>{
     if(current!==false||!valid())return;
     if(version===guideVersion)dismissOffer();
     else if(version===followupFrom){
      // A newer saved exchange invalidates the preview, not the new recording.
      followupFrom=undefined;guide.replaceChildren();ui.dismissOffer?.()
     }
    }).finally(()=>{
     if(!valid()||version!==voiceVersion&&answered)return;
     waiting=false;controls();
     if(version===voiceVersion)voiceHandoff()
    })
   },
   refresh:()=>{if(valid())void ui.refresh()},
   error:problem
  });
  function startVoice(automatic=false){
   if(!valid()||waiting||ui.busy()||input.value.trim()||document.hidden)return;
   quiet=!spokenReplies();handsFree=automatic;
   begin('voice');commitVoice=ui.beforeVoice();void live.start(automatic)
  }
  voice.onclick=()=>{if(mode==='idle')startVoice(directMic())};
  takeFloor.onclick=()=>{if(!takeFloor.hidden&&handsFree&&mode==='voice')live.takeFloor()};
  guide.addEventListener('click',event=>{
   if(mode!=='voice'||!(event.target instanceof Element)||!event.target.closest('button'))return;
   if(sent||!ui.hasOffer?.()){event.stopImmediatePropagation();return}
   handsFree=false;live.cancel()
  },{capture:true,signal});
  stop.onclick=()=>{
   if(mode==='dictate')dictation.finish();
   else if(mode==='voice'&&!sent&&!stop.disabled){
    live.finish()
   }
  };
  cancel.onclick=()=>{
   dismissOffer();
   if(mode==='dictate')dictation.cancel();
   else if(mode==='voice'){
    handsFree=false;
    if(live.back()){
     inText=true;mode='idle';waiting=true;controls();notice('Finishing your reply in text…',true)
    }
    if(valid())input.focus({preventScroll:true})
   }
  };
  function detach(){
   if(signal.aborted)return;
   dismissOffer();
   life.abort();watch.disconnect();size.disconnect();
   if(motion&&toolbar)toolbar.prepend(motion);
   if(silk.parentNode!==home)home.insertBefore(silk,next?.parentNode===home?next:null);
   dictation.cancel();live.cancel();
   view=undefined
  }
  // Closing the dialog and navigating within a workflow replace different
  // ancestors. Either must release the microphone, even during permission UI.
  const watch=new MutationObserver(()=>{if(!root.isConnected)detach()});
  watch.observe(dialog,{childList:true,subtree:true});
  view={detach,journal,approval:visible=>{if(visible)dismissOffer();approval.hidden=!visible},
   settled(){
    if(waiting||!valid())return;
    const revision=++historyRevision;
    notice('');controls();
    void ui.api('/api/chats/main/messages').then(data=>{
     if(revision===historyRevision&&valid()&&!waiting&&mode==='idle'&&Array.isArray(data.messages)){messages=data.messages;paint(messages)}
    }).catch(()=>{if(revision===historyRevision&&valid()&&!waiting)notice('Reopen chat to refresh this conversation.')})
   }
  };
  if(ui.busy())notice('Waiting for a reply…',true);
  controls();showAnswer();
  passiveFocus=true;focusChat(input,signal);
  if(document.activeElement!==input)passiveFocus=false
 }
 return {mount,detach:()=>view?.detach(),settled:()=>view?.settled(),approval:(visible:boolean)=>view?.approval(visible),
  journal:(entry?:JournalEntry)=>view?.journal(entry)}
}
