import {calendarBounds} from './dayContext';
import type {CoachApi} from './seasonPlan';

type Reservation={day:string,time:string,minutes:number,title:string,zone?:string,local:boolean};
type Original={id:string,version:string,title:string,start:number,end:number,tz:string};
const path='/api/calendar',source='windows-local';
const desktop='Open the Windows app on this PC to reserve calendar time.';
const verify='I couldn’t confirm your reservation. Check your Monosapiens calendar before trying again.';
// A malformed or truncated response must not turn busy time into an opening.
// Native adapters return civil dates for all-day rows and offset timestamps
// for timed entries. Never parse a floating timestamp in the viewing device’s zone.
const dateOnly=(value:string)=>typeof value==='string'&&/^\d{4}-\d\d-\d\d$/.test(value)&&
 Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
const offsetTimestamp=(value:string)=>typeof value==='string'&&dateOnly(value.slice(0,10))&&
 /^[\d-]{10}[T ](?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/i.test(value)
 ?Date.parse(value):NaN;
export function calendarRows(calendar:any):boolean{
 if(!calendar||calendar.ok===false||!Array.isArray(calendar.events))return false;
 // A disconnected Mac may explicitly report "none". Only its empty
 // response qualifies for task-only planning, never for calendar bookings.
 const disconnected=calendar.source==='none'&&calendar.connected===false&&!calendar.events.length;
 if(calendar.source&&!disconnected&&![source,'google','google-calendar'].includes(calendar.source))return false;
 const {google}=calendar;
 if(google?.message==='Google Calendar could not refresh.'||
    google?.connected&&google.message&&google.message!=='Google Calendar refreshed.')return false;
 return calendar.events.every((event:any)=>{
  if(!event)return false;
  if(event.cancelled||event.status==='cancelled')return true;
  if(event.all_day||dateOnly(event.start))
   return dateOnly(event.start)&&(!event.end||dateOnly(event.end)&&event.end>event.start);
  return offsetTimestamp(event.start)<offsetTimestamp(event.end)
 })
}
export function usableCalendar(calendar:any):boolean{
 return calendarRows(calendar)&&!calendar.truncated&&!calendar.nextPageToken&&!calendar.hasMore&&
  (calendar.source===source||calendar.events.length<250)
}
export function canReserve(calendar:any,local:boolean):boolean{
 // On Windows, connected describes the external calendar, not local write access.
 return local===true&&calendar?.source===source&&calendar.editable===true&&calendar.ok!==false&&
  calendar.writable!==false&&!calendar.readonly&&!calendar.readOnly&&!calendar.read_only&&
  !['reader','freeBusyReader'].includes(calendar.accessRole)
}

export function focusInterval({day,time,minutes,zone}:Pick<Reservation,'day'|'time'|'minutes'|'zone'>){
 const stamp=Date.parse(day+'T00:00:00Z');
 const from=Number(time.slice(0,2))*60+Number(time.slice(3)),to=from+minutes;
 if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==day||
   !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||!Number.isInteger(minutes)||minutes<1||to>=1440)
  throw Error('Choose a focus time that starts and ends on the same day.');
 const tz=zone||Intl.DateTimeFormat().resolvedOptions().timeZone;
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const {start,end}=calendarBounds(new Date(),tz,day);
 const hm=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 // On a clock change, count from both midnights. Reject skipped, ambiguous
 // or length-changing times, as an approval is for an exact number of minutes.
 const clockChange='The clocks change during this time. Choose a different time.';
 function instant(n:number){
  const candidates=new Set([start.getTime()+n*60000,end.getTime()-(1440-n)*60000]);
  const matches=[...candidates].filter(t=>{
   if(t<+start||t>=+end)return false;
   const p=Object.fromEntries(clock.formatToParts(t).map(part=>[part.type,part.value]));
   return p.year+'-'+p.month+'-'+p.day===day&&p.hour+':'+p.minute===hm(n)
  });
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
 if(!canReserve(calendar,request.local)||!usableCalendar(calendar))return;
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

type Outcome='saved'|'existing';
const saving=new WeakMap<CoachApi,{key:string,promise:Promise<Outcome>}>();
const unverified=new WeakMap<CoachApi,Map<string,string>>();

// Keep an identical double tap on the same read/write/verify pass. A manual
// retry after an interrupted write must also reuse its native request ID.
export async function reserveFocus(api:CoachApi,request:Reservation,original?:Original,active=()=>true):Promise<Outcome>{
 if(!active())throw Error('This session ended.');
 const {day,time,minutes,title,zone,local}=request;
 const key=JSON.stringify([day,time,minutes,title,zone,local,original?.id,original?.version]);
 const current=saving.get(api);
 if(current){
  if(current.key===key)return current.promise;
  throw Error('Finish saving the current block first.')
 }
 const promise=reserve(api,{...request},original&&{...original},active,key).finally(()=>saving.delete(api));
 saving.set(api,{key,promise});
 return promise
}

async function reserve(api:CoachApi,{day,time,minutes,title,zone,local}:Reservation,original:Original|undefined,active:()=>boolean,key:string):Promise<Outcome>{
 if(local!==true)throw Error(desktop);
 title=title.trim();
 if(!title||title.length>250||/[\r\n\0]/.test(title))throw Error('Give the event a short title.');
 const {first,last,tz,query,until}=focusInterval({day,time,minutes,zone});
 if(original&&(!/^[a-f0-9-]{36}$/.test(original.id)||!original.version||original.title!==title||
   original.tz!==tz||original.end-original.start!==minutes*60000))throw Error(verify);
 const read=async()=>{
  if(!active())throw Error('This session ended.');
  const data=await api(query);
  if(!canReserve(data,local))throw Error(desktop);
  if(!usableCalendar(data))throw Error('Reopen your calendar to check availability.');
  return data
 };
 const matches=(e:any)=>e&&!e.cancelled&&e.status!=='cancelled'&&!e.all_day&&!e.readonly&&(!e.source||e.source===source)&&e.title===title&&
  Date.parse(e.start)===first&&Date.parse(e.end)===last;
 const fresh=await read();
 const requests=unverified.get(api)||new Map<string,string>();
 if(fresh.events.some((e:any)=>matches(e)&&(!original||e.id===original.id))){
  requests.delete(key);return 'existing'
 }
 if(!active())throw Error('This session ended.');
 if(first<=Date.now()||original&&original.start<=Date.now())throw Error('That time has passed. Choose a later time.');
 for(const event of fresh.events){
  if(event.cancelled||event.status==='cancelled')continue;
  if(original&&event.id===original.id&&event.version===original.version)continue;
  const busy=event.all_day||dateOnly(event.start)
   ?event.start<=day&&(event.end?day<event.end:day===event.start)
   :Date.parse(event.start)<last&&first<Date.parse(event.end);
  if(busy)throw Error('Your calendar changed. Choose another time.')
 }
 const request_id=original?.id||requests.get(key)||crypto.randomUUID();
 if(!original){requests.set(key,request_id);unverified.set(api,requests)}
 const data={source,title,tz,all_day:false,start:day+'T'+time,end:day+'T'+until};
 try{
  const signal=AbortSignal.timeout(30000);
  if(original)await api(path+'/'+original.id,'PUT',{...data,version:original.version},signal);
  else await api(path,'POST',{...data,request_id},signal)
 }catch{/* A lost response may still mean the event was saved. */}
 const after=await read().catch(()=>null);
 if(!after?.events.some((e:any)=>e?.id===request_id&&matches(e)))throw Error(verify);
 requests.delete(key);
 return 'saved'
}
