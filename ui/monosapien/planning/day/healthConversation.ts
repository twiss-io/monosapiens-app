import {engraving} from './pillarMotion';
import {icon} from './craft';
import {pulse} from './feedback';
import {makeDictation,dictationStatus} from './dictate';
import {readPillar,saveAnswer} from './pillarGoal';
import type {PillarRecord} from './pillarGoal';
import type {CoachApi} from './seasonPlan';
import styles from './healthConversation.css?inline';

// A local, editable draft. A measurement, a request for advice or someone
// else's goal belongs in conversation, never in the user's Health record.
const weight=/\b(\d{1,4}(?:[.,]\d{1,2})?)\s*(kgs?|kilos?|kilograms?|lbs?|pounds?)\b/gi;
const duration=/\b(?:\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen|twenty[- ]four)[ -]?(?:days?|weeks?|wks?|months?|mos?|years?|yrs?)\b/i;
const deadline=/\b(?:by|before|until)\s+([^,?!.\n]{1,44})/i;
const intention=/\b(?:(?:i\s+(?:want|need|aim|hope|plan|intend)\s+to|i['’]d\s+(?:like|love)\s+to|i['’]m\s+(?:aiming|trying)\s+(?:to|for)|my\s+(?:weight\s+)?goal\s+is\s+to)\s+(?:weigh|reach|be|get to|get down to|get up to|hit|go down to|go up to|maintain|stay at|drop to|weigh in at)|(?:my\s+)?(?:weight (?:goal|target)|(?:goal|target|desired) weight)|(?:set|make|change|update)\s+(?:my\s+)?(?:health|weight)\s+goal)\b/i;
const avoid=/[?]|\b(?:not|never|no|if|don['’]?t|do not|should|could|how|why|safe|advice|avoid|private|journal|forget|lifting|lift|barbell|bench|squat|deadlift|weighs|my friend|my partner|he|she|they|his|her|their)\b/i;
function details(text:string){
 const weights=Array.from(text.matchAll(weight));
 const to=weights.at(-1);
 const empty={amount:'—',horizon:'No date set'};
 if(!to||Number(to[1].replace(',','.'))<=0||
   weights.length>1&&!(/\bfrom\b/i.test(text)&&weights.length===2&&/\bto\b/i.test(text.slice(weights[0].index!+weights[0][0].length,to.index))))return empty;
 return {amount:to[1]+' '+to[2],horizon:duration.exec(text)?.[0]||deadline.exec(text)?.[0]||empty.horizon}
}
export function healthIntent(text:string){
 const request=text.replace(/\bi would (like|love) to\b/i,'I’d $1 to').replace(/\bI want my weight to be\b/i,'I want to weigh');
 if(text.length>900||avoid.test(text)||!intention.test(request))return false;
 return details(text).amount!=='—'
}

type Options={
 api:CoachApi,show:(title:string,html:string,tag:string,cls:string)=>void,
 escape:(v:string)=>string,handle:(key:string)=>void,compose:(draft:string)=>void,refresh:()=>void,
 voice?:boolean,canDictate?:boolean
};
const button=(action:string,label:string,cls='hcLink',glyph='')=>
 '<button type="button" data-health="'+action+'" class="'+cls+'">'+label+(glyph?icon(glyph,16):'')+'</button>';
const line=(s:string)=>s.replace(/[\r\n\t\u0085\u2028\u2029]+/g,' ').trim();
const contains=(before:string,value:string)=>before.split(' • ').includes(value)||before===value||before.includes('“'+value+'”');
const append=(before:string,value:string)=>!before?value:contains(before,value)?before:before+' • '+value;
const privacy='<p class="hcCaption">Only the words you approve go into Health. No calendar events are added.</p>';

export function healthConversation(text:string,{api,show,escape:e,handle,compose,refresh,voice,canDictate}:Options){
 if(!document.getElementById('healthConversationStyle')){
  const tag=document.createElement('style');tag.id='healthConversationStyle';tag.textContent=styles;document.head.append(tag)
 }
 let goal=line(text),routine='',busy=false,prior:PillarRecord|undefined;
 let action:'goals'|'current_state'='goals';
 show('Your health goal.','<div class="hcBody" data-health-stage="loading"></div>','Health','healthPanel');
 const root=document.querySelector<HTMLElement>('#dialog .healthPanel .hcBody')!;
 const panel=root.closest<HTMLElement>('.healthPanel')!;
 panel.querySelector<HTMLElement>('.sheetTop [data-act=close]')!.innerHTML='Close '+icon('close',17);
 const title=panel.querySelector<HTMLElement>('#sheetTitle')!;
 const get=<T extends HTMLElement=HTMLElement>(selector:string)=>root.querySelector<T>(selector)!;
 const active=()=>root.isConnected;
 const status=(s:string)=>{if(active())get('.hcStatus').textContent=s};
 const dictation=makeDictation({
  api,level:()=>{},state:(state,t,index,total)=>{
   if(!active())return;
   const mic=get<HTMLButtonElement>('[data-health=speak]');
   if(!mic)return;
   const recording=state!=='idle';
   get<HTMLTextAreaElement>('textarea').readOnly=recording;
   mic.disabled=state==='opening'||state==='processing';
   mic.innerHTML=recording?'Finish &amp; transcribe'+icon('tick',16):'Speak your answer'+icon('mic',16);
   get('[data-health=discard]').hidden=!recording;
   get<HTMLButtonElement>('[data-health=save-routine]').disabled=recording||!routine||routine.length>600;
   get<HTMLButtonElement>('[data-health=skip]').disabled=recording;
   status(dictationStatus(state,t,index,total))
  },
  result:text=>{
   if(!active())return;
   const input=get<HTMLTextAreaElement>('textarea');
   input.value=[input.value.trim(),text].filter(Boolean).join(' ');
   input.dispatchEvent(new Event('input'));
   status(input.value.length>input.maxLength?'Shorten the note before saving.':'Check the words before saving.')
  },error:status
 });
 const watcher=new MutationObserver(()=>{if(!active()){dictation.cancel();watcher.disconnect()}});
 watcher.observe(panel.parentElement!,{childList:true});
 const stage=(id:string,heading:string,contents:string)=>{
  root.dataset.healthStage=id;
  title.textContent=heading;
  root.innerHTML=contents+'<p class="hcStatus" role="status"></p>';
  panel.scrollTop=0;
  title.tabIndex=-1;title.focus({preventScroll:true})
 };
 const art=()=>'<div class="hcPreview"><div class="hcArt" aria-hidden="true">'+engraving(2)+'</div>'+
  '<dl aria-label="Your words, organised"><div><dt>Target weight</dt><dd data-hc="amount">'+e(details(goal).amount)+'</dd></div>'+
  '<div><dt>Time frame</dt><dd data-hc="horizon">'+e(details(goal).horizon)+'</dd></div></dl></div>';
 const setBusy=(v:boolean)=>{
  busy=v;root.setAttribute('aria-busy',String(v));
  panel.querySelectorAll<HTMLButtonElement|HTMLTextAreaElement>('button,textarea').forEach(b=>b.disabled=v)
 };
 function review(){
  action='goals';
  stage('review','Did I get that right?',art()+
   '<label class="hcLabel">Your goal, in your words<textarea rows="3" name="healthGoal" maxlength="900" spellcheck="true">'+e(goal)+'</textarea></label>'+
   (voice?'<p class="hcCaption">You sent this by voice. Check the wording before adding it to Health.</p>':privacy)+
   button('save','Save goal','metal','next')+button('cancel','Cancel'));
  const input=get<HTMLTextAreaElement>('textarea');
  input.oninput=()=>{
   goal=line(input.value);
   const d=details(goal);
   get('[data-hc=amount]').textContent=d.amount;get('[data-hc=horizon]').textContent=d.horizon;
   const valid=d.amount!=='—'&&goal.length<=900;
   const save=get<HTMLButtonElement>('[data-health=save]');
   save.disabled=!valid;save.textContent=contains(prior!.goals,goal)?'Already saved · Continue':'Save goal';
   status(valid?'':'Include a single target weight with a unit, such as kg or lb.')
  }
 }
 function saved(){
  action='current_state';
  stage('saved','What does your routine look like now?',
   '<div class="hcReceipt">'+icon('tick',17)+'Saved in Health</div>'+art()+
   '<label class="hcLabel">What’s already working for you?<textarea name="healthRoutine" rows="3" maxlength="600" '+
    'placeholder="A typical day, in your own words…">'+e(routine)+'</textarea></label>'+
   (canDictate?'<div class="hcVoice">'+button('speak','Speak your answer','hcSpeak','mic')+
    '<button type="button" class="hcSpeak" data-health="discard" hidden>Discard</button></div>':'')+
   '<p class="hcCaption">Optional. I’ll add this to your current routine in Health and keep any earlier notes.</p>'+
   button('save-routine','Save routine','metal','next')+button('skip','Skip for now'));
  const input=get<HTMLTextAreaElement>('textarea');
  get<HTMLButtonElement>('[data-health=save-routine]').disabled=!routine;
  input.oninput=()=>{
   routine=line(input.value);root.dataset.healthStage=routine?'routine':'saved';
   const save=get<HTMLButtonElement>('[data-health=save-routine]');
   save.disabled=!routine||input.value.length>input.maxLength;
   save.textContent=routine&&contains(prior!.current_state,routine)?'Already saved · Continue':'Save routine';
   status(save.disabled&&routine?'Shorten the note before saving.':'')
  }
 }
 function complete(){
  stage('complete','How can I help next?',
   '<div class="hcReceipt">'+icon('tick',17)+(routine?'Goal and routine saved':'Goal saved')+' in Health</div>'+
   '<blockquote>'+e(goal)+'</blockquote>'+(routine?'<p class="hcLabel">Your routine</p><blockquote>'+e(routine)+'</blockquote>':'')+
   '<p class="hcCaption">I’ll draft a message for you to review. Only send health details you want to share with your AI provider.</p>'+
   button('plan','Help me plan','hcOption','next')+button('sources','Ask for evidence','hcOption','next')+
   button('done','Back to my day','metal'))
 }
 function unavailable(){
  stage('conflict','Let’s check your Health notes.',
   '<p class="hcCaption">I couldn’t verify this change. Your words are still here. Let’s read the latest version before trying again.</p>'+
   '<blockquote>'+e(action==='goals'?goal:routine)+'</blockquote>'+button('reload','Review latest','metal')+button('cancel','Close'))
 }
 async function load(){
  if(busy)return;
  setBusy(true);
  try{
   prior=await readPillar(api,'Health');
   if(!active())return;
   if(action==='current_state'&&!contains(prior.goals,goal))action='goals';
   setBusy(false);
   if(action==='goals')review();else saved();
   if(prior[action]){
    const existing=document.createElement('details');
    existing.className='hcEarlier';existing.innerHTML='<summary>Already in Health</summary><p>'+e(prior[action])+'</p>';
    get('.hcLabel').before(existing);
    const value=action==='goals'?goal:routine;
    if(value&&contains(prior[action],value)){
     const button=get<HTMLButtonElement>(action==='goals'?'[data-health=save]':'[data-health=save-routine]');
     button.textContent='Already saved · Continue'
    }
   }
  }catch{if(active()){setBusy(false);unavailable()}}
 }
 async function save(){
  if(!prior||busy)return;
  const value=action==='goals'?goal:routine;
  if(!value||action==='goals'&&details(goal).amount==='—')return status('Please check your entry.');
  setBusy(true);status('Checking your Health record…');
  try{
   const desired=append(prior[action],value);
   const record=await saveAnswer(api,prior,action,desired,active);
   if(!active())return;
   if(record[action]!==desired)throw Error();
   prior=record;
   setBusy(false);pulse('saved');
   if(action==='goals')saved();else complete();
   refresh()
  }catch{if(active()){setBusy(false);unavailable()}}
 }
 root.onclick=ev=>{
  if(busy)return;
  const k=(ev.target as Element).closest<HTMLElement>('[data-health]')?.dataset.health;
  if(k==='done'||k==='cancel')return handle('close');
  if(k==='speak'){if(dictation.active())dictation.finish();else void dictation.start();return}
  if(k==='discard')return dictation.cancel();
  if(k==='save'||k==='save-routine')return void save();
  if(k==='reload')return void load();
  if(k==='skip'){routine='';complete();return}
  if(k==='plan'||k==='sources'){
   const context='My Health goal is “'+goal+'”.'+(routine?' My routine is “'+routine+'”.':'');
   compose(k==='plan'?'Can you help me plan one realistic first step and identify what I should check with a clinician? '+context:
    'What reliable evidence is relevant to my goal? Please link the original sources, explain their limits and flag what to ask a clinician. '+context)
  }
 };
 stage('loading','Your health goal.',art()+'<p class="hcCaption">Opening Health…</p>');
 void load()
}
