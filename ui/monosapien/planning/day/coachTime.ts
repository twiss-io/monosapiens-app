type Block={start:number,end:number,title:string};
export type TimeChoice={at?:string,after?:number,before?:number};
type Request={day:string,zone?:string,now:Date,events:any[],tasks:any[],minutes:number,window?:string}&TimeChoice;
type Slot={start:string,end:string,obstacles:string[],busy:boolean,available:boolean,blocks:Block[]};
const dayLength=1440;
const dateOnly=/^\d{4}-\d\d-\d\d$/;
const clock=/^([01]\d|2[0-3]):([0-5]\d)$/;
const minute=(value:string)=>{
 const m=clock.exec(value);
 return m?Number(m[1])*60+Number(m[2]):NaN
};
const format=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
const lengthOK=(n:number)=>Number.isInteger(n)&&n>0&&n<=dayLength;
function dayNumber(day:string){
 if(!dateOnly.test(day))return NaN;
 const ms=Date.parse(day+'T00:00:00Z');
 return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===day?ms/86400000:NaN
}

// Manual choices may be outside working hours and can start right at
// the previous event's end. Only automatic suggestions include a break.
export function conflicts(blocks:Block[],startHHmm:string,minutes:number):boolean{
 const start=minute(startHHmm);
 return !Number.isFinite(start)||!lengthOK(minutes)||start+minutes>dayLength||
  blocks.some(b=>start<b.end&&start+minutes>b.start)
}

export function planSlot({day,zone,now,events,tasks,minutes,window,at,after,before}:Request):Slot{
 const blocks:Block[]=[];
 const skipped=new Set<string>();
 const result=(start?:number):Slot=>({
  start:start===undefined?'':format(start),end:start===undefined?'':format(start+minutes),
  obstacles:Array.from(start===undefined?new Set(blocks.map(b=>b.title)):skipped),
  busy:blocks.length>0,available:start!==undefined,blocks
 });
 const target=dayNumber(day);
 if(!Number.isFinite(target)||!Number.isFinite(now.getTime()))return result();
 let local:Intl.DateTimeFormat;
 try{
  local=new Intl.DateTimeFormat('en-CA',{timeZone:zone||undefined,year:'numeric',month:'2-digit',
   day:'2-digit',hourCycle:'h23',hour:'2-digit',minute:'2-digit',second:'2-digit'})
 }catch{return result()}

 // Represent each local day as a 24-hour clock for display. Convert
 // instants first so midnight and daylight-saving changes don't shift a day.
 function instant(ms:number){
  if(!Number.isFinite(ms))return NaN;
  const p=Object.fromEntries(local.formatToParts(ms).map(x=>[x.type,x.value]));
  return (dayNumber(p.year+'-'+p.month+'-'+p.day)-target)*dayLength+
   Number(p.hour)*60+Number(p.minute)+(Number(p.second)+(ms%1000)/1000)/60
 }
 function civil(value:string,date:string){
  // A timestamp without an offset is already in the profile's zone.
  if(/[zZ]$|[+-]\d\d:?\d\d$/.test(value))return instant(Date.parse(value));
  const match=/^(?:(\d{4}-\d\d-\d\d)[T ])?(\d\d:\d\d)(?::([0-5]\d(?:\.\d+)?))?$/.exec(value);
  if(!match)return NaN;
  return (dayNumber(match[1]||date)-target)*dayLength+minute(match[2])+Number(match[3]||0)/60
 }
 function block(start:number,end:number,title:string){
  if(!Number.isFinite(start)||!Number.isFinite(end)||start>=dayLength||end<=0||end<=start)return;
  blocks.push({start:Math.max(0,Math.floor(start)),end:Math.min(dayLength,Math.ceil(end)),title})
 }
 for(const event of events){
  if(!event||event.done||event.cancelled||event.status==='cancelled')continue;
  const title=String(event.title||event.summary||'Calendar event');
  const from=String(event.start||event.time||event.date||'').trim(),to=String(event.end||'').trim();
  const date=dateOnly.test(event.date)?event.date:day;
  if(event.all_day||dateOnly.test(from)){
   const first=dayNumber(dateOnly.test(from.slice(0,10))?from.slice(0,10):date),last=dayNumber(to.slice(0,10));
   // Calendar all-day end dates are exclusive.
   if(first<=target&&target<(last>first?last:first+1))block(0,dayLength,title);
   continue
  }
  const start=civil(from,date);
  // An end specified as just a clock belongs to the start's local day.
  let end=civil(to,day);
  if(/^\d\d:\d\d/.test(to)){
   end+=Math.floor(start/dayLength)*dayLength;
   if(end<start)end+=dayLength
  }
  if(!Number.isFinite(end))end=start+(lengthOK(event.duration_minutes)?event.duration_minutes:60);
  block(start,end,title)
 }
 for(const task of tasks){
  if(!task||task.done||!Array.isArray(task.tags)||!task.tags.includes('on-'+day))continue;
  const m=/^(\d\d:\d\d)\s*·\s*(.+?)\s*·\s*(\d+)\s*min$/i.exec(String(task.text||task.title||'').trim());
  if(!m||!lengthOK(Number(m[3])))continue;
  const start=minute(m[1]);
  block(start,start+Number(m[3]),m[2])
 }
 blocks.sort((a,b)=>a.start-b.start||a.end-b.end);
 if(!lengthOK(minutes))return result();
 const lower=window==='Evening'?17*60:window==='Afternoon'?12*60:0;
 const upper=window==='Morning'?12*60:window==='Afternoon'?17*60:dayLength-1;
 if(at!==undefined){
  const chosen=minute(at);
  if(chosen<=instant(now.getTime())||chosen<Math.max(lower,after??0)||chosen+minutes>Math.min(upper,before??dayLength-1)||
     conflicts(blocks,at,minutes))return result();
  return result(chosen)
 }
 const earliest=Math.max(lower,after??(before!==undefined?Math.min(8*60,Math.max(0,before-minutes-60)):8*60),instant(now.getTime()+5*60000));
 const end=Math.min(upper,before??(after!==undefined?dayLength-1:20*60));
 for(let start=15*Math.ceil(earliest/15);start+minutes<=end;start+=15){
  const overlap=blocks.find(b=>start<b.end+5&&start+minutes+5>b.start);
  if(!overlap)return result(start);
  skipped.add(overlap.title)
 }
 return result()
}
