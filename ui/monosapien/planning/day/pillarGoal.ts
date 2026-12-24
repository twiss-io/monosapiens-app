import type {CoachApi,Season} from './seasonPlan';

type Field='goals'|'why'|'current_state';
type Question={q:string,a:string,example?:string,options?:string[]};
export type PillarRecord={
 id:string,version:string,goals:string,why:string,current_state:string,
 onboarding_version:string,onboarding:Question[]
};

// These exact folder names are available through both the local server and
// the paired-phone relay. Never construct a vault path from user input.
const folders=['01-faith','02-identity','03-health','04-time','05-people','06-learning',
 '07-career','08-brand','09-work','10-finance','11-lifestyle','12-legacy'];
const folderFor=(pillar:string)=>folders.find(id=>id===pillar||id.slice(3)===pillar.toLowerCase());
const path=(id:string)=>'/api/vault/pillars/'+id;
const unavailable='I couldn’t open this pillar. Reopen it to try again.';
const changed='This pillar changed. Reopen it to review the latest answers.';
const unverified='I couldn’t confirm that change. Reopen the pillar before trying again.';
const validVersion=(v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=128&&/^\S+$/.test(v);
// Preserve existing tabs. Python splitlines() also treats U+0085, vertical
// tabs and Unicode separators as new fields, even without a literal LF.
const single=(s:unknown):s is string=>typeof s==='string'&&!/[\u0000-\u0008\u000a-\u001f\u007f-\u009f\p{Cs}\p{Zl}\p{Zp}]/u.test(s);
function oneLine(s:string){
 const line=s.replace(/[\r\n\t\u0085\u2028\u2029]+/g,' ').trim();
 if(!single(line))throw Error('Use plain text for this answer.');
 return line
}
function check(active:()=>boolean){if(!active())throw Error('This session has ended.')}

async function read(api:CoachApi,id:string){
 const data=await api(path(id));
 if(!data||data.ok===false||data.id!==id||!validVersion(data.version)||data.version==='0'||!single(data.goals))throw Error(unavailable);
 return data
}
function record(data:any):PillarRecord{
 const {id,version,goals,why,current_state,onboarding_version,onboarding}=data;
 if(!single(why)||!single(current_state)||!validVersion(onboarding_version)||!Array.isArray(onboarding)||
  !onboarding.every((q:Question)=>q&&typeof q.q==='string'&&single(q.a)&&
   (q.example===undefined||typeof q.example==='string')&&
   (q.options===undefined||Array.isArray(q.options)&&q.options.every(o=>typeof o==='string'))))throw Error(unavailable);
 return {id,version,goals,why,current_state,onboarding_version,onboarding:structuredClone(onboarding)}
}
export async function readPillar(api:CoachApi,pillar:string):Promise<PillarRecord>{
 const id=folderFor(pillar);if(!id)throw Error(unavailable);
 return record(await read(api,id))
}
export async function readGoal(api:CoachApi,pillar:string):Promise<string>{
 try{
  const id=folderFor(pillar);
  return id?(await read(api,id)).goals:''
 }catch{return ''}
}

// The server compares the README version, and separately the onboarding
// version when answers are present. A lost reply can follow a successful
// write. Verify the new record in either case without resubmitting.
async function commit(api:CoachApi,id:string,version:string,patch:object,active:()=>boolean){
 const payload={version,...patch};
 if(JSON.stringify(payload).length>131072)throw Error('This entry is too long to save.');
 check(active);
 let receipt;
 try{receipt=await api(path(id),'PUT',payload,AbortSignal.timeout(30000))}catch{/* verify below */}
 check(active);
 const after=await read(api,id);
 check(active);
 if(receipt?.ok===false||after.version===version)throw Error(unverified);
 if(receipt?.version!==undefined&&after.version!==receipt.version)throw Error(changed);
 return after
}

// README frontmatter is one line. A readable, bounded entry lets a later
// edit replace just this season, including when someone adds notes after it.
function boundary(text:string,start:number){
 let depth=1;
 for(let i=start;i<text.length;i++){
  if(text[i]==='“')depth++;
  if(text[i]==='”'&&--depth===0)return i
 }
 return -1
}
function withGoal(previous:string,id:string,tag:string,goal:string){
 if(!goal||!/^season-[a-z0-9-]{1,100}$/.test(tag)||boundary(goal+'”',0)!==goal.length)return;
 const key=tag.slice(7),match=/^(\d{4}-\d\d-\d\d)-([a-z]+)(-\d+)?$/.exec(key);
 let label=key;
 if(match&&match[2]===id.slice(3)){
  const date=new Date(match[1]+'T00:00Z');
  if(!Number.isFinite(+date)||date.toISOString().slice(0,10)!==match[1])return;
  // A stable label must survive a move between browsers and locales.
  const month='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[date.getUTCMonth()];
  label=date.getUTCDate()+' '+month+' '+date.getUTCFullYear()+(match[3]?' · '+match[3].slice(1):'')
 }
 const marker='Season ('+label+'): ',entry=marker+'“'+goal+'”';
 if(goal.includes('Season ('))return;
 const start=previous.indexOf(marker);
 if(start===-1)return !previous?entry:previous===goal?previous:previous+' • '+entry;
 if((start>0&&!previous.slice(0,start).endsWith(' • '))||start!==previous.lastIndexOf(marker)||previous[start+marker.length]!=='“')return;
 const end=boundary(previous,start+marker.length+1);
 if(end<0)return;
 return previous.slice(0,start)+entry+previous.slice(end+1)
}
export async function saveGoal(api:CoachApi,season:Season,active:()=>boolean):Promise<boolean>{
 try{
  const {pillar,tag}=season,id=folderFor(pillar),goal=oneLine(season.goal);
  if(!id||!goal||!active())return false;
  const prior=await read(api,id);
  const goals=withGoal(prior.goals,id,tag,goal);
  if(!goals||!active())return false;
  if(goals===prior.goals)return true;
  return (await commit(api,id,prior.version,{goals},active)).goals===goals
 }catch{return false}
}

export async function saveAnswer(api:CoachApi,prior:PillarRecord,index:number|Field,value:string,active:()=>boolean):Promise<PillarRecord>{
 check(active);
 const {id,version,onboarding_version,onboarding}=record(prior);
 const question=typeof index==='number';
 if(!folders.includes(id)||!validVersion(version)||version==='0'||!single(prior.goals)||
  (question?(!Number.isInteger(index)||!onboarding[index]||onboarding_version==='0'):!['why','goals','current_state'].includes(index)))throw Error(unavailable);
 const answer=oneLine(value);
 // The relay accepts only arrays of strings, not null placeholders.
 const answers=onboarding.map((q,i)=>i===index?answer:q.a);
 const patch=question?{answers,onboarding_version}:{[index]:answer};
 const same=question?onboarding[index].a===answer:prior[index]===answer;
 const after=same?await readPillar(api,id):record(await commit(api,id,version,patch,active));
 check(active);
 if(same&&after.version!==version)throw Error(changed);
 const answersChanged=after.onboarding_version!==onboarding_version;
 if(answersChanged!==(!same&&question))throw Error(changed);
 for(const field of ['goals','why','current_state'] as const){
  if(after[field]!== (field===index?answer:prior[field]))throw Error(changed)
 }
 if(after.onboarding.length!==onboarding.length||
    after.onboarding.some((q,i)=>q.q!==onboarding[i].q||q.a!==answers[i]))throw Error(unverified);
 return after
}
