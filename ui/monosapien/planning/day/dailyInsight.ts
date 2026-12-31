type Linked = {n?:number; pillars?:(string|number)[]};
type Event = Linked & {title?:string; summary?:string; start?:string; time?:string; done?:boolean; all_day?:boolean};
type Task = Linked & {id?:string|number; text?:string; title?:string; done?:boolean; due?:string; tags?:string[]; star?:boolean; project?:string};
type Snapshot = {
 suggestion?:string;
 life?:{today?:string; person?:{timezone?:string}; activity?:(Linked & {ts?:string})[]; pillars?:{id:string;updated?:string}[]}|null;
 events?:Event[]; open?:Task[]; people?:{id:string;name?:string;last_met?:string}[]; approvals?:unknown[];
 calendarState?:string; taskState?:string; queueState?:string;
 clock:(date:Date)=>string; timeFor:(event:Event)=>string; now:Date;
};
export type DailyInsight = {
 question:string; detail:string; action:string; pillars:string[];
 period:'night'|'morning'|'afternoon'|'evening';
};

const clean=(s?:string)=>String(s||'').replace(/\s+/g,' ').trim();
const short=(s:string)=>{
 const letters=Array.from(s);
 return letters.length>39?letters.slice(0,38).join('').trimEnd()+'…':s
};
const hhmm=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const dateOnly=/^\d{4}-\d\d-\d\d$/;
export function localDates(timeZone?:string){
 let dates:Intl.DateTimeFormat;
 try{dates=new Intl.DateTimeFormat('sv-SE',{timeZone})}
 catch{dates=new Intl.DateTimeFormat('sv-SE')}
 // Date-only fields already describe a calendar day. Actual instants can
 // cross midnight between the data source and the profile's time zone.
 return (s:string|Date)=>{
  if(s instanceof Date)return dates.format(s);
  if(dateOnly.test(s))return s;
  if(!/^\d{4}-\d\d-\d\d[T ]/.test(s)||!Number.isFinite(Date.parse(s)))return '';
  return /(?:Z|[+-]\d\d:?\d\d)$/i.test(s)?dates.format(new Date(s)):s.slice(0,10)
 }
}

// One invitation to talk and one independent, read-only shortcut. Pass the
// same original event array and already ranked open tasks as the command deck.
export function dailyInsight({life,events=[],open=[],people=[],approvals=[],calendarState,taskState,queueState,clock,timeFor,now}:Snapshot):DailyInsight{
 const date=localDates(life?.person?.timezone),day=date(now),current=clock(now);
 const hour=Number(current.slice(0,2));
 const period=hour<5?'night':hour<12?'morning':hour<18?'afternoon':'evening';
 const fresh=!life?.today||life.today===day;
 const agenda:{index:number;when:string;title:string;event:Event}[]=[];
 if(!calendarState||calendarState==='Calendar'||calendarState==='Monosapiens calendar'||calendarState==='Windows calendar'){
  events.forEach((event,index)=>{
   if(event.done)return;
   const raw=clean(event.start)||clean(event.time);
   const timeOnly=!raw||hhmm.test(raw.slice(0,5));
   if(timeOnly ? !fresh : date(raw)!==day)return;
   const when=event.all_day?'All day':timeFor(event);
   if(!event.all_day&&(!hhmm.test(when)||when<current))return;
   agenda.push({index,when,event,title:clean(event.title)||clean(event.summary)||'Calendar event'})
  });
  agenda.sort((a,b)=>a.when.localeCompare(b.when))
 }
 const next=agenda[0];
 const tasks=taskState?[]:open.filter(t=>!t.done);
 const priorities=tasks.flatMap(t=>{
  const tags=t.tags||[];
  const due=tags.find(tag=>/^on-\d{4}-\d\d-\d\d$/.test(tag))?.slice(3)||t.due||'';
  const label=dateOnly.test(due)&&due<=day?(due===day?'Today':'Overdue'):
   fresh&&tags.includes('today')?'Today':t.star?'Priority':'';
  const age=label==='Overdue'?Math.round((Date.parse(day)-Date.parse(due))/86400000):0
  return label?[{task:t,label,age}]:[]
 }).sort((a,b)=>b.age-a.age);
 const person=people.find(p=>p.last_met===day&&clean(p.name)&&p.id&&/^[a-z0-9-]{1,80}$/.test(p.id));
 const late=period==='night'||hour>=20;
 const timed=next&&!next.event.all_day;
 const review=!queueState&&approvals.length>0;
 const remember=person&&period==='evening'&&!timed&&!review&&!priorities.length;
 const first=clean(person?.name).split(' ')[0];
 const question=late?'What’s on your mind tonight?':
  review?'Would you like to review what’s waiting for you?':
  timed&&priorities.length?'What needs your attention before '+next.when+'?':
  timed?'What would make your next appointment worthwhile?':
  priorities[0]?.age>=7?'This was due '+priorities[0].age+' days ago. Keep it, move it or let it go?':
  priorities[0]?.label==='Overdue'?'Is this still worth keeping on your list?':
  priorities.length>1?'Which priority deserves your time first?':
  priorities.length?'What would help you finish this today?':
  remember&&/^[\p{L}\p{M}’'-]{1,18}$/u.test(first)?'How was your time with '+first+'?':
  period==='morning'?'How are you feeling this morning?':
  period==='afternoon'?'What would you like to do next?':'What stayed with you today?';

 // The preview supplies zero-based n. Vault records use one-based IDs.
 // Keep an empty orbit selection on quiet days instead of filling slots.
 const featured=new Set<string>();
 function add(row:Linked,fallback?:number){
  const ids=row.n!=null?[row.n]:(row.pillars||[]).map(id=>Number(id)-1);
  if(!ids.length&&fallback!=null)ids.push(fallback);
  for(const n of ids)if(Number.isInteger(n)&&n>=0&&n<12&&featured.size<4)featured.add('pillar-'+n)
 }
 const taskPillar=({task}:typeof priorities[number])=>add(task,task.project?8:3);
 if(next)add(next.event,3);
 if(priorities[0])taskPillar(priorities[0]);
 if(person)add({n:4});
 for(const row of life?.activity||[])if(row.ts&&date(row.ts)===day)add(row);
 for(const {event} of agenda)add(event,3);
 priorities.forEach(taskPillar);
 for(const p of life?.pillars||[])if(p.updated&&date(p.updated)===day)add({pillars:[p.id]});

 const show=(detail:string,action:string):DailyInsight=>({question,detail:short(detail),action,pillars:[...featured],period});
 if(late)return show('Write in your journal','rec-journal');
 if(review)return show(approvals.length===1?'One request to review':approvals.length+' requests to review','queue');
 if(timed)return show(next.when+' · '+next.title,'event-'+next.index);
 if(remember)return show('Met today · '+clean(person.name),'rec-person-'+person.id);
 if(!late&&priorities.length){
  const {task,label}=priorities[0];
  return show(label+' · '+(clean(task.text)||clean(task.title)||'Open task'),/^\d+$/.test(String(task.id))?'rec-task-'+task.id:'rec-tasks')
 }
 if(next)return show('All day · '+next.title,'event-'+next.index);
 if(tasks.length)return show(tasks.length===1?'One open task':tasks.length+' open tasks','rec-tasks');
 if(person)return show('Met today · '+clean(person.name),'rec-person-'+person.id);
 if(featured.size)return show('See today’s highlights','brief-today');
 if(period==='evening')return show('Write in your journal','rec-journal');
 return taskState?show('Refresh your day','refresh'):show('Choose a priority','rec-addTask')
}
