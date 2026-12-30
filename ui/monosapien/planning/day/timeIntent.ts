import {rhythmHint,timePreference} from './conversationHints';
import type {TimeChoice} from './coachTime';

export type TimeDraft=TimeChoice&{title:string,minutes:number,day?:string,window?:string};
const tidy=(s:string)=>s.replace(/(\d)\s*([ap])\.m\.?/gi,'$1$2m').replace(/[,\s]+/g,' ').trim().replace(/[.!?]+$/,'').replace(/ please$/i,'');
const prefix=/^(?:(?:can|could|would|will) you |please |help me |let['’]s |i (?:need|want|would like) to |i['’]d like to )+/i;
const duration=/^(?:a quarter of an hour|half (?:an? )?hour|(?:an?|one|two|\d+(?:\.\d+)?)\s*(?:hours?|hrs?)|(?:\d+|five|ten|fifteen|twenty five|twenty|thirty|forty five|forty|sixty|ninety)\s*(?:minutes?|mins?))\b/i;
const timing=/\b(?:(?:on |for )?(?:today|tomorrow|(?:(?:this|next) )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{4}-\d\d-\d\d)|(?:this |in the )?(?:morning|afternoon|evening)|(?:(?:at|before|after|from) )?(?:\d{1,2}(?::\d\d)?\s*[ap]\.?m\.?|\d{1,2}:\d\d|noon))\b/gi;

// Parse a single proposal. Keep the activity separate from the clock so
// numbers in a title (e.g. “prepare the Q3 review”) cannot change the slot.
function parts(line:string,today:string){
 if(!line||line.length>350||/[\r\n<>]/.test(line))return;
 const text=tidy(line).replace(prefix,'').replace(/^(?:actually|instead) | instead$/gi,'')
  .replace(/\bhalf[‑–-]an?[‑–-]hour\b/gi,'half an hour')
  .replace(/(\d|half|forty|twenty)[‑–-](?=minutes?|hours?|five)/gi,'$1 ');
 if(/\b(?:every|daily|weekly|weekdays?|weekends?|except|or|not|never|unless|instead of|between|until|tonight|yesterday|next week)\b/i.test(text))return;
 const dates:string[]=[];
 const body=tidy(text.replace(timing,part=>{dates.push(part);return ' '})).replace(prefix,'');
 const schedule=dates.join(' '),p=timePreference(schedule,today);
 if(p.clarify)return;
 const window=rhythmHint(schedule).window;
 if(!p.day&&/\bthis (?:morning|afternoon|evening)\b/i.test(schedule))p.day=today;
 const choice={...p,...(window?{window}:{})};
 if(choice.at&&window){
  const hour=Number(choice.at.slice(0,2));
  if(window!==(hour<12?'Morning':hour<17?'Afternoon':'Evening'))return
 }
 return {body,choice}
}
function lengthOf(value:string){
 if(/^half /i.test(value))return 30;
 if(/quarter/i.test(value))return 15;
 return rhythmHint(value).minutes
}
export function timeRequest(line:string,today:string,fallbackTitle='Focus time'):TimeDraft|undefined{
 const parsed=parts(line,today);if(!parsed)return;
 const {body,choice}=parsed;
 const verb=body.match(/^(?:find|book|block(?: out)?|reserve|schedule|set aside|carve out|make|hold|give)(?: me)? /i);
 if(!verb)return;
 const rest=body.slice(verb[0].length).replace(/^a (?=\d|half )/i,'');
 const size=rest.match(duration)?.[0],general=rest.match(/^(?:some )?time\b/i)?.[0];
 if(!size&&!general)return;
 const minutes=size?lengthOf(size):30;
 const tail=rest.slice((size||general)!.length).trim().replace(/^(?:block|slot)(?: |$)/i,'');
 if(!minutes||tail&&!/^(?:for|to|of) .+/i.test(tail))return;
 if(general&&!Object.keys(choice).length&&/^(?:give|hold|make) /i.test(verb[0]))return;
 const title=tail.replace(/^(?:for|to|of) /i,'')||fallbackTitle;
 if(!title.trim()||title.length>200||/\b(?:minutes?|hours?|before|after|at \d|tomorrow|today)\b/i.test(tail))return;
 return {...choice,title,minutes}
}

export function timeChange(line:string,today:string,current:TimeDraft):TimeDraft|undefined{
 const parsed=parts(line,today);if(!parsed)return;
 const {choice}=parsed;
 const rest=parsed.body.replace(/^(?:(?:move|change|shift|make|set|reschedule)(?: it| this| the block)?(?: to| for)?|start(?: at)?|for|to)(?: |$)/i,'');
 const size=rest.match(duration)?.[0];
 if(rest&&rest!==size||!size&&!Object.keys(choice).length)return;
 const minutes=size?lengthOf(size):current.minutes;if(!minutes)return;
 // A weekday-only change preserves the previous time or window. A new
 // clock replaces the old one, rather than silently combining constraints.
 const prior=choice.at||choice.window||choice.before!=null||choice.after!=null?
  {day:current.day,title:current.title}:current;
 return {...prior,...choice,minutes}
}
