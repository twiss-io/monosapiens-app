import {card,control} from './conversationRoom';
import type {ConversationRoom,Turn} from './conversationRoom';
import {names} from './craft';
import {timedPriority} from './dailyIntent';
import {splitGoals,targetHint,rhythmHint,timePreference} from './conversationHints';
import type {Preference} from './conversationHints';
import timingCss from './goalTiming.css?inline';
import {guideFor,distance} from './coachPillars';
import {coachStore} from './coachStore';
import {clean,firstSteps,readSeasons,slotTitle} from './seasonPlan';
import type {CoachApi,Season,TaskBook} from './seasonPlan';
import {saveGoal} from './pillarGoal';
import {proposeWeek,bookWeek,calendarFile} from './seasonCalendar';
import type {SlotChoice} from './seasonCalendar';
import {recommendedFocus} from './focusActivity';
import {dayText,shiftDay,timeZoneLabel} from './dayPicker';
import {localDates} from './dailyInsight';

type Options={
 api:CoachApi,escape:(s:string)=>string,local:()=>boolean,zone:()=>string|undefined,name:()=>string,
 refresh:()=>void,planned?:()=>void,manual:(n?:number)=>void,course:(n?:number)=>void,finish:()=>void,restart?:()=>void
};
type Goal=ReturnType<typeof splitGoals>[number];
type Actions=Record<string,()=>void>;
const primary=(id:string,label:string)=>control(id,label,'jrPrimary');
const secondary=(id:string,label:string)=>control(id,label,'jrSecondary');
const caption=(s:string)=>'<p class="jrCaption">'+s+'</p>';
const tasks=(n:number)=>n+' task'+(n===1?'':'s');
const blocks=(n:number)=>n+' block'+(n===1?'':'s');
const dateLabel=(day:string)=>dayText(day,{weekday:'short',day:'numeric',month:'short'});

export function goalJourney(room:ConversationRoom,opts:Options,pillar?:number,initialGoal='',quick=false){
 if(!document.getElementById('jrTimingStyles')){
  const style=document.createElement('style');style.id='jrTimingStyles';style.textContent=timingCss;document.head.append(style)
 }
 const {api,escape:e,local,refresh}=opts;
 const {active,remember,edit,issue,lock}=room;
 const store=coachStore(api,active),zone=opts.zone(),date=localDates(zone);
 const today=()=>date(new Date());
 const previous:(()=>void)[]=[];
 let input=initialGoal,choices:Goal[]=[],chosen=-1,n=pillar,step='',count=2;
 let adjusted='',attemptedTiming=false;
 let preference:Preference={},availability='',previewDay='',calendarName='';
 const zoneName=timeZoneLabel(zone);
 let draft:Season,slots:SlotChoice[]=[],selected:SlotChoice[]=[],pending:SlotChoice[]=[];
 // Suggestions stay in step order even when the calendar shifts their dates.
 // A rejected step must stay out through Back, retries and time checks.
 const excluded=new Set<number>();
 let attempted=false,seasonSaved=false,pillarSaved=false,added=0,booked=0,triedCalendar=false;
 function resetReceipts(){
  excluded.clear();
  attempted=seasonSaved=pillarSaved=triedCalendar=false;added=booked=0;pending=[]
 }
 const manual=()=>opts.manual(n);
 const form=control('manual','Open the detailed planner');
 const continueSetup=(restart=false)=>{
  if(!room.canLeave())return;
  edit(false);if(restart&&opts.restart)opts.restart();else opts.course()
 };
 const next=(answer:string,back:()=>void,show:()=>void)=>{
  remember(answer);edit(true);previous.push(back);show()
 };
 function back(){
  const page=previous.pop();
  if(page){room.undo();page()}else intake()
 }
 function turn(t:Turn){
  room.ask({group:'Your season',pillar:n===undefined?undefined:names[n],...t})
 }
 const detail=(label:string,text:string,body='')=>'<div class="jrPlan"><small>'+e(label)+'</small><strong>'+e(text)+'</strong>'+
  (body?'<p>'+e(body)+'</p>':'')+'</div>';
 function intake(){
  quick=false;previous.length=0;n=pillar;
  const name=opts.name();
  turn({key:'goal-intake',progress:10,prompt:input&&n!==undefined?'Is this the goal you had in mind?':(name?name+', what':'What')+' would you love to make progress on?',
   intro:n===undefined?'You can tell me a few things. We’ll pick one to start.':input?'I brought over your words from '+names[n]+'. Edit them or send as they are.':'Let’s make a little space for '+names[n]+'.',
   placeholder:'Type a goal or tell me out loud…',prefill:input,limit:900,
   content:caption('We’ll review everything together before saving.')+form,
   answer:value=>{
    const goals=splitGoals(value);
    if(!goals.length)return issue('Tell me one thing you want to do.');
    input=value;choices=goals;next(input,intake,pick)
   },actions:{manual},skip:continueSetup})
 }
 function pick(){
  if(choices.length===1){choose(0);return}
  const actions:Actions={};
  turn({key:'goal-pick',prompt:'Which one would make the biggest difference?',progress:17,back,
   content:choices.map((choice,i)=>{
    actions['goal-'+i]=()=>next(choice.goal,pick,()=>choose(i));
    return secondary('goal-'+i,e(choice.goal))
   }).join('')+caption('Only your choice will be planned. You can come back to the others here.')+
   control('together','Keep these as one goal'),actions:{...actions,together:()=>{
    choices=[{goal:clean(input),pillar:choices[0].pillar}];pick()
   }}})
 }
 function choose(index:number){
  resetReceipts();adjusted='';attemptedTiming=false;
  chosen=index;
  const {goal,pillar:area}=choices[index];
  n=pillar??names.indexOf(area);
  if(!names[n])n=1;
  const hints=rhythmHint(goal);
  preference=timePreference(goal,today());
  count=hints.count||1;
  draft={goal,why:'',pillar:names[n],start:today(),weeks:hints.weeks||1,week:'',minutes:hints.minutes||25,
   window:hints.window||'Any time',review:'',tag:'',coach:''};
  step='';
  if(quick&&names[n]){
   const family=/\b(?:family|kids?|children|son|daughter|parents?|partner|wife|husband|mum|mom|dad)\b/i.test(goal);
   if(pillar===undefined&&family&&draft.pillar==='Identity'){n=4;draft.pillar=names[n]}
   if(n===1&&pillar===undefined){quick=false;areas();return}
   if(n===9){
    Object.assign(draft,targetHint(goal));
    step=firstSteps(n,goal)[1]
   }else{
    const core=goal.split(/\s+(?=(?:at|after|before|for)\s+\d|(?:on\s+|every\s+|next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b|today\b|tomorrow\b|\d{4}-\d\d-\d\d)/i)[0];
    const action=core.trim()||goal;
    // These shortcuts already show the duration in the time slot and the
    // task. Keep the original goal, including its duration, in the pillar.
    const moment=goal.replace(new RegExp(' for '+draft.minutes+' minutes?$','i'),'').trim()||goal;
    step=timedPriority(goal)?.title||(pillar!==undefined?moment.slice(0,160):(action[0].toUpperCase()+action.slice(1)).slice(0,160))
   }
   draft.week=step;
   // A one-tap starter has no personal edits yet. Opening a suggestion
   // should be as easy to undo as it was to open.
   if(pillar===undefined)edit(true);
   void preview();return
  }
  // Keep the destination editable through Back and at review. A clear goal
  // shouldn't need the user to confirm the filing system before starting.
  if(pillar!==undefined||n!==1){void checkPillar();return}
  confirmPillar()
 }
 async function timing(){
  if(attemptedTiming||!local()||Object.keys(preference).length||![3,5,6,7,8].includes(n!))return;
  attemptedTiming=true;
  const pref=rhythmHint(draft.goal);
  const autoDuration=!pref.minutes&&!/\ban hour\b/i.test(draft.goal);
  if(!autoDuration&&pref.window)return;
  let timer=0;
  const recommendation=await Promise.race([recommendedFocus(api,today()).catch(()=>null),
   new Promise<null>(done=>{timer=window.setTimeout(()=>done(null),1200)})]).finally(()=>clearTimeout(timer));
  if(!active()||!recommendation)return;
  if(!pref.window&&recommendation.window)draft.window=recommendation.window;
  if(autoDuration&&recommendation.minutes)draft.minutes=recommendation.minutes;
  if(!pref.window&&recommendation.window||autoDuration&&recommendation.minutes)adjusted=recommendation.description
 }
 function confirmPillar(){
  turn({key:'goal-pillar',progress:22,intro:draft.goal,prompt:'Plan this in '+draft.pillar+'?',back,
   content:primary('confirm-pillar','Continue with '+draft.pillar)+secondary('change-pillar','Change pillar')+form,
   actions:{'confirm-pillar':()=>void checkPillar(),'change-pillar':areas,manual}})
 }
 function areas(goBack:()=>void=confirmPillar,onPick?:(i:number)=>void){
  const actions:Actions={};
  const cards=names.map((name,i)=>{
   actions['area-'+i]=()=>{
    if(onPick){onPick(i);return}
    if(i!==n){
     resetReceipts();attemptedTiming=false;adjusted='';
     n=i;draft.pillar=name;draft.now='';draft.week='';step='';
     clearTarget()
    }
    void checkPillar()
   };
   return card(i)
  });
  turn({key:'goal-areas',progress:22,prompt:'Where does this goal fit?',back:goBack,
   content:'<div class="jrAreas">'+cards.join('')+'</div>',actions})
 }
 function existing(plan:Season){
  turn({key:'goal-existing',prompt:'You already have a '+plan.pillar+' goal.',back:confirmPillar,
   content:detail('Your current goal',plan.goal,'I’ve left it as it is.')+
    primary('manual','Review my existing plan')+secondary('change-pillar','Choose another pillar')+control('course','Continue setup'),
   actions:{manual,'change-pillar':areas,course:continueSetup}})
 }
 function readError(retry:()=>void,goBack:()=>void){
  turn({key:'goal-error',prompt:'I couldn’t read your saved plans.',back:goBack,
   content:caption('Nothing has been saved. Your answers are still here.')+primary('retry','Try again')+form,
   actions:{retry,manual}})
 }
 // Limit the read-only preflight. A slow vault must never leave the
 // question inert, and a late response must not replace a newer turn.
 async function readPlan(){
  let timer=0;
  try{
   return await Promise.race([store.read(),new Promise<never>((_,reject)=>{
    timer=window.setTimeout(()=>reject(Error('Plan check took too long')),7500)
   })])
  }finally{clearTimeout(timer)}
 }
 async function checkPillar(){
  lock(true,'Checking your saved goals…');
  try{
   const {doc}=await readPlan();
   await timing();
   if(!active())return;
   const current=readSeasons(doc).find(p=>p.pillar===draft.pillar);
   if(current)return existing(current);
   next(draft.pillar,confirmPillar,start)
  }catch{if(active())readError(checkPillar,confirmPillar)}
 }
 function clearTarget(){
  delete draft.measure;delete draft.from;delete draft.to;delete draft.rate
 }
 function start(){
  const accept=(value:string)=>{
   draft.now=clean(value);
   clearTarget();
   if(draft.pillar==='Finance')Object.assign(draft,targetHint(draft.goal+'. '+draft.now));
   const defaults=firstSteps(n!,draft.goal);
   draft.week||=defaults[0];step||=defaults[1];
   next(draft.now||'Skip for now',start,first)
  };
  turn({key:'goal-start',progress:36,intro:draft.goal,prompt:n===3?'What usually interrupts your focus?':guideFor(draft)[0],back,
   content:caption('A few words are enough. Share only what you’d like saved in your plan.'),
   prefill:draft.now,limit:220,answer:accept,skip:()=>accept('')})
 }
 function figures(){
  if(!draft.measure)return '';
  const line=distance(draft)||[draft.measure,draft.from&&'Starting at '+draft.from,draft.to&&'Target '+draft.to].filter(Boolean).join(' · ');
  return detail('From your answer',line)+control('remove-target','Use my own wording only')
 }
 function first(){
  const accept=(value:string)=>{step=clean(value);next(step,first,rhythm)};
  turn({key:'goal-step',progress:50,prompt:'Would this be a useful first step?',back,
   content:figures()+detail('This week',draft.week)+detail('Start with',step)+primary('use-step','Use this step')+control('edit-week','Edit the weekly target'),
   answer:accept,limit:180,placeholder:'Or tell me your own first step…',
   actions:{'use-step':()=>accept(step),'edit-week':editWeek,'remove-target':()=>{clearTarget();first()}}})
 }
 function editWeek(){
  turn({key:'goal-week',progress:50,prompt:'What would count as progress this week?',back:first,prefill:draft.week,
   limit:200,answer:value=>{draft.week=clean(value);edit(true);first()}})
 }
 const span=()=>draft.weeks===1?'One week':draft.weeks+' weeks';
 const rhythmLabel=()=>draft.minutes+' min · '+draft.window+' · '+blocks(count)+' · '+span();
 function rhythm(){
  const actions:Actions={review:()=>{
   const text=room.get<HTMLTextAreaElement>('textarea').value.trim();
   if(text)applyRhythm(text);else void preview()
  }};
  function applyRhythm(text:string){
   const hint=rhythmHint(text);
   const preferred=timePreference(text,today());
   if(!Object.keys(hint).length&&!Object.keys(preferred).length)return issue('Choose a time above, or try “Tuesday at 7 am for 30 minutes”.');
   if(Object.keys(preferred).length){
    preference=preferred;
    if(preference.at||preference.after||preference.before)draft.window='Any time'
   }
   draft.minutes=hint.minutes||draft.minutes;draft.window=hint.window||draft.window;
   draft.weeks=hint.weeks||draft.weeks;count=hint.count||count;
   void preview()
  }
  function chips(key:string,title:string,values:(string|number)[],value:string|number,set:(v:any)=>void,unit=''){
   return caption(title)+'<div class="jrChips">'+values.map(v=>{
    const id=key+'-'+String(v).replace(' ','-');
    actions[id]=()=>{
     set(v);edit(true);
     const b=room.get('[data-j="'+id+'"]');
     b.parentElement!.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===b)))
    };
    return '<button type="button" data-j="'+id+'" class="jrChip" aria-pressed="'+(v===value)+'">'+v+unit+'</button>'
   }).join('')+'</div>'
  }
  turn({key:'goal-rhythm',progress:65,prompt:'What fits into a normal week?',back,
   content:(adjusted?caption(e(adjusted)):'')+chips('minutes','Time for each step',Array.from(new Set([15,25,30,45,60,draft.minutes])).sort((a,b)=>a-b),draft.minutes,v=>draft.minutes=v,' min')+
    chips('window','Best time',['Morning','Afternoon','Evening','Any time'],draft.window!,v=>{draft.window=v;preference={day:preference.day}})+
    chips('count','Focus blocks this week',[1,2,3],count,v=>count=v)+
    chips('weeks','Weeks to work toward your goal',[1,4,8,12],draft.weeks,v=>draft.weeks=v)+
    caption('I’ll suggest times for the first week only. Nothing repeats automatically.')+primary('review','Find time for me'),
   answer:applyRhythm,placeholder:'E.g. 25 minutes, twice a week in the morning',actions})
 }
 function propose(book:TaskBook){
  calendarName='';
  if(preference.clarify||preference.day&&count>1){
   availability=preference.clarify||'You gave me one day and more than one session. When should we start?';
   return Promise.resolve([] as SlotChoice[])
  }
  const second=draft.week===step?guideFor(draft)[3]:draft.week;
  const titles=quick?Array(count).fill(step):[step,second,'Review my '+draft.pillar.toLowerCase()+' progress and choose one change'].slice(0,count);
  return proposeWeek(api,{day:draft.start,zone,local:local(),minutes:draft.minutes,window:draft.window!,
   tasks:book.tasks,titles,now:new Date(),preference,allowTaskOnly:true,onStatus:(status,source)=>{
    calendarName=source||'';
    availability={
     occupied:'That time is busy or has passed. I’ve left your schedule alone.',
     unverified:'I couldn’t check the calendar. Try again or save the goal without a task.',
     disconnected:'I couldn’t see your calendar. Try again or save the goal without a task.',
     clock:'The clocks change during that session. Please choose another time.'
    }[status]
   }})
 }
 async function preview(recheck=false){
  lock(true,'Looking for time in your week…');
  try{
   const {doc,book}=await readPlan();
   if(quick)await timing();
   if(!active())return;
   const current=readSeasons(doc).find(p=>p.pillar===draft.pillar);
   if(current)return existing(current);
   previewDay=today();
   draft.weekOf=draft.start=preference.day&&preference.day>shiftDay(previewDay,6)?preference.day:previewDay;
   const base='season-'+draft.start+'-'+draft.pillar.toLowerCase();
   draft.tag=base;
   for(let i=2;doc.body.includes(draft.tag)||book.tasks.some(t=>t.tags?.includes(draft.tag));i++)draft.tag=base+'-'+i;
   const options=await propose(book);
   if(!active())return;
   if(quick||recheck)review(options);else next(rhythmLabel(),rhythm,()=>review(options))
  }catch{if(active())readError(()=>preview(recheck),quick?intake:rhythm)}
 }
 function rows(list:SlotChoice[],select=false){
  return '<div class="jrSlots">'+list.map((s,i)=>
   '<button type="button" class="jrSlot" '+(select?'data-j="slot-'+i+'" aria-pressed="'+selected.includes(s)+'"':'disabled')+'>'+
   '<time>'+e(dateLabel(s.day))+'<small>'+(s.time||'Any time')+'</small></time><span>'+e(s.title)+'<small>'+s.minutes+' min</small></span>'+
   '<i aria-hidden="true">'+(select&&selected.includes(s)?'✓':'')+'</i></button>').join('')+'</div>'
 }
 const saveLabel=()=>selected.length?'Save goal and '+tasks(selected.length):'Save goal only';
 const calendarLabel='Save and add to calendar';
 function editTime(changed=false){
  const prior=slots[0],fallback=preference.day&&preference.day>=today()?preference.day:today();
  const time=prior?.time||preference.at||'';
  const get=(field:string)=>room.get<HTMLInputElement>('[name='+field+']');
  const submit=()=>{
   const day=get('planDay'),at=get('planTime'),length=get('planLength'),title=clean(get('planTitle').value);
   if(!title)return issue('Give your first task a short name.');
   if(!day.value||day.value<today()||!day.validity.valid)return issue('Choose today or a later date.');
   if(!at.value||!at.validity.valid)return issue('Choose a start time.');
   if(!length.value||!length.validity.valid)return issue('Choose a length from 1 to 120 minutes.');
   const start=Number(at.value.slice(0,2))*60+Number(at.value.slice(3));
   if(start+length.valueAsNumber>=1440)return issue('Choose a time that finishes before midnight.');
   preference={day:day.value,at:at.value};
   if(draft.week===step)draft.week=title;
   step=title;draft.window='Any time';draft.minutes=length.valueAsNumber;count=1;
   adjusted='';attemptedTiming=true;edit(true);
   void preview(true)
  };
  turn({key:'goal-time',group:draft.pillar,kicker:'Your first task',prompt:prior?'When works better for you?':'When would you like to start?',
   back:prior?()=>review(slots):quick?intake:rhythm,
   intro:prior?undefined:changed?'Your calendar changed. Choose another time.':availability,
   content:caption(e(zoneName)+' · One task only. I’ll check the time before you save.')+
    '<div class="jrWhen"><label>First step<input name="planTitle" maxlength="180" value="'+e(step)+'"></label>'+
    '<label>Date<input type="date" name="planDay" min="'+today()+'" max="9999-12-24" value="'+(prior?.day||fallback)+'"></label>'+
    '<label>Start<input type="time" name="planTime" value="'+time+'"></label>'+
    '<label>Minutes<input type="number" name="planLength" inputmode="numeric" min="1" max="120" value="'+draft.minutes+'"></label></div>'+
    primary('check-time','Check this time')+(!prior?secondary('goal-only','Save goal only')+
     caption('“'+e(draft.goal)+'” will go in '+draft.pillar+'. No task or calendar event.'):''),actions:{
     'check-time':submit,'goal-only':()=>{selected=[];void save()}
    }});
  room.get('.jrWhen').addEventListener('input',()=>edit(true),{once:true})
 }
 function review(options:SlotChoice[],changed=false){
  slots=options;
  selected=slots.filter((_,i)=>!excluded.has(i));
  if(!slots.length)return editTime(changed);
  const returnToPlan=()=>{quick=true;review(options,changed)};
  const actions:Actions={'save-plan':()=>void save(),manual,customise:()=>{
   quick=false;remember(draft.pillar);previous.push(returnToPlan);start()
  },'edit-time':()=>editTime(),rethink:()=>areas(returnToPlan,i=>{
   if(n===i){returnToPlan();return}
   n=i;draft.pillar=names[i];resetReceipts();adjusted='';attemptedTiming=false;
   clearTarget();draft.now='';
   void preview(true)
  }),course:()=>continueSetup(true)};
  const canBook=local()&&slots.every(s=>s.known&&s.time&&s.writable);
  if(canBook)actions['save-book']=()=>{if(selected.length)void save(true)};
  slots.forEach((slot,i)=>{
   const id='slot-'+i;
   actions[id]=()=>{
    if(excluded.has(i))excluded.delete(i);else excluded.add(i);
    selected=slots.filter((_,index)=>!excluded.has(index));
    const b=room.get('[data-j="'+id+'"]');
    b.setAttribute('aria-pressed',String(selected.includes(slot)));
    b.querySelector('i')!.textContent=selected.includes(slot)?'✓':'';
    room.get('[data-j="save-plan"] span').textContent=saveLabel();
    if(canBook)room.get('[data-j="save-book"]').hidden=!selected.length
   }
  });
  const scope=calendarName==='tasks-only'?'I checked Tasks only. Your calendar isn’t connected.':
   'I checked your '+calendarName+' and Tasks.';
  const note=(options.length<count?'I found room for '+blocks(options.length)+'. ':'')+scope+' '+zoneName+' · '+(options.length===1?'Tap to include or skip this task.':'Choose the tasks to keep.');
  const firstDay=options[0].day;
  const when=firstDay===previewDay?'today':firstDay===shiftDay(previewDay,1)?'tomorrow':'on '+dayText(firstDay);
  const quickPrompt='How about '+options[0].time+' '+when+'?';
  const schedule=rows(slots,true)+control('edit-time','Change day, time or length','jrLink','edit');
  const approval=caption((quick?'I’ll save your goal in '+draft.pillar+'. '+(draft.weeks>1?'Your plan spans '+draft.weeks+' weeks. ':''):'')+
   (canBook?'Calendar events stay on this PC. No invitations or repeats.':'Your calendar stays unchanged.'))+
   '<div class="jrApproval">'+primary('save-plan',saveLabel())+(canBook?secondary('save-book',calendarLabel):'')+'</div>';
  // Keep Save after the details. The mobile footer can take you to the
  // proposal but must never change a selection or approve it for you.
  actions['review-tasks']=()=>{
   observer.disconnect();cue.hidden=true;
   const list=room.get('.jrSlots');
   list.tabIndex=-1;list.setAttribute('role','group');list.setAttribute('aria-label','Proposed tasks');
   list.focus({preventScroll:true});
   list.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
  };
  turn({key:'goal-review',group:quick?'':'Your plan',kicker:quick?draft.pillar+' · Your first step':undefined,
   progress:quick?undefined:84,prompt:quick?quickPrompt:'How does this first week look?',back,
   respond:control('review-tasks','Review tasks','jrSecondary','down')+
    (quick?control('customise','More options')+control('rethink','Change pillar')+control('course','Start over'):''),
   intro:changed?'Your availability changed. Please review the updated plan.':undefined,
   content:quick?
    (adjusted?caption(e(adjusted)):'')+caption(e(note))+schedule+approval:
    detail(draft.pillar+' · '+span()+' · by '+dateLabel(shiftDay(draft.start,draft.weeks*7-1)),draft.goal,'This week · '+draft.week)+
    caption(e(note))+schedule+approval+form,actions});
  if(canBook)room.get('[data-j="save-book"]').hidden=!selected.length;
  const cue=room.get('[data-j="review-tasks"]'),scroll=room.get('.jrScroll');
  cue.hidden=true;
  const observer=new IntersectionObserver(entries=>{
   const last=entries.at(-1);
   if(last&&cue.isConnected)cue.hidden=last.boundingClientRect.bottom<=scroll.getBoundingClientRect().bottom+1
  },{root:scroll,threshold:[0,.99,1]});
  observer.observe(room.get('.jrApproval'));
  room.onExit(()=>observer.disconnect())
 }
 async function save(withCalendar=false){
  lock(true,'Checking your plan…');
  try{
   const fresh=await store.read();
   const prior=readSeasons(fresh.doc).find(p=>p.pillar===draft.pillar);
   if(prior){
    // Adopt a verified prior write after a lost response, never another device's draft.
    if(!attempted||!draft.tag||Object.entries(draft).some(([k,v])=>(prior[k as keyof Season]??'')!==v))return existing(prior);
    seasonSaved=true
   }else if(!seasonSaved){
    if(previewDay!==today())return preview(true);
    if(selected.length){
     const latest=await propose(fresh.book);
     if(!active())return;
     if(selected.some(s=>!latest.some(t=>s.day===t.day&&s.time===t.time&&s.title===t.title&&s.known===t.known&&
       s.minutes===t.minutes&&(!withCalendar||t.writable))))return review(latest,true)
    }
    lock(true,'Saving your goal…');attempted=true;
    await store.save(fresh.doc,draft,false,'+');seasonSaved=true
   }else throw Error('The saved plan changed.');
   if(!pillarSaved)pillarSaved=await saveGoal(api,draft,active);
   if(!active())return;
   let book=fresh.book;
   while(added<selected.length){
    const s=selected[added];
    lock(true,'Saving task '+(added+1)+' of '+selected.length+'…');
    book=await store.add(book,draft,s.day,slotTitle(s.title,s.minutes,s.time));added++
   }
  }catch{/* Keep the last verified step so a retry never blindly repeats a write. */}
  if(!active())return;
  if(seasonSaved)refresh();
  if(!seasonSaved||!pillarSaved||added!==selected.length){
   const progress=seasonSaved?'Goal saved. '+(pillarSaved?'Pillar updated. ':'Pillar update unconfirmed. ')+
    added+' of '+tasks(selected.length)+' confirmed.':'I couldn’t verify the goal. No tasks were submitted.';
   turn({key:'goal-error',prompt:'Let’s check what went through.',intro:progress,
    content:caption('Your calendar hasn’t changed. I’ll check saved entries before retrying.')+
     primary('retry',withCalendar?'Retry plan and calendar':'Check and retry')+form+control('finish','Leave for now'),
    actions:{retry:()=>void save(withCalendar),manual,finish:opts.finish}});
   return
  }
  remember(withCalendar?calendarLabel:saveLabel());edit(false);previous.length=0;
  pending=selected.filter(s=>s.known&&s.time);
  if(withCalendar&&pending.length&&local())return reserve();
  saved()
 }
 function saved(){
  opts.planned?.();
  const timed=!!pending.length,desktop=local()&&pending.every(s=>s.writable);
  const status=triedCalendar?blocks(booked)+' confirmed. Check your calendar for the times below.':
   added?tasks(added)+' saved. Your calendar hasn’t changed.':'No tasks or events added.';
  turn({key:'goal-saved',group:'You’re all set',progress:100,prompt:'Your '+draft.pillar.toLowerCase()+' goal is saved.',
   content:caption(status)+(selected.length?rows(triedCalendar?pending:selected):detail(draft.pillar,draft.goal))+
    (timed?(desktop?secondary('book','Review calendar time'):secondary('export','Download calendar file')+
     caption('Open the file in your calendar for a one-time import. Changes won’t sync.')):'')+links(),
   actions:{...exitActions(),book:confirmBooking,export:download}})
 }
 function confirmBooking(){
  turn({key:'goal-book',progress:100,prompt:'Add '+blocks(pending.length)+' to your Monosapiens calendar?',back:saved,
   content:caption(e(zoneName)+' · Saved inside Monosapiens on your PC. Outlook and Google Calendar stay unchanged. No invitations will be sent.')+
    rows(pending)+primary('confirm-book','Add to Monosapiens')+control('no-book','Not now'),
   actions:{'confirm-book':()=>void reserve(),'no-book':()=>done(triedCalendar?blocks(booked)+' confirmed. Check your calendar for any remaining changes.':'No further calendar changes requested.')}})
 }
 async function reserve(){
  triedCalendar=true;
  lock(true,'Checking each calendar block…');
  const result=await bookWeek(api,pending,{zone,local:local(),active});
  if(!active())return;
  booked+=result.saved.length;pending=result.remaining;
  if(booked)refresh();
  if(!pending.length)return done('Goal and '+tasks(added)+' saved. '+blocks(booked)+' confirmed on your Monosapiens calendar.');
  turn({key:'goal-error',progress:100,prompt:added===1?'I couldn’t confirm the calendar event.':'I couldn’t confirm every calendar block.',
   content:caption('Your goal and '+tasks(added)+' are saved. '+blocks(booked)+' confirmed. Check your calendar for the remaining steps below.')+
    rows(pending)+primary('retry','Review remaining blocks')+links(),
   actions:{...exitActions(),retry:confirmBooking}})
 }
 function download(){
  try{
   const file=new Blob([calendarFile(pending,zone)],{type:'text/calendar;charset=utf-8'});
   const link=document.createElement('a');
   link.href=URL.createObjectURL(file);link.download='Monosapiens-focus-'+draft.start+'.ics';
   document.body.append(link);link.click();link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   done('Your file is ready. Open it in your calendar to finish importing.',true)
  }catch{issue('I couldn’t prepare this file. Your saved tasks are still available.')}
 }
 const others=()=>choices.filter((_,i)=>i!==chosen);
 function links(){
  return '<div class="jrOutcome">'+primary('finish',document.getElementById('desktop')?.dataset.tourStep?'Continue the tour':'Go to my overview')+
   control('course','Explore another pillar')+control('manual','See my plan')+
   (others().length?control('another','Plan another of my goals'):'')+'</div>'
 }
 function exitActions(){
  return {manual,course:continueSetup,finish:opts.finish,another:()=>{
   const rest=others();
   goalJourney(room,opts,undefined,rest.map(g=>g.goal).join('\n'))
  }}
 }
 function done(message:string,file=false){
  opts.planned?.();
  turn({key:'goal-done',group:'You’re all set',progress:100,prompt:'You’ve made a start.',intro:message,
   content:(file?control('export','Download again'):'')+links(),actions:{...exitActions(),export:download}})
 }
 choices=splitGoals(input);
 if(choices.length)pick();else intake()
}
