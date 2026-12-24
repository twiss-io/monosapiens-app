import {bindDayPicker, dayText, shiftDay} from './dayPicker';
import {calendarBounds} from './dayContext';
import {localDates} from './dailyInsight';
import {planSlot,conflicts} from './coachTime';
import {focusInterval} from './coachCalendar';
import {usableCalendar} from './seasonCalendar';
import {checkCareerBlock,saveCareerBlock,downloadCareerBlock} from './careerCalendar';
import {icon} from './craft';
import styles from './timePlanner.css?inline';

type Block={start:number,end:number,title:string};
const pad=(v:number)=>String(v).padStart(2,'0');
const hm=(t:number)=>pad(Math.floor(t/60))+':'+pad(t%60);
const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3,5));
const durations=[15,30,45,60,90,120];
const at=(n:number)=>'calc(var(--hour) * '+(n/60).toFixed(5)+')';
const allDay=(v:any)=>v.all_day||/^\d{4}-\d\d-\d\d$/.test(v.start);
const spoken=(line:string)=>line.trim().replace(/[.?!]+$/,'').replace(/^(?:(?:could|can|would) you |please )+/i,'');
export function timeView(line:string){
 return /^(?:open|show(?: me)?|go to|take me to|pull up|let me see) (?:(?:the|my|today’s|today's) )?(?:time(?: pillar)?|time ?blocks?|daily calendar|day planner|day view|daily schedule|calendar for today)(?: please)?$/i.test(spoken(line))
}

// Partition each connected group of overlapping intervals independently so
// a crowded morning does not shrink the blocks in a free afternoon.
export function columns(blocks:Block[]){
 const result=blocks.map(b=>({...b,column:0,count:1}));
 let first=0;
 while(first<result.length){
  let last=first,until=result[first].end;
  const ends:number[]=[];
  while(last<result.length&&result[last].start<until){
   const b=result[last++];
   const place=ends.findIndex(t=>t<=b.start);
   b.column=place<0?ends.length:place;
   ends[b.column]=b.end;until=Math.max(until,b.end)
  }
  for(let j=first;j<last;j++)result[j].count=ends.length;
  first=last
 }
 return result
}

type Reply=(text:string,aloud:boolean)=>void;
type Instruction=(line:string,reply:Reply,voice:boolean)=>boolean;
const commands=new WeakMap<HTMLElement,Instruction>();
export type TimeDraft={title:string,minutes:number};
const handoff=new WeakMap<HTMLElement,TimeDraft>();
export function prefillTime(sheet:HTMLElement,request:TimeDraft){handoff.set(sheet,request)}
export function timeInstruction(sheet:HTMLElement,line:string,reply:Reply,voice:boolean){
 return commands.get(sheet)?.(spoken(line),reply,voice)??false
}
export function mountTimePlanner(root:HTMLElement,ctx:any){
 const sheet=root.closest<HTMLElement>('.psSheet')!;
 const {api,escape:e,refresh}=ctx;
 const local=ctx.windowsSettings?.()===true;
 const zone=ctx.profileZone?.()||ctx.life?.()?.person?.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone;
 const date=localDates(zone),today=()=>date(new Date());
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const now=()=>minutes(clock.format(new Date()));
 const place=zone.split('/').at(-1)!.replaceAll('_',' ');
 let day=today(),generation=0,busy=false,ready=false,known=false;
 let busyTimes:Block[]=[],events:Block[]=[],suggestion='',rows:any[]=[],writing=false;
 let confirmId=0,approval='',checkMode='';
 const active=()=>root.isConnected&&!sheet.closest('[hidden]');
 const style=document.createElement('style');style.textContent=styles;root.before(style);
 const button=(action:string,title:string,html:string)=>'<button type="button" data-tp="'+action+'" aria-label="'+e(title)+'">'+html+'</button>';
 root.innerHTML='<div class="tpPicker"></div><div class="tpToolbar"><div class="tpSummary" aria-live="polite"></div>'+
  button('new','New time block',icon('plus',16)+'<span>Block time</span>')+'</div>'+
  '<div class="tpNotice" role="status"></div><div class="tpInspect" hidden></div>'+
  '<form class="tpForm" hidden><div class="tpTop"><strong></strong>'+button('cancel','Cancel block',icon('close',17))+'</div>'+
  '<label>What will you work on?<input name="title" maxlength="200" required autocomplete="off"></label>'+
  '<div class="tpFields"><label>Start<input type="time" name="time" required></label><label>Length<select name="minutes">'+
  durations.map(m=>'<option value="'+m+'">'+m+' min</option>').join('')+'</select></label></div>'+
  '<div role="status" class="tpCheck"></div><button type="button" data-tp="save" disabled>Add to calendar</button></form>'+
  '<div class="tpAll"></div><div class="tpGrid" tabindex="0" role="region" aria-label="Hourly schedule"><div class="tpTrack"></div></div>'+
  '<div class="tpFoot"><span></span>'+button('refresh','Refresh day',icon('reset',14)+'Refresh')+'</div>';
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const ctl=(a:string)=>get<HTMLButtonElement>('[data-tp="'+a+'"]');
 const form=get<HTMLFormElement>('.tpForm'),title=get<HTMLInputElement>('[name=title]'),time=get<HTMLInputElement>('[name=time]'),length=get<HTMLSelectElement>('[name=minutes]');
 const save=ctl('save'),notice=get('.tpNotice'),check=get('.tpCheck'),detail=get('.tpInspect'),grid=get('.tpGrid'),track=get('.tpTrack');
 if(handoff.has(sheet)&&now()>=19*60)day=shiftDay(day,1);
 const picker=bindDayPicker(get('.tpPicker'),{today:today(),selected:day,onSelect:selectDay});
 const visible=()=>active()&&!form.hidden;
 const scroll=(minute:number)=>{grid.scrollTop=Math.max(0,track.clientHeight*minute/1440-44)};
 const showTool=()=>{root.scrollIntoView({block:'start',behavior:'instant'})};
 const when=(day:string)=>dayText(day,{weekday:'short',day:'numeric',month:'short',year:'numeric'});
 const make=(start:number,len:number,label:string)=>{
  try{return focusInterval({day,time:hm(start),minutes:len,zone}).first>Date.now()&&label.trim().length>0}catch{return false}
 };
 function selectDay(next:string){
  if(writing||!form.hidden&&!confirm('Discard this unsaved time block?')){picker.set(day);return}
  resetForm();day=next;void load()
 }
 function resetForm(){
  confirmId++;approval='';form.hidden=true;delete root.dataset.draft;
  detail.hidden=true;detail.replaceChildren();track.querySelector('.tpPreview')?.remove();
  ctl('new').hidden=false;grid.inert=false
 }
 function mark(){
  const line=track.querySelector<HTMLElement>('.tpNow');
  if(!line)return;
  const minute=now();
  line.hidden=day!==today();line.style.top=at(minute);line.textContent=hm(minute);
  // Let the moving time tag replace the nearest hour when they would collide.
  track.querySelectorAll<HTMLElement>('.tpHour span').forEach((label,h)=>{
   label.hidden=!line.hidden&&Math.abs(h*60-minute)<16
  })
 }
 const timer=window.setInterval(()=>{if(!active()){clearInterval(timer);return}mark()},30000);
 function draw(){
  const running=day===today();
  const list=columns(events);
  const slots=Array.from({length:24},(_,hour)=>'<div class="tpHour" style="top:'+at(hour*60)+'"><span>'+hm(hour*60)+'</span></div>').join('');
  const cards=list.map((v,i)=>{
   const text=hm(v.start)+' – '+hm(v.end);
   const phase=day<today()||running&&v.end<=now()?' past':running&&v.start<=now()?' current':'';
   return '<button type="button" class="tpEvent'+phase+((v.end-v.start)<42?' brief':'')+'" data-pos="'+i+'" aria-label="'+e(v.title)+' · '+text+'" style="top:'+at(v.start)+';height:'+at(v.end-v.start)+';left:'+(100*v.column/v.count)+'%;width:calc('+(100/v.count)+'% - 3px)"><strong>'+e(v.title)+'</strong><small>'+text+'</small></button>'
  }).join('');
  const choice=suggestion?'<button type="button" data-tp="suggest" style="top:'+at(minutes(suggestion))+'">'+icon('plus',15)+'<span>1 hour for focus</span><small>'+suggestion+' – '+hm(minutes(suggestion)+60)+'</small></button>':'';
  track.innerHTML=slots+cards+choice+'<div class="tpNow" aria-hidden="true"></div>';mark();
  const first=events[0]?.start;
  const start=running?now():first==null?(suggestion?minutes(suggestion):480):Math.min(first,suggestion?minutes(suggestion):first);
  scroll(start);
  const suggested=track.querySelector<HTMLButtonElement>('[data-tp=suggest]');
  if(suggested)suggested.onclick=()=>draft(suggestion);
  for(const b of track.querySelectorAll<HTMLButtonElement>('.tpEvent'))b.onclick=()=>{
   const v=events[Number(b.dataset.pos)];
   detail.innerHTML='<div><strong>'+e(v.title)+'</strong><p>'+when(day)+' · '+hm(v.start)+' – '+hm(v.end)+' · '+e(place)+'</p></div>'+button('dismiss','Close event',icon('close',16));
   detail.hidden=false;ctl('dismiss').onclick=()=>{detail.hidden=true;b.focus({preventScroll:true})};
   showTool()
  }
 }
 async function load(receipt=''){
  const id=++generation;
  busy=true;ready=known=false;suggestion='';rows=[];events=busyTimes=[];
  ctl('new').disabled=true;
  get('.tpSummary').textContent='Checking '+dayText(day)+'…';
  notice.textContent=receipt;detail.hidden=true;get('.tpAll').replaceChildren();
  get('.tpFoot span').textContent=place;track.replaceChildren();grid.setAttribute('aria-busy','true');
  let c:any;
  try{
   const {start,end}=calendarBounds(new Date(),zone,day);
   c=await api('/api/calendar?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()}))
  }catch{/* A calendar failure never means the entire day is free. */}
  if(!active()||id!==generation)return;
  busy=false;ready=true;grid.removeAttribute('aria-busy');
  const windows=c?.source==='windows-local',linked=windows||c?.connected===true;
  const valid=linked&&usableCalendar(c);
  const partial=!!(c?.truncated||c?.nextPageToken||c?.hasMore||c?.events?.length>=250);
  known=valid&&!partial&&c.events.every(v=>v.cancelled||v.status==='cancelled'||allDay(v)||
    [v.start,v.end].every(s=>typeof s==='string'&&/(Z|[+-]\d\d:?\d\d)$/i.test(s)));
  if(valid)rows=c.events;
  const plan=(items:any[],len=60)=>planSlot({day,zone,now:new Date(),events:items,tasks:[],minutes:len});
  const all=plan(rows.filter(allDay)).blocks;
  const result=plan(rows);
  busyTimes=result.blocks;events=plan(rows.filter(v=>!allDay(v))).blocks;
  if(known&&result.available&&make(minutes(result.start),60,'Focus'))suggestion=result.start;
  if(all.length)get('.tpAll').innerHTML=all.map(v=>'<span>All day · '+e(v.title)+'</span>').join('');
  const ended=day<today()||day===today()&&now()>=1424;
  const summary=known?(suggestion?'Free at '+suggestion+' · 1 hr':ended?'Day in review':all.length?'All-day event':'No full hour open by 20:00'):'Day planner';
  get('.tpSummary').innerHTML='<strong>'+e(summary)+'</strong><small>'+e(dayText(day))+' · '+e(place)+'</small>';
  get('.tpFoot span').textContent=valid?(windows?'Monosapiens':'Google Calendar')+' · '+busyTimes.length+' event'+(busyTimes.length===1?'':'s'):'Calendar unavailable';
  const reason=known?'':!linked&&c?.connected===false?'Connect Google Calendar in Mac setup to see your day. You can still prepare a calendar file.':
   partial?'Only part of this day loaded. Refresh to check availability.':'I couldn’t verify this schedule. Refresh before choosing a time.';
  notice.textContent=[receipt,reason].filter(Boolean).join(' ');
  ctl('new').disabled=ended;
  draw();
  const request=handoff.get(sheet);
  if(request){
   handoff.delete(sheet);
   draft(propose(request.minutes),request.minutes,request.title)
  }
 }
 function block(){return {day,time:time.value,minutes:Number(length.value),title:title.value.trim(),zone,local}}
 function verify(reply?:(s:string)=>void){
  const id=++confirmId;
  save.disabled=true;approval=checkMode='';save.textContent='Add to calendar';
  track.querySelector('.tpPreview')?.remove();
  const b=block(),start=minutes(b.time);
  const report=(s:string)=>{check.textContent=s;reply?.(s)};
  if(!b.title){report('Give this block a title.');return}
  if(!b.time||!make(start,b.minutes,b.title)){report('Choose a future time that ends on the same day.');return}
  if(conflicts(busyTimes,b.time,b.minutes)){report('That time overlaps an event. Try another start or a shorter block.');return}
  const preview=document.createElement('div');
  preview.className='tpPreview';preview.textContent=b.title;preview.style.top=at(start);preview.style.height=at(b.minutes);
  track.append(preview);scroll(start);
  const valid=()=>visible()&&id===confirmId;
  check.textContent='Checking this time…';
  window.setTimeout(async()=>{
   if(!valid())return;
   const r=await checkCareerBlock(api,b,valid);
   if(!valid())return;
   if(r.status==='available'||r.status==='import'){
    checkMode=r.status;approval=JSON.stringify(b);
    save.textContent=r.status==='import'?'Download .ics':'Add to '+r.calendar;
    save.disabled=false
   }
   report(r.status==='available'?b.title+' · '+b.time+' – '+hm(start+b.minutes)+' · '+place:r.message)
  },280)
 }
 function propose(len:number){
  const choice=planSlot({day,zone,now:new Date(),events:rows,tasks:[],minutes:len});
  if(choice.available)return choice.start;
  return hm(day===today()?Math.min(1425,Math.ceil((now()+5)/15)*15):540)
 }
 function draft(start:string,len=60,label='Focus time',reply?:(s:string)=>void){
  if(busy||writing||!ready||!form.hidden||day<today())return;
  detail.hidden=true;form.hidden=false;root.dataset.draft='true';ctl('new').hidden=true;
  get('.tpTop strong').textContent=when(day);
  title.value=label;time.value=start;length.value=String(len);
  grid.inert=true;verify(reply);showTool()
 }
 async function add(reply?:(s:string)=>void){
  const b=block();
  if(!visible()||writing||save.disabled||approval!==JSON.stringify(b))return;
  const report=(s:string)=>{check.textContent=s;reply?.(s)};
  if(checkMode==='import'){
   try{downloadCareerBlock(b);report('File prepared. Open it in your calendar to finish adding this block.')}
   catch{report('I couldn’t create that file. Check the time and try again.')}
   return
  }
  if(checkMode!=='available')return;
  writing=true;root.setAttribute('aria-busy','true');save.disabled=true;
  title.disabled=time.disabled=length.disabled=ctl('cancel').disabled=true;
  check.textContent='Checking once more and adding your block…';
  const result=await saveCareerBlock(api,b,visible);
  writing=false;root.removeAttribute('aria-busy');
  title.disabled=time.disabled=length.disabled=ctl('cancel').disabled=false;
  if(!visible())return;
  if(result.status==='saved'||result.status==='existing'){
   resetForm();reply?.(result.message);
   await load(result.message);
   if(active()&&b.day===day)scroll(minutes(b.time));
   if(result.status==='saved')void refresh?.()
  }else if(result.status==='import'){
   checkMode='import';save.textContent='Download .ics';save.disabled=false;report(result.message)
  }else report(result.message)
 }
 form.oninput=()=>verify();
 form.onsubmit=ev=>ev.preventDefault();
 ctl('new').onclick=()=>draft(suggestion||propose(60));
 ctl('cancel').onclick=()=>{if(!writing){resetForm();draw();ctl('new').focus({preventScroll:true})}};
 save.onclick=()=>void add();
 ctl('refresh').onclick=()=>selectDay(day);
 track.onclick=ev=>{
  if(!ready||!form.hidden||!track.clientHeight||(ev.target as Element).closest('button')||day<today())return;
  const t=Math.floor((ev.clientY-track.getBoundingClientRect().top)*96/track.clientHeight)*15;
  if(t>=0&&t<1440)draft(hm(t),30)
 };
 commands.set(sheet,(line,say,voice)=>{
  const reply=(v:string)=>say(v,voice);
  if(writing){reply('Let me finish adding this block.');return true}
  if(!form.hidden){
   if(/^(?:cancel|discard)(?: (?:this |the )?(?:draft|block))?$/i.test(line)){ctl('cancel').click();reply('Draft cleared.');return true}
   if(/^(?:add (?:it |this )?to (?:my |the )?calendar|save (?:this |the )?block)$/i.test(line)){
    if(checkMode==='available'&&!save.disabled)void add(reply);
    else reply(check.textContent||'Check the proposed time first.');
    return true
   }
   const label=line.match(/^(?:call it|name it|change (?:the )?title to) (.{1,200})$/i);
   const hour=line.match(/^(?:move (?:it )?to |at |start at )?(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?$/i);
   const size=line.match(/^(?:make it |for )?(15|30|45|60|90|120) (?:min|minutes?)$/i);
   if(label)title.value=label[1];
   else if(size)length.value=size[1];
   else if(hour&&(hour[3]?+hour[1]>0&&+hour[1]<13:+hour[1]<24&&(hour[2]||+hour[1]>12))){
    time.value=pad(hour[3]?+hour[1]%12+(/pm/i.test(hour[3])?12:0):+hour[1])+':'+(hour[2]||'00')
   }else return false;
   verify(reply);return true
  }
  const move=line.toLowerCase().replace(/^(?:show(?: me)?|go to) /,'');
  const relative:Record<string,number>={today:0,tomorrow:1,yesterday:-1};
  if(Object.hasOwn(relative,move)||/^(next|previous) day$/.test(move)){
   const next=Object.hasOwn(relative,move)?shiftDay(today(),relative[move]):shiftDay(day,move==='next day'?1:-1);
   picker.set(next);selectDay(next);reply('Here’s '+when(next)+'.');return true
  }
  const focus=line.match(/^(?:(?:find|block|reserve|set aside)(?: me)? )(?:(?:an|one|1) hour|(15|30|45|60|90|120) (?:min|minutes?))(?: (?:for|to) (.{1,200}))?$/i);
  if(focus){
   if(!ready||busy){reply('I’m still checking the day.');return true}
   if(day<today()){reply('Choose today or a future day first.');return true}
   const len=Number(focus[1]||60);
   draft(propose(len),len,focus[2]||'Focus time',reply);return true
  }
  return false
 });
 void load()
}
