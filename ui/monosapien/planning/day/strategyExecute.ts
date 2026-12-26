import {names} from './craft';
import {age,fingerprint} from './growthEvidence';
import {readSeasons,seasonPath,taskPath,validBook,type CoachApi,type SeasonDoc,type TaskBook} from './seasonPlan';

export type StrategyPlan={
 index:number,goal:string,start:string,days:number,metric:string,phases:string[],
 step:string,day:string,review:string,minutes:number
};
export type StrategyReceipt={saved:boolean,action:boolean,review:boolean,error:string};
const empty=():StrategyReceipt=>({saved:false,action:false,review:false,error:''});
const open='<!-- monosapien-strategy -->',close='<!-- /monosapien-strategy -->';
const changed='Your plan or tasks changed. Reopen the plan to check the latest version.';
const invalid='Check the goal, measure, three phases, first step and dates before saving.';
const cancelled='This session ended. Reopen your plan to check what was saved.';
const lines=(s:string)=>s.replace(/\r\n/g,'\n');
const plain=(s:string,max:number)=>typeof s==='string'&&s.length>0&&s.length<=max&&s===s.trim()&&
 !/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]|<[!/?a-z]|-->/iu.test(s);
function valid(p:StrategyPlan){
 return !!p&&Number.isInteger(p.index)&&!!names[p.index]&&Number.isInteger(p.days)&&p.days>=7&&p.days<=366&&
  Number.isInteger(p.minutes)&&p.minutes>=15&&p.minutes<=120&&
  [p.start,p.day,p.review].every(day=>typeof day==='string'&&day>='0001-01-01')&&
  p.start<=p.day&&p.day<p.review&&age(p.review,p.start)<p.days&&Number.isFinite(age(p.day,p.start))&&
  plain(p.goal,350)&&plain(p.metric,180)&&plain(p.step,140)&&Array.isArray(p.phases)&&p.phases.length===3&&
  [0,1,2].every(i=>plain(p.phases[i],260))
}
export function strategyTag({index,goal,start,days,metric,phases,step,day,review,minutes}:StrategyPlan){
 return 'strategy-'+names[index].toLowerCase()+'-'+fingerprint(JSON.stringify([goal,start,days,metric,phases,step,day,review,minutes]))
}
export const reviewTitle=(p:StrategyPlan)=>'Review '+names[p.index]+' progress · “'+p.metric+'”';

// The guided-season format has a fixed set of week counts and one goal per
// pillar. Keep exact-day strategies alongside it, including earlier versions.
function block(p:StrategyPlan){
 return [open,'## '+names[p.index]+' · '+p.days+'-day plan','- Goal: '+p.goal,'- Start: '+p.start,'- Measure: '+p.metric,
  ...p.phases.map((text,i)=>'- Phase '+(i+1)+': '+text),'- First action: '+p.step,'- Action date: '+p.day,
  '- Minutes: '+p.minutes,'- Review: '+p.review,'- Task tag: '+strategyTag(p),close].join('\n')
}
export function readStrategies(doc:SeasonDoc):StrategyPlan[]{
 const malformed='A saved plan has been edited. Check the original notes in This season.';
 const [prefix,...sections]=lines(doc.body).split(open);
 if(prefix.includes(close))throw Error(malformed);
 return sections.map(section=>{
  const parts=section.split(close);
  if(parts.length!==2)throw Error(malformed);
  const [,heading,...rows]=parts[0].split('\n');
  const match=/^## (\w+) · (\d+)-day plan$/.exec(heading);
  if(!match)throw Error(malformed);
  const [goal,start,metric,a,b,c,step,day,minutes,review]=rows.map(s=>s.slice(s.indexOf(': ')+2));
  const plan={index:names.indexOf(match[1]),goal,start,days:+match[2],metric,phases:[a,b,c],step,day,review,minutes:+minutes};
  if(!valid(plan)||block(plan)!==open+parts[0]+close)throw Error(malformed);
  return plan
 }).reverse()
}

function checkBook(data:any):asserts data is TaskBook{
 if(data?.ok===false||!validBook(data)||!data.tasks.every(t=>t&&Number.isInteger(t.id)&&typeof t.done==='boolean'&&
  typeof t.text==='string'&&Array.isArray(t.tags)&&t.tags.every(tag=>typeof tag==='string')))throw Error(changed)
}
const pending=new WeakMap<CoachApi,Map<string,Promise<StrategyReceipt>>>();
export async function executeStrategy(api:CoachApi,active:()=>boolean,plan:StrategyPlan,doc:SeasonDoc,book:TaskBook):Promise<StrategyReceipt>{
 if(!active())return {...empty(),error:cancelled};
 if(!valid(plan))return {...empty(),error:invalid};
 // The tasks file interprets these trailing tokens as metadata.
 if(/(?:^| )(?:#[a-z][\p{L}\p{N}_-]*|\+[\p{L}\p{N}_][\p{L}\p{N}_-]*|⭐)$/iu.test(plan.step))
  return {...empty(),error:'End the first step with plain text. A trailing tag, project or star changes the saved task.'};
 const key=block(plan),jobs=pending.get(api)??new Map<string,Promise<StrategyReceipt>>();
 const other=jobs.get(key);
 if(other)return other;
 const job=save(api,active,plan,doc,book);
 pending.set(api,jobs);jobs.set(key,job);
 try{return await job}finally{jobs.delete(key)}
}

async function save(api:CoachApi,active:()=>boolean,p:StrategyPlan,doc:SeasonDoc,book:TaskBook){
 const receipt=empty(),tag=strategyTag(p),section=block(p);
 const tasks=[{key:'action',title:p.step,day:p.day},{key:'review',title:reviewTitle(p),day:p.review}] as const;
 const check=()=>{if(!active())throw Error(cancelled)};
 function verifyTasks(current:TaskBook){
  const linked=current.tasks.filter(t=>t.tags.includes(tag));
  const matches=tasks.map(({title,day})=>linked.some(t=>t.text===title&&t.tags.includes('focus')&&
   t.tags.includes('on-'+day)&&t.tags.filter(x=>/^on-\d{4}-\d\d-\d\d$/.test(x)).length===1));
  if(matches.filter(Boolean).length!==linked.length)throw Error(changed);
  [receipt.action,receipt.review]=matches
 }
 async function read(path:string){
  check();
  const data=await api(path);
  check();
  if(!data||data.ok===false)throw Error(changed);
  if(path===seasonPath)readSeasons(data);else checkBook(data);
  return data
 }
 // A timeout may follow a committed write. Only a fresh read can confirm it.
 async function commit(path:string,method:'PUT'|'POST',payload:{version:string,[field:string]:unknown}){
  check();
  let reply;
  try{reply=await api(path,method,payload,AbortSignal.timeout(30000))}catch{/* verify below */}
  const after=await read(path);
  if(after.version===payload.version||reply?.ok===false||reply?.version!==undefined&&after.version!==reply.version)throw Error(changed);
  return after
 }
 try{
  receipt.error=changed;
  readSeasons(doc);checkBook(book);
  const hasPlan=(d:SeasonDoc)=>readStrategies(d).some(plan=>block(plan)===section);
  const prior=hasPlan(doc),version=doc.version,taskVersion=book.version,original=doc.body;
  const body=prior?original:original+(original?'\n\n':'')+section+'\n';
  const payload={body,meta:{},version};
  if(!prior&&JSON.stringify(payload).length>131072)return {...receipt,error:'This season is too long to save. Review your notes first.'};
  const unlinked=(b:TaskBook)=>JSON.stringify(b.tasks.filter(t=>!t.tags.includes(tag)));
  const others=unlinked(book);
  const [current,latest]=await Promise.all([read(seasonPath),read(taskPath)]);
  receipt.saved=hasPlan(current);
  verifyTasks(latest);
  if(receipt.saved&&receipt.action&&receipt.review)return {...receipt,error:''};
  // An explicit retry can have the original preview versions. Accept only
  // the exact append and verified tasks from this approval in that case.
  if(current.version===version?current.body!==original:prior||lines(current.body)!==lines(body))return receipt;
  if(others!==unlinked(latest)||latest.version!==taskVersion&&(!receipt.saved||!(receipt.action||receipt.review)))return receipt;
  if(!receipt.saved){
   receipt.error='I couldn’t verify the plan. Check This season before trying again.';
   const after=await commit(seasonPath,'PUT',payload);
   if(lines(after.body)!==lines(body)||!hasPlan(after))return receipt;
   receipt.saved=true
  }
  let currentBook:TaskBook=latest;
  for(const {key,title,day} of tasks){
   if(receipt[key])continue;
   receipt.error='I couldn’t verify the '+(key==='action'?'first action':'review task')+'. Check Tasks before retrying.';
   currentBook=await commit(taskPath,'POST',{title,star:true,tags:['focus',tag,'on-'+day],version:currentBook.version});
   verifyTasks(currentBook);
   if(!receipt[key]||others!==unlinked(currentBook))return receipt
  }
  receipt.error=receipt.action&&receipt.review?'':changed
 }catch{if(!active())receipt.error=cancelled}
 return receipt
}
