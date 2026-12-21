import {now} from './showcase';

export function calendarBounds(date:Date,zone?:string,selectedDay?:string){
 // The browser may be travelling. Find the actual day in the profile's
 // zone including days where the two midnights have different UTC offsets.
 const local=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
 function parts(t:number){
  const p=Object.fromEntries(local.formatToParts(t).map(x=>[x.type,Number(x.value)]));
  return {day:Date.UTC(p.year,p.month-1,p.day),ms:((p.hour*60+p.minute)*60+p.second)*1000};
 }
 function midnight(target:number){
  let t=target;
  for(let n=0;n<4;n++){
   const {day,ms}=parts(t);
   if(day===target&&!ms)break;
   t+=target-day-ms
  }
  return new Date(t)
 }
 const day=selectedDay?Date.parse(selectedDay+'T00:00:00Z'):parts(date.getTime()).day;
 return {start:midnight(day),end:midnight(day+86400000)}
}

export const due=(t:any)=>(t.tags||[]).find(s=>/^on-\d{4}-\d\d-\d\d$/.test(s))?.slice(3)||t.due||'';
export function dailyTasks(tasks:any[],day:string){
 const rank=t=>due(t)&&day&&due(t)<=day?0:(t.tags||[]).includes('today')?1:t.star?2:due(t)?3:4;
 return tasks.filter(t=>!t.done).sort((a,b)=>rank(a)-rank(b)||Number(!!b.star)-Number(!!a.star)||String(due(a)).localeCompare(String(due(b))))
}
export function moment({life,next,events,open,clock,timeFor}){
 const time=clock(now()),h=Number(time.slice(0,2)),today=life.today;
 const dated=open.filter(t=>due(t)&&today&&due(t)<=today||(t.tags||[]).includes('today'));
 const recent=!!today&&life.activity?.some(a=>String(a.ts).startsWith(today)&&a.pillars?.length);
 if(h<5)return {line:'What’s on your mind tonight?',action:'compose'};
 if(h>=20&&next<0)return {line:'What would you like to remember from today?',action:'rec-journal'};
 if(next>=0&&(!dated.length||timeFor(events[next])<=time.slice(0,2)+':59'))return {line:'Let’s look at what’s ahead.',action:'brief-today'};
 if(dated.length)return {line:dated.length===1?'One thing needs your attention today.':dated.length+' things need your attention today.',action:'brief-today'};
 if(next>=0||recent||open.some(t=>t.star))return {line:h<12?'Let’s start with today’s highlights.':'Show me today’s highlights',action:'brief-today'};
 if(!life.person?.alias?.trim())return {line:'What should I call you?',action:'guide-profile'};
 if(open.length)return {line:'Pick up where you left off',action:'rec-tasks'};
 return {line:h<12?'What would make today a good day?':'What’s on your mind?',action:'compose'}
}
