import {assistant,nickname} from './assistantIdentity';
import {icon} from './craft';
import {pulse,spokenReplies,setupReminders} from './feedback';
import {firstDayGuide} from './arrivalGuide';

// 1–3 keep their stored IDs on both desktop and paired phones. The optional
// local-Mac lesson (4) sits between naming and the first briefing.
type Phase=0|1|2|3|4;
const key='ms.firstSteps.v1';
function resume():Phase{
 try{
  const value=Number(sessionStorage.getItem(key));
  if(setupReminders()&&(value===1||value===2||value===3||value===4))return value
 }catch{}
 return 0
}
function aloud(){
 try{return spokenReplies()&&localStorage.getItem('ms.introduction.sound')!=='off'}catch{return false}
}
type Options={
 host:HTMLElement,phone:HTMLElement,fig:any,handle:(action:string)=>void,
 persist:(name:string)=>Promise<void>,canName:()=>boolean,canMac:()=>boolean,paint:()=>void,
 resetReply:()=>void
};
// The tour uses real actions on Overview. Only a step number lives in the tab.
// Neither playing the intro nor opening a suggestion counts as a saved plan.
export function firstSteps({host,phone,fig,handle,persist,canName,canMac,paint,resetReply}:Options){
 let candidate='';
 let step=resume(),pending=false,announced=0,manual=false;
 let narration:ReturnType<typeof firstDayGuide>|undefined;
 function change(to:Phase){
  narration?.stop();narration=undefined;
  step=to;announced=0;candidate='';
  if(!step)manual=false;
  try{if(step)sessionStorage.setItem(key,String(step));else sessionStorage.removeItem(key)}catch{}
  paint()
 }
 function start(automatic=false){
  if(automatic&&!setupReminders())return;
  manual=!automatic;
  if(manual)resetReply();
  change(1);
  if(manual)focus()
 }
 function focus(){
  const card=document.getElementById('setupNudge');
  if(card){card.tabIndex=-1;card.focus({preventScroll:true});card.scrollIntoView({block:'nearest'})}
 }
 const afterName=():Phase=>canMac()?4:3;
 function planReady(){
  if(step===1)change(canName()&&!nickname()?2:afterName())
 }
 function speak(){
  if(!step||announced===step||host.inert||document.hidden||phone.classList.contains('withCue'))return;
  const button=host.querySelector<HTMLButtonElement>('[data-tour-audio]');
  if(!button)return;
  announced=step;
  fig.cue(step===3?'Let’s look at your day!':'What would you like?');
  fig.speak(.95,step===3?'Let’s look at your day!':'What would you like?');
  if(!aloud())return;
  narration=firstDayGuide(host,phone,icon,v=>fig.output(v),step===2?'tourName':step===4?'tourMac':step===3?'tourAsk':'firstDay');
  button.hidden=false;
  narration.handoff(button,step===1?5.85:0)
 }
 function finish(){change(0);pulse('step')}
 function choose(k:string){
  if(pending)return;
  if(k==='pass'){planReady();focus();return}
  if(k==='keep'){change(afterName());focus();return}
  if(k==='next'){change(3);focus();return}
  if(k==='access'||k==='calculator'){handle('mac-'+k);return}
  if(k==='stop'){finish();return}
  if(k==='accept'&&candidate){void save(candidate);return}
  if(k==='again'){propose('');document.getElementById('dcInput')?.focus();return}
  if(k==='show'||k==='pillars'||k==='history'){
   finish();handle(k==='show'?'brief-today':k==='pillars'?'brief-gallery':'chat-main')
  }
 }
 function propose(name:string){
  if(step!==2||pending||host.inert)return;
  const lead=host.querySelector<HTMLElement>('#setupNudge.takingTour .snFirst');
  if(!lead)return;
  candidate=name.trim().slice(0,40);
  lead.querySelector('strong')!.textContent=candidate?'Shall I go by '+candidate+'?':'What would you like to call me?';
  lead.querySelector<HTMLElement>('.tourConfirm')!.hidden=!candidate;
  lead.querySelector<HTMLElement>('.snHint')!.hidden=!!candidate;
  lead.querySelector<HTMLElement>('[data-tour=keep]')!.hidden=!!candidate
 }
 async function save(name:string){
  if(pending||step!==2||!name)return;
  const status=host.querySelector<HTMLElement>('#setupNudge [role=status]');
  if(!status)return;
  pending=true;status.textContent='Saving…';
  try{
   await persist(name);
   if(step===2)change(afterName());
   if(!host.inert)focus()
  }catch{
   status.textContent='I couldn’t save that name. Try again or keep Monosapiens.'
  }finally{pending=false}
 }
 // A typed single name is an answer only while the name prompt is visible.
 // All other conversation, including questions and explicit "call you" turns,
 // stays on the normal chat path. Bare spoken names always need confirmation.
 function respond(text:string,voice:boolean){
  if(!step||pending||host.inert||host.querySelector('#setupNudge')?.hasAttribute('hidden'))return false;
  const clean=text.trim().replace(/[.!,]+$/,'').replace(/,? (?:please|ah|lah|leh|lor)$/i,'');
  if(/^(?:end|stop) (?:the )?tour$/i.test(clean)){finish();return true}
  if(step===1){
   if(/^skip$/i.test(clean)){choose('pass');return true}
   if(/^(?:(?:i want|i['’]d like|let['’]s|make time for) )?(?:to )?(?:(?:go for |take )?(?:a )?(?:walk|walking)|(?:more )?(?:focus(?: time)?|deep work)|family(?: time)?|(?:my )?(?:kids|children)|(?:spend )?(?:more )?time with (?:my |the )?(?:family|kids|children))$/i.test(clean)){
    handle('first-'+(/walk/i.test(clean)?2:/family|kids|children/i.test(clean)?4:3));return true
   }
  }
  if(step===2){
   if(candidate&&/^(?:yes|yes please|use this name|that.s right)$/i.test(clean)){choose('accept');return true}
   if(candidate&&/^(?:no|no thanks|try another)$/i.test(clean)){propose('');return true}
   if(/^(?:skip|keep monosapiens?)$/i.test(clean)){choose('keep');return true}
   if(!voice&&/^\p{L}[\p{L}\p{M}’'-]*(?: \p{L}[\p{L}\p{M}’'-]*){0,3}$/u.test(clean)&&clean.length<=40&&
      !/\b(?:hey|hello|hi|no|yes|help|please|can|could|what|tell|show|i|call|change|open|ok|okay|maybe|thanks?|stop|go|skip|start|today|keep|remind|plan|end|good|reset|how|when|where|why|do|who|will|let|my|your|me|you|name|the|want|ask|close|save|book|add|give|email|set|play|write|search|send|chat|use|day|more|time|would|don't|later|not|now|rename|try|another|anything|schedule)\b/i.test(clean)){
    if(clean.split(' ').some(word=>/^\p{Ll}/u.test(word)))propose(clean);
    else void save(clean);
    return true
   }
  }
  if(step===4&&/^(?:skip|continue|next)$/i.test(clean)){choose('next');return true}
  if(step===3&&/^(?:my day|pillars)$/i.test(clean)){choose(/day$/i.test(clean)?'show':'pillars');return true}
  return false
 }
 function render(card:HTMLElement){
  if(step===4&&!canMac())step=3;
  const n=step;
  card.classList.toggle('takingTour',!!n);
  if(!n)return;
  const lead=card.querySelector<HTMLElement>('.snFirst')!;
  const order=canMac()?[1,2,4,3]:[1,2,3],position=order.indexOf(n)+1;
  const title=n===1?'Make time':n===2?'Choose a name':n===4?'Your Mac':'Ask me';
  const head='<div class="tourMeta"><span class="tourSignal" aria-hidden="true">'+('<i></i>'.repeat(7))+'</span><span>'+position+' of '+order.length+' · '+title+'</span>'+
   '<span class="tourSteps" aria-hidden="true">'+order.map((_,i)=>'<i class="'+(position>i?'lit':'')+'"></i>').join('')+'</span></div>';
  const listen='<button hidden type="button" data-tour-audio aria-label="Hear this question"></button>';
  const foot='<button type="button" data-tour="stop">End tour</button>';
  if(n===1){
   lead.querySelector('.snMeta')?.insertAdjacentHTML('afterend',head);
   lead.querySelector('strong')!.textContent='What would you like to make room for this week?';
   lead.querySelector('.snHint')!.textContent='Tell me what matters. I’ll find a time for you to review.';
   const ideas=lead.querySelector<HTMLElement>('.snChoices')!;
   const help=lead.querySelector<HTMLButtonElement>('[data-act=first-help]')!;
   const later=lead.querySelector<HTMLButtonElement>('[data-setup=later]')!;
   const naming=canName()&&!nickname();
   later.innerHTML='<span>Later</span>';
   help.insertAdjacentHTML('afterend','<button type="button" data-ideas aria-expanded="false">Ideas</button>'+
    '<button type="button" data-tour="pass">'+(naming?'Name your assistant':'Skip')+'</button>');
   const reveal=lead.querySelector<HTMLButtonElement>('[data-ideas]')!;
   ideas.hidden=help.hidden=true;
   reveal.onclick=()=>{
    ideas.hidden=help.hidden=!ideas.hidden;
    reveal.setAttribute('aria-expanded',String(!ideas.hidden));
    reveal.textContent=ideas.hidden?'Ideas':'Hide ideas'
   }
  }else if(n===4){
   lead.innerHTML=head+listen+'<strong>Try saying “Open Calculator.”</strong>'+
    '<span class="snHint">I’ll ask before I act.</span>'+
    '<div class="tourConfirm"><button data-tour="calculator">'+icon('open',16)+'Try Calculator</button>'+
    '<button data-tour="access">'+icon('shield',16)+'Set up app control</button></div>'+
    '<button data-tour="next">Skip for now '+icon('next',14)+'</button>'+foot
  }else{
   lead.innerHTML=head+listen+(n===2?
    '<strong>What would you like to call me?</strong>'+
    '<span class="snHint">Say “I’ll call you…” or type a name.</span>'+
    '<div class="tourConfirm" hidden><button type="button" data-tour="accept">Yes, use this name</button><button type="button" data-tour="again">Try another</button></div>'+
    '<span role="status"></span><button type="button" data-tour="keep">Keep Monosapiens</button>'+foot:
    '<strong>What shall we open?</strong>'+
    '<span class="snHint"></span><div class="tourDestinations">'+
    '<button data-tour="show">'+icon('rise',18)+'My day</button><button data-tour="pillars">'+icon('star',17)+'Pillars</button>'+
    '<button data-tour="history">'+icon('time',17)+'Chat</button></div>'+foot);
   if(n===3&&nickname())lead.querySelector('strong')!.textContent='I’m '+assistant()+'.';
   if(n===3)lead.querySelector('.snHint')!.textContent=nickname()?'Try “'+assistant().split(' ')[0]+', show my day.”':'Say “Show my day” or choose a place to start.';
  }
  for(const button of lead.querySelectorAll<HTMLButtonElement>('[data-tour]'))button.onclick=()=>choose(button.dataset.tour!);
  lead.setAttribute('aria-live','polite');
  speak()
 }
 function result(text:string){
  if(step!==4||!text)return;
  const root=host.querySelector('#setupNudge.takingTour');
  if(!root)return;
  root.querySelector('strong')!.textContent=text;
  root.querySelector('.snHint')!.textContent='You can come back to app control later.';
  root.querySelector('[data-tour=next]')!.textContent='Continue the tour →';
  root.querySelector('[data-tour=calculator]')!.textContent='Try again'
 }
 return {render,propose,respond,result,advance:()=>choose('next'),step:()=>step,manual:()=>manual,start,speak,planReady,finish,
  named:()=>{if(step===2)change(afterName())},
  action:(k:string)=>{
   if((step===3||step===4)&&['brief-gallery','brief-today','chat-main','calendar','timeline','pillars'].includes(k))finish()
  }}
}
