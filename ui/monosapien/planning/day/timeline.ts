import {bindDayPicker,dayText,shiftDay} from './dayPicker';
import {calendarBounds,due} from './dayContext';
import {localDates} from './dailyInsight';
import {icon} from './craft';
import {pageSize,resultPages} from './resultPages';

export function eventsForDay(rows:any[],day:string,zone?:string,timeOnly=false){
 const date=localDates(zone);
 return rows.filter(ev=>{
  const when=String(ev.start||ev.date||ev.time||'');
  const eventDay=date(when)||date(String(ev.date||''));
  if(eventDay)return eventDay===day;
  return timeOnly&&(ev.all_day||/^\d\d:\d\d/.test(when))
 })
}

// Date selection belongs to the timeline. Never change the profile, overview or greeting.
export function createTimeline({api,show,btn,small,tone,escape:e,redraw}){
 let snapshot:any,day='',events:any[]=[],request=0,state='',today='';
 let panel:HTMLElement|null=null;
 const stamp=(v:any)=>v.all_day?'All day':snapshot.timeFor(v);
 function clear(){
  request++;snapshot=null;day=today=state='';events=[];panel=null
 }
 function bar(){
  const arrow=(amount:number)=>btn(amount<0?'timeline-prev':'timeline-next',icon(amount<0?'left':'chev',17),'tmStep',amount<0?'Previous day':'Next day');
  return '<div class="tmDock">'+arrow(-1)+btn('timeline','<span>Timeline</span><strong>'+dayText(day)+icon('down',12)+'</strong>','tmOpen','Timeline · '+dayText(day,{dateStyle:'full'}))+arrow(1)+
   (day===today?'':btn('timeline-today','Today','tmToday'))+'</div>'
 }
 function taskDay(t:any){return String(due(t)||((t.tags||[]).includes('today')?today:'')).slice(0,10)}
 function renderPanel(){
  if(!panel?.isConnected)return;
  const box=panel.querySelector<HTMLElement>('#timelineEntries')!;
  const {life,tasks,taskState,zone,clock}=snapshot;
  const localDate=localDates(zone);
  const rows:{when:string;label:string;caption:string;action:string;order:string}[]=[];
  for(const [i,v] of events.entries()){
   const when=stamp(v);
   rows.push({when,label:v.title||v.summary||'Calendar event',caption:v.location||'Calendar',action:'timeline-event-'+i,order:v.all_day?'00:00':when})
  }
  for(const [i,v] of (life.activity||[]).entries()){
   if(localDate(String(v.ts||''))!==day)continue;
   const date=new Date(v.ts);
   const when=v.ts.length===10||!Number.isFinite(+date)?'Logged':clock(date);
   rows.push({when,label:v.note||v.kind||'Activity',caption:'Activity',action:'activity-'+i,order:when})
  }
  for(const t of tasks){
   if(taskDay(t)!==day||!Number.isInteger(Number(t.id)))continue;
   rows.push({when:t.done?'Done':'Due',label:t.text||t.title||'Task',caption:'Task',action:'rec-task-'+Number(t.id),order:'zz'})
  }
  rows.sort((a,b)=>a.order.localeCompare(b.order));
  const active=state==='Loading calendar…';
  box.setAttribute('aria-busy',String(active));
  const caption=day===today?'Today':day===shiftDay(today,1)?'Tomorrow':day===shiftDay(today,-1)?'Yesterday':dayText(day,{weekday:'long'});
  const row=(v:typeof rows[number])=>btn(v.action,'<time>'+e(v.when)+'</time><span><b>'+e(v.label)+'</b><small>'+e(v.caption)+'</small></span>'+icon('chev',14),'tmRow '+(v.action.startsWith('rec-task-')?'tmTask':v.action.startsWith('activity-')?'tmActivity':'tmEvent'));
  const large=rows.length>pageSize;
  box.innerHTML='<div class="tmDate">'+e(caption)+' <span>'+dayText(day,{day:'numeric',month:'short',year:'numeric'})+'</span></div>'+
   (large?'<input class="tmFind" type="search" placeholder="Find by name, time or type" aria-label="Search this day"><div class="tmRows"></div><p class="tmQuiet" hidden>No matches for this day.</p>':
    rows.map(row).join('')||
     (active?'':'<p class="tmQuiet">No entries to show for this date.</p>'))+
   (state||taskState?'<div class="tmStatus">'+e([state,taskState].filter(Boolean).join(' · '))+(state==='Calendar unavailable'?btn('timeline-retry','Retry','tmToday'):'')+'</div>':'')+
   '<p class="tmHint">Activity shows the latest 30 entries across all dates.</p>'+
   '<div class="tmLinks">'+small('calendar-'+day,'Open calendar','calendar')+small('rec-day-'+day,'Reflect on this day','pen')+'</div>';
  if(large){
   const search=box.querySelector<HTMLInputElement>('.tmFind')!;
   const update=resultPages(box.querySelector<HTMLElement>('.tmRows')!,
    rows.map(v=>[v.when,v.label,v.caption,v.action.startsWith('timeline-event-')?'Calendar':''].join(' ')),i=>row(rows[i]));
   const filter=()=>{box.querySelector<HTMLElement>('.tmQuiet')!.hidden=update(search.value)>0};
   search.oninput=filter;
   filter()
  }
 }
 async function select(next:string,draw=true){
  const ticket=++request;day=next;
  const focus=draw&&document.activeElement?.closest('.tmDock')?(document.activeElement as HTMLElement).dataset.act:'';
  const update=()=>{
   if(draw)redraw();
   renderPanel();
   if(focus)document.querySelector<HTMLElement>('.tmDock [data-act="'+focus+'"]')?.focus({preventScroll:true})
  };
  if(day===today){
   events=snapshot.events;state=['Calendar','No events today'].includes(snapshot.calendarState)?'':snapshot.calendarState;
   update();return
  }
  events=[];state='Loading calendar…';update();
  const zone=snapshot.zone;
  try{
   const {start,end}=calendarBounds(new Date(),zone,next);
   const c=await api('/api/calendar?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()}));
   if(ticket!==request)return;
   const windows=snapshot.native&&c?.source==='windows-local';
   state=windows?'Monosapiens calendar':c?.connected?'':'Calendar disconnected';
   events=windows||c?.connected?eventsForDay(c.events||[],next,zone,true):[]
  }catch{if(ticket!==request)return;state='Calendar unavailable'}
  const control=document.activeElement?.closest('.tmDock')?(document.activeElement as HTMLElement).dataset.act:'';
  redraw();renderPanel();
  if(control)document.querySelector<HTMLElement>('.tmDock [data-act="'+control+'"]')?.focus({preventScroll:true})
 }
 function open(){
  show('Timeline','<div id="timelinePanel"><div class="tmPicker"></div><div id="timelineEntries" aria-live="polite"></div></div>','Your day','timelineSheet');
  panel=document.getElementById('timelinePanel')!;
  const localDate=localDates(snapshot.zone);
  const markers=[...snapshot.tasks.map(taskDay),...(snapshot.life.activity||[]).map(v=>localDate(v.ts||''))];
  if(snapshot.events.length)markers.push(today);
  bindDayPicker(panel.querySelector('.tmPicker')!,{today,selected:day,markers,onSelect:d=>void select(d)});
  renderPanel()
 }
 function sync(s:any){
  const reset=!snapshot||today!==s.life.today||snapshot.zone!==s.zone;
  const changed=snapshot?.life!==s.life;
  today=s.life.today;snapshot=s;
  if(reset||day===today)void select(today,false);
  else if(changed)void select(day,false)
 }
 function action(k:string){
  if(!snapshot||!k.startsWith('timeline'))return false;
  if(k==='timeline')open();
  else if(k==='timeline-retry'){
   if(day!==today)void select(day);
   else{
    // Today's rows are shared with Overview. A cache lookup here would just
    // display the same error forever, so reload both from the same request.
    const ticket=++request;
    state='Loading calendar…';renderPanel();
    void snapshot.refresh().finally(()=>{
     if(ticket===request){state='Calendar unavailable';renderPanel()}
    })
   }
  }
  else if(k==='timeline-today')void select(today);
  else if(k==='timeline-prev'||k==='timeline-next')void select(shiftDay(day,k==='timeline-prev'?-1:1));
  else if(/^timeline-event-\d+$/.test(k)){
   const ev=events[+k.slice(15)];
   if(ev)show(e(ev.title||ev.summary||'Event'),tone(e([dayText(day),stamp(ev)].join(' · ')))+
     (ev.location?tone(e(ev.location)):'')+(ev.description?tone(e(ev.description)):'')+
     small('timeline','Back to timeline','left')+small('calendar-'+day,'Calendar','calendar'),'Event')
  }else return false;
  return true
 }
 return {clear,sync,bar,action,rows:()=>events,current:()=>day===today}
}
