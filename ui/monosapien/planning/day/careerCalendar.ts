import {canReserve,focusInterval,reserveFocus} from './coachCalendar';
import {calendarFile,usableCalendar} from './seasonCalendar';
import type {CoachApi} from './seasonPlan';

export type CareerBlock={day:string,time:string,minutes:number,title:string,zone?:string,local?:boolean};
type Status='available'|'existing'|'conflict'|'import'|'invalid'|'saved'|'uncertain';
type Result<S extends Status>={status:S,calendar:string,message:string};
type Check=Result<Exclude<Status,'saved'>>;
type Saved=Result<Exclude<Status,'available'>>;
type Active=()=>boolean;
const pc='Monosapiens calendar',google='Google Calendar',path='/api/calendar';
const result=<S extends Status>(status:S,calendar:string,message:string):Result<S>=>({status,calendar,message});
const closed=()=>result('invalid','','This session ended. Open the plan again to check the time.');
const fileOnly=(calendar='')=>result('import',calendar,'I couldn’t check availability. You can import this block and check the time in your calendar.');
const unsure=(calendar:string)=>result('uncertain',calendar,'I couldn’t confirm the save. Check your calendar before adding this block again.');
const existing=(calendar:string)=>result('existing',calendar,'This block is already on your calendar.');
const conflict=(calendar:string)=>result('conflict',calendar,'That time overlaps an event. Choose another time.');
const invalid=()=>result('invalid','','Check the title, time and time zone. Choose a future block within one day.');

function prepare(input:CareerBlock){
 const {day,time,minutes,zone,local}=input;
 const title=input.title.trim().replace(/\s+/g,' ');
 if(!title||title.length>250||/[\x00-\x1f\x7f-\x9f]/.test(input.title)||!/^\d{4}-\d\d-\d\d$/.test(day))
  throw Error('Check the title and date.');
 // Resolve the profile’s civil time once, even on a phone in another zone.
 // focusInterval also rejects skipped or ambiguous daylight-saving times.
 const {first,last,tz,query}=focusInterval({day,time,minutes,zone});
 if(first<=Date.now())throw Error('Choose a future time.');
 return {day,time,minutes,title,zone:tz,local:local===true,first,last,query}
}
type Prepared=ReturnType<typeof prepare>;
const exact=(e:any,b:Prepared)=>e&&!e.cancelled&&e.status!=='cancelled'&&!e.all_day&&
 e.title===b.title&&Date.parse(e.start)===b.first&&Date.parse(e.end)===b.last;
const onPC=(c:any)=>c?.source==='windows-local';
const onGoogle=(c:any)=>c?.connected===true&&(!c.source||c.source==='google'||c.source==='google-calendar');

function inspect(c:any,b:Prepared):Check{
 const calendar=onPC(c)?pc:onGoogle(c)?google:'';
 if(!calendar||!usableCalendar(c))
  return fileOnly(calendar);
 // The Mac provider returns bounded Google results. Treat a full page or
 // dates without a usable offset as unverified instead of assuming free time.
 let busy=false;
 for(const row of c.events){
  if(row.cancelled||row.status==='cancelled')continue;
  if(row.all_day||/^\d{4}-\d\d-\d\d$/.test(row.start)){
   if(row.start<=b.day&&(row.end?b.day<row.end:row.start===b.day))busy=true;
   continue
  }
  if(exact(row,b))return existing(calendar);
  if(Date.parse(row.start)<b.last&&b.first<Date.parse(row.end))busy=true
 }
 if(busy)return conflict(calendar);
 if(c.editable===false||c.writable===false||c.readonly||c.readOnly||c.read_only||
    ['reader','freeBusyReader'].includes(c.accessRole)||onPC(c)&&!canReserve(c,b.local))
  return result('import',calendar,'This calendar is read-only here. Import the block in your calendar to add it.');
 return result('available',calendar,'This time is open. I’ll check again before adding it.')
}

const unconfirmed=new WeakMap<CoachApi,Map<number,number>>();
async function review(api:CoachApi,b:Prepared,active:Active):Promise<Check>{
 if(!active())return closed();
 let c;
 try{c=await api(b.query)}catch{/* The last write could still be in progress. */}
 if(!active())return closed();
 if(b.first<=Date.now())return invalid();
 const check=inspect(c,b),recent=unconfirmed.get(api),expiry=recent?.get(b.first);
 // A timeout followed by an offline check must not offer a second copy via
 // calendar import. Only a verified event or a fresh open slot resolves it.
 if(expiry){
  if(check.status==='existing'||check.status==='available'&&expiry<=Date.now())recent!.delete(b.first);
  else return unsure(check.calendar)
 }
 return check
}

export async function checkCareerBlock(api:CoachApi,block:CareerBlock,active:Active=()=>true):Promise<Check>{
 let b;
 try{b=prepare(block)}catch{return invalid()}
 return review(api,b,active)
}

// Only call after explicit approval. Serialize taps, recheck the interval
// and verify the saved row. Never retry a POST on an ambiguous response.
const pending=new WeakMap<CoachApi,{key:string,promise:Promise<Saved>}>();
async function confirm(api:CoachApi,b:Prepared,active:Active):Promise<Saved>{
 const check=await review(api,b,active);
 const {calendar}=check;
 if(check.status!=='available')return result(check.status,calendar,check.message);
 if(!active())return closed();
 const recent=unconfirmed.get(api)||new Map<number,number>();
 for(const key of recent.keys())if(key<=Date.now())recent.delete(key);
 const unseen=()=>{recent.set(b.first,Date.now()+120000);return unsure(calendar)};
 const write=async(data:object)=>{
  if(!active()||b.first<=Date.now())throw Error('Session ended');
  recent.set(b.first,Date.now()+120000);unconfirmed.set(api,recent);
  return api(path,'POST',data,AbortSignal.timeout(95000))
 };
 const done=(r:Saved)=>{recent.delete(b.first);return r};
 if(calendar===pc){
  // Preserve the Windows-only local permission and request ID checks.
  const guarded:CoachApi=async(url,method,data)=>{
   if(!active())throw Error('Session ended');
   return method==='POST'?write(data!):api(url)
  };
  try{
   const status=await reserveFocus(guarded,b);
   return done(status==='saved'?result('saved',pc,'Added to your Monosapiens calendar.'):existing(pc))
  }catch{
   if(recent.has(b.first))return unseen();
   const fresh=await review(api,b,active);
   return fresh.status==='available'?fileOnly(pc):result(fresh.status,fresh.calendar,fresh.message)
  }
 }

 let id:string|undefined,denied=false;
 try{
  const response=await write({title:b.title,start:new Date(b.first).toISOString(),end:new Date(b.last).toISOString(),all_day:false});
  if(response?.ok!==false&&typeof response?.id==='string')id=response.id;
  else denied=response?.connected===false||response?.editable===false
 }catch(err){
  denied=/\b403\b|forbidden|read.only|permission denied|insufficient permissions?|not connected|isn’t connected|manage this on your mac/i.test(String(err))
 }
 if(!active())return unseen();
 let after;
 try{after=await api(b.query)}catch{/* The server may already have written the event. */}
 if(onGoogle(after)&&after.ok!==false&&Array.isArray(after.events)){
  const found=after.events.find((e:any)=>exact(e,b)&&(!id||e.id===id));
  if(found)return done(id?result('saved',google,'Added to Google Calendar.'):existing(google))
 }
 return denied?done(result('import',google,'Google Calendar didn’t allow the change. You can import this block instead.')):unseen()
}

export function saveCareerBlock(api:CoachApi,block:CareerBlock,active:Active=()=>true):Promise<Saved>{
 let b;
 try{b=prepare(block)}catch{return Promise.resolve(invalid())}
 const key=JSON.stringify([b.first,b.last,b.title,b.zone,b.local]),prior=pending.get(api);
 if(prior)return prior.key===key?prior.promise:Promise.resolve(result('invalid','','Finish saving the current block first.'));
 const promise=confirm(api,b,active).finally(()=>pending.delete(api));
 pending.set(api,{key,promise});return promise
}

// Produces one local, private calendar file. Downloading is not a booking.
export function downloadCareerBlock(block:CareerBlock):void{
 const b=prepare(block);
 const text=calendarFile([{...b,known:true,writable:false}],b.zone);
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));
 link.download='Monosapiens-career-'+b.day+'.ics';
 document.body.append(link);
 try{link.click()}finally{link.remove();window.setTimeout(()=>URL.revokeObjectURL(link.href),60000)}
}
