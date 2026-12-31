import type {Season,TaskBook} from './seasonPlan';
import {taskDay,validBook} from './seasonPlan';
import {amount} from './coachPillars';
import {localDates} from './dailyInsight';
import {planSlot} from './coachTime';
import {reviewTitle,strategyTag,type StrategyPlan} from './strategyExecute';
import {cashGap} from './strategyReason';

export type Signal={taskId?:number,index:number,priority:number,headline:string,evidence:string,question:string,action:string,kind?:keyof typeof facts};
type Snapshot={life:any,seasons:Season[],strategies?:StrategyPlan[],book:TaskBook,events:any[],today:string};
type Plan=Pick<Season,'start'|'goal'|'tag'|'from'|'to'|'history'|'measure'> & {duration:number,cadence?:string,review?:string};

// The questions also work on day one. An empty record is never a judgment.
const prompts=[
 ['Faith','A moment to pause','Which practice helps you make a difficult choice?','Set aside five quiet minutes before your next decision.'],
 ['Identity','A choice that reflects your values','Where do your commitments conflict with what matters to you?','Write one request you want to decline and rehearse your reply.'],
 ['Health','Room for recovery','What would make rest or movement easier on your busiest day?','Choose a familiar routine and protect a short window for it.'],
 ['Time','A deliberate trade-off','Which commitment could move to make room for your priority?','Shorten or defer one low-priority block.'],
 ['People','An uninterrupted conversation','Who could use your full attention this week?','Draft an invitation with two times you can keep.'],
 ['Learning','A test of what stuck','What could you demonstrate without opening your notes?','Try it once and write down where you got stuck.'],
 ['Career','Decide what to hand over','Which decision still comes back to you when someone else could own it?','Choose one decision and agree when you need to be involved.'],
 ['Brand','A response worth earning','Whose response would tell you your work is useful?','Share one example with that audience and ask what they used.'],
 ['Work','Test a business assumption','What would make you stop pursuing this opportunity?','Check the riskiest assumption with one potential customer.'],
 ['Finance','A check on the numbers','Which assumption in your forecast could change your next decision?','Compare one expected payment with what actually arrived.'],
 ['Lifestyle','Time you look forward to','What would you do with an evening you kept free?','Pick an evening and protect it before adding more work.'],
 ['Legacy','A useful contribution','Who could carry this forward without you?','Ask what would help and document one handover.']
];
const list=(v:any):any[]=>Array.isArray(v)?v:[];
const visible=(v:any)=>v&&!v.hidden&&!v.unconfirmed&&!v.private&&!v.cancelled&&!v.deleted&&v.visibility!=='private'&&
 !['cancelled','canceled','draft','declined','hidden','private','deleted'].includes(v.status);
const plain=(v:any)=>typeof v==='string'?v.replace(/\s+/g,' ').trim():'';
function short(v:any,limit=52){
 const text=plain(v).replace(/^(?:\d\d:\d\d · )?(.+) · \d+ min$/i,'$1');
 if(/https?:|\S+@\S+|[<>]|\b(?:private|password|secret|passcode)\b/i.test(text))return '';
 return text.length>limit?text.slice(0,limit-1).trimEnd()+'…':text
}
const valid=(day:string)=>/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day;
const days=(start:string,end:string)=>valid(start)&&valid(end)?(Date.parse(end)-Date.parse(start))/86400000:NaN;
const linked=(row:any,n:number)=>row.n===n||list(row.pillars).some(id=>Number(id?.id??id)===n+1);
const fmt=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:6});

export type GrowthHint={n:number,label:string,revisit?:{lead:string,updated:string}};

// The profile date describes the pillar card, not a person's last effort.
// Reuse the planner's ranked snapshot so a current plan, scheduled action
// or recent linked activity always supersedes an older profile date.
function reviewCandidates(life:any,signals:Signal[]){
 if(!valid(life?.today)||signals.some(s=>s.priority>=3))return [];
 return list(life.pillars).flatMap(card=>{
  if(!visible(card)||card.parts?.card===0)return [];
  const n=Number(card.id)-1,updated=plain(card.updated),age=days(updated,life.today);
  if(!prompts[n]||!(age>=30)||signals.find(s=>s.index===n)?.priority!==0)return [];
  const folder=String(n+1).padStart(2,'0')+'-'+prompts[n][0].toLowerCase();
  if(card.folder!==folder)return [];
  return [{n,updated,age,folder}]
 }).sort((a,b)=>b.age-a.age)
}

// Recheck on paint. A later sync or a new task may make an invitation
// obsolete even if the owner hasn't opened it yet.
export function currentInvitation(hint:GrowthHint,life:any,signals:Signal[],hour:number){
 if(!hint.revisit)return true;
 return hour>=8&&hour<20&&reviewCandidates(life,signals).some(c=>c.n===hint.n&&c.updated===hint.revisit!.updated)
}

export async function goalInvitation(life:any,signals:Signal[],read:(path:string)=>Promise<any>):Promise<GrowthHint|null>{
 const candidates=reviewCandidates(life,signals);
 if(!candidates.length)return null;
 // Rotate across qualifying cards so the same one doesn't always win.
 // Only read a few candidate details on the existing daily check. The
 // actual goal text stays out of the greeting and the model context.
 const first=Math.floor(Date.parse(life.today)/86400000)%candidates.length;
 for(let i=0;i<Math.min(candidates.length,3);i++){
  const {n,updated,age,folder}=candidates[(first+i)%candidates.length];
  let detail;
  try{detail=await read('/api/vault/pillars/'+folder)}catch{continue}
  if(!visible(detail)||detail.id!==folder||detail.updated!==updated)continue;
  const goal=plain(detail.goals);
  if(!goal||/\([^)]*\b(?:mock|inferred)\b[^)]*\)|^(?:none|n\/a|unsure|tbd|skip|prefer not to say|[-–—.?]+)$/i.test(goal))continue;
  const pillar=prompts[n][0];
  return {n,label:pillar+' · Goal card updated '+age+' days ago',
   revisit:{updated,lead:'Your '+pillar+' card was last edited '+age+' days ago. Does this goal still fit, or would you change it?'}}
 }
 return null
}

// The planner shows local evidence, which can contain personal details. The
// conversation gets only the states below, never text copied from a record.
const facts={
 blocked:'A task is marked blocked.',
 overdue:'A dated task is still open after its planned day.',
 repeated:'Steps on different days in the past week are still open for the same plan.',
 overlap:'A timed task overlaps a calendar block on the displayed day.',
 crowded:'No open plan step is dated in the next seven days. The displayed day has at least six hours of timed events.',
 followUp:'The first action is marked done. A review is scheduled, with no further action linked before it.',
 reached:'The latest recorded result met the target.',
 ended:'The planned period has ended.',
 stalled:'The latest reading shows no improvement over the baseline.',
 review:'A planned review is due.',
 gap:'The plan has a target gap to test.',
 unplanned:'No open step is dated in the next seven days for this plan.',
 active:'A goal is active with a dated action in the next seven days.'
};
export function guideSignals(signals:Signal[]):string[]{
 const result:string[]=[],seen=new Set<number>(),tasks=new Set<number>();
 for(const s of [...signals].sort((a,b)=>b.priority-a.priority)){
  if(!s.kind||typeof s.kind!=='string'||!Object.hasOwn(facts,s.kind)||!Number.isInteger(s.index)||
     s.index<0||s.index>=prompts.length||seen.has(s.index))continue;
  if(typeof s.taskId==='number'){
   if(tasks.has(s.taskId))continue;
   tasks.add(s.taskId)
  }
  result.push(prompts[s.index][0]+' · '+facts[s.kind]);
  seen.add(s.index);
  if(result.length===3)break
 }
 return result
}

// planSlot orders intervals by start. Count the union, so overlapping
// meetings and mirrored events never make a day look fuller than it is.
function bookedMinutes(blocks:{start:number,end:number}[]){
 let total=0,end=0;
 for(const b of blocks){
  total+=Math.max(0,b.end-Math.max(b.start,end));
  end=Math.max(end,b.end)
 }
 return total
}

// Keep an initial gap distinct from an actual dated reading. Use the same
// monthly cash-flow check as the plan editor for goals without measurements.
function progress(index:number,plan:Plan,today:string){
 const {goal}=plan;
 const history=list(plan.history).map(v=>plain(v).split(' | ',2))
  .filter(([d,value])=>d>=plan.start&&days(d,today)>=0&&(value==='–'||amount(value)!==undefined))
  .sort(([a],[b])=>a.localeCompare(b));
 const last=history.filter(([,v])=>amount(v)!==undefined).at(-1);
 const check=history.at(-1)?.[0];
 const measure=short(plan.measure,32);
 const cash=[8,9].includes(index)&&/\bcash[ -]?flow\b/i.test(measure+' '+goal);
 const base=amount(plain(plan.from)),target=amount(plain(plan.to));
 const gap=cash?cashGap(goal):'';
 if(gap&&base===undefined&&target===undefined&&!last)return {check,cash,evidence:'Cash flow · '+gap};
 const current=last?amount(last[1]):base;
 if(base===undefined||target===undefined||current===undefined||base===target||![base,target,current].every(Number.isFinite))return {check};
 const display=(v:number)=>(gap?(/S\$/i.test(goal)?'S$':'$'):'')+fmt(v);
 const reached=target>base?current>=target:current<=target;
 const label=cash?(/cash[ -]?flow/i.test(measure)?measure:'Cash flow'):measure||'Progress';
 const evidence=label+' · baseline '+display(base)+(last?' · '+last[0]+' reading '+display(current):'')+' → target '+display(target)+
  (reached?'.':' · gap '+display(Math.abs(target-current))+'.');
 return {check,evidence,cash,reached,stalled:!!last&&(current-base)/(target-base)<=0}
}

export function strategySignals({life,seasons,strategies,book,events,today}:Snapshot):Signal[]{
 const day=localDates(life?.person?.timezone);
 const date=(value:unknown)=>typeof value==='string'?day(value):'';
 const plans=list(seasons).filter(s=>visible(s)&&plain(s.goal)&&valid(s.start));
 const tasks=list(book?.tasks).filter(t=>visible(t)&&typeof t.done==='boolean'&&plain(t.text)).map(t=>{
  const tags=list(t.tags).map(plain);
  const due=taskDay({...t,tags})||date(t.due)||(tags.includes('today')?today:'');
  return {...t,tags,due:valid(due)?due:''}
 });
 const activity=list(life?.activity).filter(a=>visible(a)&&
  ['checkin','weekly_review','pillar_review','task_done','capture','meeting','milestone'].includes(a.kind))
  .map(a=>({...a,day:date(a.ts)})).filter(a=>days(a.day,today)>=0).sort((a,b)=>b.day.localeCompare(a.day));
 const calendar=list(events).filter(v=>visible(v)&&!v.done&&v.transparency!=='transparent'&&v.busy!==false).map(v=>{
  const start=plain(v.start)||plain(v.time);
  const on=date(start)||date(v.date)||(!v.date&&life?.today===today&&/^\d\d:\d\d$/.test(start)?today:'');
  return {...v,on}
 }).filter(v=>days(today,v.on)>=0&&days(today,v.on)<7);
 // Compare explicit intervals only. planSlot's default duration is useful for
 // suggestions, but would create false conflicts when an event lacks an end.
 const blocks=(events:any[],tasks:any[])=>planSlot({events,tasks,day:today,zone:life?.person?.timezone,now:new Date(today),minutes:1}).blocks;
 const explicitEnd=(v:any)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end)||!!date(v.end)&&v.end.length>10||
  Number.isInteger(v.duration_minutes)&&v.duration_minutes>0&&v.duration_minutes<=1440;
 const busy=blocks(calendar.filter(v=>v.on===today&&!v.all_day&&(plain(v.start)||plain(v.time)).includes(':')&&explicitEnd(v)),[]);
 const crowded=bookedMinutes(busy)>=360;
 const byPillar=prompts.map(([pillar],index)=>{
  const season:Season|undefined=plans.find(s=>s.pillar===pillar);
  const strategy:StrategyPlan|undefined=list(strategies).find(s=>visible(s)&&s.index===index&&valid(s.start)&&plain(s.goal)&&s.days>0);
  // A separate plan never inherits a guided season's measurements.
  const plan:Plan|undefined=strategy&&(!season||strategy.start>=season.start)?
   {start:strategy.start,goal:strategy.goal,duration:strategy.days,tag:strategyTag(strategy),measure:strategy.metric,review:strategy.review}:
   season&&{...season,duration:season.weeks*7,cadence:season.review,review:undefined};
  const tagged=tasks.filter(t=>linked(t,index)||t.tags.includes(pillar.toLowerCase())||season?.tag&&t.tags.includes(season.tag)||
   t.tags.some((tag:string)=>tag.startsWith('strategy-'+pillar.toLowerCase()+'-')));
  const open=tagged.filter(t=>!t.done).sort((a,b)=>(a.due||'z').localeCompare(b.due||'z'));
  const week=open.filter(t=>days(today,t.due)>=0&&days(today,t.due)<7);
  return {pillar,index,plan,strategy,tagged,open,week}
 });
 const busiest=[...byPillar].sort((a,b)=>b.week.length-a.week.length)[0];
 return byPillar.map(({index,pillar,plan,strategy,tagged,open,week})=>{
  const [,title,question,action]=prompts[index];
  const signal=(priority:number,headline:string,evidence:string,q=question,a=action,kind?:Signal['kind']):Signal=>
   ({index,priority,headline,evidence,question:q,action:a,kind});
  const label=(t:any)=>short(t.text)||pillar+' task';
  const owned=plan?tagged.filter(t=>t.tags.includes(plan.tag)):[];
  const reviewTask=plan?.review&&strategy?owned.find(t=>t.text===reviewTitle(strategy)):undefined;
  const overdue=open.find(t=>t!==reviewTask&&days(t.due,today)>0);
  const blocked=open.find(t=>t.tags.includes('blocked')||t.status==='blocked'||t.blocked===true);
  if(blocked)return {...signal(6,'A step is blocked',label(blocked)+(blocked.due?' · planned for '+blocked.due:''),
   'Whose decision would unblock this, and what can you do without it?','Draft one specific request and set a follow-up date.','blocked'),taskId:blocked.id};
  if(overdue&&plan&&days(plan.start,today)<plan.duration){
   const missed=open.filter(t=>t!==reviewTask&&t.tags.includes(plan.tag)&&t.due>=plan.start&&days(t.due,today)>0&&days(t.due,today)<=7);
   const count=new Set(missed.map(t=>t.due)).size;
   if(count>=2)return {...signal(6,'Make the next step smaller',
    'Steps from '+count+' different days in the past week are still open for this plan.',
    'Is the step too big, or is another commitment taking its place?',
    'Check what’s already done. If the rest still matters, replace one step with a ten-minute start.','repeated'),taskId:missed[0].id}
  }
  if(overdue)return {...signal(6,'Still open after its planned date',label(overdue)+' · planned for '+overdue.due,
   'Would you still choose this today, or has something more important taken its place?','Mark it done if finished, choose a new time or drop it.','overdue'),taskId:overdue.id};
  const overlap=busy.length&&week.length&&blocks([],week.filter(t=>t.due===today)).find(t=>busy.some(b=>
   b.start<t.end&&b.end>t.start&&!(b.start===t.start&&b.end===t.end&&b.title.replace(/^Focus · /,'')===t.title)));
  if(overlap)return signal(5,'Two plans overlap', (short(overlap.title)||pillar+' task')+' overlaps a calendar block today.',
   'Which commitment needs this time most?','Keep one block and find another time for the other.','overlap');
  const recent=activity.filter(a=>linked(a,index));
  const review=recent.find(a=>a.kind==='weekly_review'||a.kind==='pillar_review');
  const planned=calendar.filter(v=>index===3||linked(v,index));
  if(plan){
   const age=days(plan.start,today),duration=plan.duration;
   const goal=short(plan.goal)||pillar+' goal';
   const result=progress(index,plan,today);
   const proof=(plan.review?duration+'-day plan · ':'')+(result.evidence||goal);
   if(age<0)return signal(1,'A goal is coming up',goal+' · starts '+plan.start);
   if(result.reached)return signal(2,'Your latest reading reached your target',proof,
    'What made the difference, and is it worth repeating?','Record what helped and decide whether to maintain the result.','reached');
   if(age>=duration)return signal(age-duration<7?3:1,'The planned period has ended',proof,
    'What changed by the end of the plan?','Record the result before deciding whether to renew the goal.',age-duration<7?'ended':undefined);
   if(result.stalled)return signal(5,'The reading hasn’t improved on the baseline',proof,
    'What would you change about the approach before repeating it?','Test one change this week and compare the same measure again.','stalled');
   const last=[plan.start,result.check,review?.day].filter(Boolean).sort().at(-1)!;
   const cadence=plan.cadence||'Weekly';
   const interval=cadence==='Daily'?1:cadence==='Monthly'?30:cadence==='Every two weeks'?14:7;
   const reviewDate=reviewTask?.due||plan.review;
   const reviewDue=reviewDate?reviewDate<=today&&last<reviewDate&&!reviewTask?.done:days(last,today)>=interval;
   // A checkpoint is an invitation, never an additional task. A rescheduled
   // review or recent result takes precedence over the default cadence.
   if(strategy&&duration===90&&plan.review&&age>=0){
    const checkpoint=[
     [1,'What will you measure before you begin?','Save your starting point and the result you want.'],
     [3,'What happened when you tried the first step?','Name one obstacle or one result.'],
     [7,'Which obstacle has cost you the most time?','Choose one change to test this week.'],
     [14,'What evidence would change your approach?','Compare the latest result with your baseline.'],
     [30,'What has changed in the first month?','Compare the result with the first milestone.'],
     [60,'Which assumption needs another look?','Keep, change or drop one part of the plan.'],
     [90,'What changed over these ninety days?','Capture the outcome before you renew this plan.']
    ] as const;
    const point=checkpoint.find(([d])=>age+1===d);
    const moved=reviewTask?.due&&reviewTask.due!==strategy.review&&reviewTask.due>today;
    if(point&&!(result.cash&&age===0)&&!moved&&review?.day!==today&&result.check!==today&&!(reviewTask?.done&&reviewTask.due===today)){
     const completed=owned.filter(t=>t.done&&t!==reviewTask).length;
     const metric=index===9?'your private measure':short(strategy.metric,68);
     return signal(4,pillar+' · Day '+point[0]+' of 90',metric+' · '+completed+' linked steps marked done. Outcomes need a separate check.',point[1],point[2],'review')
    }
   }
   if(reviewDue){
    const prior=owned.filter(t=>t!==reviewTask&&t.due>=last&&t.due<today);
    const summary=prior.length?'Steps planned since '+last+' · '+prior.filter(t=>t.done).length+' of '+prior.length+' marked done.':
     days(last,today)+' days since '+(last===plan.start?'the start':'the last check-in')+'.';
    return signal(4,'Time to review the plan',proof+' · '+summary,
     'What changed since then, and which step is worth repeating?','Record one result and decide what to keep, change or stop.','review')
   }
   const step=week.find(t=>t!==reviewTask&&t.tags.includes(plan.tag));
   const missing=validBook(book)&&!step&&!planned.some(v=>linked(v,index));
   if(missing&&strategy&&reviewTask&&!reviewTask.done&&days(today,reviewTask.due)>0&&days(today,reviewTask.due)<=7&&
     owned.some(t=>t.done&&t.text===strategy.step&&days(t.due,today)>0)&&
     !owned.some(t=>!t.done&&t!==reviewTask&&(!t.due||t.due<=reviewTask.due))){
    return signal(4,'What did the first step tell you?',
     'Your first action is marked done. The next linked task is your review on '+reviewTask.due+'.',
     'Do you need one more test before the review, or is it worth waiting for the result?',
     'Capture what changed. Only schedule another step if it would change your decision.','followUp')
   }
   if(result.cash)return signal(4,'Test the cash flow gap',proof,
    'Which payments could actually clear in time, after costs?','List expected receipts and outflows by date. Check the largest uncertainty first.','gap');
   if(missing){
    if(crowded&&week.every(t=>t===reviewTask))return signal(3,'Make room before adding another task',
     'Today’s calendar shows at least six hours of events. No open step is dated for this plan in the next seven days.',
     'Would you shorten a commitment to make room for '+pillar+', or choose a quieter day?',
     'Check the calendar before choosing a short first step.','crowded');
    const trade=busiest.index!==index&&busiest.week.length>=2?busiest:null;
    return signal(3,'No open step dated for the next seven days',proof+(trade?' · '+trade.week.length+' open steps planned for '+trade.pillar+'.':''),
     trade?'Would you move one '+trade.pillar+' step to make space for '+pillar+', or leave that split as it is?':'What is the smallest action that would move this goal forward?',
     'Choose one step you can finish in a sitting and give it a date.','unplanned')
   }
   if(result.evidence)return signal(3,'Check the gap to your target',proof,
    'What would you expect to see if the next step works?','Choose one result to check after the next step.','gap');
   return signal(2,'A goal in progress',goal+(step?' · '+label(step)+' on '+step.due:''),question,action,step?'active':undefined)
  }
  if(open.length)return signal(week.length?2:1,week.length?'A step on your list':'An open commitment',label(open[0])+(open[0].due?' · '+open[0].due:''));
  if(planned.length)return signal(1,'On your calendar',planned.length+' event'+(planned.length===1?'':'s')+' planned in the next seven days.');
  if(recent.length&&days(recent[0].day,today)<30)return signal(1,title,(recent[0]===review?'Review':'Activity')+' recorded on '+recent[0].day+'.');
  if(tagged.length)return signal(1,'A finished step',label(tagged[0])+' · marked done.');
  return signal(0,title,'')
 }).sort((a,b)=>b.priority-a.priority)
}
