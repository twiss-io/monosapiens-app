import {engraving} from './pillarMotion';
import {icon} from './craft';
import {pulse} from './feedback';
import {makeDictation,dictationStatus} from './dictate';
import {readPillar,saveAnswer} from './pillarGoal';
import {showSavedGoal} from './pillarSaved';
import type {PillarRecord} from './pillarGoal';
import type {CoachApi} from './seasonPlan';
import styles from './healthConversation.css?inline';

// A local, editable draft. A measurement, a request for advice or someone
// else's goal belongs in conversation, never in the user's Health record.
const weight=/\b(\d{1,4}(?:[.,]\d{1,2})?)\s*(kgs?|kilos?|kilograms?|lbs?|pounds?)\b/gi;
const duration=/^(?:in |within |over |after |by |for )?(?:the next )?(?:\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|eighteen|twenty[- ]four)[ -]?(?:days?|weeks?|wks?|months?|mos?|years?|yrs?)$/i;
const deadline=/^(?:(?:by|before|until)\s+.{1,60}|(?:in |within |over )?(?:\d+\s*[-–—]\s*\d+|\d+ (?:to|and) \d+)\s*(?:days?|weeks?|months?|years?)|in (?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\w*(?: \d{4})?)$/i;
const intention=/^(?:(?:i (?:want|need|aim|hope|plan|intend) to|i(?:['’]d| would) (?:like|love) to|i(?:['’]m| am) (?:aiming|trying) to|my (?:weight |health )?goal is to) (?:weigh(?: in at)?|reach|be(?: in| at)?|(?:get|go)(?: down| up)? to|hit|maintain|stay at|drop to)|i want my weight to be|i(?:['’]m| am) aiming for|(?:my )?(?:weight (?:goal|target)|(?:goal|target|desired) weight|health goal|goal)(?: is| of|:| =)?|(?:set|make|change|update) (?:my )?(?:health|weight) goal(?: to| of|:)?)(?: about| around| exactly)?$/i;
const avoid=/[?]|\b(?:not|never|no|if|or|don['’]?t|do not|should|could|how|why|safe|advice|avoid|private|journal|forget|lifting|lift|barbell|dumbbells?|bench(?:ing)?|press(?:ing)?|squats?|deadlifts?|reps?|weighs|for my|my friend|my partner|he|she|they|his|her|their)\b/i;
function details(text:string){
 const weights=Array.from(text.matchAll(weight));
 const to=weights.at(-1);
 const empty={amount:'—',horizon:'No date set'};
 if(!to||weights.length>2||Number(to[1].replace(',','.'))<=0||avoid.test(text))return empty;
 const first=weights[0];
 const introduction=text.slice(0,first.index).trim();
 let prefix=introduction.replace(/\s+/g,' ')
  .replace(/^(?:(?:hey|hi|hello)[,! ]+)?monosapiens?[,! ]+/i,'').replace(/^please /i,'');
 if(weights.length===2){
  if(!/ from$/i.test(prefix)||!/^to$/i.test(text.slice(first.index!+first[0].length,to.index).trim()))return empty;
  prefix=prefix.replace(/ from$/i,'').replace(/\b(?:go|move)$/i,'get to')
 }
 // Checking only a verb somewhere in the sentence can turn a relative's
 // goal, a gym milestone or the end of a range into a body weight target.
 if(introduction&&!intention.test(prefix))return empty;
 const tail=text.slice(to.index!+to[0].length).trim().replace(/[.!]+$/,'').replace(/^,\s*/,'').trim();
 if(tail&&!deadline.test(tail)&&!duration.test(tail))return empty;
 const horizon=duration.test(tail)?tail.replace(/^in (?:the next )?/i,''):tail;
 return {amount:to[1]+' '+to[2],horizon:horizon||empty.horizon}
}
export function healthIntent(text:string){
 // A bare measurement is fine whilst editing a goal, but insufficient
 // evidence to take the user out of an ordinary conversation.
 if(text.length>900||/^\s*\d/.test(text))return false;
 return details(text).amount!=='—'
}

type Options={
 api:CoachApi,show:(title:string,html:string,tag:string,cls:string)=>void,
 escape:(v:string)=>string,handle:(key:string)=>void,compose:(draft:string)=>void,refresh:()=>void,
 voice?:boolean,canDictate?:boolean,canLeave?:()=>boolean
};
const button=(action:string,label:string,cls='hcLink',glyph='')=>
 '<button type="button" data-health="'+action+'" class="'+cls+'">'+label+(glyph?icon(glyph,16):'')+'</button>';
const line=(s:string)=>s.replace(/[\r\n\t\u0085\u2028\u2029]+/g,' ').trim();
const comparable=(s:string)=>s.trim().toLowerCase().replace(/\s+/g,' ').replace(/[.!]+$/,'')
 .replace(weight,(_,n,unit)=>n.replace(',','.')+unit);
function contains(before:string,value:string){
 const wanted=comparable(value);
 return before.split(' • ').some(entry=>{
  const quoted=/^Season \([^)]+\): “(.*)”$/.exec(entry);
  return comparable(quoted?.[1]??entry)===wanted
 })
}
const append=(before:string,value:string)=>!before?value:contains(before,value)?before:before+' • '+value;
const privacy='<p class="hcCaption">Only the words you approve go into Health. No calendar events are added.</p>';

export function healthConversation(text:string,options:Options,addRoutine=false){
 const {api,show,escape:e,handle,compose,refresh,voice,canDictate,canLeave}=options;
 if(!document.getElementById('healthConversationStyle')){
  const tag=document.createElement('style');tag.id='healthConversationStyle';tag.textContent=styles;document.head.append(tag)
 }
 let goal=line(text),routine='',busy=false,prior:PillarRecord|undefined;
 let action:'goals'|'current_state'=addRoutine?'current_state':'goals';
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
 const lifetime=new AbortController(),{signal}=lifetime;
 function dirty(){
  return root.dataset.healthStage!=='complete'&&(
   !!routine||action==='goals'&&goal!==line(text)||root.dataset.healthStage==='conflict')
 }
 function mayLeave(){
  if(busy)return false;
  // The mic must stop even while a browser confirmation is on screen.
  dictation.cancel();
  return !dirty()||window.confirm('Discard unsaved Health edits? Choose Cancel to keep working.')
 }
 function dismiss(){
  if(!mayLeave())return;
  // Sending a typed goal emptied the composer. Put its original words back
  // when the user changes their mind or closes during the first read.
  if(action==='goals'&&!voice)compose(text);
  else handle('close')
 }
 panel.parentElement!.addEventListener('click',ev=>{
  if(active()&&(ev.target as Element).closest('[data-act=close]')){ev.preventDefault();dismiss()}
 },{signal});
 document.addEventListener('keydown',ev=>{
  if(active()&&ev.key==='Escape'&&!ev.defaultPrevented){ev.preventDefault();dismiss()}
 },{signal,capture:true});
 window.addEventListener('beforeunload',ev=>{
  if(!active()||!(busy||dirty()||dictation.active()||action==='goals'&&!voice))return;
  ev.preventDefault();ev.returnValue=true
 },{signal});
 const watcher=new MutationObserver(()=>{if(!active()){lifetime.abort();dictation.cancel();watcher.disconnect()}});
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
 function review(loading=false){
  action='goals';
  if(root.dataset.healthStage!=='loading'||!root.querySelector('[name=healthGoal]'))stage(loading?'loading':'review','Did I get that right?',art()+
   '<label class="hcLabel">Your goal, in your words<textarea rows="3" name="healthGoal" maxlength="900" spellcheck="true">'+e(goal)+'</textarea></label>'+
   (voice?'<p class="hcCaption">You sent this by voice. Check the wording before adding it to Health.</p>':privacy)+
   button('save','Save goal','metal','next')+button('cancel','Cancel'));
  const input=get<HTMLTextAreaElement>('textarea');
  input.readOnly=loading;
  get<HTMLButtonElement>('[data-health=save]').disabled=loading;
  if(loading){status('Checking your goals in Health…');return}
  root.dataset.healthStage='review';status('');
  input.oninput=()=>{
   goal=line(input.value);
   const d=details(goal);
   get('[data-hc=amount]').textContent=d.amount;get('[data-hc=horizon]').textContent=d.horizon;
   const valid=d.amount!=='—'&&goal.length<=900;
   const save=get<HTMLButtonElement>('[data-health=save]');
   save.disabled=!valid;save.textContent=contains(prior!.goals,goal)?'Already saved · Continue':'Save goal';
   status(valid?'':'Use a single target weight with a unit, such as “70 kg in 3 months”.')
  }
 }
 function saved(){
  action='current_state';
  stage(routine?'routine':'saved','What does your routine look like now?',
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
   save.disabled=!routine||routine.length>input.maxLength;
   save.textContent=routine&&contains(prior!.current_state,routine)?'Already saved · Continue':'Save routine';
   status(save.disabled&&routine?'Shorten the note before saving.':'')
  }
 }
 function dashboard(known=false){
  root.dataset.healthStage='complete';
  const label=routine?'Goal and routine saved in Health':known?'Already in Health':'Saved in Health';
  handle('pillar-2');
  const receipt=showSavedGoal(2,goal,label,routine);
  if(!receipt){
   if(active())stage('complete',label,'<blockquote>'+e(goal)+'</blockquote>'+button('open','Open Health','metal'));
   return
  }
  // Keep optional questions within reach without making the person answer
  // another questionnaire to get back to their real Health dashboard.
  const actions=document.createElement('div');actions.className='psSavedOptions';
  actions.innerHTML=(!routine?button('routine','Add routine',''):'')+
   button('plan','Plan a step','')+button('sources','Ask for sources','');
  receipt.append(actions);
  actions.onclick=ev=>{
   const k=(ev.target as Element).closest<HTMLElement>('[data-health]')?.dataset.health;
   if(!k||!receipt.isConnected)return;
   if(canLeave ? !canLeave() : receipt.closest('.psSheet')?.querySelector('[data-draft],[aria-busy=true]'))return;
   if(k==='routine'){healthConversation(goal,options,true);return}
   const context='My Health goal is “'+goal+'”.'+(routine?' My routine is “'+routine+'”.':'');
   compose(k==='plan'?'Can you help me plan one realistic first step and identify what I should check with a clinician? '+context:
    'What reliable evidence is relevant to my goal? Please link the original sources, explain their limits and flag what to ask a clinician. '+context)
  }
 }
 function unavailable(){
  stage('conflict','Let’s check your Health notes.',
   '<p class="hcCaption">I couldn’t verify this change. Your words are still here. Let’s read the latest version before trying again.</p>'+
   '<blockquote>'+e(action==='goals'?goal:routine)+'</blockquote>'+button('reload','Review latest','metal')+button('cancel','Close'))
 }
 async function load(){
  if(busy)return;
  // Allow a slow initial read to be dismissed. A reload or a write must
  // finish verification before another action can be taken.
  if(root.dataset.healthStage!=='loading')setBusy(true);
  try{
   prior=await readPillar(api,'Health');
   if(!active())return;
   const missing=action==='current_state'&&!contains(prior.goals,goal);
   if(missing)action='goals';
   setBusy(false);
   if(action==='goals')review();else saved();
   if(missing)status('This goal is no longer in Health. Check it before adding it back.');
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
  if(!prior||busy||dictation.active())return;
  const value=action==='goals'?goal:routine;
  if(!value||value.length>(action==='goals'?900:600)||action==='goals'&&details(goal).amount==='—')return status('Please check your entry.');
  const known=contains(prior[action],value);
  setBusy(true);status(known?'Checking your Health record…':'Saving in Health…');
  get(action==='goals'?'[data-health=save]':'[data-health=save-routine]').textContent=known?'Checking…':'Saving…';
  try{
   const desired=append(prior[action],value);
   const record=await saveAnswer(api,prior,action,desired,active);
   if(!active())return;
   if(record[action]!==desired)throw Error();
   prior=record;
  }catch{if(active()){setBusy(false);unavailable()}return}
  setBusy(false);pulse('saved');
  // A conflicting edit may have removed the goal during a routine save.
  // Re-approving that goal does not also approve the pending routine.
  if(action==='goals'&&routine){
   saved();status('Your goal is saved. Review your routine before saving it.')
  }else dashboard(known);
  refresh()
 }
 root.onclick=ev=>{
  if(busy)return;
  const k=(ev.target as Element).closest<HTMLElement>('[data-health]')?.dataset.health;
  if(k==='done'||k==='cancel')return dismiss();
  if(k==='speak'){if(dictation.active())dictation.finish();else void dictation.start();return}
  if(k==='discard')return dictation.cancel();
  if(k==='save'||k==='save-routine')return void save();
  if(k==='reload')return void load();
  if(k==='skip'){if(mayLeave()){routine='';dashboard(true)}return}
  if(k==='open')dashboard(true)
 };
 if(addRoutine)stage('loading','Your routine.',art()+'<p class="hcCaption">Opening Health…</p>');
 else review(true);
 void load()
}
