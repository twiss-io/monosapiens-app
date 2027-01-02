// A read-only view of this session's day. No extra fetches or persisted personal details.
type Entry = {index:number, title:string, start:number, end:number};
type Priority = {id:string, title:string, label:string};
type Snapshot = {
 today:string, now:string, calendarState:string, taskState:string,
 events:any[],tasks:any[],timeFor:(event:any)=>string
};
const minutes=(s:string)=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):-1;
const pad=(n:number)=>String(n).padStart(2,'0');
const at=(n:number)=>pad(Math.floor(n/60))+':'+pad(n%60);
const clean=(s:any)=>String(s||'').replace(/\s+/g,' ').trim();
const briefName=(s:string)=>s.length>55?s.slice(0,52).trimEnd()+'…':s;
const range=(a:number,b:number)=>at(a)+' – '+at(b);

export function dayBrief(s:Snapshot){
 const current=minutes(s.now);
 const live=['Calendar','Monosapiens calendar','Windows calendar','No events today'].includes(s.calendarState);
 const agenda:Entry[]=[];
 let uncertain=false;
 // The host has already scoped this array to the profile's day. Keep its
 // original indices for navigation, even when completed entries are omitted.
 if(live)s.events.forEach((ev,index)=>{
  if(ev.done||ev.cancelled||ev.status==='cancelled'||ev.declined||ev.free||ev.transparency==='transparent')return;
  if(ev.all_day){uncertain=true;return}
  const start=minutes(s.timeFor(ev));
  let end=ev.end?minutes(s.timeFor({start:ev.end})):-1;
  if(start<0){uncertain=true;return}
  if(end<=start){
   uncertain=true;
   if(start<current)return;
   end=-1
  }
  if(end>=0&&end<=current)return;
  agenda.push({index,start,end,title:ev.private||ev.visibility==='private'?'Private event':clean(ev.title||ev.summary)||'Calendar event'})
 });
 agenda.sort((a,b)=>a.start-b.start);
 let clash:Entry[]=[];
 let gap='';
 let until=current;
 for(const event of agenda){
  if(!uncertain&&!gap&&event.start-until>=45&&until>current)gap=range(until,event.start);
  if(!clash.length&&event.start<until&&event.end>event.start){
   const concurrent=agenda.filter(a=>a.start<=event.start&&a.end>Math.max(current,event.start));
   if(concurrent.length>1)clash=concurrent
  }
  until=Math.max(until,event.end)
 }
 const priority:Priority[]=[];
 if(!s.taskState)for(const t of s.tasks){
  if(t.done)continue;
  const tags=Array.isArray(t.tags)?t.tags:[];
  const due=tags.find(tag=>/^on-\d{4}-\d\d-\d\d$/.test(tag))?.slice(3)||t.due;
  const date=/^\d{4}-\d\d-\d\d$/.test(due)?due:'';
  const title=t.private?'Private task':clean(t.text||t.title);
  const label=date&&date<s.today?'Overdue':date===s.today?'Due today':tags.includes('today')?'Today':t.star?'Starred':'';
  if(label&&title)priority.push({id:String(t.id),title,label})
 }
 const start=clash.length?at(clash.at(-1)!.start):'';
 const count=priority.length;
 const upcoming=agenda[0];
 const overlap=clash.length?Math.min(...clash.map(v=>v.end))-clash.at(-1)!.start:0;
 const signal=start?clash.length+' events overlap at '+start:
  count?count+(count===1?' priority':' priorities')+' to review':
  upcoming?'Next on your calendar · '+at(upcoming.start):'';
 const title=start?'Which meeting needs you?':count?'Your priorities':'Up next';
 const lead=start?overlap+' min overlap':
  count?priority[0].title:upcoming?.title||'';
 // A draft only, never executed. Include just the labels needed to discuss
 // the decision, without locations, descriptions or attendee lists.
 const quote=(s:string)=>'“'+briefName(s)+'”';
 const prompt=start?'At '+start+' I have '+clash.slice(0,3).map(v=>quote(v.title)).join(' and ')+
  (clash.length>3?' and '+(clash.length-3)+' more':'')+'. Which needs me? Suggest a way to delegate without changing my calendar.':
  count?'Help me prioritise '+priority.slice(0,2).map(p=>quote(p.title)).join(' and ')+'. What can wait, and why? Advice only.':
  upcoming?'For '+quote(upcoming.title)+' at '+at(upcoming.start)+', what decision should I aim to leave with?':'';
 const spoken=start?signal+'. '+clash.slice(0,2).map(e=>e.title.slice(0,40)).join(' and ')+'.'+(gap?' There’s a gap from '+gap.replace(' – ',' to ')+'.':''):
  (count?priority[0].label+'. ':'')+lead.slice(0,110)+'.'+(count&&upcoming?' Next event at '+at(upcoming.start)+'.':'');
 return {signal,title,lead,prompt,agenda,priority,gap,clash,live,spoken,now:s.now,taskState:s.taskState,calendarState:s.calendarState}
}

export function exampleBrief(){
 return dayBrief({today:'2026-01-08',now:'08:30',timeFor:e=>e.start,calendarState:'Calendar',taskState:'',
  events:[{start:'09:00',end:'09:45',title:'Investor call'},{start:'09:15',end:'09:45',title:'Weekly team update'},
   {start:'11:00',end:'12:00',title:'Partner lunch'}],
  tasks:[{id:'sample',text:'Decide on the Singapore lease',tags:['today']}]})
}

type Day=ReturnType<typeof dayBrief>;
export function renderBrief(data:Day,sample:boolean,{escape:e,btn,icon,listen,weekly=false}){
 const {clash,agenda,priority,gap}=data;
 const header=(name:string,key:string,n:number)=>'<div class="dbHead"><h3>'+name+'</h3>'+
  (!sample&&n?btn(key,'View all '+icon('chev',13),'dbAll'):'')+'</div>';
 const row=(key:string,label:string,text:string,bar='')=>{
  const content='<span>'+e(label)+'</span><strong>'+e(text)+'</strong>'+bar;
  return sample?'<div class="dbRow">'+content+'</div>':btn(key,content+icon('chev',14),'dbRow')
 };
 // Show the actual shared interval on a common scale. It stays readable
 // as text at high zoom and with colour perception differences.
 const first=clash[0]?.start;
 const end=Math.max(...clash.map(v=>v.end));
 const pct=(n:number)=>100*n/(end-first)+'%';
 const event=(v:Entry)=>row('event-'+v.index,v.end<0?at(v.start):range(v.start,v.end),v.title,
  clash.includes(v)?'<span class="dbTrack" aria-hidden="true"><i style="left:'+pct(v.start-first)+';width:'+pct(v.end-v.start)+'"></i>'+
   '<b style="left:'+pct(clash.at(-1)!.start-first)+';width:'+pct(Math.min(...clash.map(a=>a.end))-clash.at(-1)!.start)+'"></b></span>':'');
 const next=agenda.filter(a=>!clash.includes(a)&&(clash.length||priority.length||a!==agenda[0]));
 const calendar=next.length?header(clash.length?'Other events':'Calendar','calendar',next.length)+next.slice(0,3).map(event).join(''):'';
 const otherTasks=clash.length?priority:priority.slice(1);
 const tasks=otherTasks.length?header(clash.length?'Priorities':'Other priorities','rec-tasks',otherTasks.length)+otherTasks.slice(0,3).map(t=>
  row(/^\d+$/.test(t.id)?'rec-task-'+t.id:'rec-tasks',t.label,t.title)).join(''):'';
 const compare=sample?'<details class="dbAdvice"><summary>How would you handle it?</summary><p>Keep the investor call if you’re negotiating terms. Ask the team lead to run the update and send you only the decisions that need your input. That leaves 75 minutes before lunch to review the lease.</p></details>':
  btn('brief-discuss','<span>Draft a question in Chat</span>'+icon('next',17),'dbDiscuss');
 const notes=[!data.live&&data.calendarState,data.taskState].filter(Boolean).map(e).join(' · ');
 return '<div class="dbBody"><section class="dbHero">'+
  '<div class="dbStamp"><span>'+icon(clash.length?'calendar':'time',16)+(clash.length?'Schedule conflict':priority.length?priority[0].label:at(agenda[0].start))+'</span>'+
  (listen?btn('brief-read',icon('sound',16)+' Listen','dbListen','Listen to this summary'):'')+'</div>'+
  '<div class="dbAudio" role="status"></div><p>'+e(data.lead)+'</p>'+
  (!sample&&!clash.length?btn(priority.length?(/^\d+$/.test(priority[0].id)?'rec-task-'+priority[0].id:'rec-tasks'):'event-'+agenda[0].index,
   (priority.length?'View task':'View event')+icon('chev',13),'dbAll'):'')+
  (clash.length?clash.slice(0,3).map(event).join('')+(clash.length>3?btn('calendar','See all '+clash.length+' events','dbAll'):''):'')+
  (gap?'<div class="dbGap">'+icon('time',15)+'<span>Gap between events</span><b>'+gap+'</b></div>':'')+
  compare+'</section>'+
  (sample?'<p class="dbNote">An example with fictional data. Nothing will be saved.</p>':'')+
  (clash.length?tasks+calendar:calendar+tasks)+
  (!sample&&weekly?btn('brief-week','Review my week in Chat'+icon('next',16),'dbAll dbWeek'):'')+
  (notes?'<p class="dbNote">'+notes+'</p>':'')+
  (sample?'<div class="dbTry">'+btn('brief-try','Tell me about your day '+icon('next',16),'dbDiscuss')+
   btn('first-help','Find time for a goal','dbAll')+btn('tour-start','Take the tour','dbAll')+'</div>':'')+'</div>'
}
