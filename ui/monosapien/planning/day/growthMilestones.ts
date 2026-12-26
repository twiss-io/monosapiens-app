import {age,fingerprint,type Axis,type Observation} from './growthEvidence';

export type Milestone={
 level:number,goal:number,earned:boolean,celebrate:boolean,already:boolean,
 day:string,days:number,proof:Observation[]
};
const stage=(x:unknown):number=>typeof x==='number'&&[1,2,3,4].includes(x)?x:0;

// Always use the full 90-day evidence window, independently of the chart's
// period. Pass -1 for a read-only preview, an index to acknowledge one skill,
// or omit ack when presenting all of them.
export function readMilestones(life:any,n:number,axes:Axis[],ack?:number):Milestone[]{
 const owner=life?.person?.id||life?.person?.alias,today=life?.today;
 return axes.map((axis,i)=>{
  const rows=axis.rows.filter(r=>!r.friction&&stage(r.level)&&age(today,r.day)>=0&&age(today,r.day)<90)
   .sort((a,b)=>a.day.localeCompare(b.day));
  const used=new Map<string,Observation>();
  for(const row of rows)if(row.level>=3&&!used.has(row.day))used.set(row.day,row);
  const days=used.size,goal=stage(axis.goal);
  const level=days>=2?4:rows.reduce((best,row)=>Math.max(best,Math.min(3,row.level)),0);
  const earned=goal>0&&level>=goal;
  const proof=!earned?[]:goal===4?[...used.values()].slice(0,2):rows.filter(r=>r.level>=goal).slice(0,1);
  const day=proof.at(-1)?.day||'';

  // Only a previously selected, unmet stage can trigger a new reveal. Keep
  // the highest acknowledged target when a goal is cleared or evidence expires.
  const key=owner?'ms.milestone.v1.'+fingerprint(JSON.stringify([life.vault,owner,n,i])):'';
  let old:any;
  try{if(key)old=JSON.parse(localStorage.getItem(key)||'null')}catch{}
  const high=stage(old?.high);
  const armed=old?.goal===goal&&age(today,old?.since)>=0&&Number.isFinite(age(today,old?.since));
  const restored=Array.isArray(old?.held)&&proof.some(r=>old.held.includes(fingerprint(r.id)));
  let celebrate=earned&&armed&&goal>high&&day>=old.since&&!restored;
  if(key&&(goal||old?.goal)&&(ack===undefined||ack===i)){
   const next={goal,high:earned?Math.max(high,goal):high,since:goal?(armed?old.since:today):'',
    held:goal?axis.omitted.map(r=>fingerprint(r.id)):[]};
   try{
    const encoded=JSON.stringify(next);
    if(encoded!==JSON.stringify(old))localStorage.setItem(key,encoded)
   }catch{celebrate=false}
  }
  return {level,goal,earned,celebrate,already:earned&&!celebrate,day,days,proof}
 })
}
