// One display name for the person speaking back. Product, vault, and human
// names retain their own identities. The server owns persistence.
let display='';
export const assistant=()=>display||'Monosapiens';
export const nickname=()=>display;
export function addressed(raw:string){
 const literal=display.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
 const first=literal.split(' ')[0];
 const aliases=['monosapiens?',literal,first].filter(Boolean);
 return raw.trim().replace(new RegExp('^(?:(?:hey|hi|hello)[,! ]+)?(?:'+aliases.join('|')+')[,! :]+','iu'),'')
}
export function applyName(raw:string){
 display=String(raw||'').trim().slice(0,80);
 const name=assistant();
 const wave=document.querySelector('#dcSpeak');
 wave?.setAttribute('aria-label','Talk to '+name);
 wave?.setAttribute('title','Talk to '+name+' · Ctrl / ⌘ + Shift + Space');
 const input=document.querySelector<HTMLInputElement>('#dcInput');
 input?.setAttribute('aria-label','Message '+name);
 const chat=document.querySelector<HTMLTextAreaElement>('.mainComposer textarea');
 if(chat){
  chat.setAttribute('aria-label','Message '+name);
  if(chat.clientWidth>=205)chat.placeholder='Message '+name+'…'
 }
 const by=document.querySelector('.answerBy>span');
 if(by)by.textContent=name;
 const wrap=document.querySelector('.answerWrap');
 if(wrap)wrap.setAttribute('aria-label',(wrap.classList.contains('withJournal')?'Journal and reply from ':'Reply from ')+name)
}
// Never block a short conversational turn behind file index reads. Other
// messages still take the before/after snapshot for filing receipts.
export function simpleTurn(raw:string){
 const input=addressed(raw).replace(/[.?!]+$/,'').trim();
 return /^(?:hi|hey|hello|good (?:morning|afternoon|evening)|thank(?:s| you)|can you hear me|are you there|what(?:['’]s| is) (?:the (?:time|date)(?: now)?|your name|today['’]s date)|what time is it(?: now)?|what day is it(?: today)?|who are you|(?:your name is|i['’]ll call you|call yourself) [\p{L}\p{M}'’ -]{1,40})$/iu.test(input)
}

const lightKey='ms.sculptureLight';
export function applyLight(value:unknown,remember=true){
 if(value!=='gold'&&value!=='platinum'&&value!=='original')return;
 if(value==='original')delete document.body.dataset.sculptureLight;
 else document.body.dataset.sculptureLight=value;
 if(remember)try{
  if(value==='original')localStorage.removeItem(lightKey);
  else localStorage.setItem(lightKey,value)
 }catch{}
}
export function restoreLight(){
 try{applyLight(localStorage.getItem(lightKey),false)}catch{}
}
