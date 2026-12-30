import {names,icon} from './craft';
import {laneNote} from './workspaceLane';
import {dayText,shiftDay} from './dayPicker';
import {needsOutcome,requestStrategy,type StrategyRequest} from './strategyRequest';
import {clean,readSeasons,type CoachApi,type SeasonDoc,type TaskBook} from './seasonPlan';
import {coachStore} from './coachStore';
import {strategySignals,type Signal} from './strategySignals';
import {strategyTag,readStrategies,executeStrategy,reviewTitle,type StrategyPlan} from './strategyExecute';
import {cashGap,focusFor,startPlan,parseAdvice,type Proposal} from './strategyReason';
import type {guideInput} from './guideInput';
import type {TimeDraft} from './timePlanner';

type View={
 api:CoachApi,show:(title:string,html:string,tag:string,cls:string)=>void,escape:(v:unknown)=>string,
 connect:(el:HTMLElement,receive:(s:string,spoken:boolean)=>void)=>ReturnType<typeof guideInput>,
 life:any,events:any[],signals:Signal[],today:()=>string,refresh:()=>void,later:()=>void,
 open:(key:string)=>void,calendar:(request:TimeDraft,spoken?:boolean)=>void,
 observations?:string[],
 intercept?:(line:string,spoken:boolean,turn:(prompt:string)=>void)=>boolean
};
const date=(day:string)=>dayText(day,{day:'numeric',month:'short',year:'numeric'});
const button=(id:string,text:string,primary=false)=>'<button type="button" data-sp="'+id+'" class="'+(primary?'spPrimary':'spQuiet')+'">'+text+'</button>';
const human=(s:string)=>s.replace(/\b\d{4}-\d\d-\d\d\b/g,day=>Number.isFinite(Date.parse(day))?date(day):day);
const label=(s:Signal)=>names[s.index]+' · '+s.headline;
// These commands apply only inside the visible planner. A conversational
// answer, a question, or an instruction with conditions is never approval.
const savePlan=/^(?:(?:please|yes),? )?(?:save|confirm) (?:this |my |the )?(?:(?:90|ninety)[ -]day )?plan(?:,? please)?[.!]*$/i;
const stopVoice=/^(?:please,? )?stop (?:listening|recording)(?:,? please)?[.!?]*$/i;
const waiting=(text:string)=>'<p class="spWait" role="status"><span class="spOrbit" aria-hidden="true"></span><span>'+text+'</span></p>';
const verified='<svg class="spVerified" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path pathLength="1" d="m7.5 12 3.2 3.2 6-6.3"/></svg>';
const saveHint='Say “Save this plan” to save it with two priority tasks. Your calendar stays unchanged.';
export function strategyPanel(v:View,goal='',initial=-1,voice=false,alreadyAnswered=false,fromPillar=false,early?:StrategyRequest){
 const {api,escape:e}=v;
 v.show('Your priorities','<div class="spBody"></div><div role="status" class="spMessage"></div><div class="spTalk"></div>','12 pillars','strategyPanel');
 const sheet=document.querySelector<HTMLElement>('#dialog .strategyPanel')!;
 const title=sheet.querySelector<HTMLElement>('#sheetTitle')!;
 const body=sheet.querySelector<HTMLElement>('.spBody')!;
 const status=sheet.querySelector<HTMLElement>('.spMessage')!;
 const talk=sheet.querySelector<HTMLElement>('.spTalk')!;
 const field=<T extends HTMLElement=HTMLElement>(sel:string)=>body.querySelector<T>(sel)!;
 let closed=false,pending=false,earlyCapture=false,topic='',answer='',context:string[]=[];
 let plans:StrategyPlan[]=[],data:{doc:SeasonDoc,book:TaskBook}|undefined;
 let signals=v.signals,selected=initial,draft:Proposal|undefined,saved:StrategyPlan|undefined;
 let notes:ReturnType<typeof guideInput>|undefined,request:StrategyRequest|undefined,queued='';
 const alive=()=>!closed&&sheet.isConnected;
 const store=coachStore(api,alive);
 const focus=()=>signals.find(s=>s.index===selected)||signals[0];
 const other=()=>signals.find(s=>s.index!==focus().index&&s.priority>=3);
 const constraint=(s:Signal)=>label(s)+' · '+s.evidence;
 const halt=()=>{notes?.stop();notes=undefined;talk.hidden=true;talk.replaceChildren()};
 // A manually started or cancelled dictation owns the next turn. A stop
 // command is consumed inside guideInput and never reaches receive().
 talk.addEventListener('click',event=>{
  if(pending&&(event.target as Element).closest('.geMic,.geStop'))voice=false
 },true);
 const speak=(q:string)=>{
  if(!notes){
   talk.hidden=false;
   notes=v.connect(talk,(line,spoken)=>{
    if(!alive())return;
    voice=spoken;
    const beforeDraft=earlyCapture;
    earlyCapture=false;
    if(spoken&&stopVoice.test(clean(line))){voice=false;notes?.cancel();return}
    if(v.intercept?.(clean(line),spoken,speak))return;
    if(savePlan.test(clean(line))){
     if(!draft||pending||!field('[data-sp=save]')){
      status.textContent='Once the draft is ready, say “Save this plan”.';laneNote(talk,status.textContent);return
     }
     if(field('[data-sp=retry]')){
      status.textContent='This draft needs your review. Check it on screen before saving.';
      speak(status.textContent);return
     }
     if(beforeDraft){speak('Your draft is ready now. Say “Save this plan” to confirm.');return}
     void save();return
    }
    if(pending){
     queued=clean(line);notes?.cancel();
     const form=talk.querySelector('form');
     if(form)form.inert=true;
     status.textContent='I’ll work that into the plan as soon as the first draft is ready.';
     laneNote(talk,status.textContent);return
    }
    if(!draft){begin(line);return}
    const current=collect();
    if(!current)return;
    refine(current,clean(line))
   });
  }
  if(q)laneNote(talk,q);
  const form=talk.querySelector('form');
  if(form&&!queued)form.inert=false;
  if(q&&voice&&!talk.contains(document.activeElement)&&!talk.querySelector('input')?.value&&form?.dataset.phase==='idle')notes.read(q)
 };
 function render(heading:string,html:string,msg='',keepInput=false){
  if(!keepInput)halt();
  status.textContent=msg;
  title.textContent=heading;body.innerHTML=html;if(!keepInput||!talk.contains(document.activeElement))sheet.scrollTop=0
 }
 const choice=(id:string,index:number)=>'<select id="'+id+'" aria-label="Pillar">'+names.map((name,n)=>
  '<option value="'+n+'"'+(index===n?' selected':'')+'>'+name+'</option>').join('')+'</select>';
 const proof=(s:Signal)=>'<div class="spProof"><small>'+e(label(s))+'</small>'+(s.evidence?'<p>'+e(human(s.evidence))+'</p>':'')+
  '<strong>'+e(s.question)+'</strong></div>';
 function review(){
  draft=undefined;saved=undefined;topic=answer='';context=[];delete sheet.dataset.unsaved;
  const s=focus(),second=other(),onTopic=plans.filter(p=>p.index===s.index);
  const all=[...onTopic,...plans.filter(p=>p.index!==s.index)];
  const links=all.map(p=>button('saved-'+plans.indexOf(p),'<small>'+names[p.index]+' · '+date(p.start)+'</small><span>'+e(p.goal)+'</span>'+icon('next',16)));
  render('Your priorities','<div class="spRow"><span>Review a pillar</span>'+choice('spArea',s.index)+'</div>'+
   proof(s)+'<p class="spAction">'+e(s.action)+'</p>'+
   (second?'<p class="spTrade"><b>Also worth a look</b> '+e(label(second))+' · '+e(human(second.evidence))+'</p>':'')+
   (links.length?'<div class="spLinks">'+links[0]+(links.length>1?'<details><summary>Other plans · '+(links.length-1)+'</summary>'+links.slice(1).join('')+'</details>':'')+'</div>':'')+
   '<div class="spRow">'+(Number.isInteger(s.taskId)?button('task-'+s.taskId,'Review task'):button('open','Open '+names[s.index]))+button('later','Later today')+'</div>'+
   '<h3>What should we change over 90 days?</h3><p class="spMuted">Tell me a goal to start a planning chat. I’ll use your words'+(s.evidence||second?' and the observations above':'')+'.</p>',
   !data?'I couldn’t read all your plans and tasks. You can still explore a draft.':'');
  field<HTMLSelectElement>('#spArea').onchange=ev=>{selected=Number((ev.target as HTMLSelectElement).value);review()};
  speak(s.question)
 }
 const ranges=(p:StrategyPlan)=>p.phases.map((phase,i)=>{
  const start=Math.floor(p.days*i/3),end=Math.floor(p.days*(i+1)/3)-1;
  return '<li><small>'+dayText(shiftDay(p.start,start),{month:'short',day:'numeric'})+' – '+dayText(shiftDay(p.start,end),{month:'short',day:'numeric'})+'</small><p>'+e(phase)+'</p></li>'
 }).join('');
 const timeline=(p:StrategyPlan)=>'<ol class="spRoad">'+ranges(p)+'</ol>';
 const period=(p:StrategyPlan)=>'<small>'+date(p.start)+' – '+date(shiftDay(p.start,p.days-1))+'</small>';
 function readPlan(p:StrategyPlan){
  saved=p;draft=undefined;selected=p.index;delete sheet.dataset.unsaved;
  const linked=data?.book.tasks.filter(t=>t.tags.includes(strategyTag(p)))||[];
  const task=(text:string,day:string)=>{
   const t=linked.find(t=>t.text===text&&t.tags.includes('on-'+day));
   return t?button('task-'+t.id,'<small>'+(t.done?'Done':'Planned')+' · '+date(day)+'</small><span>'+e(text)+'</span>'+icon('next',16)):
    '<p>'+e(text)+' · No matching task</p>'
  };
  render(names[p.index]+' plan',period(p)+'<h3>'+e(p.goal)+'</h3><p>'+e(p.metric)+'</p>'+
   '<div class="spLinks">'+task(p.step,p.day)+task(reviewTitle(p),p.review)+'</div>'+
   (linked.some(t=>!t.done&&t.text===p.step)?button('time','Find '+p.minutes+' min for this',true):'')+
   timeline(p)+button('back','Review priorities')+button('rethink','Rethink this plan')+'<p class="spMuted">Rethinking opens a planning chat with this plan and its task status. You decide whether to save a new plan.</p>');
 }
 function begin(line:string){
  const raw=clean(line),split=raw.indexOf(' — ');
  const goal=split>0&&needsOutcome(raw.slice(0,split))?raw.slice(split+3):raw;
  if(goal.length>350||/[<>]/.test(goal)){status.textContent='Give me the goal in one short sentence, without angle brackets.';return}
  const prior=focus(),second=other();
  if(needsOutcome(goal)){
   // The live opener has already asked this one question. Resume listening
   // only if this was a hands-free turn with audible playback.
   const asked=alreadyAnswered;alreadyAnswered=false;
   const question='What would you like to be different in 90 days?';
   render('Your 90-day plan','<h3>'+question+'</h3><p class="spMuted">Tell me one specific change. I’ll build the plan around it.</p>');
   speak(asked?'':question);
   if(asked&&voice&&!talk.contains(document.activeElement))notes?.listen();
   return
  }
  const n=focusFor(goal);
  if(n>=0)selected=n;
  const s=focus();
  // Only share the user's related follow-up and visible review observations.
  context=notes?['Focus on '+names[s.index],...[prior,second].flatMap(item=>item?.evidence?[constraint(item)]:[])]:[];
  if(v.observations?.length)context.push(...v.observations.splice(0,2));
  draft=startPlan(goal,s,early?.start||v.today());sheet.dataset.unsaved='true';
  if(alreadyAnswered){alreadyAnswered=false;edit('Your voice chat has already replied. This is a local starting point.');return}
  void reason()
 }
 // Keep user edits across a new model turn. Only send the selected trade-off
 // and explicitly entered corrections, even when more signals exist locally.
 function refine(current:StrategyPlan,line:string){
  const old=draft!.plan;
  const corrections=(['step','metric','minutes'] as const).flatMap(field=>current[field]!==old[field]?[field+' = '+current[field]]:[]);
  if(current.index!==old.index)corrections.push('Pillar = '+names[current.index]);
  if(corrections.length)context.push('My edits to preserve · '+corrections.join(', '));
  draft!.plan=current;answer=line;void reason()
 }
 async function reason(){
  if(!draft||pending||!alive())return;
  const p=draft.plan;
  pending=true;
  render('Your 90-day plan',period(p)+'<h3>'+e(p.goal)+'</h3>'+
   (cashGap(p.goal)?'<p class="spGap">'+e(cashGap(p.goal))+'</p>':'')+
   '<div class="spProof"><small>First question</small><strong>'+e(draft.question)+'</strong></div>'+waiting(answer?'Updating your draft with your answer…':'Drafting your 90-day plan. You can add a detail below.')+button('stop','Use a local draft'));
  const run=request=early||requestStrategy(api,p.goal,p.start,p.index,context,answer,topic);
  early=undefined;
  // Leave the reply field usable while reasoning. Never silently submit
  // text still being edited, nor replace a live dictation with the result.
  speak('');
  laneNote(talk,answer?'I’m updating your plan.':'I’m drafting your plan. What else should I take into account?','guide',true);
  const raw=await run.result;
  if(!alive()||request!==run)return;
  pending=false;request=undefined;topic=run.topic;
  const proposed=parseAdvice(raw,p);
  if(proposed){draft=proposed;selected=proposed.plan.index}
  if(queued){
   const line=queued;queued='';
   answer=answer?answer+' '+line:line;
   void reason();return
  }
  edit(proposed?'':'I couldn’t verify a new AI plan. Your previous or local draft is still here. Check the details or try again.')
 }
 function edit(warning=''){
  const {plan:p,challenge,question}=draft!,gap=cashGap(p.goal),cross=other();
  const end=shiftDay(p.start,p.days-1);
  // An answer started before this draft appeared can refine it, never save it.
  const phase=talk.querySelector('form')?.dataset.phase;
  earlyCapture=!!phase&&phase!=='idle';
  render('Your 90-day plan',period(p)+'<h3>'+e(p.goal)+'</h3>'+
   (warning?'<p class="spTrade">'+warning+'</p>'+button('retry','Ask for a plan'):
    '<p class="spMuted">'+saveHint+'</p>')+
   (gap?'<p class="spGap">'+e(gap)+'</p>':'')+
   '<div class="spProof"><small>What I’d challenge</small><strong>'+e(challenge)+'</strong></div>'+
   (cross?'<div class="spTrade"><b>'+e(label(cross))+'</b> '+e(human(cross.evidence))+'<span>'+e(cross.question)+'</span>'+
    (!context.includes(constraint(cross))?button('include','Ask AI to account for '+names[cross.index]):'<span>Included in your planning request</span>')+'</div>':'')+
   '<div class="spRow"><span>Measure in</span>'+choice('spIndex',p.index)+'</div>'+
   '<label>How we’ll measure it<textarea name="metric" rows="3" maxlength="180">'+e(p.metric)+'</textarea></label>'+
   timeline(p)+
   '<div class="spWork"><label>First step<textarea name="step" maxlength="140" rows="2">'+e(p.step)+'</textarea></label>'+
   '<div class="spRow"><label>Do this on<input type="date" name="day" min="'+v.today()+'" max="'+shiftDay(end,-1)+'" value="'+p.day+'"></label>'+
   '<label>Time<select name="minutes">'+[15,30,45,60,90,120].map(n=>'<option value="'+n+'"'+(n===p.minutes?' selected':'')+'>'+n+' min</option>').join('')+'</select></label></div>'+
   '<label>Review the result on<input type="date" name="review" min="'+shiftDay(p.day,1)+'" max="'+end+'" value="'+p.review+'"></label></div>'+
   button('save','Save plan & 2 priority tasks',true)+
   '<p class="spMuted">Adds the plan to This season with a first step and a review. Your calendar stays unchanged.</p>'+
   '<h3>'+e(question)+'</h3><p class="spMuted">Reply to refine this draft in the planning chat.</p>','',true);
  field<HTMLInputElement>('[name=day]').onchange=ev=>{
   const day=(ev.target as HTMLInputElement).value,r=field<HTMLInputElement>('[name=review]');
   if(day&&day<end){r.min=shiftDay(day,1);if(day>=r.value)r.value=r.min}
  };
  speak(warning?'The draft needs your review. '+question:
   answer?'Updated. Say “Save this plan” or tell me what to change.':question)
 }
 function collect(){
  const get=(id:string)=>field<HTMLInputElement>('[name='+id+']').value.trim();
  const p={...draft!.plan,index:+field<HTMLSelectElement>('#spIndex').value,day:get('day'),review:get('review'),metric:clean(get('metric')),step:clean(get('step')),minutes:+get('minutes')};
  if(!p.metric||!p.step||!p.day||!p.review||p.day<v.today()||p.review<=p.day||p.review>=shiftDay(p.start,p.days)){
   status.textContent='Add a measure and first step. Pick today or later, then a review before the plan ends.';status.scrollIntoView({block:'nearest'});return
  }
  return p
 }
 async function save(){
  const p=collect();if(!p)return;
  if(!data){status.textContent='Reconnect and reopen this draft before saving.';return}
  pending=true;sheet.dataset.saving='true';body.inert=true;halt();
  status.textContent='Checking the plan and both tasks…';
  try{
   const result=await executeStrategy(api,alive,p,data.doc,data.book);
   if(!alive())return;
   if(result.saved)v.refresh();
   if(result.error||!result.saved||!result.action||!result.review){
    status.textContent=(result.saved?'Plan verified. '+(Number(result.action)+Number(result.review))+' of 2 tasks verified. ':'')+result.error;
    if(result.saved){
     body.querySelectorAll('input,select,textarea').forEach(input=>input.setAttribute('disabled',''));
     field('[data-sp=save]').textContent='Check and retry missing tasks'
    }
    status.scrollIntoView({block:'nearest'});return
   }
   saved=p;draft=undefined;delete sheet.dataset.unsaved;
   render('Plan saved',period(p)+'<h3>'+e(p.goal)+'</h3><div class="spProof"><small class="spReceipt">'+verified+names[p.index]+' · 2 tasks verified</small><strong>'+date(p.day)+' · '+e(p.step)+'</strong><p>'+date(p.review)+' · Review '+e(p.metric)+'</p></div>'+
    '<p>Would you like to find a time for the first step?</p>'+button('time','Find '+p.minutes+' min',true)+button('tasks','See my tasks')+
    '<p class="spMuted">You’ll review the time before adding it to your calendar.</p>');
   {
    talk.hidden=false;
    notes=v.connect(talk,(line,spoken)=>{
     if(!alive())return;
     if(spoken&&stopVoice.test(clean(line))){voice=false;notes?.cancel();return}
     if(v.intercept?.(clean(line),spoken,speak))return;
     if(/^(?:yes|find time|yes,? please)[!.]?$/i.test(line)){reserve(spoken);return}
     const response=/^(?:no|no thanks|not now)[.!]*$/i.test(line)?'I’ll leave your calendar as it is.':'Say “Find time” to preview the first step, or “Open calendar” to see your day.';
     laneNote(talk,response);if(spoken&&!/^no|not now/i.test(line))notes?.read(response)
    });
    const ready='Plan and tasks saved. Shall I find a time for your first step?';
    laneNote(talk,ready);
    if(voice)notes.read(ready);else notes.ready()
   }
  }finally{if(alive()){pending=false;delete sheet.dataset.saving;body.inert=false}}
 }
 function reserve(spoken=false){
  if(saved)v.calendar({title:saved.step,minutes:saved.minutes,day:saved.day},spoken)
 }
 body.onclick=ev=>{
  const id=(ev.target as Element).closest<HTMLElement>('[data-sp]')?.dataset.sp;
  if(!id||!alive())return;
  if(id==='stop'&&request){
   request.abort();request=undefined;pending=false;
   const note=queued;queued='';edit('AI review stopped. This draft remains available.');
   if(note){
    notes?.cancel();const input=talk.querySelector('input')!;
    input.value=note;input.dispatchEvent(new Event('input'))
   }
   return
  }
  if(pending)return;
  if(id==='save')void save();
  else if(id==='include'){
   const p=collect(),s=other();
   if(!p||!s||context.includes(constraint(s)))return;
   context.push(constraint(s));
   refine(p,'Adjust the plan for this other commitment. Name the trade-off and tell me what to protect or postpone.')
  }
  else if(id==='retry'){const p=collect();if(p){draft!.plan=p;void reason()}}
  else if(id==='open')v.open('pillar-'+focus().index);
  else if(id==='time')reserve();
  else if(id==='tasks')v.open('rec-tasks');
  else if(id.startsWith('task-'))v.open('rec-'+id);
  else if(id.startsWith('saved-'))readPlan(plans[Number(id.slice(6))]);
  else if(id==='later')v.later();
  else if(id==='back')review();
  else if(id==='rethink'&&saved){
   const p=saved;
   context=['Review my previous '+names[p.index]+' plan from '+p.start+' and suggest a changed approach.',p.metric,p.step,p.phases.join(' '),
    ...data!.book.tasks.filter(t=>t.tags.includes(strategyTag(p))&&(t.text===p.step||t.text===reviewTitle(p))).slice(0,2).map(t=>t.text+' · '+(t.done?'done':'open'))];
   draft=startPlan(p.goal,focus(),v.today());sheet.dataset.unsaved='true';void reason()
  }
 };
 async function load(){
  try{
   const fresh=await store.read();
   if(!alive())return;
   plans=readStrategies(fresh.doc);
   signals=strategySignals({life:v.life,events:v.events,seasons:readSeasons(fresh.doc),strategies:plans,book:fresh.book,today:v.today()});
   data=fresh
  }catch{/* A draft can still be explored without approval to save. */}
  if(!alive())return;
  const match=plans.find(p=>p.index===initial);
  if(fromPillar&&match){readPlan(match);return}
  if(goal&&goal.length<=350&&!/[<>]/.test(goal))begin(goal);
  else{review();if(goal)status.textContent='Please shorten the goal to one sentence without angle brackets.'}
 }
 render('Your priorities',waiting('Checking your plans and commitments…'));
 void load();
 return ()=>{closed=true;early?.abort();request?.abort();halt()}
}
