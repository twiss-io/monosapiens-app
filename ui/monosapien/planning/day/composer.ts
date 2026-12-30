import {nickname} from './assistantIdentity';
import {makeDictation,DICTATION_SECONDS,dictationStatus} from './dictate';
import {icon as i} from './craft';
import {pulse} from './feedback';
import {caption} from './modelPicker';

export const waves='<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.9"><path d="M3 10v4m4.5-8v12M12 3v18m4.5-13v8M21 10v4"/></svg>';
const expand=(close=false)=>'<svg width="18" height="18" viewBox="0 0 18 18" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linejoin="round" stroke-linecap="round"><path d="'+(close?'M10.6 2v5h5M2.4 11h5v5':'M10.6 2h5v5M2.4 11v5h5')+'"/></svg>';
export const composerHTML=(btn)=>'<form id="dcComposer" aria-label="Message">'+
 '<textarea id="dcInput" rows="1" aria-label="Message Monosapiens" placeholder="What’s on your mind?" maxlength="6000" inputmode="text" enterkeyhint="enter" autocomplete="off" autocapitalize="sentences" spellcheck="true"></textarea>'+
 '<button type="button" id="dcExpand" aria-label="Expand message" aria-expanded="false">'+expand()+'</button>'+
 '<div class="dcComposeKeys">'+btn('capture',i('plus',24),'dcAttach','Add a photo, file or record')+caption+
 '<button type="button" id="dcSpeak" data-act="talk" aria-label="Talk to Monosapiens">'+waves+'<span>Voice chat</span></button>'+
 '<span id="dcCount"></span>'+
 '<button type="button" id="dcDictate" title="Dictate into your message" aria-label="Dictate into your message" hidden>'+i('mic',23)+'</button>'+
 '<button type="button" data-act="send" aria-label="Send message" id="dcSend" disabled>'+i('send',23)+'</button></div>'+
 '<div class="dcDictating" hidden><button type="button" id="dcDictateCancel" aria-label="Cancel dictation">'+i('close',21)+'</button>'+
 '<div class="dcSound"><div id="dcAudioBars" aria-hidden="true">'+('<i></i>'.repeat(23))+'</div><small id="dcTimer"></small></div>'+
 '<button type="button" id="dcDictateDone" aria-label="Transcribe into draft">'+i('tick',22)+'</button></div>'+
 '<div id="dcNotice" role="status" hidden></div></form>';

export function makeComposer({phone,field,api,fig,canDictate,available,submit,guide}:any){
 const el=(s:string)=>document.getElementById(s)!;
 const form=el('dcComposer'),cap=el('dcExpand'),note=el('dcNotice'),count=el('dcCount');
 const mic=el('dcDictate') as HTMLButtonElement,talk=el('dcSpeak') as HTMLButtonElement,send=el('dcSend') as HTMLButtonElement;
 const model=form.querySelector<HTMLButtonElement>('.chatModel')!;
 const ok=el('dcDictateDone') as HTMLButtonElement,record=ok.parentElement!,timer=el('dcTimer'),keys=talk.parentElement!;
 const input=field as HTMLTextAreaElement;
 const vv=window.visualViewport;
 let wide=false,enabled=false,active=false,from=0,to=0,original='',before=0;
 const bars=Array.from(el('dcAudioBars').children) as HTMLElement[];
 function message(text=''){note.hidden=!text;note.textContent=text}
 function size(){
  if(!input.isConnected||!input.offsetWidth)return;
  const width=input.clientWidth;
  const step=el('desktop').dataset.tourStep;
  input.placeholder=step==='4'?'Ask me to open…':step==='2'?'A name for me…':step==='1'?'I’d like time for…':width<76?'Ask…':width<155?'Ask me…':nickname()?'Ask '+nickname().split(' ')[0]+'…':'What’s on your mind?';
  const mobile=innerWidth<=980,h=vv?.height||innerHeight;
  const maximum=wide?Math.min(620,Math.max(66,h-(mobile?174:260))):Math.max(48,Math.min(158,h*.32));
  const y=input.scrollTop;
  input.style.height='0px';
  const required=input.value?input.scrollHeight:26;
  input.style.height=(wide?maximum:Math.max(26,Math.min(required,maximum)))+'px';
  input.style.overflowY=required>maximum?'auto':'hidden';
  if(input.selectionEnd===input.value.length)input.scrollTop=input.scrollHeight;else input.scrollTop=y
 }
 function update(){
  const has=input.value.trim().length>0,editing=wide||input.value.length>0||(enabled&&matchMedia('(pointer:coarse)').matches);
  form.classList.toggle('hasText',has);form.classList.toggle('dcEditing',editing);
  form.classList.toggle('isWide',wide);
  phone.classList.toggle('dcWriting',(enabled||wide)&&!active);
  phone.classList.toggle('dcFull',wide&&!active);
  cap.hidden=!editing||active;cap.setAttribute('aria-expanded',String(wide));
  cap.setAttribute('aria-label',wide?'Collapse message':'Expand message');
  if(cap.dataset.wide!==String(wide)){cap.innerHTML=expand(wide);cap.dataset.wide=String(wide)}
  mic.hidden=!editing||!canDictate()||active;mic.disabled=input.disabled;
  talk.hidden=has||active;
  model.disabled=input.disabled||active;
  const awaiting=form.getAttribute('aria-busy')==='true';
  talk.disabled=active||input.disabled||awaiting;mic.disabled=input.disabled||awaiting;
  send.hidden=!has||active;send.disabled=!has||input.disabled||active||awaiting;
  count.textContent=input.value.length>5400||wide?input.value.length+' / 6000':'';
  size()
 }
 function layout(){
  const h=vv?.height||innerHeight,top=vv?.offsetTop||0;
  phone.style.setProperty('--keyboardH',h+'px');
  phone.style.setProperty('--keyboardY',top+'px');
  phone.classList.toggle('dcShort',h<432);
  phone.classList.toggle('dcKeyboard',innerHeight-h>90);
  size()
 }
 vv?.addEventListener('resize',layout);vv?.addEventListener('scroll',layout);window.addEventListener('resize',layout);
 function cancelEdit(){
  wide=false;enabled=false;input.blur();update()
 }
 const dictation=makeDictation({
  api,
  level(v){
   fig.presence(v);
   if(v===0||performance.now()-before<48)return;
   before=performance.now();
   const first=bars.shift()!;
   first.style.height=Math.round(3+Math.min(1,Math.sqrt(v))*23)+'px';
   first.parentElement!.append(first);bars.push(first)
  },
  state(state,sec,part,total){
   active=state!=='idle';phone.classList.toggle('dcRecording',active);
   phone.querySelectorAll('#firstMeeting button').forEach((button:HTMLButtonElement)=>button.disabled=active);
   form.classList.toggle('isRecording',active);
   record.hidden=!active;keys.hidden=active;input.readOnly=active;
   ok.disabled=state!=='listening';ok.hidden=state==='processing';
   timer.textContent=dictationStatus(state,sec,part,total);
   if(state==='opening'){bars.forEach(b=>b.style.height='3px');pulse('ready')}
   fig.react(state==='listening'&&sec<DICTATION_SECONDS?'listen':state==='processing'?'think':'idle');
   update();
   if(state==='opening')el('dcDictateCancel').focus({preventScroll:true})
  },
  result(text){
   if(!available()||original!==input.value)return;
   const l=original.slice(0,from),r=original.slice(to);
   const fragment=(l&&!/\s$/.test(l)?' ':'')+text.trim()+(r&&!/^[\s.,?!]/.test(r)?' ':'');
   if(l.length+fragment.length+r.length>input.maxLength){
    message('The transcript won’t fit. Copy it before you continue. '+text);return
   }
   input.setRangeText(fragment,from,to,'end');
   input.dispatchEvent(new Event('input',{bubbles:true}));
   input.focus({preventScroll:true});pulse('ready')
  },
  error(text){if(available())message(text)}
 });
 function dictate(){
  if(!canDictate()||!available()||active||input.disabled)return;
  guide.quiet();message();from=input.selectionStart;to=input.selectionEnd;original=input.value;
  wide=false;input.blur();enabled=false;update();void dictation.start()
 }
 mic.onclick=dictate;
 ok.onclick=()=>dictation.finish();
 el('dcDictateCancel').onclick=()=>{dictation.cancel();input.focus({preventScroll:true})};
 cap.onpointerdown=e=>e.preventDefault();
 cap.onclick=()=>{wide=!wide;input.focus({preventScroll:true});update()};
 input.addEventListener('focus',()=>{guide.quiet();enabled=true;layout();update();requestAnimationFrame(layout)});
 input.addEventListener('blur',()=>{setTimeout(()=>{if(document.activeElement!==input){enabled=false;if(!form.contains(document.activeElement))wide=false;update()}},145)});
 input.addEventListener('input',()=>{if(!form.hasAttribute('aria-busy'))message();update()});
 input.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();cancelEdit();return}
  if(e.key!=='Enter'||e.isComposing||e.keyCode===229||e.shiftKey||active||input.disabled)return;
  if(e.ctrlKey||e.metaKey||!matchMedia('(pointer:coarse)').matches){e.preventDefault();void submit()}
 });
 form.onsubmit=e=>{e.preventDefault();if(!input.disabled&&!active)void submit()};
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&active){e.stopImmediatePropagation();e.preventDefault();dictation.cancel()}},true);
 // A model can arrive after the initial layout or change while a draft is open.
 let measured=0;
 new ResizeObserver(()=>{
  if(measured!==input.clientWidth){measured=input.clientWidth;size()}
 }).observe(input);
 layout();update();
 return {update,dictate,active:()=>active,stop(){dictation.cancel();message();cancelEdit()},release:cancelEdit}
}
