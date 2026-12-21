// Suggestions for an editable draft. Nothing here saves, schedules or sends.
import {matchPillar} from './seasonPlan';
const pillars=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const tidy=(s:string)=>s.replace(/\s+/g,' ').trim();
const intro=/^(?:i\s+(?:want|need|plan|hope|aim)\s+to|i['’]d\s+(?:like|love)\s+to|my goal is to)\s+/i;
const actions=new Set(('achieve apply be become build call change complete cook create cut do earn eat exercise '+
 'find finish focus get give go grow help improve increase invest keep land launch learn lose make meet move '+
 'pay plan play practise practice pray publish read reconnect record reduce run save sell ship sleep speak '+
 'spend start stop study swim take train travel try visit volunteer walk work write').split(' '));
function beginsGoal(s:string){
 const start=s.toLowerCase().replace(/^(?:(?:also|then|to)\s+)*/,'');
 return intro.test(start)||actions.has(start.match(/^\w+/)?.[0]||'')
}

export function splitGoals(text:string):{goal:string,pillar:string}[]{
 const goals:string[]=[];
 for(const line of text.split(/[;\n•]+/)){
  // Require another action after a soft boundary. A list of people, a
  // thousands separator or an explanation belongs to the previous goal.
  const words=tidy(line).replace(/^(?:[-*]|\d+[.)])\s+/,'').split(/(,\s*(?:and\s+)?|\s+(?:and|plus|&)\s+|[.!?]\s+)/i);
  let current=words[0];
  for(let i=1;i<words.length;i+=2){
   const next=words[i+1];
   if(current&&next&&beginsGoal(next)){
    goals.push(current);current=next
   }else current+=words[i]+next
  }
  goals.push(current)
 }
 return goals.map(s=>tidy(s).replace(intro,'').replace(/[.!?,]+$/,'').trim()).filter(Boolean).map(goal=>{
  const pillar=targetHint(goal).measure?'Finance':pillars[matchPillar(goal)];
  return {goal,pillar}
 })
}

type Rhythm={minutes?:15|25|45|60,window?:'Morning'|'Afternoon'|'Evening'|'Any time',weeks?:4|8|12,count?:1|2|3};
const numbers:Record<string,number>={one:1,once:1,two:2,twice:2,three:3,thrice:3,four:4,eight:8,twelve:12,fifteen:15,'twenty five':25,'forty five':45,sixty:60};
const number=(s:string)=>numbers[s]??Number(s);
const one=<T>(values:T[])=>new Set(values).size===1?values[0]:undefined;

export function rhythmHint(text:string):Rhythm{
 const s=tidy(text.toLowerCase().replace(/[‑–-]/g,' ')),hint:Rhythm={};
 if(/\b(?:not|never|except|avoid|can['’]?t|cannot|either|or|no)\b|\d\s*[-–/]\s*\d/.test(text.toLowerCase()))return hint;
 const minutes=one(Array.from(s.matchAll(/(?<![\w.])(\d+|fifteen|twenty five|forty five|sixty)\s*(?:minutes?|mins?)\b|\b(an?|one|1) hour\b/g),m=>m[2]?60:number(m[1])));
 const weeks=one(Array.from(s.matchAll(/(?<![\w.])(\d+|four|eight|twelve)\s*(?:weeks?|wks?)\b/g),m=>number(m[1])));
 const count=one(Array.from(s.matchAll(/(?<![\w.])(\d+|once|twice|thrice|one|two|three)\s*(?:times?|sessions?|days?|mornings?|afternoons?|evenings?|x|×)?\s*(?:(?:a|each|per|every)\s+week|weekly|\/week)\b/g),m=>number(m[1])));
 const slot=one(Array.from(s.matchAll(/\b(morning|afternoon|evening)s?\b|\b(any ?time)\b/g),m=>m[2]?'Any time':m[1]));
 if(minutes===15||minutes===25||minutes===45||minutes===60)hint.minutes=minutes;
 if(weeks===4||weeks===8||weeks===12)hint.weeks=weeks;
 if(count===1||count===2||count===3)hint.count=count;
 if(slot)hint.window=slot==='morning'?'Morning':slot==='afternoon'?'Afternoon':slot==='evening'?'Evening':'Any time';
 return hint
}

type Target={from?:string,to?:string,rate?:string,measure?:string};
const currency:Record<string,string>={'s$':'SGD','us$':'USD','£':'GBP','€':'EUR',rm:'MYR'};
function amountRole(before:string,after:string){
 if(/^(?:recurring\s+)?(?:per|each|a|\/)\s*(?:signed\s+|paying\s+|new\s+)?(?:sale|client|deal|customer)\b/.test(after))return 'rate';
 if(/^(?:today|currently|right now|at present)\b/.test(after))return 'from';
 // "I earn" describes the baseline, but the short goal "earn" is a target.
 if(/\b(?:from|currently|today|right now|(?:i|we|currently|now) (?:make|earn)|earning|start(?:ing)? at|current (?:income|revenue|salary|profit) (?:is|of))$/.test(before))return 'from';
 if(!before||/\b(?:to|want|target|reach|goal|aim for|target of|goal is|goal of|target is|want to earn|to earn|to make)$/.test(before)||/^(?:earn|make)$/.test(before))return 'to'
}
export function targetHint(text:string):Target{
 const s=tidy(text).toLowerCase();
 if(!/(?:\b(?:monthly|(?:per|a|each|every)\s+month)\b|\/\s*month\b)/.test(s))return {};
 // Never convert time periods or guess an exchange rate. Bare "$" leaves
 // the currency unspecified. A running distance, budget or expense is not income.
 if(/\b(?:annual\w*|yearly|weekly|daily|(?:per|a|each|every)\s+(?:year|day|week)|save|saving\w*|spend\w*|costs?|rent|budget|debt|expenses?|invest\w*|followers?|views?|run|running|steps|subscribers?|not|instead|or|between)\b|\/(?:yr|year|week|day)\b/.test(s))return {};
 const income=/\b(?:income|earn\w*|make|salary|revenue|profit|take.home|pay)\b/.test(s);
 const amounts=Array.from(s.matchAll(/(?<![\w.,+-])(sgd|usd|eur|gbp|myr|us\$|s\$|rm|[$£€])?\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?\s*(k|m)?(?![\w]|[.,]\d)/g));
 if(!amounts.length||(!income&&!amounts.some(m=>m[1]||m[4])))return {};
 const codes=Array.from(s.matchAll(/\b(sgd|usd|eur|gbp|myr|rm)(?=\b|\d)|us\$|s\$|£|€/g),m=>currency[m[0]]||m[0].toUpperCase());
 if(new Set(codes).size>1)return {};
 const hint:Target={};
 for(const m of amounts){
  const before=s.slice(0,m.index).trimEnd(),after=s.slice(m.index!+m[0].length).trimStart();
  if(/^(?:days?|weeks?|months?|years?|hours?|mins?|minutes?|clients?|sales?|deals?)\b/.test(after))continue;
  if(after.startsWith('%'))return {};
  const value=Number(m[2].replaceAll(',','')+(m[3]||''))*(m[4]==='k'?1000:m[4]==='m'?1e6:1);
  if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER)return {};
  const key=amountRole(before,after);
  if(!key||hint[key]!==undefined&&hint[key]!==String(value))return {};
  hint[key]=String(value)
 }
 if(!hint.to&&!hint.from)return {};
 const label=/\brevenue\b/.test(s)?'revenue':/\bprofit\b/.test(s)?'profit':'income';
 hint.measure='Monthly '+label+(codes.length?' in '+codes[0]:'');
 return hint
}
