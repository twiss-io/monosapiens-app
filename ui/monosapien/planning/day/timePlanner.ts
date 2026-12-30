import {bindDayPicker, dayText, shiftDay} from './dayPicker';
import {calendarBounds} from './dayContext';
import {localDates} from './dailyInsight';
import {planSlot,conflicts} from './coachTime';
import {calendarRows,focusInterval,usableCalendar} from './coachCalendar';
import {checkCareerBlock,saveCareerBlock,downloadCareerBlock} from './careerCalendar';
import {icon} from './craft';
import {timeRequest,timeChange,type TimeDraft} from './timeIntent';
export {timeRequest,type TimeDraft};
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
 return /^(?:open|show(?: me)?|go to|take me to|pull up|let me see) (?:(?:the|my|today’s|today's) )?(?:time(?: pillar)?|time ?blocks?|daily calendar|day planner|day view|daily schedule|calendar(?: for today)?)(?: please)?$/i.test(spoken(line))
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
type Preview={request:TimeDraft,reply?:(message:string)=>void};
const handoff=new WeakMap<HTMLElement,Preview>();
const receivers=new WeakMap<HTMLElement,(preview:Preview)=>void>();
export function prefillTime(sheet:HTMLElement,request:TimeDraft,reply?:Preview['reply']){
 const receive=receivers.get(sheet);
 if(receive)queueMicrotask(()=>receive({request,reply}));
 else handoff.set(sheet,{request,reply})
}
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
 root.innerHTML='<div class="tpSchedule"><div class="tpPicker"></div><div class="tpToolbar"><div class="tpSummary" aria-live="polite"></div>'+
  button('new','New time block',icon('plus',16)+'<span>Block time</span>')+'</div>'+
  '<div class="tpNotice" role="status"></div><div class="tpInspect" hidden></div>'+
  '<div class="tpAll"></div><div class="tpGrid" tabindex="0" role="region" aria-label="Hourly schedule"><div class="tpTrack"></div></div>'+
  '<div class="tpFoot"><span></span>'+button('refresh','Refresh day',icon('reset',14)+'Refresh')+'</div></div>'+
  '<form class="tpForm" hidden><div class="tpTop"><div><small>Time block</small><strong></strong></div>'+button('cancel','Cancel block',icon('close',17))+'</div>'+
  '<label>What will you work on?<input name="title" maxlength="200" required autocomplete="off"></label>'+
  '<div class="tpFields"><label>Start<input type="time" name="time" required></label><label>Length<select name="minutes">'+
  durations.map(m=>'<option value="'+m+'">'+m+' min</option>').join('')+'</select></label></div>'+
  '<div role="status" class="tpCheck"></div><button type="button" data-tp="save" disabled>Add to calendar</button></form>';
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>root.querySelector<T>(s)!;
 const ctl=(a:string)=>get<HTMLButtonElement>('[data-tp="'+a+'"]');
 const form=get<HTMLFormElement>('.tpForm'),title=get<HTMLInputElement>('[name=title]'),time=get<HTMLInputElement>('[name=time]'),length=get<HTMLSelectElement>('[name=minutes]');
 const save=ctl('save'),notice=get('.tpNotice'),check=get('.tpCheck'),detail=get('.tpInspect'),grid=get('.tpGrid'),track=get('.tpTrack');
 let waiting:Preview|undefined,preference:TimeDraft|undefined;
 const picker=bindDayPicker(get('.tpPicker'),{today:today(),selected:day,onSelect:selectDay});
 const visible=()=>active()&&!form.hidden;
 function usableBottom(){
  const dock=matchMedia('(max-width:980px)').matches?sheet.querySelector('.psAsk:not([hidden])'):null;
  return (dock?.getBoundingClientRect().top||sheet.getBoundingClientRect().bottom)-12
 }
 // Keep the time we are working on in view. If the first visible row
 // would be the tail of a meeting, fit the meeting or start at its end.
 function scroll(minute:number,duration=0){
  const scale=track.clientHeight/1440;
  if(!scale)return;
  const gap=13/scale;
  // The visible viewport can end at the chat dock before the grid ends.
  const space=duration?Math.min(grid.clientHeight,usableBottom()-grid.getBoundingClientRect().top):grid.clientHeight;
  const earliest=minute+duration+gap-Math.max(0,space)/scale;
  let top=Math.max(0,Math.max(earliest,Math.floor(minute/60)*60-gap));
  const sorted=events.slice().sort((a,b)=>b.end-a.end);
  for(const item of sorted){
   if(item.start>=top||item.end<=top)continue;
   if(item.start-gap>=earliest)top=Math.max(0,item.start-gap);
   else if(item.end<=minute)top=item.end;
   // Avoid slicing an hour label at the top edge of the schedule.
   if(top===item.end&&item.end%60===0)top+=9/scale;
   break
  }
  grid.scrollTop=Math.round(Math.min(top,Math.max(0,minute-7/scale))*scale)
 }
 // The sticky header changes height on phones, on zoom and with safe
 // areas. Keep the layout picker if the whole edit already fits below it.
 function showTool(){
  const top=sheet.querySelector('.sheetTop')!.getBoundingClientRect().bottom;
  const compact=matchMedia('(max-width:980px)').matches;
  const bottom=usableBottom();
  // Leave room below the bar without exposing a slice of the row above.
  const gap=compact?12:16;
  const panel=get('.tpSchedule');
  const rect=(panel.getClientRects().length?panel:root).getBoundingClientRect();
  const edit=form.hidden?null:form.getBoundingClientRect();
  const fit=bottom-top-gap;
  const stack=edit&&!panel.getClientRects().length;
  const reserve=stack?100:0;
  const first=edit&&edit.bottom-rect.top+reserve>fit?edit.top:rect.top;
  const tabs=root.closest('.psView[data-layout=default]')?.querySelector('.psLayouts')?.getBoundingClientRect();
  if(!compact&&tabs&&(!stack||edit.bottom-tabs.top+reserve<=fit)){
   sheet.scrollTo({top:0,behavior:'instant'});
   return
  }
  if(!stack&&first>=top+gap-1&&(edit?.bottom??rect.bottom)<=bottom)return;
  sheet.scrollBy({top:first-top-gap,behavior:'instant'})
 }
 // Refit on a breakpoint change, never on ordinary scrolling or typing.
 let width=sheet.clientWidth;
 const observer=new ResizeObserver(()=>{
  if(width===sheet.clientWidth)return;
  width=sheet.clientWidth;
  if(visible()&&form.getClientRects().length&&!form.contains(document.activeElement)){
   showTool();
   if(time.value)scroll(minutes(time.value),Number(length.value))
  }
 });
 observer.observe(sheet);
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
  waiting=preference=undefined;
  title.disabled=time.disabled=length.disabled=false;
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
 const timer=window.setInterval(()=>{if(!active()){clearInterval(timer);observer.disconnect();return}mark()},30000);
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
  const valid=linked&&calendarRows(c);
  known=valid&&usableCalendar(c);
  const partial=valid&&!known;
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
  if(waiting){
   const current=waiting;waiting=undefined;
   preview(current)
  }
 }
 function block(){return {day,time:time.value,minutes:Number(length.value),title:title.value.trim(),zone,local}}
 function verify(reply?:(s:string)=>void){
  const id=++confirmId;
  save.disabled=true;approval=checkMode='';save.textContent='Add to calendar';
  const prior=track.querySelector('.tpPreview');
  prior?.remove();
  const b=block(),start=minutes(b.time);
  const report=(s:string)=>{check.textContent=s;reply?.(s)};
  if(!b.title){report('Give this block a title.');return}
  if(!b.time&&preference){
   report(known?'No matching slot on '+dayText(day)+'. Try a different time, day or length.':
    'I couldn’t check that day. Your draft is here. Choose another day or enter a time for a calendar file.');return
  }
  if(!b.time||!make(start,b.minutes,b.title)){report('Choose a future time that ends on the same day.');return}
  if(conflicts(busyTimes,b.time,b.minutes)){report('That time overlaps an event. Try another start or a shorter block.');return}
  const preview=document.createElement('div');
  if(prior)preview.dataset.edit='';
  preview.className='tpPreview';preview.style.top=at(start);preview.style.height=at(b.minutes);
  const label=document.createElement('span');
  label.textContent=b.title;preview.append(label);preview.title=b.title;
  if(b.minutes>=42){
   const range=document.createElement('small');
   range.textContent=b.time+' – '+hm(start+b.minutes);preview.append(range)
  }
  track.append(preview);
  const valid=()=>visible()&&id===confirmId;
  check.textContent='Checking this time…';
  scroll(start,b.minutes);
  window.setTimeout(async()=>{
   if(!valid())return;
   const r=await checkCareerBlock(api,b,valid);
   if(!valid())return;
   if(r.status==='available'||r.status==='import'){
    checkMode=r.status;approval=JSON.stringify(b);
    save.textContent=r.status==='import'?'Download .ics':'Add to '+r.calendar;
    save.disabled=false
   }
   if(r.status==='available'){
    check.textContent=b.time+' – '+hm(start+b.minutes)+' · '+place;
    reply?.(dayText(day)+' at '+b.time+' for '+b.minutes+' minutes. Say “Add to calendar” or tell me what to change.')
   }else report(r.message)
  },280)
 }
 // A correction invalidates the old approval immediately. Keep the original
 // fields visible until the newly selected day's calendar is ready.
 function proposeDraft({request,reply}:Preview){
  const next=request.day||day;
  if(next<today()||next>shiftDay(today(),365)){reply?.('Choose a day within the next year.');return}
  const changed=day!==next;
  if(!changed&&ready){preview({request,reply});return}
  waiting={request,reply};
  if(!form.hidden){
   confirmId++;approval=checkMode='';save.disabled=true;
   title.disabled=time.disabled=length.disabled=true;
   check.textContent='Checking '+dayText(next)+'…'
  }
  if(changed){day=next;picker.set(day)}
  if(changed||!busy)void load()
 }
 function preview({request,reply}:Preview){
  preference={...request,day};
  const {minutes:len,title:label,window,at,after,before}=request;
  // Never promote an unavailable or partial schedule to a free slot.
  // An exact user-specified time may still be reviewed for file export.
  const slot=known&&!at?planSlot({day,zone,now:new Date(),events:rows,tasks:[],minutes:len,window,after,before}):undefined;
  const start=at||(slot?.available&&make(minutes(slot.start),len,label)?slot.start:'');
  title.disabled=time.disabled=length.disabled=false;
  if(!durations.includes(len)&&!length.querySelector('option[value="'+len+'"]'))length.add(new Option(len+' min',String(len)));
  draft(start,len,label,reply)
 }
 function draft(start:string,len=60,label='Focus time',reply?:(s:string)=>void){
  if(busy||writing||!ready||day<today())return;
  detail.hidden=true;form.hidden=false;root.dataset.draft='true';ctl('new').hidden=true;
  get('.tpTop strong').textContent=when(day);
  title.value=label;time.value=start;length.value=String(len);
  grid.inert=true;showTool();verify(reply)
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
   if(active()&&b.day===day&&form.hidden){showTool();scroll(minutes(b.time),b.minutes)}
   if(result.status==='saved')void refresh?.()
  }else if(result.status==='import'){
   checkMode='import';save.textContent='Download .ics';save.disabled=false;report(result.message)
  }else report(result.message)
 }
 form.oninput=event=>{
  if(event.target===time)preference={day,title:title.value,minutes:Number(length.value),at:time.value};
  verify()
 };
 form.onsubmit=ev=>ev.preventDefault();
 ctl('new').onclick=()=>draft(suggestion);
 ctl('cancel').onclick=()=>{if(!writing){resetForm();draw();showTool();ctl('new').focus({preventScroll:true})}};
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
  if((waiting||!form.hidden)&&/^(?:cancel|discard)(?: (?:this |the )?(?:draft|block))?$/i.test(line)){
   ctl('cancel').click();reply('Draft cleared.');return true
  }
  if(!form.hidden){
   if(busy){reply('I’m still checking the new day.');return true}
   if(/^(?:yes|yes please|save|confirm|book it|do it)$/i.test(line)){
    reply(checkMode==='available'?'Say “Add to calendar” to confirm this block.':check.textContent||'Check the proposed time first.');return true
   }
   if(/^(?:add (?:it |this )?to (?:my |the )?calendar|save (?:this |the )?block)$/i.test(line)){
    if(checkMode==='available'&&!save.disabled)void add(reply);
    else reply(check.textContent||'Check the proposed time first.');
    return true
   }
   const label=line.match(/^(?:call it|name it|change (?:the )?title to) (.{1,200})$/i);
   const hour=line.match(/^(?:move (?:it )?to |at |start at )?(1[3-9]|2[0-3])$/i);
   if(label){title.value=label[1];verify(reply);return true}
   const changed=timeChange(line,today(),{...(preference||{at:time.value}),day,title:title.value,minutes:Number(length.value)});
   if(changed){proposeDraft({request:changed,reply});return true}
   if(hour){
    proposeDraft({request:{day,title:title.value,minutes:Number(length.value),at:hour[1]+':00'},reply});return true
   }
   if(/^(?:move|change|make it|shift|reschedule|start at|at)\b/i.test(line)||timeRequest(line,today())){
    reply('Your draft is unchanged. Try “Make it 45 minutes” or “Move it to Friday at 3 pm”.');return true
   }
   return false
  }
  const move=line.toLowerCase().replace(/^(?:show(?: me)?|go to) /,'');
  const relative:Record<string,number>={today:0,tomorrow:1,yesterday:-1};
  if(Object.hasOwn(relative,move)||/^(next|previous) day$/.test(move)){
   const next=Object.hasOwn(relative,move)?shiftDay(today(),relative[move]):shiftDay(day,move==='next day'?1:-1);
   picker.set(next);selectDay(next);reply('Here’s '+when(next)+'.');return true
  }
  const request=timeRequest(line,today());
  if(request){proposeDraft({request,reply});return true}
  return false
 });
 const receive=({request,reply}:Preview)=>{
  if(!active())return;
  if(!form.hidden||writing){reply?.('Review or cancel your current block first.');return}
  const next=request.day||shiftDay(today(),now()>=19*60?1:0);
  if(next<today()||next>shiftDay(today(),365)){
   if(!busy&&!ready)void load();
   reply?.('That date is outside the planning range. Choose today or a future day within one year.');return
  }
  proposeDraft({request:{...request,day:next},reply})
 };
 receivers.set(sheet,receive);
 const first=handoff.get(sheet);handoff.delete(sheet);
 if(first)receive(first);
 else void load()
}
