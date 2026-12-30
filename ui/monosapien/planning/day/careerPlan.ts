import {readPillar,saveAnswer,type PillarRecord} from './pillarGoal';
import {checkCareerBlock,saveCareerBlock,downloadCareerBlock,type CareerBlock} from './careerCalendar';
import {icon} from './craft';
import styles from './careerPlan.css?inline';
import {laneNote} from './workspaceLane';

const months='January February March April May June July August September October November December'.split(' ');
const digits=(v:number)=>String(v).padStart(2,'0');
const civil=(year:number,m:number,d:number)=>year+'-'+digits(m+1)+'-'+digits(d);
const tidy=(s:string)=>s.trim().replace(/\s+/g,' ').replace(/[.!?]+$/,'');
const validDate=(day:string)=>{const d=new Date(day+'T12:00Z');return !isNaN(+d)&&d.toISOString().slice(0,10)===day};
const dateLabel=(day:string)=>new Date(day+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'});

export function careerIntent(text:string,today:string){
 if(text.length>460||/[\n\r]/.test(text))return null;
 let line=tidy(text).replace(/’/g,"'").replace(/[,.?!:;，。？！…]+/g,' ');
 const dates=line.match(/\b(?:20\d\d|next year|this year)\b/ig)||[];
 if(dates.length>1)return null;
 const now=Number(today.slice(0,4)),year=Number(dates[0])||now+Number(/^next/i.test(dates[0]||''));
 line=tidy(line.replace(/\b(?:(?:for|in|by)\s+)?(?:20\d\d|next year|this year)\b/ig,' ')).replace(/^(?:(?:ok(?:ay)?|hi|hello|hey|please|so|monosapiens?) )*(?:(?:can|could|would) (?:you|we) (?:please )?)?/i,'').replace(/ please$/i,'');
 // Direct requests and repair phrases open the draft, without creating a goal.
 if(/^(?:(?:why (?:aren'?t|isn'?t|didn'?t|won'?t) (?:you|u) (?:opening|open|showing|show)|open|show(?: me)?|pull up|go to|take me to) (?:(?:my|the) )?career plan(?: pillar)?(?: for me)?(?: or)?)$/i.test(line))return {year,goal:''};
 const match=line.match(/^(?:(?:(?:i (?:have|want|need|have got|would like)|i've got|i'd like|open|show me) )?(?:(?:a |my |the )?career (?:plan|planning|goals?)|a plan for my career)|(?:(?:i (?:want|need) to|i'd like to|let's|lets|let us) )?(?:help me )?(?:plan (?:out |for )?my career|(?:make|create|start|build|set|work on|map out|discuss|talk about|go through) (?:a |my )?career (?:plan|goals?)))(?: (?:and |is |is to |to |so i can |my goal is to |i want to )?(.+))?$/i);
 if(!match||/\b(?:don.t|never|not|cancel|forget|delete|discard|instead|except|journal|private|diary|send|email|message|book|schedule)\b/i.test(line)||/[•\u0000-\u001f\u007f-\u009f]|Season \(/i.test(text))return null;
 const goal=(match[1]||'').replace(/^to /i,'');
 if(goal&&!/^(?:lead|manage|build|grow|get|earn|become|work|change|switch|move|start|improve|join|find|launch|secure|make|reach|finish|learn|master|apply|run|land|take|win|increase|develop|sell|double)\b/i.test(goal))return null;
 return {year,goal}
}

function firstDay(year:number,m:number,today:string){
 const start=civil(year,m,1);
 if(start>today){
  const dow=new Date(start+'T12:00Z').getUTCDay();
  return civil(year,m,1+(8-dow)%7)
 }
 if(!today.startsWith(start.slice(0,7)))return start;
 const date=new Date(today+'T12:00Z');
 do{date.setUTCDate(date.getUTCDate()+1)}while([0,6].includes(date.getUTCDay()));
 const next=date.toISOString().slice(0,10);
 return next.startsWith(start.slice(0,7))?next:today
}
function propose(goal:string){
 if(/team|lead|promot|direct|manag/i.test(goal))return 'Map out a project I could lead and who to ask';
 if(/switch|apply|change|find|role|job/i.test(goal))return 'Shortlist three roles and compare their requirements';
 if(/learn|skill|stud|certif/i.test(goal))return 'Choose one skill and practise it on a real task';
 if(/earn|income|revenue|client|sales|sell/i.test(goal))return 'Compare my current income with my target and choose one lead';
 return 'Outline my first milestone and one action for this week'
}

export function careerPlan({year,goal},{api,fig,show,refresh,today,zone,local,connect,spoken,route,close,handle,fromTour,liveReply,follow}){
 if(!document.getElementById('careerStyle')){
  const style=document.createElement('style');style.id='careerStyle';style.textContent=styles;document.head.append(style)
 }
 const current=Number(today.slice(0,4));
 let month=year===current?Number(today.slice(5,7))-1:0;
 if(year===current&&firstDay(year,month,today)===today&&month<11)month++;
 const block:CareerBlock={day:firstDay(year,month,today),time:'09:00',minutes:30,title:'',zone,local};
 show('Career <em>'+year+'</em>','<div class="cpContent"></div>','07 · Career','careerPanel cpPlan');
 const panel=document.querySelector<HTMLElement>('#dialog .cpPlan')!;
 const root=panel.querySelector<HTMLElement>('.cpContent')!;
 const dismiss=panel.querySelector<HTMLElement>('.sheetTop [data-act=close]');
 if(dismiss)dismiss.innerHTML='Close '+icon('close',17);
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 root.innerHTML='<div class="cpCalendar"><button class="cpMonthBar" aria-expanded="true"><strong></strong><span></span></button><div class="cpMonths"></div><div class="cpDates"></div></div>'+
  '<div class="cpTrail"><div class="cpGoal" hidden><div class="cpLabel">My goal <button data-cp="edit">Edit</button></div><p></p></div>'+
  '<div class="cpSession" hidden><div class="cpLabel">First session <span></span></div><label><input aria-label="Session title" maxlength="240" id="cpTitle"></label>'+
  '<div class="cpWhen"><label>Start<input type="time" id="cpTime"></label><label>Length<select id="cpMinutes">'+[15,30,45,60,90,120].map(m=>'<option value="'+m+'">'+m+' min</option>').join('')+'</select></label></div>'+
  '<small class="cpCheck" role="status"></small></div></div>'+
  '<div class="cpActions"><button data-cp="save" hidden>Save goal to Career</button><button data-cp="add" hidden></button></div>'+
  '<p class="cpSaved" role="status"></p><div class="cpFollow"><button data-cp="open" hidden>Open Career '+icon('chev',14)+'</button><button data-cp="tour" hidden>Continue tour</button></div>'+
  '<div class="cpPrompt" aria-live="polite"></div><div class="cpIdeas"></div><div class="cpInput"></div>';
 const active=()=>root.isConnected;
 const calendar=get('.cpCalendar'),prompt=get('.cpPrompt'),ideas=get('.cpIdeas');
 const goalBox=get('.cpGoal'),session=get('.cpSession');
 const button=(name:string)=>get<HTMLButtonElement>('[data-cp="'+name+'"]');
 const save=button('save'),add=button('add'),title=get<HTMLInputElement>('#cpTitle'),time=get<HTMLInputElement>('#cpTime'),minutes=get<HTMLSelectElement>('#cpMinutes');
 const input=connect(get('.cpInput'),receive);
 let prior:PillarRecord|undefined,busy=false,saved=false,booked=false,reviewed=false,editing=false;
 let status='',ticket=0,timer=0,uncertain=false,alive=true;
 const safe=()=>active()&&alive;
 const tag=()=>year+' · '+goal;
 function dirty(){
  panel.toggleAttribute('data-unsaved',!!(goal&&!saved||get<HTMLInputElement>('.cpInput input').value.trim()));
  save.hidden=!goal||saved||editing;
  save.disabled=busy||!prior;
  button('open').hidden=!(saved||booked);button('tour').hidden=!fromTour||!saved
 }
 function lock(on:boolean){
  busy=on;panel.setAttribute('aria-busy',String(on));root.inert=on;dirty()
 }
 function ask(message:string,choices:string[]=[],say=false){
  prompt.textContent=message;ideas.replaceChildren();laneNote(get('.cpInput'),message);
  for(const line of choices){
   const b=document.createElement('button');b.textContent=line;b.onclick=()=>{laneNote(get('.cpInput'),line,'you');receive(line,false)};ideas.append(b)
  }
  if(say&&!get<HTMLInputElement>('.cpInput input').value.trim())input.read(message);
  requestAnimationFrame(()=>{if(active())panel.scrollTop=panel.scrollHeight})
 }
 function compact(on:boolean){
  calendar.classList.toggle('cpFold',on);
  get('.cpMonthBar').setAttribute('aria-expanded',String(!on));
  get('.cpMonthBar strong').textContent=on?dateLabel(block.day)+' '+year:months[month]+' '+year
 }
 get('.cpMonthBar').onclick=()=>{
  const opening=calendar.classList.contains('cpFold');
  compact(!opening);if(opening)panel.scrollTop=0
 };
 function paintCalendar(){
  compact(reviewed||!!goal);
  get('.cpMonthBar span').textContent=booked?'In calendar':reviewed?'Proposed time':'Planning';
  const nav=get('.cpMonths'),days=get('.cpDates');
  nav.replaceChildren();days.innerHTML='M T W T F S S'.split(' ').map(x=>'<small>'+x+'</small>').join('');
  const m=Number(block.day.slice(5,7))-1;
  months.forEach((name,i)=>{
   const b=document.createElement('button');b.textContent=name.slice(0,3);b.setAttribute('aria-label',name);
   b.disabled=booked||civil(year,i,31)<today;b.setAttribute('aria-pressed',String(i===m));
   b.onclick=()=>{selectDay(firstDay(year,i,today));compact(false)};nav.append(b)
  });
  for(let i=1;i<=new Date(Date.UTC(year,month+1,0)).getUTCDate();i++){
   const day=civil(year,month,i),b=document.createElement('button');
   b.textContent=String(i);b.setAttribute('aria-label',dateLabel(day)+' '+year);
   b.disabled=booked||day<today;b.setAttribute('aria-pressed',String(day===block.day));
   if(i===1)b.style.gridColumnStart=String((new Date(day+'T12:00Z').getUTCDay()+6)%7+1);
   b.onclick=()=>selectDay(day);days.append(b)
  }
  calendar.dataset.month=String(month);
  get('.cpSession .cpLabel span').textContent=dateLabel(block.day)+' · '+(zone||'Local time').replace(/^.*\//,'').replace(/_/g,' ')
 }
 function selectDay(day:string){
  if(booked||!validDate(day)||day<today||!day.startsWith(year+'-'))return;
  block.day=day;month=Number(day.slice(5,7))-1;paintCalendar();fig.react('confirm');if(reviewed)check()
 }
 function setGoal(value:string,say=false){
  input.cancel();editing=false;goal=tidy(value);saved=false;
  // A revised outcome invalidates the quoted appointment and any pending
  // availability result. Never book a session for the superseded goal.
  ++ticket;clearTimeout(timer);status='';reviewed=false;
  session.hidden=add.hidden=true;
  if(prior)get('.cpSaved').textContent='';
  compact(true);goalBox.hidden=false;get('.cpGoal p').textContent=goal;
  saved=!!prior?.goals.split(' • ').includes(tag());
  block.title=propose(goal);title.value=block.title;dirty();fig.react('confirm');
  ask('What’s one step you could take towards that?', [block.title,'Help me choose a time'],say)
 }
 function showSession(action:string,say=false){
  input.cancel();block.title=title.value=action;time.value=block.time;minutes.value=String(block.minutes);
  reviewed=true;session.hidden=false;paintCalendar();fig.react('confirm');check(say)
 }
 function check(say=false){
  if(booked)return;
  const stamp=++ticket;clearTimeout(timer);status='';add.hidden=true;
  get('.cpCheck').textContent='Checking this time…';
  const snapshot={...block};
  timer=window.setTimeout(async()=>{
   const valid=()=>safe()&&ticket===stamp;
   const result=await checkCareerBlock(api,snapshot,valid);
   if(!valid())return;
   status=result.status;get('.cpCheck').textContent=result.message;
   add.hidden=!['available','import'].includes(status)||uncertain;
   if(status==='existing'){booked=true;seal()}
   add.textContent=status==='import'?'Download calendar file':'Add to '+result.calendar;
   const [hour,mins]=block.time.split(':');
   const at=(Number(hour)%12||12)+(mins==='00'?'':':'+mins)+(Number(hour)<12?' am':' pm');
   const when=dateLabel(block.day)+' at '+at+' for '+block.minutes+' minutes';
   const line=status==='available'&&!uncertain?'How does '+when+' sound? Say “add to calendar” or give me another time.':
     status==='import'?'I’ve prepared '+when+'. You can download it and check the time in your calendar.':
     uncertain?'Check your calendar before making another change.':result.message;
   ask(line,[],say)
  },180)
 }
 function seal(){
  add.hidden=true;title.disabled=time.disabled=minutes.disabled=true;
  paintCalendar();dirty();fig.react('confirm')
 }
 async function storeGoal(say=false){
  if(!goal||busy||saved||!prior||editing){
   ask(saved?'This goal is already in Career.':!goal||editing?'Tell me the goal you want to save.':'I need to load Career before saving.',[],say);return
  }
  input.cancel();lock(true);fig.react('think');
  const line=tag(),next=prior.goals?prior.goals+' • '+line:line;
  try{
   prior=await saveAnswer(api,prior,'goals',next,safe);
   if(!safe())return;
   saved=true;get('.cpSaved').textContent='Saved in Career · Goals';fig.react('confirm');void refresh();
   ask(reviewed?'Your goal is in Career. Would you like to adjust the first session?':'I’ve saved your goal. What would you like to do first?',reviewed?[]:[block.title],say)
  }catch{
   if(safe()){prior=undefined;get('.cpSaved').textContent='I couldn’t verify the save. Open Career to review your goals before trying again.';button('open').hidden=false}
  }finally{if(safe()){lock(false);if(!prior)button('open').hidden=false}}
 }
 async function addEvent(say=false){
  if(busy||booked||uncertain||!reviewed||status!=='available'){ask(booked?'This session is already in your calendar.':'I need to confirm an open time first.',[],say);return}
  input.cancel();lock(true);fig.react('think');const stamp=++ticket;
  try{
   const result=await saveCareerBlock(api,{...block},()=>safe()&&stamp===ticket);
   if(!safe())return;
   status=result.status;get('.cpCheck').textContent=result.message;
   if(status==='existing'||status==='saved'){
    booked=true;seal();void refresh();
    ask(result.message+' '+(saved?'Shall we open Career?':'Would you like to save the goal in Career too?'),[],say)
   }else{uncertain=status==='uncertain';add.hidden=true;ask(result.message,[],say)}
  }finally{if(safe())lock(false)}
 }
 function adjust(text:string,say:boolean){
  const m=text.match(/^(?:(?:please )?(?:move (?:it |this )?to|make it|try|schedule (?:it )?for|how about|on|at) )?(?:([a-z]+) (\d{1,2})(?:st|nd|rd|th)?|(\d{1,2})(?:st|nd|rd|th)? ([a-z]+))?(?: ?(?:at )?(\d{1,2})(?::(\d\d))? *(am|pm)?)?(?: ?(?:for )?(\d+) (?:min(?:ute)?s?))?$/i);
  if(!m||!(m[1]||m[4]||m[5]||m[8]))return false;
  const mo=(m[1]||m[4]||'').toLowerCase(),i=months.findIndex(x=>x.toLowerCase()===mo||x.slice(0,3).toLowerCase()===mo);
  const day=mo?civil(year,i,Number(m[2]||m[3])):block.day;
  const suffix=m[7]?.toLowerCase(),h=Number(m[5]),minute=Number(m[6]||0);
  if(mo&&i<0||day<today||!validDate(day)||m[5]&&(suffix?(h>12||!h):h>23)||minute>=60||m[8]&&![15,30,45,60,90,120].includes(+m[8])){
   ask('Try a future date in '+year+', like “12 March at 2 pm”.',[],say);return true
  }
  if(m[5])block.time=digits(suffix?h%12+(suffix==='pm'?12:0):h)+':'+digits(minute);
  if(m[8])block.minutes=Number(m[8]);
  selectDay(day);showSession(block.title,say);return true
 }
 function receive(text:string,voice:boolean){
  text=tidy(text);if(!text||busy)return;
  input.cancel();dirty();
  if(/^(?:exit|go back|close|cancel|discard draft|go to overview)$/i.test(text)){if(!panel.hasAttribute('data-unsaved')||/^discard draft$/i.test(text))close();else ask('Your goal is still a draft. Say “discard draft” or “save goal”.',[],voice);return}
  if(/^(?:save (?:my |the |this )?goal(?: to career)?|save to career)$/i.test(text)||!reviewed&&/^save it$/i.test(text)){void storeGoal(voice);return}
  if(/^(?:add (?:it |this |the session )?to (?:my |the )?calendar|confirm calendar|book this time)$/i.test(text)){void addEvent(voice);return}
  if(/^(?:open|show)(?: my)? career$/i.test(text)){handle('pillar-6',voice);return}
  if(/^(?:show (?:me )?|open )?(?:my |the )?calendar$/i.test(text)){compact(false);panel.scrollTop=0;return}
  if(/^(?:continue|resume)(?: the)? tour$/i.test(text)&&!panel.hasAttribute('data-unsaved')){handle('tour-continue');return}
  if(/^(?:help|help me|i don.t know|not sure|what (?:do|would) you suggest|give me (?:some )?ideas)$/i.test(text)&&!booked){
   if(!goal)ask('Would you rather lead a team, change roles, or learn something new?', ['Lead a team','Change roles','Learn a new skill'],voice);
   else showSession(propose(goal),voice);
   return
  }
  const revise=text.match(/^(?:(?:please )?(?:change|set|update) (?:my |the )?(?:career )?goal to|my (?:career )?goal is(?: to)?|(?:actually[,]? )?make (?:it|that)|change it to) (.+)$/i);
  if(revise&&(!reviewed||/\bgoal\b/i.test(text))&&!booked&&!/^\d|^(?:january|february|march|april|may|june|july|august|september|october|november|december) \d/i.test(revise[1])){
   if(saved){ask('That goal is saved. Say “open Career” to review it.',[],voice);return}
   if(!/[•\u0000-\u001f\u007f-\u009f]|Season \(/i.test(text)){setGoal(revise[1],voice);return}
  }
  if(route(text,voice,6))return;
  if(booked){ask('This session is on your calendar. Say “open Career” to see your pillar.',[],voice);return}
  if(goal&&adjust(text,voice))return;
  if(/^(?:save it|yes|ok|okay|confirm|do it|sure|no|help)$/i.test(text)){
   ask(!goal?'What do you want to achieve at work?':'Say “save goal” to file it in Career. Say “add to calendar” to book the time you see.',[],voice);return
  }
  if(/^(?:no|don.t|never|not|stop|cancel|forget|delete|remove|discard|skip|go to|move to|save it|save goal|open|put|show|add to|tell me|why|when|what|how|where|can (?:i|you)|could you)\b/i.test(text)||/[?]$/.test(text)||/[•\u0000-\u001f\u007f-\u009f]|Season \(/i.test(text)){
   ask('I’ve left that unchanged. You can give me a new goal, ask for ideas or say “go back”.',[],voice);return
  }
  if(!goal||editing){setGoal(text,voice);return}
  const action=/^(?:help me choose a time|use (?:your |the )?suggestion|help me|i don.t know|suggest something)$/i.test(text)?propose(goal):text.replace(/^(?:change (?:it|the title|the session) to|let.s|i want to) /i,'');
  if(action.length>240){ask('Could you give me a shorter calendar title?',[],voice);return}
  showSession(action,voice)
 }
 save.onclick=()=>void storeGoal();add.onclick=()=>{if(status==='import'){try{downloadCareerBlock(block)}catch{check()}}else void addEvent()};
 button('open').onclick=()=>handle('pillar-6');button('tour').onclick=()=>handle('tour-continue');
 button('edit').onclick=()=>{
  if(booked||saved){handle('pillar-6');return}
  ++ticket;editing=true;session.hidden=add.hidden=true;reviewed=false;dirty();
  const field=get<HTMLInputElement>('.cpInput input');field.value=goal;field.dispatchEvent(new Event('input'));field.focus();ask('How would you put it?')
 };
 for(const el of [title,time,minutes])el.oninput=()=>{
  input.cancel();block.title=title.value;block.time=time.value;block.minutes=+minutes.value;fig.typing();check()
 };
 get('.cpInput input').addEventListener('input',dirty);
 paintCalendar();fig.react('confirm');dirty();
 if(goal)setGoal(goal,spoken&&!liveReply);
 else ask('Here’s '+year+'. What would feel like a win by December?',['Lead a team','Change roles','Learn a new skill'],spoken&&!liveReply);
 if(spoken&&liveReply&&follow)input.listen();
 if(year<current)ask('That year has passed. Say “plan my career this year” to start again.');
 void readPillar(api,'Career').then(data=>{
  if(!safe())return;prior=data;
  if(goal&&data.goals.split(' • ').includes(tag())){saved=true;get('.cpSaved').textContent='Already in Career · Goals'}
  if(data.goals&&!goal){
   const existing=document.createElement('details'),s=document.createElement('summary'),p=document.createElement('p');
   s.textContent='Already in Career';p.textContent=data.goals;existing.append(s,p);goalBox.before(existing)
  }
 }).catch(()=>{if(safe())get('.cpSaved').textContent='Career couldn’t load. You can still draft a session.'}).finally(()=>{if(safe())dirty()});
 return ()=>{alive=false;++ticket;clearTimeout(timer);input.stop()}
}
