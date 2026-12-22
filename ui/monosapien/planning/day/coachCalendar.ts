import {calendarBounds} from './dayContext';
import type {CoachApi} from './seasonPlan';

type Reservation={day:string,time:string,minutes:number,title:string,zone?:string,local:boolean};
type Original={id:string,version:string,title:string,start:number,end:number,tz:string};
const path='/api/calendar',source='windows-local';
const desktop='Open the Windows app on this PC to reserve calendar time.';
const verify='I couldn’t confirm your reservation. Check your Monosapiens calendar before trying again.';
export function canReserve(calendar:any,local:boolean):boolean{
 // On Windows, connected describes the external calendar, not local write access.
 return local===true&&calendar?.source===source&&calendar.editable===true&&calendar.ok!==false
}

export function focusInterval({day,time,minutes,zone}:Pick<Reservation,'day'|'time'|'minutes'|'zone'>){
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
 return {query,first,last,tz,until:hm(to)}
}

// The original task and calendar formats have no foreign key. Offer an
// explicit choice only for a single future, plain, versioned PC block.
// Never repurpose an older event, repeat, imported entry or edited details.
export function matchingFocus(calendar:any,request:Reservation):Original|undefined{
 if(!canReserve(calendar,request.local)||!Array.isArray(calendar.events))return;
 const {first,last,tz}=focusInterval(request);
 if(first<=Date.now())return;
 const candidates=calendar.events.filter((v:any)=>v&&
  (v.title===request.title||v.title==='Focus · '+request.title)&&Date.parse(v.start)===first&&Date.parse(v.end)===last);
 if(candidates.length!==1)return;
 const v=candidates[0];
 if(v.all_day!==false||v.readonly||v.series||v.repeat||v.location||v.description||v.remind!=null||
    v.source&&v.source!==source||v.tz!==tz||v.cancelled||v.status==='cancelled'||
    typeof v.id!=='string'||!/^[a-f0-9-]{36}$/.test(v.id)||typeof v.version!=='string'||!v.version)return;
 return {id:v.id,version:v.version,title:v.title,start:first,end:last,tz}
}

// Call only after the user has approved this particular title, date and interval.
export async function reserveFocus(api:CoachApi,{day,time,minutes,title,zone,local}:Reservation,original?:Original):Promise<'saved'|'existing'>{
 if(local!==true)throw Error(desktop);
 title=title.trim();
 if(!title||title.length>250||/[\r\n\0]/.test(title))throw Error('Give the event a short title.');
 const {first,last,tz,query,until}=focusInterval({day,time,minutes,zone});
 if(original&&(!/^[a-f0-9-]{36}$/.test(original.id)||!original.version||original.title!==title||
   original.tz!==tz||original.end-original.start!==minutes*60000))throw Error(verify);
 const read=async()=>{
  const data=await api(query);
  if(!canReserve(data,local))throw Error(desktop);
  if(!Array.isArray(data.events))throw Error('Reopen your calendar to check availability.');
  return data
 };
 const matches=(e:any)=>e&&!e.all_day&&!e.readonly&&(!e.source||e.source===source)&&e.title===title&&
  Date.parse(e.start)===first&&Date.parse(e.end)===last;
 const fresh=await read();
 if(fresh.events.some((e:any)=>matches(e)&&(!original||e.id===original.id)))return 'existing';
 if(first<=Date.now()||original&&original.start<=Date.now())throw Error('That time has passed. Choose a later time.');
 if(fresh.google?.message==='Google Calendar could not refresh.'||
    fresh.google?.connected&&fresh.google.message&&fresh.google.message!=='Google Calendar refreshed.')
  throw Error('Refresh your linked calendar before reserving this time.');
 for(const event of fresh.events){
  if(original&&event?.id===original.id&&event.version===original.version)continue;
  const a=Date.parse(event?.start),b=Date.parse(event?.end);
  if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a)throw Error('Reopen your calendar to check availability.');
  if(event.all_day?event.start<=day&&day<event.end:a<last&&first<b)
   throw Error('Your calendar changed. Choose another time.')
 }
 const request_id=original?.id||crypto.randomUUID();
 const data={source,title,tz,all_day:false,start:day+'T'+time,end:day+'T'+until};
 try{
  if(original)await api(path+'/'+original.id,'PUT',{...data,version:original.version});
  else await api(path,'POST',{...data,request_id})
 }catch{/* A lost response may still mean the event was saved. */}
 const after=await read().catch(()=>null);
 if(!after?.events.some((e:any)=>e?.id===request_id&&matches(e)))throw Error(verify);
 return 'saved'
}
