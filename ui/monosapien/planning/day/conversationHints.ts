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

import type {TimeChoice} from './coachTime';
type Rhythm={minutes?:number,window?:'Morning'|'Afternoon'|'Evening'|'Any time',weeks?:1|4|8|12,count?:1|2|3};
const numbers:Record<string,number>={one:1,once:1,two:2,twice:2,three:3,thrice:3,four:4,five:5,eight:8,ten:10,twelve:12,fifteen:15,twenty:20,'twenty five':25,thirty:30,forty:40,'forty five':45,sixty:60,ninety:90};
const number=(s:string)=>numbers[s]??Number(s);
const one=<T>(values:T[])=>new Set(values).size===1?values[0]:undefined;

export function rhythmHint(text:string):Rhythm{
 const s=tidy(text.toLowerCase().replace(/[‑–-]/g,' ')),hint:Rhythm={};
 if(/\b(?:not|never|except|avoid|can['’]?t|cannot|either|or|no)\b|\d\s*[-–/]\s*\d/.test(text.toLowerCase().replace(/\b\d{4}-\d\d-\d\d\b/g,'')))return hint;
 const minutes=one(durations(s));
 const weeks=one(Array.from(s.matchAll(/(?<![\w.])(\d+|one|four|eight|twelve)\s*(?:weeks?|wks?)\b/g),m=>number(m[1])));
 const count=one(Array.from(s.matchAll(/(?<![\w.])(\d+|once|twice|thrice|one|two|three)\s*(?:times?|sessions?|days?|mornings?|afternoons?|evenings?|x|×)?\s*(?:(?:a|each|per|every)\s+week|weekly|\/week)\b/g),m=>number(m[1])));
 const slot=one(Array.from(s.matchAll(/\b(morning|afternoon|evening)s?\b|\b(any ?time)\b/g),m=>m[2]?'Any time':m[1]));
 if(minutes&&Number.isInteger(minutes)&&minutes>0&&minutes<=120)hint.minutes=minutes;
 if(weeks===1||weeks===4||weeks===8||weeks===12)hint.weeks=weeks;
 if(count===1||count===2||count===3)hint.count=count;
 if(slot)hint.window=slot==='morning'?'Morning':slot==='afternoon'?'Afternoon':slot==='evening'?'Evening':'Any time';
 return hint
}

function durations(s:string){
 return Array.from(s.matchAll(/(?<![\w.])(\d+|five|ten|fifteen|twenty five|twenty|thirty|forty five|forty|sixty|ninety)\s*(?:minutes?|mins?|m)\b|\b(half an?|an?|one|two|\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/g),
  m=>m[2]?m[2].startsWith('half')?30:/^an?$/.test(m[2])?60:number(m[2])*60:number(m[1]))
}
export type Preference=TimeChoice&{day?:string,clarify?:string};
const weekdays=['sun','mon','tue','wed','thu','fri','sat'];
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const plus=(day:string,days:number)=>new Date(Date.parse(day+'T00:00Z')+days*86400000).toISOString().slice(0,10);
const pad=(n:number)=>String(n).padStart(2,'0');
// Parsed day and clock are civil values in the profile zone. Keep ambiguous
// schedules out of the automatic path, including negative and compound requests.
export function timePreference(text:string,today:string):Preference{
 const s=tidy(text.toLowerCase().replace(/(\d)\s*([ap])\.m\.?/g,'$1$2m'));
 const p:Preference={};
 const confirm='I want to get the timing right. Choose the first date, time and length.';
 if(/\b(?:not|never|except|avoid|can['’]?t|cannot|either|or|no|weekends?|weekdays?|tonight|tonite|night|nights|lunch|dinner|sunrise|sunset|midnight|next week|every other|between|utc|gmt|[ecmp][ds]t|[bihs]st|sgt|[a-z]+\s+time zone)\b|\d\s*\/\s*\d|\d\s*[-–]\s*\d{1,2}\b(?!-\d)/.test(s.replace(/\b\d{4}-\d\d-\d\d\b/g,'')))p.clarify=confirm;
 const hints=rhythmHint(s.replace(/\b\d{4}-\d\d-\d\d\b/g,''));
 if(/\b(?:excluding|without|apart from|unless|besides|outside|only after work)\s+(?:the\s+)?(?:sun|mon|tue|wed|thu|fri|sat|morn|after|even|week)|\b(?:sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|today|tomorrow)s?\s+\d{1,2}\b(?![:.]\d|\s*(?:am|pm|minutes?|mins?|hours?|hrs?)\b)/.test(s))p.clarify=confirm;
 if(/\b(twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](one|two|three|four|five|six|seven|eight|nine)\s+min/.test(s)&&
    !/\b(?:twenty|forty)[ -]five\s+min/.test(s))p.clarify=confirm;
 if(durations(s.replace(/[‑–-]/g,' ')).length&&!hints.minutes||/\b(?:quarter|half|several|few) (?:of )?(?:an? )?hours?\b/.test(s)&&!hints.minutes)
  p.clarify='Choose one session between 1 and 120 minutes.';
 if(/\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s*-?\s*(?:weeks?|wks?)\b/.test(s)&&!hints.weeks||
    /\b(?:\d+|four|five|six|seven)\s*(?:times?|sessions?|days?|x|×)\s*(?:(?:a|each|per|every) week|weekly|\/week)\b/.test(s)&&!hints.count)
  p.clarify='I can start with one session. Pick its date and time, and we can plan the rest later.';
 const dates:string[]=s.match(/\b(?:today|tomorrow|(?:sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)s?|\d{4}-\d\d-\d\d)\b/g)||[];
 const dateWords=s.match(/\b(?:(\d\d?)(?:st|nd|rd|th)?\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b(?:\s+(\d\d?)(?:st|nd|rd|th)?\b)?(?:,?\s+(\d{4})\b)?/);
 if(dateWords&&(dateWords[1]||dateWords[3])){
  const md='-'+pad(months.indexOf(dateWords[2].slice(0,3))+1)+'-'+pad(Number(dateWords[1]||dateWords[3]));
  const year=dateWords[4]||String(+today.slice(0,4)+(md<today.slice(4)?1:0));
  dates.push(year+md)
 }
 if(dates.length>1||/\b(?:morning|evening|afternoon)s?\b/.test(s)&&!hints.window)p.clarify=confirm;
 if(dates.length===1){
  const date=dates[0];
  if(/^\d/.test(date)){
   if(!Number.isFinite(Date.parse(date))||plus(date,0)!==date||date<today)p.clarify='Choose a date starting today.';
   else p.day=date
  }else if(date==='today'||date==='tomorrow')p.day=plus(today,date==='today'?0:1);
  else{
   const distance=(weekdays.indexOf(date.slice(0,3))-new Date(today+'T00:00Z').getUTCDay()+7)%7;
   p.day=plus(today,distance||(/\bnext\b/.test(s)?7:0))
  }
 }
 const clocks=Array.from(s.matchAll(/\b(?:(after|before|at|from|by|around)\s+)?(?:(\d{1,2})(?::(\d\d))?\s*([ap]m)|(\d{1,2}):(\d\d)|noon)\b/g));
 if(clocks.length>1||/\b(?:at|after|before|around|from)\s+(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d{1,4})(?!\d)(?![:.]\d|\s*(?:am|pm|minutes?|mins?|hours?|hrs?)\b)\b/.test(s))p.clarify=confirm;
 if(clocks.length===1){
  const [,relation,h,m,meridiem,h24,m24]=clocks[0];
  const hour=h?+h%12+(meridiem==='pm'?12:0):h24?+h24:12;
  const minute=Number(m||m24||0),time=hour*60+minute;
  if(hour>23||minute>59||h&&(+h<1||+h>12)||relation==='by')p.clarify=confirm;
  else if(relation==='after')p.after=time+1;
  else if(relation==='before')p.before=time;
  else p.at=pad(hour)+':'+pad(minute)
 }
 return p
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
