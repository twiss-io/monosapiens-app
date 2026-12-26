import {localDates} from './dailyInsight';

// These are patterns in the owner's descriptions, never estimates of ability.
type Skill=[label:string,match:RegExp,experiment:string];
export const skills:Partial<Record<number,Skill[]>>={
 1:[
  ['Values',/\b(?:my values?|personal values?|stood for)\b/i,'Name the value behind one choice you made today.'],
  ['Vision',/\b(?:my vision|life vision|north star|long.term vision)\b/i,'Name one thing you want your calendar to reflect.'],
  ['Boundaries',/\b(?:boundaries|set a boundary|said no|saying no)\b/i,'Rehearse a kind way to decline one request.'],
  ['Reflection',/\b(?:journal(?:led|ed|ling|ing)?|reflect(?:ed|ion|ing)?)\b/i,'Look back at one decision you would make again.'],
  ['Confidence',/\b(?:confidence|spoke up|speaking up|self.doubt)\b/i,'Practise stating your view before hearing the room.'],
  ['Habits',/\b(?:habit|morning routine|evening routine|daily routine)s?\b/i,'Pair a small change with something you already do.']
 ],
 2:[
  ['Strength',/\b(?:strength|weights?|lifting|lifted|squats?|gym|push.?ups?|deadlift\w*)\b/i,'Choose one familiar movement to practise.'],
  ['Endurance',/\b(?:cardio|stamina|endurance|swam|swimming|running|ran \d+(?:\.\d+)?\s*(?:km|k|kilometres?|kilometers?|miles?|mi|metres?|meters?|m|minutes?|mins?)|walked|jog\w*|cycling|cycled)\b/i,'Compare how a familiar walk feels this week.'],
  ['Mobility',/\b(?:mobility|stretch\w*|yoga|flexibility)\b/i,'Make space for a familiar mobility routine.'],
  ['Recovery',/\b(?:rest day|recovery|rested|rest break|unplugged)\b/i,'Leave a little recovery time between commitments.'],
  ['Sleep',/\b(?:slept|sleep|bedtime|wind.down)\b/i,'Choose an evening you want to keep free.'],
  ['Nutrition',/\b(?:nutrition|meal prep|healthy meals?|balanced meals?|hydration)\b/i,'Make time for an unhurried meal.']
 ],
 3:[
  ['Focus',/\b(?:deep work|focus(?:ed|sed)? (?:time|block|session|work)|distractions?|uninterrupted)\b/i,'Pick one task and protect a short block for it.'],
  ['Planning',/\b(?:time.block\w*|planned my (?:week|day)|weekly plan|day plan|calendar review)\b/i,'Choose one outcome before filling your next block.'],
  ['Priorities',/\b(?:prioriti[sz]\w*|top priorit\w*|first things first)\b/i,'Decide what can wait until tomorrow.'],
  ['Boundaries',/\b(?:meeting.free|after hours|worked late|overtime|back.to.back|boundaries)\b/i,'Pick one finish time you would like to protect.'],
  ['Delegation',/\b(?:delegat\w+|handed (?:off|over)|handoff\w*)\b/i,'Choose one recurring commitment someone else could own.'],
  ['Systems',/\b(?:automat(?:ed|ion|ing)|workflow\w*|time audit|batched)\b/i,'Try batching a recurring piece of admin.']
 ],
 5:[
  ['Reading',/\b(?:read|reading|books?|chapter\w*|articles?)\b/i,'Choose one idea from your last read to test.'],
  ['Recall',/\b(?:recall\w*|retrieval|flashcards?|spaced repetition|memory practice)\b/i,'Recall the key idea without opening your notes.'],
  ['Practice',/\b(?:practi[cs]\w*|drills?|rehears\w*)\b/i,'Try one small exercise using the new skill.'],
  ['Teaching',/\b(?:taught|teach\w*|explained|mentored)\b/i,'Explain the idea in plain language to someone else.'],
  ['Thinking',/\b(?:mental model\w*|critical thinking|reasoning|first principles|assumptions?)\b/i,'Test one assumption against contrary evidence.'],
  ['Application',/\b(?:applied|put .{1,36}into practice|tried .{0,28}in (?:a|my|the)|used .{0,30}(?:lesson|technique|from))\b/i,'Use one lesson in a real decision.']
 ],
 6:[
  ['Delegation',/\b(?:delegat\w+|handed (?:off|over)|handoffs?|decision rights|took (?:back|over)|take (?:back|over)|stepped (?:back|in)|micromanag\w+|team ran|team led)\b/i,'Give one decision to someone else and agree when to bring it back to you.'],
  ['Leadership',/\b(?:leadership|led (?:my|a|the|our)|team lead|coached|mentored|managed (?:the|a|my) team|gave feedback)\b/i,'Ask your team which decision needs more clarity.'],
  ['Negotiation',/\b(?:negotiat\w+|deal terms|term sheet\w*|counteroffer\w*|counter.offer\w*)\b/i,'Rehearse how you would respond to a counteroffer.'],
  ['Strategy',/\b(?:strategy|strategic|positioning|business model|market entry|roadmap)\b/i,'Test one assumption behind the strategy with a customer.'],
  ['Sales',/\b(?:sales|pitched|pitching|prospect\w*|closed (?:a|the|my|two|three|\d+) deals?|discovery call\w*)\b/i,'Try one new question in a customer conversation.'],
  ['Execution',/\b(?:deliver\w*|shipped|launch\w*|operational|execution|rollout|milestone)\b/i,'Define what finished looks like for one project.']
 ],
 9:[
  ['Cash flow',/\b(?:cash ?flow|burn rate|runway|cash position|expenses?)\b/i,'Compare actual cash flow with your last forecast.'],
  ['Budgeting',/\b(?:budgets?|budgeting|spending|budgeted)\b/i,'Review one difference between planned and actual spending.'],
  ['Saving',/\b(?:saving\w*|saved (?:money|[$£€]|\d+)|emergency fund)\b/i,'Compare a savings intention with what actually happened.'],
  ['Investing',/\b(?:investing|investments?|portfolio|invested|capital allocation)\b/i,'Write down the reasoning behind a past decision.'],
  ['Risk',/\b(?:financial risk|risk management|insurance|exposure|diversification)\b/i,'List one assumption worth checking with an adviser.'],
  ['Income',/\b(?:income|revenue|earnings|salary|profit margin)\b/i,'Compare two income sources and the time they took.']
 ]
};
export const stages=['Learning','Practice','Applied','Repeated'];
export type Source={source:string,text:string,day:string,kind:'chat'|'completed'|'note'|'lesson'|'check'|'event',action?:string};
export type Observation=Source & {id:string,level:number,friction:boolean};
export type Prefs={goals:Record<string,number>,omitted:string[],quiet:string[]};
export type Axis={label:string,start:number|null,now:number|null,goal:number|null,rows:Observation[],omitted:Observation[],practice:string,challenge?:Challenge};
export type Challenge={id:string,prompt:string,why:string,proof:Observation[]};
export const hasGrowth=(n:number)=>!!skills[n];
export const list=(x:any):any[]=>Array.isArray(x)?x:[];
const clean=(text:unknown)=>typeof text==='string'?text.replace(/\s+/g,' ').trim():'';
const civil=(s:string)=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export const age=(today:string,day:string)=>civil(day)&&civil(today)?(Date.parse(today)-Date.parse(day))/86400000:Infinity;
export function dateReader(life:any){
 const day=localDates(life?.person?.timezone);
 return (v:unknown)=>{
  if(typeof v==='number'||typeof v==='string'&&/^\d{10}(?:\.\d+)?$|^\d{13}$/.test(v)){
   const d=new Date(+v*(+v<1e11?1000:1));return Number.isFinite(d.getTime())?day(d):'';
  }
  return typeof v==='string'?day(v):''
 }
}
// Opaque, per-profile local preference keys. Never put the text of an
// observation, a person's name or a vault location into web storage.
export function fingerprint(value:string){
 let a=2166136261,b=5381;
 for(let i=0;i<value.length;i++){a=Math.imul(a^value.charCodeAt(i),16777619);b=Math.imul(b,33)^value.charCodeAt(i)}
 return (a>>>0).toString(36)+'-'+(b>>>0).toString(36)
}
export function preferences(life:any,n:number){
 const owner=life?.person?.id||life?.person?.alias;
 const key=owner?'ms.growth.v1.'+fingerprint(JSON.stringify([life?.vault,owner,n])):'';
 let v:any;
 try{if(key)v=JSON.parse(localStorage.getItem(key)||'null')}catch{}
 const ids=(items:unknown)=>list(items).filter(k=>typeof k==='string'&&/^[a-z0-9-]{1,24}$/.test(k)).slice(-120);
 const prefs:Prefs={goals:{},omitted:ids(v?.omitted),quiet:ids(v?.quiet)};
 skills[n]?.forEach((_,i)=>{if([1,2,3,4].includes(v?.goals?.[i]))prefs.goals[i]=v.goals[i]});
 return {prefs,save:()=>{
  prefs.omitted=ids(prefs.omitted);prefs.quiet=ids(prefs.quiet);
  if(key)try{localStorage.setItem(key,JSON.stringify(prefs));return true}catch{}
  return false
 }}
}

export function collect(life:any,n:number,messages:any[],tasks:any[]):Source[]{
 const day=dateReader(life),out:Source[]=[];
 for(const m of list(messages).slice(-400)){
  if(m?.role!=='user'||m.unconfirmed||m.hidden||typeof m.content!=='string'||m.content.length>1800)continue;
  const date=day(m.ts);
  if(!date||age(life.today,date)<0||age(life.today,date)>=90)continue;
  for(const sentence of m.content.split(/(?<=[.!?])\s+|\n+/).slice(0,8)){
   const text=clean(sentence);
   if(text.length>300||!/^((?:today|yesterday|this (?:week|morning|evening)|on \w+|last \w+)[, ]+)?(?:i\b|i['’]ve\b|my (?:team|manager|colleague)\b|we\b)/i.test(text))continue;
   out.push({text,day:date,kind:'chat',source:m.via==='voice'?'Voice':'Main chat'})
  }
 }
 for(const a of list(life.activity)){
  if(!list(a?.pillars).some(p=>Number(p)===n+1)||a.unconfirmed||a.hidden||
   !['checkin','weekly_review','meeting','pillar_review','task_done','capture','milestone'].includes(a.kind))continue;
  const text=clean(a.note);
  if(text&&text.length<=300)out.push({text,day:day(a.ts),kind:'note',source:'Pillar activity'})
 }
 for(const task of list(tasks)){
  if(task?.done!==true||task.unconfirmed||task.hidden||typeof task.text!=='string')continue;
  // on-YYYY-MM-DD tags and meetings are intentions. Only an actual
  // completion timestamp can place a task on a dated evidence timeline.
  out.push({text:clean(task.text).slice(0,280),day:day(task.completed_at||task.done_at),kind:'completed',source:'Completed task'})
 }
 return out
}

const intention=/\?|\b(?:will|would|could|should|want|wanted|need|plan to|planning to|going to|hope|wish|try to|tomorrow|next week|maybe|if|suppose|imagine|example|pretend|never|not|no longer|almost|didn['’]?t|haven['’]?t|wasn['’]?t|hasn['’]?t|couldn['’]?t|can['’]?t|don['’]?t|failed to|forgot to|skipped|cancelled|canceled|instead of|about to)\b|['’]ll\b/i;
const reading=/\b(?:read|studied|learnt|learned|watched|listened to|finished (?:a |the )?(?:course|book)|took a course)\b/i;
const rehearsed=/\b(?:practi[cs]ed|rehearsed|trained|role.played|simulated|did (?:a |my )?(?:drill|exercise|workout)|worked on|tried)\b/i;
const applied=/\b(?:applied|put .{1,40}into practice|used|did|made|taught|started|finished|completed|implemented|ran|swam|slept|walked|lifted|worked out|went to|cycled|stretched|rested|took|handed|delegated|led|stepped|approved|gave|let|negotiated|closed|pitched|signed|shipped|launched|delivered|managed|coached|mentored|tried .{1,60}with|saved|invested|reviewed|analysed|analyzed|budgeted|tracked|paid|prioriti[sz]ed|planned my|protected|blocked|journal[l]?ed|reflected|spoke up|said no|set|wrote|built|created|automated|explained|recalled|prepared|cooked|ate)\b/i;
function classify(n:number,i:number,row:Source){
 const {text,kind}=row;
 if(kind==='check')return 2;
 if(kind==='lesson')return 1;
 if(intention.test(text)||/["“”]|https?:|(?:she|he|they|friend|client|colleague) (?:said|told|asked|did|ran|used)|\b(?:said(?! no\b)|told me|asked|dreamt|thought about|considered|discussed|talked about)\b/i.test(text))return 0;
 if(reading.test(text)||kind==='completed'&&/^(?:study|watch|learn|listen to)\b/i.test(text))return 1;
 if(rehearsed.test(text)||kind==='completed'&&/^(?:practi[cs]e|train|rehearse)\b/i.test(text))return 2;
 if(n===6&&/\b(?:took (?:back|over)|take (?:back|over)|stepped in|micromanaged)\b/i.test(text))
  return i===0&&/\b(?:sales|project|manager|team|approv\w+|client|work|staff|decisions?|review|meeting|discount|hire|hiring|deal|delegat\w+|responsibilit\w+|budget|employee|proposal|task)\b/i.test(text)?-1:0;
 if(n===3&&i===3&&/\b(?:worked late|worked overtime|had back.to.back)\b/i.test(text))return -1;
 if(kind==='completed')return 2;
 if(kind==='event'||applied.test(text))return 3;
 return 0
}

function challenge(n:number,i:number,label:string,rows:Observation[]):Challenge|undefined{
 const friction=rows.filter(r=>r.friction),used=rows.filter(r=>r.level>=3),learned=rows.filter(r=>r.level===1);
 const unique=(a:Observation[])=>a.filter((x,j)=>x.day&&a.findIndex(y=>y.day===x.day)===j);
 const blockers=unique(friction.filter(r=>!used.length||r.day>used[0].day));
 const attempt=unique(learned);
 const prompt=n===6&&i===0?'Did the team need your call, or did a decision come back that they could own?':'Which commitment could you move to protect a finish time?';
 const stuck=blockers.length>=2;
 const proof=(stuck?blockers:attempt).slice(0,2);
 if(!stuck&&(attempt.length<2||rows.some(r=>r.level>1)))return;
 return {id:fingerprint(n+'/'+i+'/'+proof.map(r=>r.id).join('/')),proof,
  prompt:stuck?prompt:'Where have you tried this outside a lesson?',
  why:stuck?(n===6?'You mentioned stepping back in on two different days. Both could have been necessary.':'You mentioned late work or back-to-back commitments on two different days.'):
   'You mentioned learning about '+label.toLowerCase()+' on two days. I haven’t seen an example of using it here yet.'}
}
export function analyse(n:number,rows:Source[],today:string,days:number,prefs:Prefs):Axis[]{
 return (skills[n]||[]).map(([label,match,practice],i)=>{
  const seen=new Set<string>(),accepted:Observation[]=[],omitted:Observation[]=[];
  for(const r of rows){
   if(!r.text||!match.test(r.text)||r.day&&(age(today,r.day)<0||age(today,r.day)>=days))continue;
   const value=classify(n,i,r);if(!value)continue;
   const id=fingerprint(r.day+' '+r.text.toLowerCase().replace(/[\s.!?]+$/,''));
   if(seen.has(id))continue;
   seen.add(id);
   (prefs.omitted.includes(id)?omitted:accepted).push({...r,id,level:Math.max(0,value),friction:value<0})
  }
  accepted.sort((a,b)=>b.day.localeCompare(a.day));
  const dated=accepted.filter(r=>r.day);
  const active=dated.filter(r=>r.level);
  const start=active.at(-1)?.level||null;
  const highest=active.reduce((level,r)=>Math.max(level,r.level),0);
  const now=new Set(active.filter(r=>r.level>=3).map(r=>r.day)).size>=2?4:highest||null;
  const idea=challenge(n,i,label,dated);
  return {label,start,now,goal:prefs.goals[i]||null,practice,rows:accepted,omitted,
   challenge:idea&&!prefs.quiet.includes(idea.id)?idea:undefined}
 })
}
