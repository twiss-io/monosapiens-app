import {names,icon} from './craft';
import {coachStore} from './coachStore';
import {localDates} from './dailyInsight';
import {planSlot} from './coachTime';
import {calendarBounds} from './dayContext';
import {focusInterval,matchingFocus,reserveFocus} from './coachCalendar';
import {usableCalendar} from './seasonCalendar';
import {dayText,shiftDay,timeZoneLabel} from './dayPicker';
import {taskDay,taskPath,slotTitle,ownTasks} from './seasonPlan';
import type {FocusTask,Season,CoachApi} from './seasonPlan';

type Item={plan:Season,task?:FocusTask,question:string,when:string,label:string,past:boolean};
const pretty=(day:string,today:string)=>day===today?'Today':day===shiftDay(today,1)?'Tomorrow':
 day===shiftDay(today,-1)?'Yesterday':dayText(day);
const parts=(text:string)=>/^(?:(\d\d:\d\d) · )?(.+) · (\d+) min$/.exec(text);
export function nextStep(plans:Season[],tasks:FocusTask[],today:string,time:string):Item|undefined{
 const active=plans.filter(p=>names.includes(p.pillar));
 const steps=active.flatMap(plan=>ownTasks({tasks,version:''},plan).map(task=>({task,plan})))
  .filter(({task})=>!task.done&&taskDay(task)>=shiftDay(today,-7)&&Number.isFinite(+new Date(taskDay(task))));
 // Prefer today, then a recent unanswered plan, then the next scheduled one.
 const order=(t:FocusTask)=>taskDay(t)===today?0:taskDay(t)<today?1:2;
 const first=steps.sort(({task:a},{task:b})=>order(a)-order(b)||
  (order(a)===1?-1:1)*taskDay(a).localeCompare(taskDay(b))||a.text.localeCompare(b.text))[0];
 if(!first){
  const plan=active.find(p=>!ownTasks({tasks,version:''},p).length&&shiftDay(p.start,p.weeks*7)>today);
  if(plan)return {plan,question:'Shall we make time for your '+plan.pillar.toLowerCase()+' goal?',when:'Goal saved',label:'Choose a first step',past:false};
  return
 }
 const {plan,task}=first,day=taskDay(task),at=parts(task.text)?.[1];
 const when=pretty(day,today)+(at?' · '+at:'');
 const minute=(stamp:string)=>Number(stamp.slice(0,2))*60+Number(stamp.slice(3));
 const length=Number(parts(task.text)?.[3])||1;
 const past=day<today||day===today&&!!at&&minute(at)+length<=minute(time);
 const check=/\bquiet\b.*\bbreak\b/i.test(task.text)?'Did you get a moment to yourself?':
  /\bwalk\b/i.test(task.text)?'Did you get a chance to walk?':
  /\bdeep work\b/i.test(task.text)?'How did your focus time go?':
  /\bfamily time\b/i.test(task.text)?'Did you get some time together?':
  day===today?'How did your plan go?':day===shiftDay(today,-1)?'How did yesterday’s plan go?':'How did your plan go?';
 return {plan,task,past,when,label:past?'Check in':'View my plan',
  question:past?check:day===today?'Ready for your next step?':'Shall we look at what’s ahead?'}
}

type Options={api:CoachApi,show:(title:string,body:string,tag:string,cls:string)=>void,
 escape:(s:string)=>string,handle:(k:string)=>void,zone:()=>string|undefined,refresh:()=>void,
 paused:()=>void,local?:()=>boolean};
export function reviewStep(item:Item,{api,show,escape:e,handle,zone,refresh,paused,local=()=>false}:Options){
 const {task,plan}=item;
 const coach='coach-'+names.indexOf(plan.pillar);
 if(!task){handle(coach);return}
 const text=parts(task.text),minutes=Number(text?.[3]);
 const btn=(k:string,label:string,style='')=>'<button type="button" class="'+style+'" data-check="'+k+'">'+label+'</button>';
 const when=e(item.when);
 const tz=zone()||Intl.DateTimeFormat().resolvedOptions().timeZone;
 const date=localDates(tz),today=date(new Date());
 const earliest=plan.start>today?plan.start:today,latest=shiftDay(plan.start,plan.weeks*7-1),originalDay=taskDay(task);
 const canMove=!!text&&minutes>0&&minutes<=120&&latest>=today;
 show(item.past?'How did it go?':'Your next step.',
  '<div class="nextStep"><section><small>'+when+'</small><strong>'+e(text?.[2]||task.text)+'</strong>'+
  (text?'<span>'+minutes+' minutes</span>':'')+'</section><div class="nsChoice">'+
  btn('done',icon('check',16)+'I did it','metal')+(canMove?btn('move','Find another time'):'')+
  btn('leave','Leave it for now')+btn('plan','See my '+e(plan.pillar)+' plan','link')+'</div>'+
  '<div class="nsMove" hidden><label>Day<input type="date" min="'+earliest+'" max="'+latest+'"></label>'+
  '<label>Start time<input type="time"></label><small></small>'+
  btn('apply','Move task','metal')+btn('cancel','Back')+'</div><p role="status"></p></div>',e(plan.pillar)+' · Your plan','nsPanel');
 const root=document.querySelector<HTMLElement>('.nsPanel .nextStep')!;
 const on=()=>root.isConnected,store=coachStore(api,on);
 const status=root.querySelector('p')!,choice=root.querySelector<HTMLElement>('.nsChoice')!,move=root.querySelector<HTMLElement>('.nsMove')!;
 const [day,time]=root.querySelectorAll('input');
 const note=move.querySelector('small')!,apply=move.querySelector<HTMLButtonElement>('[data-check=apply]')!;
 let offered:ReturnType<typeof matchingFocus>;
 function offer(match:typeof offered,tasksOnly=false){
  offered=match;
  move.querySelector('[data-check=both]')?.remove();
  apply.classList.toggle('metal',!match);apply.textContent=match?'Move task only':'Move task';
  note.textContent=timeZoneLabel(tz)+' · '+(tasksOnly?'I can check Tasks only. Your calendar isn’t connected.':
   match?'“'+match.title+'” is on your PC calendar for '+dayText(originalDay)+' at '+text![1]+'. Move it too?':
   'Only this task moves. Calendar events stay where they are.');
  if(match)apply.insertAdjacentHTML('beforebegin',btn('both','Move task and calendar event','metal'))
 }
 async function calendarFor(target:string,through=target){
  const {start}=calendarBounds(new Date(),tz,target);
  const {end}=calendarBounds(new Date(),tz,through);
  const c=await api('/api/calendar?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()}));
  if(!usableCalendar(c)||c.source!=='windows-local'&&c.connected!==true&&!(c.connected===false&&!c.events.length))
   throw Error('I couldn’t check your calendar. Your task hasn’t changed.');
  return c
 }
 let busy=false;
 function setBusy(v:boolean){
  root.setAttribute('aria-busy',String(v));
  const close=root.closest('.sheet')?.querySelector<HTMLButtonElement>('.sheetTop [data-act=close]');
  if(close)close.disabled=v;
  busy=v;root.querySelectorAll('input,button').forEach((el:HTMLInputElement|HTMLButtonElement)=>el.disabled=v)
 }
 async function update(kind:string){
  const preview=kind==='move'||kind==='pick',both=kind==='both',target=day.value;
  const requested=kind==='pick'?time.value:'';
  let result='Calendar events haven’t changed.',checkCalendar=false;
  if(preview){offer(undefined);time.value=''}
  status.textContent=kind==='done'?'Checking your task…':'Checking your day…';
  setBusy(true);
  try{
   const book=await store.tasks();
   const current=book.tasks.find(t=>t.id===task!.id);
   if(!current||current.done||current.text!==task!.text||!current.tags.includes(plan.tag)||taskDay(current)!==taskDay(task!))
    throw Error('This task has changed. Reopen it to see the latest version.');
   if(kind==='done')await store.finish(book,current);
   else{
    if(target<earliest||target<date(new Date())||target>latest||!day.validity.valid)throw Error('Pick a day within this plan.');
    if(!preview&&!time.value)throw Error('Choose a start time.');
    if(!preview&&target===originalDay&&time.value===text![1])throw Error('That’s the current time. Choose a different one.');
    // On a full day, offer the next opening this week. A date the person
    // explicitly picks should never jump to another day.
    const week=shiftDay(target,6),through=kind==='move'&&target<latest?(week<latest?week:latest):target;
    const c=await calendarFor(target,through);
    if(!on())return;
    let match:typeof offered;
    if((preview||both)&&local()&&c.editable&&c.source==='windows-local'&&text?.[1]&&originalDay>=today){
     const source=originalDay===target?c:await calendarFor(originalDay);
     if(!on())return;
     match=matchingFocus(source,{day:originalDay,time:text[1],title:text[2],zone:tz,minutes,local:local()})
    }
    if(both&&(!match||!offered||offered.id!==match.id||offered.version!==match.version)){
     offer(undefined);
     throw Error('The calendar event changed. Nothing moved. Go back to check again.')
    }
    if(preview){
     offer(match,c.source!=='windows-local'&&c.connected===false);
     for(let d=target;d<=through;d=shiftDay(d,1)){
      const request={day:d,zone:tz,minutes,now:new Date(),events:c.events,tasks:book.tasks};
      const start=(requested&&planSlot({...request,at:requested}).start)||planSlot(request).start;
      if(!start)continue;
      try{focusInterval({day:d,time:start,minutes,zone:tz})}catch{continue}
      day.value=d;time.value=start;
      status.textContent=d!==target?'I found the next opening on '+dayText(d)+'.':
       requested&&requested!==start?'That time is taken. I found a different opening.':'I found an opening. Change it if you like.';
      return
     }
     status.textContent='Try a different day or enter a time to check.';
     return
    }
    const slot=planSlot({day:target,zone:tz,minutes,now:new Date(),at:time.value,
     events:both?c.events.filter((v:any)=>v.id!==match!.id):c.events,
     tasks:book.tasks.filter(t=>t.id!==current.id)});
    if(slot.start!==time.value)throw Error('That time is busy or has passed. Please choose another.');
    focusInterval({day:target,time:time.value,minutes,zone:tz});
    const title=slotTitle(text![2],minutes,time.value),tags=current.tags.map(v=>v==='on-'+taskDay(current)?'on-'+target:v);
    try{await api(taskPath+'/'+current.id,'PATCH',{title,tags,version:book.version,expect:current.text})}catch{}
    if(!on())return;
    const after=(await store.tasks()).tasks.find(t=>t.id===current.id);
    if(!after||after.done||after.text!==title||!tags.every(t=>after.tags.includes(t)))
     throw Error('I couldn’t confirm the move. Check Tasks before trying again.');
    if(both&&match){
     status.textContent='Task moved. Checking your calendar…';
     try{
      await reserveFocus(api,{day:target,time:time.value,minutes,title:match.title,local:local(),zone:tz},match);
      result='Your task and calendar event moved together.'
     }catch{
      result='Your task moved. I couldn’t confirm the calendar change. Check the event before trying again.';
      checkCalendar=true
     }
    }
   }
   if(!on())return;
   move.hidden=true;choice.hidden=false;
   root.querySelector('section')!.innerHTML=kind==='done'?'<strong>That’s one step taken.</strong><span>Marked complete in Tasks.</span>':
    '<strong>Moved to '+e(dayText(target))+' · '+e(time.value)+'</strong><span>'+result+'</span>';
   choice.innerHTML=(checkCalendar?btn('calendar','Check original date','metal'):'')+
    btn('close','Back to my day',checkCalendar?'':'metal')+btn('plan','Review my progress','link');
   status.textContent='';refresh()
  }catch(err){if(on()){
   status.textContent=err instanceof Error?err.message:'I couldn’t confirm that change. Check Tasks.';
   status.scrollIntoView({block:'nearest'})
  }}
  finally{if(on())setBusy(false)}
 }
 day.onchange=()=>{if(!busy)void update('pick')};
 time.oninput=()=>{if(!busy)status.textContent=''};
 root.onclick=ev=>{
  const k=(ev.target as Element).closest<HTMLElement>('[data-check]')?.dataset.check;
  if(!k||busy)return;
  if(k==='plan')return handle(coach);
  if(k==='calendar')return handle('calendar-'+originalDay);
  if(k==='leave')paused();
  if(k==='close'||k==='leave')return handle('close');
  if(k==='cancel'){move.hidden=true;choice.hidden=false;status.textContent='';return}
  if(k==='move'){day.value=originalDay>earliest?originalDay:earliest;choice.hidden=true;move.hidden=false}
  void update(k)
 }
}
