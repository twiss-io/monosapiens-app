import {calendarBounds} from './dayContext';
import type {CoachApi} from './seasonPlan';

type Reservation={day:string,time:string,minutes:number,title:string,zone?:string,local:boolean};
const path='/api/calendar',source='windows-local';
const desktop='Open the Windows app on this PC to reserve calendar time.';
const verify='I couldn’t confirm your reservation. Check your Monosapiens calendar before trying again.';
export function canReserve(calendar:any,local:boolean):boolean{
 // On Windows, connected describes the external calendar, not local write access.
 return local===true&&calendar?.source===source&&calendar.editable===true&&calendar.ok!==false
}

// Call only after the user has approved this particular title, date and interval.
export async function reserveFocus(api:CoachApi,{day,time,minutes,title,zone,local}:Reservation):Promise<'saved'|'existing'>{
 if(local!==true)throw Error(desktop);
 title=title.trim();
 if(!title||title.length>250||/[\r\n\0]/.test(title))throw Error('Give the event a short title.');
 const stamp=Date.parse(day+'T00:00:00Z');
 const from=Number(time.slice(0,2))*60+Number(time.slice(3)),to=from+minutes;
 if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==day||
   !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(minutes)||minutes<1||to>=1440)
  throw Error('Choose a focus time that starts and ends on the same day.');
 const tz=zone||Intl.DateTimeFormat().resolvedOptions().timeZone;
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const {start,end}=calendarBounds(new Date(),tz,day);
 const hm=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 // On a clock change, count from both midnights. Reject skipped, ambiguous
 // or length-changing times, as an approval is for an exact number of minutes.
 const clockChange='The clocks change during this time. Choose a different time.';
 function instant(n:number){
  const candidates=new Set([start.getTime()+n*60000,end.getTime()-(1440-n)*60000]);
  const matches=[...candidates].filter(t=>t>=+start&&t<+end&&clock.format(t)===hm(n));
  if(matches.length!==1)throw Error(clockChange);
  return matches[0]
 }
 const first=instant(from),last=instant(to);
 if(last-first!==minutes*60000)throw Error(clockChange);
 const query=path+'?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()});
 const read=async()=>{
  const data=await api(query);
  if(!canReserve(data,local))throw Error(desktop);
  if(!Array.isArray(data.events))throw Error('Reopen your calendar to check availability.');
  return data
 };
 const matches=(e:any)=>e&&!e.all_day&&!e.readonly&&(!e.source||e.source===source)&&e.title===title&&
  Date.parse(e.start)===first&&Date.parse(e.end)===last;
 const fresh=await read();
 if(fresh.events.some(matches))return 'existing';
 if(first<=Date.now())throw Error('That time has passed. Choose a later time.');
 if(fresh.google?.connected&&fresh.google.message&&fresh.google.message!=='Google Calendar refreshed.')
  throw Error('Refresh your linked calendar before reserving this time.');
 for(const event of fresh.events){
  const a=Date.parse(event?.start),b=Date.parse(event?.end);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)throw Error('Reopen your calendar to check availability.');
  if(event.all_day?event.start<=day&&day<event.end:a<last&&first<b)
   throw Error('Your calendar changed. Choose another time.')
 }
 const request_id=crypto.randomUUID();
 const data={source,request_id,title,tz,all_day:false,start:day+'T'+time,end:day+'T'+hm(to)};
 try{await api(path,'POST',data)}catch{/* A lost response may still mean the event was saved. */}
 const after=await read().catch(()=>null);
 if(!after?.events.some((e:any)=>e?.id===request_id&&matches(e)))throw Error(verify);
 return 'saved'
}
