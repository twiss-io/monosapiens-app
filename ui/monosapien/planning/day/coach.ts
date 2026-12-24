import {gem,icon,names} from './craft';
import {calendarBounds,dailyTasks} from './dayContext';
import {localDates} from './dailyInsight';
import {dayText,shiftDay} from './dayPicker';
import {coachStore} from './coachStore';
import {saveGoal} from './pillarGoal';
import {clean,readSeasons,ownTasks,taskDay,suggestions,matchPillar,firstSteps,slotTitle} from './seasonPlan';
import type {CoachApi,Season,SeasonDoc,TaskBook,FocusTask} from './seasonPlan';
import {planSlot,conflicts} from './coachTime';
import {makeDictation} from './dictate';
import {pulse} from './feedback';
import {guideFor,amount,distance,checkpoint} from './coachPillars';
import {mountFocus} from './coachFocus';
import {mountFocusActivity,recommendedFocus} from './focusActivity';
import {canReserve,focusInterval,reserveFocus,usableCalendar} from './coachCalendar';
import timerStyle from './coachFocus.css?inline';
import styles from './coach.css?inline';

type Options={
 api:CoachApi,show:(title:string,html:string,tag:string,cls:string)=>void,
 escape:(value:string)=>string,handle:(action:string)=>void,refresh:()=>unknown,voiceAvailable?:()=>boolean,
 local:()=>boolean,zone:()=>string|undefined,name:()=>string,begin:(n?:number)=>void,fig:{react:(s:'confirm'|'think'|'listen'|'idle')=>void,presence:(v:number)=>void}
};
const dateLabel=(s:string)=>dayText(s,{day:'numeric',month:'short'});
const between=(a:string,b:string)=>Math.round((Date.parse(b)-Date.parse(a))/86400000);
const endOf=(s:Season)=>shiftDay(s.start,s.weeks*7-1);
const mini=(s:string,limit:number)=>s.length<=limit?s:s.slice(0,limit-1)+'…';
const mins=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
const hm=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const topicHint='This shares your plan, starting point and recent completed tasks with your AI in a separate chat. The request excludes your checkup setting and check-in notes.';
const chips=(action:string,values:number[],selected:number,unit:string)=>'<div class="scOptions">'+[...new Set([...values,selected])].sort((a,b)=>a-b).map(n=>'<button type="button" data-sc="'+action+'" data-number="'+n+'" aria-pressed="'+(selected===n)+'">'+n+' '+(unit==='weeks'&&n===1?'week':unit)+'</button>').join('')+'</div>';
const action=(id:string,label:string,kind='scQuiet',glyph='')=>'<button type="button" class="'+kind+'" data-sc="'+id+'">'+label+(glyph?icon(glyph,16):'')+'</button>';
const main=(id:string,label:string)=>action(id,label,'scMain','next');
const status='<p class="scStatus" role="status" aria-live="polite"></p>';
function stream(){
 return '<svg class="scSilk" viewBox="0 0 400 110" preserveAspectRatio="none" aria-hidden="true">'+Array.from({length:19},(_,i)=>
  '<path d="M-8 '+(34+i*3)+' C105 '+(55-i*5)+' 142 '+(128-i*2)+' 225 '+(53-i*.8)+' S335 '+(10+i*5)+' 425 '+(45+i*2)+'" fill="none" stroke="currentColor" stroke-width=".7" opacity="'+(.2+.38*Math.sin(i/19*Math.PI))+'"/>').join('')+'</svg>'
}
export function makeCoach({api,show,escape:e,handle,refresh,local,zone,name,fig,begin,voiceAvailable}:Options){
 const css=document.createElement('style');css.textContent=styles+timerStyle;document.head.append(css);
 let leave:undefined|(()=>boolean),dirty:undefined|(()=>boolean);
 function open(pillar?:number,manual=false){
  show('Your season','<aside class="scSide"></aside><section class="sc" aria-label="Your season"><p role="status">Opening your plan…</p></section>','Plan with me','coachSheet');
  const root=document.querySelector<HTMLElement>('#dialog .coachSheet .sc')!;
  const sheet=root.closest<HTMLElement>('.sheet')!,title=sheet.querySelector<HTMLElement>('h2')!;
  const eyebrow=sheet.querySelector<HTMLElement>('.eyebrow')!;
  const alive=()=>root.isConnected;
  const store=coachStore(api,alive);
  const get=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
  const val=(s:string)=>clean(get<HTMLInputElement>('[name='+s+']').value);
  const where=zone(),date=localDates(where),today=date(new Date());
  let doc:SeasonDoc,book:TaskBook,original:Season|undefined;
  let draft:Season={goal:'',why:'',pillar:names[pillar??-1]||'Identity',start:today,weeks:12,week:'',minutes:25,tag:'',coach:''};
  let busy=false,edited=false,archive=false,chosen=pillar!==undefined,writable=false,step='',feedback='',selected=today,time='',calendarKnown=false;
  let revision=0,events:any[]=[],mode='load',savedPart=false,thinking=false;
  const focusId=()=>Math.max(0,names.indexOf(draft.pillar));
  const message=(s:string)=>{if(alive()&&get('.scStatus'))get('.scStatus').textContent=s};
  const owns=()=>ownTasks(book,draft);
  const finish=()=>{if(alive()){fig.react('confirm');pulse('saved');void refresh()}};
  const label=(id:string,text:string,value:string,limit:number,placeholder='')=>'<label class="scField">'+text+'<textarea class="scWrap" rows="1" autocomplete="off" name="'+id+'" maxlength="'+limit+'" placeholder="'+e(placeholder)+'">'+e(value)+'</textarea></label>';
  function fitFields(){
   root.querySelectorAll<HTMLTextAreaElement>('.scWrap').forEach(el=>{
    el.style.height='auto';el.style.height=el.scrollHeight+2+'px'
   })
  }
  const dictate=makeDictation({
   api,level:v=>{if(alive())fig.presence(v)},
   state:(s,sec)=>{
    if(!alive())return;
    const mic=get<HTMLButtonElement>('[data-sc=mic]');if(!mic)return;
    fig.react(s==='listening'?'listen':s==='processing'?'think':'idle');
    mic.textContent=s==='opening'?'Opening…':s==='processing'?'Transcribing…':s==='listening'?'Finish · '+sec+'s':'Dictate';
    mic.disabled=s==='processing'||s==='opening';
    get<HTMLButtonElement>('[data-sc=cancel-mic]').hidden=s==='idle';
    get<HTMLTextAreaElement>('textarea').readOnly=s!=='idle'
   },
   result:text=>{
    if(!alive())return;
    const area=get<HTMLTextAreaElement>('textarea'),value=clean(area.value+' '+text);
    if(value.length>area.maxLength){message('Your goal is longer than the field. Copy the part you want to keep. '+text);return}
    area.value=value;area.dispatchEvent(new Event('input',{bubbles:true}));area.focus()
   },error:message
  });
  let lastWidth=0;
  const resize=new ResizeObserver(()=>{if(root.clientWidth!==lastWidth){lastWidth=root.clientWidth;fitFields()}});
  resize.observe(root);
  const monitor=new MutationObserver(()=>{if(!alive()){monitor.disconnect();resize.disconnect();disposeFocus?.();dictate.cancel();fig.react('idle')}});
  monitor.observe(document.getElementById('dialog')!,{childList:true});
  const hasDraft=()=>alive()&&(edited||dictate.active()||busy||!!get(".sc-focus[data-session]"));
  dirty=hasDraft;
  leave=()=>!alive()||(!busy||thinking)&&(!hasDraft()||window.confirm(thinking?'Close this draft? Check All chats for your coach’s reply.':dictate.active()?'Discard this recording and close your draft?':get(".sc-focus[data-session]")?'End this focus timer and discard the session?':'Leave without saving your plan?'));
  function page(next:string,heading:string,tag:string,html:string){
   disposeFocus?.();disposeFocus=undefined;mode=next;if(doc&&next!=='error')sidebar(next);title.textContent=heading;eyebrow.textContent=tag;
   root.innerHTML=html;sheet.scrollTop=0;fitFields();
   title.tabIndex=-1;title.focus({preventScroll:true})
  }
  function lock(value:boolean){
   busy=value;root.inert=value;
   (sheet.querySelector('.sheetTop button') as HTMLButtonElement).disabled=value&&!thinking;
   root.setAttribute('aria-busy',String(value))
  }
  function crest(){
   return '<div class="scCrest">'+stream()+'<div class="scJewel">'+gem(focusId(),60)+'</div><div class="scHorizon"><b>'+dateLabel(draft.start)+' – '+dateLabel(endOf(draft))+'</b><small>'+e(draft.pillar)+' · '+(draft.weeks===1?'1 week':draft.weeks+' weeks')+'</small></div></div>'
  }
  const plans=()=>readSeasons(doc);
  const primary=()=>plans()[0];
  async function promote(){
   if(busy||primary()?.tag===draft.tag)return;
   lock(true);
   try{
    doc=await store.save(doc,draft,false,'main');
    if(alive()){home();message(draft.pillar+' is now your main focus.');finish()}
   }catch{message('Your focus could not be confirmed. Reopen the season before trying again.')}
   finally{if(alive())lock(false)}
  }
  const group=()=>plans().filter(s=>s.tag!==original?.tag);
  const noteHistory=()=>checkpoint(draft);
  const optionalPick=(key:string,prompt:string,list:string[],choice?:string)=>'<label class="scField">'+prompt+'<select name="'+key+'">'+list.map(option=>'<option'+(choice===option?' selected':'')+'>'+e(option)+'</option>').join('')+'</select></label>';
  const inputNumber=(key:string,prompt:string,v?:string)=>'<label class="scField">'+prompt+'<input name="'+key+'" inputmode="decimal" autocomplete="off" maxlength="14" value="'+e(v||'')+'" placeholder="Optional"></label>';
  const scDates=()=>'<div class="scGoal">'+gem(focusId(),46)+'<div><small>'+e(draft.pillar)+' · by '+dateLabel(endOf(draft))+'</small><b>'+e(draft.goal)+'</b></div></div>';
  let disposeFocus:(()=>void)|undefined;
  function progressLine(s:Season){
   const {points}=checkpoint(s);
   if(points.length<2)return '';
   const values=points.slice(-18),a=Math.min(...values),b=Math.max(...values);
   const xy=values.map((v,i)=>[4+292*i/(values.length-1),a===b?30:52-44*(v-a)/(b-a)]);
   return '<svg viewBox="0 0 300 60" class="scGraph" role="img" aria-label="'+e('Readings in order, '+values.join(', '))+'"><path d="M4 30H296" stroke="currentColor" opacity=".25" stroke-dasharray="2 4"/><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="'+xy.map(pair=>pair.join(',')).join(' ')+'"/>'+xy.map(([x,y])=>'<circle cx="'+x+'" cy="'+y+'" r="3" fill="currentColor"/>').join('')+'</svg>'
  }
  function sidebar(next:string){
   const side=sheet.querySelector<HTMLElement>('.scSide')!;
   const steps=['setup','reality','path','plan'];
   const here=steps.indexOf(next);
   const titles=['What matters','Where you are','Your routine','Your first day'];
   const prompts=['Name the result that would make these weeks worthwhile.','Tell me what already works. We’ll plan around your actual week.','Pick one way to keep showing up when life gets busy.','Choose a small win and a time you can protect.'];
   const goals=doc?plans():[];
   side.innerHTML='<div class="scMiniHero">'+stream()+gem(focusId(),85)+'</div><small>'+e(draft.pillar)+' · '+(draft.weeks===1?'1 week':draft.weeks+' weeks')+'</small>'+
    '<h3>'+(here===0?'The next chapter.':e(mini(draft.goal||'Your season',110)))+'</h3>'+
    (here>=0?'<ol>'+titles.map((line,i)=>'<li class="'+(here===i?'current':here>i?'past':'')+'"><b>'+(i<here?icon('check',17):'0'+(i+1))+'</b><div>'+line+(i===here?'<p>'+prompts[i]+'</p>':'')+'</div></li>').join('')+'</ol>':
    '<p>'+e(draft.why||'Small steps, real evidence. Review what changed, then choose what comes next.')+'</p>'+
    '<div class="scSideStats"><small>Season progress</small><strong>'+owns().filter(t=>t.done).length+' / '+owns().length+' steps</strong>'+progressLine(draft)+'</div>')+
    (goals.length?'<small>Active goals</small>'+goals.map((s,i)=>'<p>'+e(s.pillar)+' · '+(i?'Supporting':'Main')+'</p>').join(''):'')
  }
  function reality(){
   const g=guideFor(draft);
   page('reality','Start where you are.', 'Your season  /  02   of   04',
    scDates()+'<p class="scLead">I’ll build around your life as it is. Share only what feels useful.</p>'+
    label('now',g[0],draft.now||'',220,draft.pillar==='Finance'?'Income, profit or cash flow?':'Where I’m starting')+
    label('routine',g[1],draft.routine||'',220,'What already works')+
    label('obstacle','What tends to get in the way?',draft.obstacle||'',180,'A constraint to plan around')+
    label('measure','How would you measure progress?',draft.measure||'',100,g[2])+
    '<div class="scWhen">'+inputNumber('from','Current',draft.from)+inputNumber('to','Target',draft.to)+'</div>'+
    (draft.pillar==='Finance'?inputNumber('rate','Contribution per sale in the same period',draft.rate)+'<p class="scHint">Use the same currency, period and type of income for each amount. Leave blank if sales don’t apply.</p>':'')+
    (draft.pillar==='Health'?optionalPick('check','Any checkups you already plan for?',['No preference','Monthly','Every three months','Every six months','Yearly','As agreed with my clinician'],draft.check)+'<p class="scHint">Your own schedule, for reference only. No appointments or alerts are created.</p>':'')+
    status+main('path','Find a rhythm')+action('goal','Back to goal'))
  }
  function readReality(){
   for(const k of ['now','routine','obstacle','measure','from','to','rate','check'] as const)if(get('[name='+k+']'))draft[k]=val(k);
   for(const k of ['from','to','rate'] as const){
    const v=draft[k]?.replace(/^(?=-?\d{1,3}(?:,\d{3})+(?:\.\d+)?$)(.*)$/,m=>m.replace(/,/g,''));
    if(v&&(amount(v)===undefined||k==='rate'&&Number(v)<=0)){
     message('Enter a number, or leave this field blank.');get('[name='+k+']').focus();return false
    }
    if(v)draft[k]=v
   }
   if((draft.from||draft.to)&&!draft.measure){message('Add what the numbers mean, including units and time period.');get('[name=measure]').focus();return false}
   return true
  }
  function path(){
   const gap=distance(draft),half=shiftDay(draft.start,draft.weeks*7/2-1);
   const custom=draft.pillar==='Time'?'Plan one focus session. If you start the timer, you can compare this page’s visible time with time away.':draft.pillar==='Health'?'Keep a short note about a meal, movement or rest. Decide what’s useful to record.':guideFor(draft)[3]+'.';
   page('path','A rhythm you can keep.', 'Your season  /  03   of   04',
    scDates()+(gap?'<p class="scLead">'+e(gap)+'</p>':'')+
    '<div class="scRoute"><small>This week</small><p>'+e(draft.week)+'</p><small>'+(half<today?'At your next review':'By '+dateLabel(half))+'</small><p>'+e(custom)+' Compare with your starting point.</p><small>By '+dateLabel(endOf(draft))+'</small><p>'+e(draft.to&&draft.measure?draft.measure+' · target '+draft.to:draft.goal)+'</p></div>'+
    optionalPick('window','When do you have room for this?',['Any time','Morning','Afternoon','Evening'],draft.window)+
    label('support','If the day gets busy, what’s the smallest version?',draft.support||'',180,'A five-minute fallback or a person who can help')+
    optionalPick('review','When would you like to review progress?',['Weekly','Daily','Every two weeks','Monthly'],draft.review)+
    '<p class="scHint">You’ll see a check-in when you open this plan. No notifications.</p>'+
    status+main('day','Plan my day')+action('reality','Back to starting point'))
  }
  function readPath(){draft.window=val('window');draft.review=val('review');draft.support=val('support')}
  function checkIn(note='',meal=false){
   const g=guideFor(draft);
   page('log',meal?'Remember this meal.':'What changed?',e(draft.pillar)+'  /  '+dateLabel(today),
    scDates()+'<div class="scReview"><small>Progress</small>'+progressLine(draft)+'<p>'+e(noteHistory().read)+'</p></div>'+
    (meal?optionalPick('meal','Where did you eat?',['At home','Eating out','Takeaway','Other']):'')+
    label('observation',meal?'What did you have? How did it feel?':g[4],note,360,'An observation in your words')+
    (draft.measure&&!meal?inputNumber('reading',e(draft.measure)):'')+status+
    main('log-save',meal?'Save meal note':'Save check-in')+'<p class="scHint">This stays in your season notes. It won’t start an AI chat.</p>'+action('home','Cancel'))
   edited=!!note
  }
  async function record(){
   const text=val('observation'),reading=get('[name=reading]')?val('reading'):'';
   if(!text&&!reading)return message('Add a note or a reading first.');
   if(reading&&amount(reading)===undefined)return message('Use digits and a decimal point for your reading.');
   const meal=get('[name=meal]')?'Meal · '+val('meal')+' · ':'';
   const line=today+' | '+(reading||'–')+' | '+meal+(text||'Reading');
   if(draft.history?.at(-1)===line)return message('That check-in is already on your plan.');
   const copy={...draft,history:[...(draft.history||[]),line]};
   lock(true);message('Saving your observation…');
   try{
    doc=await store.save(doc,copy,false,copy.tag);
    if(alive()){original=copy;home();message('Saved with your '+copy.pillar+' goal.');finish()}
   }catch{message('I couldn’t confirm this check-in. Keep your note and reopen the plan to check for changes.')}
   finally{if(alive())lock(false)}
  }
  function summary(){
   const {entries,read}=noteHistory(),last=entries.at(-1)?.day;
   const interval=draft.review==='Daily'?1:draft.review==='Monthly'?30:draft.review==='Every two weeks'?14:7;
   const due=between(last||draft.start,today)>=interval;
   const insights=entries.length?read:draft.support?'On a busy day, '+draft.support:'Your actions are one part of the story. Record what changes.';
   return '<div class="scProgress"><small>'+(due?'Time to check in':e(draft.review||'Weekly')+' review')+'</small>'+progressLine(draft)+'<p>'+e(insights)+'</p>'+
    (draft.check&&draft.check!=='No preference'?'<p class="scHint">Your checkups · '+e(draft.check)+'</p>':'')+
    '<div class="scFoot">'+action('checkin','Log progress','scQuiet','plus')+(draft.pillar==='Health'?action('meal','Log a meal','scQuiet','plus'):'')+'</div>'+
    (entries.length?'<details class="scNotes"><summary>See '+entries.length+' check-in'+(entries.length===1?'':'s')+'</summary>'+entries.slice().reverse().map(v=>'<p><small>'+dateLabel(v.day)+'</small> '+(v.value!==undefined?e(String(v.value))+' · ':'')+e(v.note)+'</p>').join('')+'</details>':'')+'</div>'
  }
  function chooser(){
   const items=plans();
   return '<div class="scSwitch">'+items.map((s,i)=>'<button data-sc="switch" data-id="'+i+'" aria-pressed="'+(s.tag===draft.tag)+'">'+e(s.pillar)+(i===0?' · Main':'')+'</button>').join('')+(items.length<names.length?action('add','Add a goal','scQuiet','plus'):'')+'</div>'
  }
  function offerReservation(){
   if(!local()||!time||!writable||mins(time)+draft.minutes>=1440)return;
   const offer=get('.scReserve');if(!offer)return;
   offer.innerHTML='<small>Monosapiens calendar · On this PC only</small><p>Focus · '+e(step)+'<br>'+dateLabel(selected)+' · '+time+' – '+hm(mins(time)+draft.minutes)+'</p>'+action('reserve','Add to Monosapiens','scQuiet','plus')
  }
  async function reserve(){
   if(!writable||!local()||!time||!step||busy||!get('[data-sc=reserve]'))return;
   lock(true);const box=get('.scReserve');box.textContent='Checking the calendar again…';
   try{
    const result=await reserveFocus(api,{day:selected,time,minutes:draft.minutes,title:'Focus · '+step,zone:where,local:local()},undefined,alive);
    if(alive()){box.textContent=result==='saved'?'Added to your Monosapiens calendar.':'Already in your Monosapiens calendar.';finish()}
   }catch(error){if(alive())box.textContent=error instanceof Error?error.message:'I couldn’t confirm the block. Review your calendar.'}
   finally{if(alive())lock(false)}
  }

  function focusChoices(){
   return '<label class="scField">Pillar<select name="pillar"'+(original&&!archive?' disabled':'')+'>'+names.filter(n=>!group().some(s=>s.pillar===n)).map(n=>'<option'+(draft.pillar===n?' selected':'')+'>'+n+'</option>').join('')+'</select></label>'
  }
  function setup(){
   const existing=!!original&&!archive;
   const first=name();
   const notes=doc.body.split('<!-- monosapien-season -->')[0].replace(/^# Current season\s*/i,'').replace(/^Focus pillars:\s*$/im,'').trim();
   page('setup',existing?'Adjust your season':'What matters most?', 'Your season  /  01   of   04',
    crest()+'<p class="scLead">'+(first?e(first)+', what':'What')+' would you be proud to have done by <strong id="scBy">'+dateLabel(endOf(draft))+'</strong>?</p>'+
    (!existing&&!archive&&notes?'<details class="scNotes"><summary>Your existing season notes</summary><p>'+e(mini(notes,800))+'</p></details>':'')+
    '<label class="scField">One goal<textarea name="goal" maxlength="360" rows="2" placeholder="In your own words, what do you want to change?">'+e(draft.goal)+'</textarea></label>'+
    (voiceAvailable?.()===false?'':'<div class="scTools">'+action('mic','Dictate','scQuiet','mic')+'<button type="button" class="scQuiet" data-sc="cancel-mic" hidden>Discard recording</button></div>')+
    label('why','Why does this matter to you? (optional)',draft.why,250,'A reason to come back to')+
    focusChoices()+'<div class="scField">Season length'+chips('weeks',[1,4,8,12],draft.weeks,'weeks')+'</div>'+status+
    main('build','Let’s find my starting point')+(existing||archive||primary()?action('home','Back to my season'):'')+
    '<p class="scHint">'+(archive?'Saving this season keeps the last one in your notes.':primary()&&!existing?'This goal will support your main focus.':'We’ll start with your goal, build a routine and plan one day.')+'</p>')
  }
  function sync(){
   if(mode==='setup'){
    draft.goal=val('goal');draft.why=val('why');draft.pillar=val('pillar')
   }else if(mode==='plan'){
    draft.week=val('week');step=val('step');selected=val('day');time=val('time')
   }
  }
  function slot(){return planSlot({day:selected,zone:where,now:new Date(),events,tasks:book.tasks,minutes:draft.minutes,window:draft.window})}
  function clockNow(){
   return new Intl.DateTimeFormat('en-GB',{timeZone:where,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date())
  }
  async function calendar(day:string){
   let c;
   try{
    const {start,end}=calendarBounds(new Date(),where,day);
    c=await api('/api/calendar?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()}))
   }catch{/* Keep the untimed task option available. */}
   const known=(c?.connected===true||c?.source==='windows-local')&&usableCalendar(c);
   return {writable:known&&canReserve(c,local()),known,events:known?c.events:[]}
  }
  function futureSlot(value:string){
   try{return focusInterval({day:selected,time:value,minutes:draft.minutes,zone:where}).first>Date.now()}
   catch{return false}
  }
  function timeline(){
   const free=slot(),heading=selected===today?'Today':selected===shiftDay(today,1)?'Tomorrow':dateLabel(selected);
   const bar=(start:number,end:number,css='')=>'<i class="'+css+'" style="left:'+100*start/1440+'%;width:'+100*(end-start)/1440+'%"></i>';
   const clash=time&&conflicts(free.blocks,time,draft.minutes);
   const invalid=time&&!futureSlot(time);
   const explain=clash?'That time overlaps a commitment or crosses midnight. Try a different time.':invalid?'Choose a future time that ends on the same day and avoids clock changes.':
    !calendarKnown?'I couldn’t verify your calendar. Leave the time blank to save a dated task.':
    !time?'No time selected. Pick another day or save a task without a time.':
    free.obstacles.length?'Planned around '+e(mini(free.obstacles[0],46))+'.':'This window is open on your calendar.';
   get('.scTime').innerHTML='<div><b>'+heading+'</b><span>'+(time?time+' – '+hm(mins(time)+draft.minutes):'Any time')+'</span></div>'+
    '<aside aria-hidden="true">'+free.blocks.map(b=>bar(b.start,b.end)).join('')+(time?bar(mins(time),mins(time)+draft.minutes,'scBlock'):'')+'</aside>'+
    '<div class="scTicks"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div><p>'+explain+(calendarKnown?' I checked events visible here and timed tasks.':'')+'</p>';
   get<HTMLButtonElement>('[data-sc=save]').disabled=!!time&&(!calendarKnown||!!clash||!!invalid)
  }
  async function schedule(){
   const request=++revision;
   get<HTMLButtonElement>('[data-sc=save]').disabled=true;
   get<HTMLInputElement>('[name=time]').disabled=true;
   get('.scTime').textContent='Checking your day…';
   if(!selected||selected<today||selected>endOf(draft)){get('.scTime').textContent='Choose a date in your season.';return}
   const c=await calendar(selected);
   if(request!==revision||!alive()||mode!=='plan')return;
   events=c.events;calendarKnown=c.known;writable=c.writable;
   const free=slot();time=calendarKnown&&free.available&&futureSlot(free.start)?free.start:'';
   const field=get<HTMLInputElement>('[name=time]');field.disabled=false;field.value=time;timeline()
  }
  let insight:Awaited<ReturnType<typeof recommendedFocus>>=null;
  function plan(){
   page('plan','Make room for it.', 'Your season  /  04   of   04',
    '<div class="scGoal">'+gem(focusId(),46)+'<div><small>'+e(draft.pillar)+' · by '+dateLabel(endOf(draft))+'</small><b>'+e(draft.goal)+'</b></div></div>'+
    '<p class="scLead">'+(step?'Here’s a starting point. Make it yours.':'What would move you one step closer?')+'</p>'+
    label('week','This week I want to…',draft.week,200)+label('step','My next step',step,180,'One action I can finish in a sitting')+
    '<div class="scAsk">'+action('ask','Ask my coach for ideas','scQuiet','star')+'<p class="scHint">'+topicHint+'</p></div>'+
    '<div class="scAdvice" hidden></div>'+
    '<div class="scField">How much time do you have?'+chips('minutes',[15,25,30,45,60],draft.minutes,'min')+'</div>'+
    '<div class="scRecommended" hidden></div>'+
    '<div class="scWhen"><label class="scField">Day<input name="day" type="date" min="'+today+'" max="'+endOf(draft)+'" value="'+selected+'"></label>'+
    '<label class="scField">Start time<input name="time" type="time" value="'+time+'"></label></div>'+
    '<section class="scTime" aria-live="polite"></section>'+status+
    main('save','Save season & task')+'<p class="scHint">This saves the goal in '+e(draft.pillar)+' and adds a priority in Tasks. Your calendar stays unchanged.</p>'+action('back','Back to goal'));
   void schedule();
   insight=null;
   const offer=get('.scRecommended');
   if(local()&&[3,5,6,7,8].includes(focusId()))void recommendedFocus(api,date(new Date())).then(signal=>{
    if(!offer.isConnected||!signal?.minutes||!signal.window)return;
    insight=signal;offer.hidden=false;
    offer.innerHTML='<p class="scHint">'+e(signal.description)+'</p>'+
     action('use-focus','Try '+signal.minutes+' min · '+signal.window.toLowerCase(),'scQuiet','time')
   })
  }
  function showAdvice(){
   const box=get('.scAdvice'),advice=suggestions(feedback);
   box.hidden=false;
   box.innerHTML='<span>From your coach</span><p>'+e(feedback)+'</p>'+(advice?action('use','Use these suggestions','scQuiet','next'):'')+action('hide','Dismiss');
   box.scrollIntoView({block:'nearest'})
  }
  async function ask(){
   sync();if(!draft.goal||busy)return;
   thinking=true;lock(true);fig.react('think');get('[data-sc=ask]').textContent='Thinking about your goal…';message('');
   try{
    const reply=await store.suggest(draft,book);if(!alive())return;
    feedback=reply.text;showAdvice()
   }catch{message('I couldn’t get suggestions. Keep editing here or check the coaching thread in All chats.')}
   finally{if(alive()){thinking=false;fig.react('idle');lock(false);get('[data-sc=ask]').textContent='Ask my coach for ideas'}}
  }
  function home(){
   if(!original)original=primary();draft={...original!};archive=edited=savedPart=false;chosen=true;feedback='';
   const days=between(draft.start,today),ended=days>=draft.weeks*7;
   const index=Math.min(draft.weeks-1,Math.max(0,Math.floor(days/7)));
   const start=shiftDay(draft.start,index*7),end=shiftDay(start,6);
   const all=owns().sort((a,b)=>taskDay(a).localeCompare(taskDay(b))||a.text.localeCompare(b.text));
   const week=all.filter(t=>taskDay(t)>=start&&taskDay(t)<=end);
   const done=week.filter(t=>t.done).length;
   const open=all.filter(t=>!t.done);
   const others=dailyTasks(book.tasks,today).filter(t=>!all.includes(t)&&(taskDay(t)?taskDay(t)<=today:t.star||t.tags?.includes('today'))).slice(0,2);
   const daysRow=Array.from({length:7},(_,i)=>{
    const d=shiftDay(start,i),items=week.filter(t=>taskDay(t)===d);
    const completed=items.filter(t=>t.done).length;
    const state=!items.length?'':completed===items.length?'done':completed?'partial':'planned';
    const detail=items.length?', '+completed+' of '+items.length+' completed':'';
    return '<span class="'+state+'" '+(d===today?'aria-current="date"':'')+' title="'+dateLabel(d)+detail+'">'+dayText(d,{weekday:'short'})+'<b aria-label="'+dateLabel(d)+detail+'">'+(state==='done'?icon('check',16):Number(d.slice(-2)))+'</b></span>'
   }).join('');
   const row=(t:FocusTask)=>'<div class="scTask"><div><small>'+e(taskDay(t)===today?'Today':taskDay(t)?dayText(taskDay(t)):'Any day')+'</small><p>'+e(t.text)+'</p></div><button type="button" data-sc="finish" data-id="'+Number(t.id)+'" aria-label="Mark done, '+e(t.text)+'">'+icon('check',15)+'Mark done</button></div>';
   page('home',ended?'Season in review':open.length?'Your next step.':done?'A little progress.':'Your week ahead.',
    'Your season  /  Week '+(index+1)+' of '+draft.weeks,
    chooser()+crest()+'<h3>'+e(draft.goal)+'</h3>'+(draft.why?'<p class="scWhy">'+e(draft.why)+'</p>':'')+
    '<div class="scReview"><small>'+((draft.weekOf||draft.start)===start?(ended?'Final week':start>today?'First week':'This week'):'Target for week of '+dateLabel(draft.weekOf||draft.start))+'</small>'+
    (draft.week&&clean(draft.week)!==clean(draft.goal)?'<p>'+e(draft.week)+'</p>':'')+'<div class="scDays">'+daysRow+'</div>'+
    '<p class="scHint">'+(week.length?'Steps completed · '+done+' of '+week.length:ended?'Your season has ended.':'Plan a small step for this week.')+'</p></div>'+
    (done&&!open.length?'<p class="scLead">You followed through. What made it work?</p>':'')+
    open.slice(0,3).map(row).join('')+
    (open.length>3?'<details class="scMore"><summary>Show '+(open.length-3)+' more '+(open.length===4?'step':'steps')+'</summary>'+open.slice(3).map(row).join('')+'</details>':'')+status+'<div class="scReserve"></div>'+
    main(ended?'new':'next',ended?'Begin a new season':open.length?'Plan another step':'Plan my next step')+
    (draft.tag!==primary().tag&&!ended?action('promote','Make this my main focus','scQuiet','star'):'')+
    summary()+'<div class="scTimer"></div><div class="scFoot">'+(ended?'':action('edit','Edit season'))+action('reflect','Reflect in journal')+(ended?'':action('new','New season'))+'</div>'+
    (others.length?'<section class="scOthers"><small>Also on your list</small>'+others.map(t=>'<button type="button" data-sc="task" data-id="'+Number(t.id)+'">'+e(t.text)+icon('next',15)+'</button>').join('')+'</section>':''))
   disposeFocus=mountFocus(get('.scTimer'),draft.minutes,note=>checkIn(note),
    local()?(host,notify)=>mountFocusActivity(host,{api,local,today:()=>date(new Date())},clockNow,notify):undefined)
  }
  async function complete(id:number){
   const task=owns().find(t=>t.id===id&&!t.done);
   if(!task||busy)return;
   lock(true);message('Updating your tasks…');
   try{
    book=await store.finish(book,task);
    if(alive()){home();message('Step completed.');finish()}
   }catch{message('I couldn’t confirm this change. Check Tasks before trying again.')}
   finally{if(alive())lock(false)}
  }
  async function save(){
   sync();
   if(!draft.week||!step){message('Fill in both the weekly target and your next step.');get(draft.week?'[name=step]':'[name=week]').focus();return}
   if(!selected||selected<date(new Date())||selected<draft.start||selected>endOf(draft))return message('Choose a date within your season.');
   const title=slotTitle(step,draft.minutes,time);
   lock(true);message('Checking your day…');
   try{
    const [fresh,c]=await Promise.all([store.read(),calendar(selected)]);
    if(!alive())return;
    if(fresh.doc.version!==doc.version)return message('Your season changed on another device. Reopen it to review the changes.');
    book=fresh.book;events=c.events;calendarKnown=c.known;
    const exists=owns().some(t=>taskDay(t)===selected&&clean(t.text)===title);
    if(time&&!exists&&(!calendarKnown||conflicts(slot().blocks,time,draft.minutes)||!futureSlot(time))){
     timeline();return message(calendarKnown?'Please choose another time or leave it blank.':'I couldn’t recheck your calendar. Leave the time blank to save a dated task.')
    }
    draft.weekOf=shiftDay(draft.start,7*Math.floor(between(draft.start,selected)/7));
    if(!original||archive||JSON.stringify(original)!==JSON.stringify(draft)){
     message('Saving your season…');doc=await store.save(doc,draft,archive,original?.tag||'+');savedPart=true;
     original={...draft};archive=false
    }
    const synced=await saveGoal(api,draft,alive);
    if(!alive())return;
    message('Saving your focus task…');book=await store.add(book,draft,selected,title);
    if(alive()){writable=c.writable;home();offerReservation();message(synced?'Saved to your season, '+draft.pillar+' and Tasks.':'Saved to your season and Tasks. I couldn’t confirm the update in '+draft.pillar+'.');finish()}
   }catch{
    message(savedPart?'Season saved. I couldn’t confirm the task. Check Tasks or try saving again.':'I couldn’t verify this plan. Your edits are still here. Check your connection and try again.')
   }finally{if(alive())lock(false)}
  }
  const nextDay=()=>clockNow()>='19:30'&&today<endOf(draft)?shiftDay(today,1):today;
  let plannedGoal='',plannedPillar='';
  function build(){
   sync();
   if(!draft.goal){message('Describe one thing you want to achieve.');get('[name=goal]').focus();return}
   if(endOf(draft)<today){message('This length would end before today. Pick a longer season or begin a new one.');return}
   if(!draft.tag||(!original||archive)&&plannedPillar!==draft.pillar){
    const base='season-'+draft.start+'-'+draft.pillar.toLowerCase();
    draft.tag=base;
    for(let i=2;book.tasks.some(t=>t.tags?.includes(draft.tag))||draft.tag===original?.tag;i++)draft.tag=base+'-'+i
   }
   if(group().some(s=>s.pillar===draft.pillar)){message('This pillar already has a goal. Choose another or edit the saved one.');return}
   if(plannedPillar&&plannedPillar!==draft.pillar&&(!original||archive)){
    for(const k of ['now','routine','measure','from','to','rate','check','obstacle','support'] as const)delete draft[k];
    draft.coach=''
   }
   const defaults=firstSteps(focusId(),draft.goal);
   if(!plannedGoal||plannedGoal!==draft.goal||plannedPillar!==draft.pillar){
    if(!draft.week||original?.goal!==draft.goal||original?.pillar!==draft.pillar)draft.week=defaults[0];
    step=defaults[1];selected=nextDay();plannedGoal=draft.goal;plannedPillar=draft.pillar
   }
   if(selected>endOf(draft))selected=nextDay();
   edited=true;reality()
  }
  function updateCrest(){
   get('.scCrest').outerHTML=crest();get('#scBy').textContent=dateLabel(endOf(draft));sidebar('setup')
  }
  root.oninput=event=>{
   const field=event.target as HTMLInputElement;
   edited=true;message('');
   if(field.classList.contains('scWrap'))fitFields();
   if(field.name==='goal'&&!chosen){
    const pillar=names[matchPillar(field.value)];if(group().some(s=>s.pillar===pillar))return;
    if(pillar!==draft.pillar){draft.pillar=pillar;get<HTMLSelectElement>('select').value=pillar;updateCrest()}
   }
   if(field.name==='time'){time=field.value;timeline()}
  };
  root.onchange=event=>{
   const field=event.target as HTMLInputElement;
   if(field.name==='pillar'){chosen=true;draft.pillar=field.value;updateCrest()}
   if(field.name==='day'){sync();void schedule()}
   if(field.name==='time'){sync();timeline()}
  };
  root.onclick=event=>{
   const b=(event.target as Element).closest<HTMLButtonElement>('[data-sc]');
   if(!b||busy)return;
   const k=b.dataset.sc,n=Number(b.dataset.number);
   if(k==='mic'){if(dictate.active())dictate.finish();else void dictate.start();return}
   if(k==='cancel-mic'){dictate.cancel();return}
   if(dictate.active()){message('Finish or discard the recording first.');return}
   if(k==='use-focus'&&insight?.minutes&&insight.window){
    sync();edited=true;draft.window=insight.window;draft.minutes=insight.minutes;
    root.querySelectorAll<HTMLButtonElement>('[data-sc=minutes]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.number)===draft.minutes)));
    get('.scRecommended').hidden=true;void schedule();return
   }
   if(k==='weeks'||k==='minutes'){
    edited=true;
    b.parentElement!.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
    if(k==='weeks'){draft.weeks=n;updateCrest()}else{sync();draft.minutes=n;void schedule()}
   }
   if(mode==='home'&&get('.sc-focus[data-session]')&&!window.confirm('Stop this focus timer and discard the session?'))return;
   if(k==='build')build();
   if(k==='goal'){for(const key of ['now','routine','obstacle','measure','from','to','rate','check'] as const)if(get('[name='+key+']'))draft[key]=val(key);setup()}
   if(k==='path'&&readReality())path();
   if(k==='reality'){readPath();reality()}
   if(k==='day'){readPath();plan()}
   if(k==='reserve')void reserve();
   if(k==='checkin'||k==='meal')checkIn('',k==='meal');
   if(k==='log-save')void record();
   if(k==='promote')void promote();
   if(k==='switch'){original=plans()[Number(b.dataset.id)];home()}
   if(k==='ask')void ask();
   if(k==='use'){
    const advice=suggestions(feedback);
    if(advice){edited=true;get<HTMLInputElement>('[name=week]').value=advice.week;get<HTMLInputElement>('[name=step]').value=advice.step;sync()}
   }
   if(k==='use'||k==='hide'){get('.scAdvice').hidden=true;fitFields()}
   if(k==='back'){sync();revision++;path()}
   if(k==='save')void save();
   if(k==='finish')void complete(Number(b.dataset.id));
   if(k==='home'&&(!edited||window.confirm('Discard these edits and return to your saved season?')))home();
   if(k==='next'){step='';plannedGoal=draft.goal;plannedPillar=draft.pillar;selected=nextDay();plan();get('[name=step]').focus({preventScroll:true})}
   if(k==='add'&&!manual){begin();return}
   if(k==='new'||k==='add'){
    const nextPillar=k==='new'?draft.pillar:names.find(n=>!plans().some(s=>s.pillar===n));
    if(!nextPillar)return;
    if(k==='add')original=undefined;
    draft={goal:'',why:'',pillar:nextPillar,start:today,weeks:12,week:'',minutes:25,tag:'',coach:''};
    archive=k==='new';chosen=archive;plannedGoal='';setup()
   }
   if(k==='edit'){plannedGoal='';plannedPillar=draft.pillar;setup()}
   if(k==='reflect')handle('rec-journal');
   if(k==='task')handle('rec-task-'+Number(b.dataset.id));
   if(k==='retry')open(pillar,manual);
   if(k==='notes')handle('guide-current-season')
  };
  void store.read().then(result=>{
   if(!alive())return;
   doc=result.doc;book=result.book;original=pillar===undefined?(manual?undefined:primary()):plans().find(p=>p.pillar===names[pillar]);
   if(original)home();else if(manual)setup();else begin(pillar)
  }).catch(()=>{
   if(alive())page('error','Let’s reconnect.', 'Your season','<p class="scLead">I couldn’t open your current season and tasks. Check your connection or review the original notes.</p>'+main('retry','Try again')+action('notes','Open season notes'))
  })
 }
 return {open,canLeave:()=>leave?.()??true,dirty:()=>dirty?.()??false}
}
