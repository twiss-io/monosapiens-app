import type {CoachApi,FocusTask} from './seasonPlan';
import {calendarBounds} from './dayContext';
import {planSlot} from './coachTime';
import type {TimeChoice} from './coachTime';
import {canReserve,reserveFocus} from './coachCalendar';

export type SlotChoice={day:string,time:string,minutes:number,title:string,writable:boolean,known:boolean};
type Week={day:string,zone?:string,local:boolean,minutes:number,window:string,tasks:FocusTask[],titles:string[],now:Date,
 preference?:TimeChoice&{day?:string},allowTaskOnly?:boolean,
 onStatus?:(s:'disconnected'|'occupied'|'unverified'|'clock',source?:string)=>void};
type Booking={zone?:string,local:boolean,active:()=>boolean};
const midnight=(day:string)=>Date.parse(day+'T00:00:00Z');
const isoDay=(ms:number)=>new Date(ms).toISOString().slice(0,10);
const validDay=(day:string)=>Number.isFinite(midnight(day))&&isoDay(midnight(day))===day;
const plainTitle=(title:string)=>title.replace(/[\s\x00-\x1f\x7f-\x9f]+/g,' ').trim();

// A malformed row must not be silently dropped and turn busy time into an opening.
function completeEvent(event:any){
 if(!event)return false;
 if(event.cancelled||event.status==='cancelled')return true;
 const start=event.start||event.time||event.date;
 if(event.all_day||validDay(start))
  return validDay(start)&&(!event.end||validDay(event.end)&&event.end>start);
 const instant=(value:string)=>{
  const v=/^\d\d:\d\d/.test(value)?event.date+'T'+value:value;
  if(typeof v!=='string'||!validDay(v.slice(0,10))||!/[T ](?:[01]\d|2[0-3]):[0-5]\d/.test(v))return NaN;
  return Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(v)?v:v+'Z')
 };
 const from=instant(start);
 return Number.isFinite(from)&&(event.end?instant(event.end)>from:
  Number.isInteger(event.duration_minutes)&&event.duration_minutes>0&&event.duration_minutes<=1440)
}

// A single read covers seven civil days, including a possible clock change.
// Read-only Windows responses only include the PC calendar, not Google's.
export async function proposeWeek(api:CoachApi,{day,zone,local,minutes,window,tasks,titles,now,preference,onStatus,allowTaskOnly}:Week):Promise<SlotChoice[]>{
 onStatus?.('unverified');
 const steps=titles.map(plainTitle).filter(s=>s&&s.length<=250).slice(0,3);
 if(!steps.length||!validDay(day)||!Number.isFinite(+now)||!Number.isInteger(minutes)||minutes<1||minutes>720||
    preference?.day!==undefined&&!validDay(preference.day))return [];
 const date=(offset:number)=>isoDay(midnight(day)+offset*86400000);
 let calendar;
 try{
  const {start}=calendarBounds(now,zone,day),{end}=calendarBounds(now,zone,date(6));
  calendar=await api('/api/calendar?'+new URLSearchParams({start:start.toISOString(),end:end.toISOString()}))
 }catch{return []}
 if(!calendar||calendar.ok===false||!Array.isArray(calendar.events))return [];
 const disconnected=calendar.source!=='windows-local'&&calendar.connected!==true;
 if(disconnected&&(!allowTaskOnly||calendar.connected!==false||calendar.events.length)){onStatus?.('disconnected');return []}
 const {events,google}=calendar;
 if(google?.message==='Google Calendar could not refresh.'||
    google?.connected&&google.message&&google.message!=='Google Calendar refreshed.')return [];
 if(!events.every(completeEvent))return [];
 const writable=canReserve(calendar,local),choices:SlotChoice[]=[];
 onStatus?.('occupied',disconnected?'tasks-only':calendar.source==='windows-local'?'Monosapiens calendar':'connected calendar');
 for(let i=0;i<7&&choices.length<steps.length;i++){
  const day=date(i);
  if(preference?.day&&day!==preference.day)continue;
  const slot=planSlot({day,zone,now,events,tasks,minutes,window,at:preference?.at,after:preference?.after,before:preference?.before});
  if(!slot.available)continue;
  const choice={day,time:slot.start,minutes,title:steps[choices.length],known:true,writable};
  // Use the same DST validation as the calendar writer before offering a time.
  try{interval(choice,zone)}catch{onStatus?.('clock');return []}
  choices.push({...choice,known:!disconnected})
 }
 return choices
}

function unique(slots:SlotChoice[]){
 const seen=new Set<string>();
 return slots.filter(slot=>{
  const key=JSON.stringify([slot.day,slot.time,slot.minutes,slot.title]);
  if(seen.has(key))return false;
  seen.add(key);return true
 })
}

// Only call with the exact selection the user has approved. Re-read each day
// before writing and verify each event before starting the next one.
export async function bookWeek(api:CoachApi,slots:SlotChoice[],{zone,local,active}:Booking):Promise<{saved:SlotChoice[],remaining:SlotChoice[]}>{
 const queue=unique(slots).map(slot=>({...slot}));
 const saved:SlotChoice[]=[];
 const guarded:CoachApi=(...args)=>{
  if(!active())throw Error('This session ended.');
  return api(...args)
 };
 for(const slot of queue){
  if(!local||!slot.known||!slot.writable||!active())break;
  try{
   await reserveFocus(guarded,{...slot,zone,local});
   saved.push(slot)
  }catch{break}
 }
 return {saved,remaining:queue.slice(saved.length)}
}

const stamp=(ms:number)=>new Date(ms).toISOString().replace(/\.\d+Z/,'Z').replace(/[-:]/g,'');
function interval(slot:SlotChoice,zone?:string){
 const {day,time,minutes}=slot;
 const from=Number(time.slice(0,2))*60+Number(time.slice(3)),to=from+minutes;
 if(!slot.known||!validDay(day)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)||
    !Number.isInteger(minutes)||minutes<1||to>=1440)throw Error('Check the date and time of each block.');
 const bounds=calendarBounds(new Date(),zone,day);
 const clock=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const clockChange='The clocks change at that time. Choose a different time.';
 function instant(n:number){
  const label=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  const candidates=new Set([+bounds.start+n*60000,+bounds.end-(1440-n)*60000]);
  const valid=[...candidates].filter(t=>t>=+bounds.start&&t<+bounds.end&&clock.format(t)===label);
  if(valid.length!==1)throw Error(clockChange);
  return valid[0]
 }
 const start=instant(from),end=instant(to);
 if(end-start!==minutes*60000)throw Error(clockChange);
 return [stamp(start),stamp(end)]
}

// iCalendar's 75-octet limit counts the leading space on continuation lines.
function fold(line:string){
 const encoder=new TextEncoder();
 let bytes=0,result='';
 for(const point of line){
  const size=encoder.encode(point).length;
  if(bytes+size>75){result+='\r\n ';bytes=1}
  result+=point;bytes+=size
 }
 return result
}

// A local import file only. No attendees, messages, notes, links or alarms.
export function calendarFile(slots:SlotChoice[],zone?:string):string{
 if(!slots.length)throw Error('Select a block to add to your calendar.');
 const created=stamp(Date.now());
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Monosapiens//Season Coach//EN','CALSCALE:GREGORIAN'];
 for(const slot of unique(slots)){
  const title=plainTitle(slot.title);
  if(!title||title.length>250)throw Error('Give each block a short title.');
  const [start,end]=interval(slot,zone);
  lines.push('BEGIN:VEVENT','UID:focus-'+start+'-'+slot.minutes+'@monosapien.local',
   'DTSTAMP:'+created,'DTSTART:'+start,'DTEND:'+end,'CLASS:PRIVATE',
   'SUMMARY:'+title.replace(/[\\;,]/g,'\\$&'),'END:VEVENT')
 }
 lines.push('END:VCALENDAR','');
 return lines.map(fold).join('\r\n')
}
