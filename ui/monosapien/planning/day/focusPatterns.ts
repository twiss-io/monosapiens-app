// The caller supplies only volunteered session totals in profile-local time.
// This module has no clock, storage, browser or network access.
export type FocusObservation={
 day:string,time:string,minutes:number,active:number,away:number,switches:number,finished:boolean
};
const windows=['Morning','Afternoon','Evening'] as const;
const durations=[15,25,45,60] as const;
type WindowName=typeof windows[number];
export type FocusRecommendation={
 window:WindowName|null,minutes:typeof durations[number]|null,description:string,count:number
};

function dayNumber(day:string){
 if(typeof day!=='string'||!/^\d{4}-\d\d-\d\d$/.test(day))return NaN;
 const t=Date.parse(day+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===day?t/86400000:NaN
}
function sessionWindow(r:FocusObservation):WindowName|undefined{
 if(!r||r.finished!==true||typeof r.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(r.time))return;
 const {minutes,active,away,switches}=r;
 if(!Number.isInteger(minutes)||minutes<1||!Number.isFinite(active)||active<0||active>minutes||
   !Number.isFinite(away)||away<0||away>minutes||!Number.isInteger(switches)||switches<0)return;
 // Each elapsed counter may be independently rounded to the nearest minute.
 if(active+away<=0||Math.abs(active+away-minutes)>1)return;
 const start=Number(r.time.slice(0,2))*60+Number(r.time.slice(3)),end=start+minutes;
 // Use the same civil windows as planSlot. Mixed-window sessions are ambiguous.
 if(start>=480&&end<=720)return 'Morning';
 if(start>=720&&end<=1020)return 'Afternoon';
 if(start>=1020&&end<=1200)return 'Evening'
}
function median(numbers:number[]){
 numbers.sort((a,b)=>a-b);
 const mid=Math.floor(numbers.length/2);
 return numbers.length%2?numbers[mid]:(numbers[mid-1]+numbers[mid])/2
}

// Supply today's profile date to expire older records. With a pre-filtered
// snapshot, the newest recorded day is the end of the observation period.
export function aggregateRecommendation(records:readonly FocusObservation[],today?:string):FocusRecommendation{
 const end=today===undefined?records.reduce((latest,r)=>{
  const n=dayNumber(r?.day);return n>latest?n:latest
 },-Infinity):dayNumber(today);
 const days=new Map<WindowName,Map<string,FocusObservation[]>>();
 const starts=new Set<string>();
 for(const r of records){
  const window=sessionWindow(r);
  if(!window)continue;
  const age=end-dayNumber(r.day);
  if(!Number.isFinite(age)||age<0||age>=28)continue;
  const key=r.day+'T'+r.time;
  if(starts.has(key))continue;
  starts.add(key);
  const group=days.get(window)??new Map<string,FocusObservation[]>();
  const sessions=group.get(r.day)??[];
  sessions.push(r);group.set(r.day,sessions);days.set(window,group)
 }
 const count=starts.size;
 const none=(description:string):FocusRecommendation=>({window:null,minutes:null,description,count});
 if(!count)return none('No recent finished sessions to compare yet. Choose a time that suits you.');

 // Weight each day equally. One busy day of short sessions should not decide
 // the next four weeks. An app switch is not evidence of lost attention.
 const candidates=[...days].filter(([,group])=>group.size>=3).map(([window,group])=>{
  const rows=[...group.values()];
  const share=median(rows.map(day=>median(day.map(r=>r.active/r.minutes))));
  const typical=median(rows.map(day=>median(day.map(r=>r.active))));
  return {window,share,typical,days:group.size}
 });
 if(!candidates.length)return none('A time suggestion needs finished sessions in the same part of the day on at least three days.');
 // Avoid recommending a window on a small difference or when the shortest
 // offered block is much longer than the foreground time we actually saw.
 const ranked=candidates.filter(c=>c.typical>=12).sort((a,b)=>b.share-a.share);
 const best=ranked[0];
 if(!best||ranked.length>1&&best.share-ranked[1].share<0.1)
  return none('There’s no clear pattern yet. Pick the time and length that fit your week.');
 const minutes=durations.reduce((a,b)=>Math.abs(best.typical-b)<Math.abs(best.typical-a)?b:a);
 const description='Across '+best.days+' days, your chosen app was in front for about '+Math.round(best.typical)+
  ' minutes in a typical '+best.window.toLowerCase()+' session.';
 return {window:best.window,minutes,description,count}
}
