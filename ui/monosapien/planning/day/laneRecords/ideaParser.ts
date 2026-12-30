// The desktop thought-board parser, shared by the standalone Overview and rooms.
// Keep parsing separate from writing records. A match is only a draft.
type Person={name:string,birthday?:string,category?:string,dish?:string,introducedBy?:string,notes?:string};
type Thought={key:string,source:string,n:number,text:string,person?:Person,custom?:boolean,removed?:boolean,saved?:string,error?:string};
const compact=(s:string)=>s.replace(/\s+/g,' ').trim();
const categoryRules:[number,RegExp][]=[
 [9,/\$|\b(budget|spent|costs?|cash|money|savings?|invest\w*|sgd|usd|paid|finance|debt|salary|revenue)\b/i],
 [2,/\b(workouts?|gym|run|ran|swim|sleep|slept|doctor|health|exercise|weight|calories|sick|steps|training)\b/i],
 [0,/\b(faith|pray\w*|spiritual|god|meditat\w*|gratitude|grateful|church)\b/i],
 [11,/\b(legacy|inheritance|next generation|estate|charity|philanthropy|grandchildren)\b/i],
 [7,/\b(brand|linkedin|followers|audience|social media|publish|content|podcast)\b/i],
 [6,/\b(career|job|interview|résumé|promotion|mentor|profession|resign)\b/i],
 [8,/\b(work|client\w*|proposal|project|launch|business|startup|company|contract|prospect|deal|product|team)\b/i],
 [5,/\b(learn\w*|study|course|books?|read\w*|practice|lessons?|class|skills?)\b/i],
 [3,/\b(time|deadline|schedule|focus|calendar|remind\w*|tomorrow|appointment|blocked?|hours?|minutes?)\b/i],
 [1,/\b(identity|purpose|values|vision|dream|become|myself|who I am)\b/i],
 [10,/\b(travel|trip|vacation|holiday|hotel|dinner|lunch|restaurant|food|hobby|concert|hobbies)\b/i],
 [4,/\b(friend\w*|birthday|anniversary|family|meet|met|introduced|contact|partner|wife|husband|children|parents|brother|sister)\b/i]
];
const clean=(s:string)=>s.trim().replace(/[.?!。]+$/u,'').trim();
const human=(s:string)=>/^[\p{L}][\p{L}'’.-]*(?: [\p{L}][\p{L}'’.-]*){0,3}$/u.test(s)&&!/^(I|we|she|he|they|this|her|his|my|our|them|it|my friend)$/i.test(s);
export function parse(input:string):Thought[]{
 const nodes:Thought[]=[];
 let focus:Thought|undefined;
 function find(name:string){
  const key=name.toLowerCase(),matches=nodes.filter(t=>t.person?.name.toLowerCase().startsWith(key+' '));
  return nodes.find(t=>t.person?.name.toLowerCase()===key)||(matches.length===1?matches[0]:undefined)
 }
 function person(name:string,source:string){
  let t=find(name);
  if(!t){t={n:4,key:'person-'+name.toLowerCase(),person:{name},source:'',text:''};nodes.push(t)}
  if(!t.source.includes(source))t.source+=(t.source?' ':'')+source;
  return t
 }
 for(const raw of input.split(/(?:\r?\n|[;；]|(?<=[。!?])\s*|(?<=\.)\s+|,\s+(?=(?:her|his|their|she|he|they|budget)\b))/i)){
  const quote=raw.trim(),s=clean(compact(quote));
  if(!s)continue;
  let m=s.match(/^(.+?)\s+introduced me to\s+(.+)$/i);
  if(m&&human(m[2])){
   const via=/^(she|he|they)$/i.test(m[1])?focus?.person?.name:find(m[1])?.person?.name||m[1];
   if(via&&human(via)&&via.toLowerCase()!==m[2].toLowerCase()){
    const who=person(m[2],quote);who.person!.introducedBy=via;focus=who;continue
   }
  }
  m=s.match(/^(.+?) (?:is|was) (?:my|a|an) (?:new |old |good |close |longtime )?(friend|client|colleague|mentor|prospect|partner|sister|brother|wife|husband|mother|father|cousin|neighbour|neighbor)$/i);
  if(m&&human(m[1])){
   focus=person(m[1],quote);focus.person!.category=m[2][0].toUpperCase()+m[2].slice(1).toLowerCase();continue
  }
  m=s.match(/^(?:today )?(?:I (?:just )?)?(?:met|meet|caught up with|had (?:coffee|lunch|dinner) with) (?:my friend )?(.+?)(?: today)?$/i);
  if(m&&human(m[1])&&!/\b(?:at|to|and|from|in|for|with)\b/i.test(m[1])){
   focus=person(m[1],quote);if(/my friend/i.test(s))focus.person!.category='Friend';continue
  }
  const date=s.match(/^(?:(.+?)['’]s |(?:her|his|their) )?birthday(?: is| falls)?(?: on)?\s+(.{1,48})$/i);
  const dish=s.match(/^(?:(.+?)['’]s |(?:her|his|their) )?favou?rite (?:food|dish) is (.{1,100})$/i);
  const fact=date||dish||s.match(/^(?:(?:she|he|they) |(.+?) )?(?:loves?|likes?) (.{1,100})$/i);
  if(fact){
   const who=fact[1]?(human(fact[1])?fact[1]:''):focus?.person?.name;
   if(who){
    const p=person(who,quote);
    if(date)p.person!.birthday=fact[2];
    else if(dish||/\b(laksa|nasi lemak|satay|prata|rice|noodles?|ramen|sushi|sashimi|curry|pizza|pasta|steak|dumplings?|dim sum|chilli crab|biryani|pho|tacos?|burgers?|salad|soup|cake|ice cream)\b/i.test(fact[2]))p.person!.dish=fact[2];
    else p.person!.notes=[p.person!.notes,quote].filter(Boolean).join(' ');
    focus=p;continue
   }
  }
  const n=categoryRules.find(([,pattern])=>pattern.test(s))?.[0]??-1;
  if(!nodes.some(t=>t.key==='note-'+s))nodes.push({key:'note-'+s,n,text:quote,source:quote})
 }
 return nodes
}
