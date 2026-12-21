import {card,control} from './conversationRoom';
import type {ConversationRoom,Turn} from './conversationRoom';
import {names} from './craft';
import {splitGoals,targetHint,rhythmHint} from './conversationHints';
import {guideFor,distance} from './coachPillars';
import {coachStore} from './coachStore';
import {clean,firstSteps,readSeasons,slotTitle} from './seasonPlan';
import type {CoachApi,Season,TaskBook} from './seasonPlan';
import {saveGoal} from './pillarGoal';
import {proposeWeek,bookWeek,calendarFile} from './seasonCalendar';
import type {SlotChoice} from './seasonCalendar';
import {recommendedFocus} from './focusActivity';
import {dayText,shiftDay} from './dayPicker';
import {localDates} from './dailyInsight';

type Options={
 api:CoachApi,escape:(s:string)=>string,local:()=>boolean,zone:()=>string|undefined,name:()=>string,
 refresh:()=>void,manual:(n?:number)=>void,course:(n?:number)=>void,finish:()=>void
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
 const {api,escape:e,local,refresh}=opts;
 const {active,remember,edit,issue,lock}=room;
 const store=coachStore(api,active),zone=opts.zone(),date=localDates(zone);
 const today=()=>date(new Date());
 const previous:(()=>void)[]=[];
 let input=initialGoal,choices:Goal[]=[],chosen=-1,n=pillar,step='',count=2;
 let adjusted='',attemptedTiming=false;
 let draft:Season,slots:SlotChoice[]=[],selected:SlotChoice[]=[],pending:SlotChoice[]=[];
 let attempted=false,seasonSaved=false,pillarSaved=false,added=0,booked=0;
 function resetReceipts(){
  attempted=seasonSaved=pillarSaved=false;added=booked=0;pending=[]
 }
 const manual=()=>opts.manual(n);
 const form=control('manual','Open the detailed planner');
 const continueSetup=()=>{
  if(!room.canLeave())return;
  edit(false);opts.course()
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
  count=hints.count||2;
  draft={goal,why:'',pillar:names[n],start:today(),weeks:hints.weeks||12,week:'',minutes:hints.minutes||25,
   window:hints.window||'Any time',review:'Weekly',tag:'',coach:''};
  step='';
  if(quick&&names[n]){
   const family=/\b(?:family|kids?|children|son|daughter|parents?|partner|wife|husband|mum|mom|dad)\b/i.test(goal);
   if(pillar===undefined&&family&&draft.pillar==='Identity'){n=4;draft.pillar=names[n]}
   if(n===1&&pillar===undefined){confirmPillar();return}
   const isWalk=/\bwalk(?:s|ing)?\b/i.test(goal);
   const isFocus=/\bdeep work|focus time\b/i.test(goal);
   const [week,firstAction]=firstSteps(n,goal);
   draft.week=week;step=firstAction;
   if(n===4&&family){draft.week='Spend time together without interruptions';step='Family time · put my phone away'}
   if(n===2&&isWalk){draft.week='Make a little space to move';step='Go for a walk'}
   if(n===3&&isFocus){draft.week='Give my most important work a clear stretch of time';step='Deep work · one priority, notifications off'}
   if(n===9)Object.assign(draft,targetHint(goal));
   count=hints.count||1;draft.weeks=hints.weeks||4;
   draft.minutes=hints.minutes||(/\ban hour\b/i.test(goal)?60:25);
   draft.window=hints.window||(isFocus?'Morning':family?'Evening':'Any time');
   if(count===1&&!isFocus&&!isWalk&&!(n===4&&family))step=goal.slice(0,160);
   edit(true);void preview();return
  }
  confirmPillar()
 }
 async function timing(){
  if(attemptedTiming||!local()||![3,5,6,7,8].includes(n!))return;
  attemptedTiming=true;
  const pref=rhythmHint(draft.goal);
  const autoDuration=!pref.minutes&&!/\ban hour\b/i.test(draft.goal);
  if(!autoDuration&&pref.window)return;
  const recommendation=await recommendedFocus(api,today()).catch(()=>null);
  if(!active()||!recommendation)return;
  if(!pref.window&&recommendation.window)draft.window=recommendation.window;
  if(autoDuration&&recommendation.minutes)draft.minutes=recommendation.minutes;
  if(!pref.window&&recommendation.window||autoDuration&&recommendation.minutes)adjusted=recommendation.description
 }
 function confirmPillar(){
  turn({key:'goal-pillar',progress:22,intro:draft.goal,prompt:'Does this belong in '+draft.pillar+'?',back,
   content:primary('confirm-pillar','Yes, '+draft.pillar)+secondary('change-pillar','Choose a different pillar')+form,
   actions:{'confirm-pillar':()=>void checkPillar(),'change-pillar':areas,manual}})
 }
 function areas(){
  const actions:Actions={};
  const cards=names.map((name,i)=>{
   actions['area-'+i]=()=>{
    if(i!==n){
     resetReceipts();attemptedTiming=false;adjusted='';
     n=i;draft.pillar=name;draft.now='';draft.week='';step='';
     clearTarget()
    }
    void checkPillar()
   };
   return card(i)
  });
  turn({key:'goal-areas',progress:22,prompt:'Where does this goal fit?',back:confirmPillar,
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
 async function checkPillar(){
  lock(true,'Checking your saved goals…');
  try{
   const {doc}=await store.read();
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
  turn({key:'goal-start',progress:36,intro:draft.goal,prompt:guideFor(draft)[0],back,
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
 const rhythmLabel=()=>draft.minutes+' min · '+draft.window+' · '+blocks(count)+' this week · '+draft.weeks+' weeks';
 function rhythm(){
  const actions:Actions={review:()=>{
   const text=room.get<HTMLTextAreaElement>('textarea').value.trim();
   if(text)applyRhythm(text);else void preview()
  }};
  function applyRhythm(text:string){
   const hint=rhythmHint(text);
   if(!Object.keys(hint).length)return issue('Choose a time above, or try “25 minutes twice a week in the morning”.');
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
   content:(adjusted?caption(e(adjusted)):'')+chips('minutes','Time for each step',[15,25,45,60],draft.minutes,v=>draft.minutes=v,' min')+
    chips('window','Best time',['Morning','Afternoon','Evening','Any time'],draft.window!,v=>draft.window=v)+
    chips('count','Focus blocks this week',[1,2,3],count,v=>count=v)+
    chips('weeks','Season length',[4,8,12],draft.weeks,v=>draft.weeks=v,' weeks')+
    caption('I’ll check the next seven days. No events will be added.')+primary('review','Find time for me'),
   answer:applyRhythm,placeholder:'E.g. 25 minutes, twice a week in the morning',actions})
 }
 function propose(book:TaskBook){
  const second=draft.week===step?guideFor(draft)[3]:draft.week;
  const titles=[step,second,'Review my '+draft.pillar.toLowerCase()+' progress and choose one change'].slice(0,count);
  return proposeWeek(api,{day:draft.start,zone,local:local(),minutes:draft.minutes,window:draft.window!,
   tasks:book.tasks,titles,now:new Date()})
 }
 async function preview(){
  lock(true,'Looking for time in your week…');
  try{
   const {doc,book}=await store.read();
   if(quick)await timing();
   if(!active())return;
   const current=readSeasons(doc).find(p=>p.pillar===draft.pillar);
   if(current)return existing(current);
   draft.weekOf=draft.start=today();
   const base='season-'+draft.start+'-'+draft.pillar.toLowerCase();
   draft.tag=base;
   for(let i=2;doc.body.includes(draft.tag)||book.tasks.some(t=>t.tags?.includes(draft.tag));i++)draft.tag=base+'-'+i;
   const options=await propose(book);
   if(!active())return;
   if(quick)review(options);else next(rhythmLabel(),rhythm,()=>review(options))
  }catch{if(active())readError(preview,rhythm)}
 }
 function rows(list:SlotChoice[],select=false){
  return '<div class="jrSlots">'+list.map((s,i)=>
   '<button type="button" class="jrSlot" '+(select?'data-j="slot-'+i+'" aria-pressed="'+selected.includes(s)+'"':'disabled')+'>'+
   '<time>'+e(dateLabel(s.day))+'<small>'+(s.time||'Any time')+'</small></time><span>'+e(s.title)+'<small>'+s.minutes+' min</small></span>'+
   '<i aria-hidden="true">'+(select&&selected.includes(s)?'✓':'')+'</i></button>').join('')+'</div>'
 }
 const saveLabel=()=>selected.length?'Save goal and '+tasks(selected.length):'Save goal only';
 function review(options:SlotChoice[],changed=false){
  slots=options.length?options:[{title:step,minutes:draft.minutes,day:draft.start,time:'',writable:false,known:false}];
  selected=slots.slice();
  const actions:Actions={'save-plan':()=>void save(),manual,customise:()=>{
   quick=false;previous.push(confirmPillar);first()
  },rethink:()=>{quick=false;confirmPillar()},course:continueSetup};
  slots.forEach((slot,i)=>{
   const id='slot-'+i;
   actions[id]=()=>{
    selected=slots.filter(s=>s===slot?!selected.includes(s):selected.includes(s));
    const b=room.get('[data-j="'+id+'"]');
    b.setAttribute('aria-pressed',String(selected.includes(slot)));
    b.querySelector('i')!.textContent=selected.includes(slot)?'✓':'';
    room.get('[data-j="save-plan"] span').textContent=saveLabel()
   }
  });
  const note=!options.length?'I couldn’t confirm an opening. You can save the first step without a time.':
   (options.length<count?'I found room for '+blocks(options.length)+'. ':'')+
   (local()?'':'I checked the Windows calendar and tasks only. ')+(zone||'Local time')+' · Tap a step to include or remove it.';
  const quickPrompt=options.length?'How about '+(options[0].time||'a little time')+' on '+dayText(options[0].day,{weekday:'long'})+'?':'Shall we keep the first step flexible?';
  turn({key:'goal-review',group:quick?'':undefined,kicker:quick?draft.pillar+' · Your first week':undefined,
   progress:quick?undefined:84,prompt:quick?quickPrompt:'How does this first week look?',back,
   respond:quick?control('customise','Change the plan','jrLink','edit')+control('rethink','Change pillar')+control('course','Start over'):'',
   intro:changed?'Your availability changed. Please review the updated plan.':undefined,
   content:quick?
    (adjusted?caption(e(adjusted)):'')+caption(e(options.length?'I found '+blocks(options.length)+' for you. '+(zone||'Local time')+(local()?'':' · Windows calendar and tasks only.'):'I couldn’t confirm an opening. No time is reserved.'))+
    rows(slots,true)+caption('I’ll save “'+e(draft.goal)+'” as a '+draft.weeks+'-week goal in '+draft.pillar+'. You decide about the calendar next.')+
    primary('save-plan',saveLabel()):
    detail(draft.pillar+' · '+draft.weeks+' weeks · by '+dateLabel(shiftDay(draft.start,draft.weeks*7-1)),draft.goal,'This week · '+draft.week)+
    caption(e(note))+rows(slots,true)+caption('Your goal goes into your season and pillar. Only selected steps go into Tasks. Your calendar stays unchanged.')+
    primary('save-plan',saveLabel())+form,actions})
 }
 async function save(){
  lock(true,'Checking your plan…');
  try{
   const fresh=await store.read();
   const prior=readSeasons(fresh.doc).find(p=>p.pillar===draft.pillar);
   if(prior){
    // Adopt a verified prior write after a lost response, never another device's draft.
    if(!attempted||!draft.tag||Object.entries(draft).some(([k,v])=>(prior[k as keyof Season]??'')!==v))return existing(prior);
    seasonSaved=true
   }else if(!seasonSaved){
    if(draft.start!==today()){
     draft.weekOf=draft.start=today();return review(await propose(fresh.book),true)
    }
    if(selected.some(s=>s.known)){
     const latest=await propose(fresh.book);
     if(!active())return;
     if(selected.some(s=>!latest.some(t=>s.day===t.day&&s.time===t.time&&s.title===t.title)))return review(latest,true)
    }
    lock(true,'Saving your season…');attempted=true;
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
   const progress=seasonSaved?'Season saved. '+(pillarSaved?'Pillar updated. ':'Pillar update unconfirmed. ')+
    added+' of '+tasks(selected.length)+' confirmed.':'I couldn’t verify the season. No tasks were submitted.';
   turn({key:'goal-error',prompt:'Let’s check what went through.',intro:progress,
    content:caption('Your calendar hasn’t changed. I’ll check saved entries before retrying.')+
     primary('retry','Check and retry')+form+control('finish','Leave for now'),
    actions:{retry:save,manual,finish:opts.finish}});
   return
  }
  remember(saveLabel());edit(false);previous.length=0;
  pending=selected.filter(s=>s.known&&s.time);
  saved()
 }
 function saved(){
  const timed=!!pending.length,desktop=local()&&pending.every(s=>s.writable);
  const status=booked?blocks(booked)+' confirmed. The remaining blocks are shown below.':
   added?tasks(added)+' saved. Your calendar hasn’t changed.':'No tasks or events added.';
  turn({key:'goal-saved',progress:100,prompt:'Your '+draft.pillar.toLowerCase()+' goal is saved.',
   content:detail('Your first week',draft.week,status)+
    (timed?rows(pending)+(desktop?primary('book','Review calendar blocks'):secondary('export','Download calendar file')+
     caption('Open the file in your calendar to review and import these blocks.')):'')+links(),
   actions:{...exitActions(),book:confirmBooking,export:download}})
 }
 function confirmBooking(){
  turn({key:'goal-book',progress:100,prompt:'Add '+blocks(pending.length)+' to your Windows calendar?',back:saved,
   content:caption(e(zone||'Local time')+' · Only your PC calendar will change. No invitations will be sent.')+
    rows(pending)+primary('confirm-book','Add to my Windows calendar')+control('no-book','Not now'),
   actions:{'confirm-book':()=>void reserve(),'no-book':()=>done(booked?blocks(booked)+' confirmed. Check your calendar for any remaining changes.':'No further calendar changes requested.')}})
 }
 async function reserve(){
  lock(true,'Checking each calendar block…');
  const result=await bookWeek(api,pending,{zone,local:local(),active});
  if(!active())return;
  booked+=result.saved.length;pending=result.remaining;
  if(booked)refresh();
  if(!pending.length)return done(blocks(booked)+' confirmed on your Windows calendar.');
  turn({key:'goal-error',progress:100,prompt:'I couldn’t confirm every calendar block.',
   content:caption(blocks(booked)+' confirmed. Check your calendar for the remaining steps below. Your goal and tasks are saved.')+
    rows(pending)+primary('retry','Review remaining blocks')+links(),
   actions:{...exitActions(),retry:confirmBooking}})
 }
 function download(){
  try{
   const file=new Blob([calendarFile(pending,zone)],{type:'text/calendar;charset=utf-8'});
   const link=document.createElement('a');
   link.href=URL.createObjectURL(file);link.download='Monosapien-focus-'+draft.start+'.ics';
   document.body.append(link);link.click();link.remove();
   window.setTimeout(()=>URL.revokeObjectURL(link.href),60000);
   done('Your file is ready. Open it in your calendar to finish importing.',true)
  }catch{issue('I couldn’t prepare this file. Your saved tasks are still available.')}
 }
 const others=()=>choices.filter((_,i)=>i!==chosen);
 function links(){
  return secondary('course','Continue getting set up')+control('another',others().length?'Plan another of my goals':'Add another goal')+
   control('manual','See my season')+control('finish','Finish for now')
 }
 function exitActions(){
  return {manual,course:continueSetup,finish:opts.finish,another:()=>{
   const rest=others();
   goalJourney(room,opts,undefined,rest.map(g=>g.goal).join('\n'))
  }}
 }
 function done(message:string,file=false){
  turn({key:'goal-done',progress:100,prompt:'You’ve made a start.',intro:message,
   content:(file?control('export','Download again'):'')+links(),actions:{...exitActions(),export:download}})
 }
 choices=splitGoals(input);
 if(choices.length)pick();else intake()
}
