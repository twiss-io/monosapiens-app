import {names} from './craft';
import {sample,preview,now} from './showcase';
import {localDates} from './dailyInsight';

export type Point={n:number,line:string,tag:string,select?:string};
export type Brief={cards:Point[],title:string,lead:string,target:number,auto:boolean,overview:boolean,gallery?:boolean};
const clean=(s:any)=>String(s||'').replace(/\s+/g,' ').trim();
const aliases=[
 /\b(faith|gratitude|quiet moments?|stillness|pray(?:er)?|meditat\w*|reflections?)\b/,
 /\b(identity|vision|values?|strengths|north star|purpose)\b/,
 /\b(health|sleep|slept|steps?|training|wellbeing|fitness|gym|run|workouts?)\b/,
 /\b(time|hours|allocation|weekly budget|schedule|agenda|meetings?)\b/,
 /\b(people|relationships?|contacts?|friends?|reconnect|catch[ -]?ups?|follow[ -]?ups?|coffee with|met with)\b/,
 /\b(learning|stud(?:y|ies)|books?|read(?:ing)?|skills?|shelf)\b/,
 /\b(career|job|promotion|milestones?|professional growth)\b/,
 /\b(brand|audience|reach|posts?|content|impressions)\b/,
 /\b(work|working|projects?|business|pitch|proposals?|deadlines?|clients?|deals?|team|office)\b/,
 /\b(financ\w*|cash ?flow|money|income|wealth|net worth|spend\w*|expenses?|investments?)\b/,
 /\b(lifestyle|travel\w*|adventure|trips?|holiday\w*|itinerary|vacation|journey)\b/,
 /\b(legacy|letters?|future self|future generations?)\b/
];
function topics(text:string,s:any){
 const q=clean(text).toLowerCase();
 const positions=aliases.map(re=>q.search(re));
 const find=(n:number,term:string)=>{
  const match=q.indexOf(term);
  if(term.length>2&&match>=0&&(positions[n]<0||positions[n]>match))positions[n]=match;
 };
 if(preview){
  for(const n of [4,5,8,10]){
   for(const v of sample(n).data.entities){
    const name=v.name.toLowerCase().split(' · ')[0];
    find(n,n===4||n===8?name.split(' ')[0]:name)
   }
  }
 }else for(const p of s.people||[]){
  const full=clean(p.name).toLowerCase();
  if(full&&q.split(/[^a-z0-9'-]+/).includes(full.split(' ')[0]))find(4,full.split(' ')[0]);
  find(4,full);
 }
 if(/\bbudget\b/.test(q)&&positions[3]<0&&positions[10]<0)find(9,'budget');
 return positions.map((v,n)=>({v,n})).filter(x=>x.v>=0).sort((a,b)=>a.v-b.v).map(x=>x.n)
}

export function requestFor(raw:string,s:any,history:Point[]=[],index=0,forced:number[]=[]){
 const q=clean(raw).toLowerCase().replace(/[’]/g,"'").replace(/[.?!]+$/,'');
 if(forced.length)return {ids:forced,query:q,overview:false,auto:true};
 // Only handle requests to view information. Leave filing, advice and ordinary conversation alone.
 if(!q||/\b(don't|do not|never|hide|save|add|create|change|record|log|delete|remove|email|message|draft|call|send|write|book a|schedule a|cancel|remind|file|edit|update my|schedule my|plan a|should i|would you recommend|help me|advice|recommend)\b/.test(q))return null;
 if(/^(?:(?:please|now|open|browse|show|me|explore|the|my|all|twelve|12|3d|pillar) )*(?:gallery|pillars)$/.test(q))return {gallery:true,ids:[],query:q,overview:false,auto:false};
 const follow=q.match(/^(?:(?:and|now|please|then|show|open|go to|bring up|pull up|me|the|that)\s+)*(next|previous|first|second|third|fourth|last|1st|2nd|3rd|4th)(?: one| card| pillar| point)?$/);
 if(follow&&history.length){
  const i=({next:(index+1)%history.length,previous:(index+history.length-1)%history.length,first:0,second:1,third:2,fourth:3,'1st':0,'2nd':1,'3rd':2,'4th':3,last:history.length-1})[follow[1]];
  if(history[i])return {ids:[history[i].n],query:q,overview:false,auto:true,prior:history};
 }
 const overview=/\b(key ?points?|highlights?|top (?:\w+ )?(?:pillars?|priorities|things)|important things|priorities|what matters|what (?:needs|deserves) (?:my )?attention|where (?:do|should) i (?:start|focus)|what(?:'s| is) (?:on )?(?:my plate|important|coming up|next|due)|(?:morning|evening|daily|today'?s?) (?:brief(?:ing)?|summary|overview|recap|focus|pillars?)|brief me|show me (?:my day|today)|walk me through (?:my day|today)|how (?:is|was) my day|what(?:'s| is) on (?:for )?today|today at a glance)\b/.test(q);
 const explicit=/\b(show|open|pull up|bring up|take me to|look at|see my|see the|go to|give me|tell me about|how about|what about|check my|how (?:did i|am i|much|many|was my|is my)|how's my|what(?:'s| is) my|what did i|who (?:do|should) i|when did i)\b/.test(q);
 const ids=topics(q,s);
 if(!overview&&!explicit&&!preview&&!names.some(n=>q===n.toLowerCase()))return null;
 if(/\b(?:my |the )?numbers\b/.test(q)&&!ids.length)return {ids:[2,9],query:q,overview:false,auto:false};
 if(!ids.length&&!overview)return null;
 if(overview&&/\b(today|key ?points?|highlights?|priorities|brief me)\b/.test(q)&&!/\b(?:for|about|in|from)\b/.test(q))ids.length=0;
 return {ids,query:q,overview:overview&&!ids.length,auto:!/\b(browse|gallery|let me choose|just show the cards)\b/.test(q)}
}

const daysBetween=(a:string,b:string)=>Math.floor((Date.parse(a)-Date.parse(b))/86400000);
const idOf=(v:any)=>/^(?:0?[1-9]|1[0-2])$/.test(String(v))?Number(v)-1:-1;
export function daily(s:any,measures:any={}):Point[]{
 const points=new Map<number,Point&{weight:number}>();
 function offer(n:number,line:string,tag:string,weight:number,select=''){
  if(!names[n]||!clean(line)||(points.get(n)?.weight??-1)>=weight)return;
  points.set(n,{n,line:clean(line),tag,weight,select})
 }
 const day=s.life.today||'';
 const minute=s.clock(now());
 const subject=(x:any,fallback:number)=>Number.isInteger(x.n)?x.n:
  (x.pillars||[]).map(idOf).find(n=>n>=0)??topics(x.title||x.text||x.summary,s)[0]??fallback;
 for(const t of s.tasks||[]){
  if(t.done)continue;
  const due=(t.tags||[]).find(x=>/^on-\d{4}-\d\d-\d\d$/.test(x))?.slice(3)||t.due||'';
  const dated=due&&due<=day;
  if(!dated&&!t.star&&!(t.tags||[]).includes('today'))continue;
  offer(subject(t,t.project?8:3),t.text,dated?(due===day?'Due today':'Overdue'):'Priority',dated?110+(t.star?1:0):77)
 }
 const late=(measures.people_overdue||[]).slice().sort((a,b)=>b.days-a.days)[0];
 if(late?.name)offer(4,'Catch up with '+late.name,Number.isFinite(late.days)?late.days+' days since you met':'No meeting date recorded',99,late.name);
 for(const p of s.life.pillars||[]){
  const days=daysBetween(day,String(p.updated||'').slice(0,10));
  if(days>30)offer(idOf(p.id),'It’s been '+days+' days since your last update.','Worth revisiting',80+Math.min(days,3600)/500);
  else if(typeof p.delta==='number'&&p.delta<0)offer(idOf(p.id),'Down '+Math.abs(p.delta)+' points since the last check.','Worth revisiting',72+Math.min(-p.delta,50)/10);
 }
 for(const ev of s.events||[]){
  if(ev.done)continue;
  const time=s.timeFor(ev);
  if(!ev.all_day&&(!/^\d\d:\d\d$/.test(time)||time<minute))continue;
  const n=subject(ev,3);
  offer(n,ev.title||ev.summary,time+(ev.location?' · '+ev.location:''),n===4&&late?.name&&String(ev.title).includes(late.name.split(' ')[0])?101:68)
 }
 const dayOf=localDates(s.life.person?.timezone);
 for(const x of s.life.activity||[]){
  if(!day||dayOf(String(x.ts||''))!==day)continue;
  for(const p of x.pillars||[])offer(idOf(p),x.note||x.kind,'Today',62)
 }
 for(const p of s.life.pillars||[])if(String(p.updated||'').slice(0,10)===day&&day)offer(idOf(p.id),'See what changed today.','Updated today',55);
 return [...points.values()].sort((a,b)=>b.weight-a.weight)
}

function subjectCard(n:number,query:string,relevant:Point[],s:any):Point{
 let point:Point=relevant.find(p=>p.n===n)||{n,line:'View your '+names[n].toLowerCase()+' records.',tag:'Saved here'};
 const selectors=[[],['Curiosity','Discipline','Presence','Courage','Generosity'],['Steps','Training','Sleep'],['Family','Work','Sleep','Rest','Health','Learning'],[],[],[],[],[],['6M','YTD','Flow'],['Bali','Kyoto','Chiang Mai'],['2027','2030','2036']];
 let select=selectors[n].find(v=>query.includes(v.toLowerCase()));
 if(n===2)select=/steps?/.test(query)?'Steps':/workout|train|gym/.test(query)?'Training':select||'Sleep';
 if(n===9)select=/cash|flow|income|spend|expenses/.test(query)?'Flow':/six month|6 month/.test(query)?'6M':/this year|year to date/.test(query)?'YTD':select;
 if(n===4||n===5||n===8){
  const rows=preview?sample(n).data.entities:n===4?s.people:[];
  select=rows?.find(v=>v.name&&query.includes(v.name.toLowerCase().split(' ')[0]))?.name||point.select;
 }
 if(!preview)return {...point,select};
 const {data}=sample(n);
 const lines=['You made time for reflection on six of the last seven days.','See where your strengths showed up this week.','You slept 7.8 hours last night. Your seven-day average is 7.2.','You’ve accounted for 151 of the week’s 168 hours.','Two people are due for a catch-up.','Two books finished. Three still on your shelf.','Five milestones, from your first role to your next step.','Your last six posts reached 41,700 in total.','Seven of fifteen tasks are done across three projects.','Your net worth is S$942,200.','You have three trips in mind for next year.','Three letters are waiting for their opening dates.'];
 point={n,tag:'Your week',line:lines[n],select};
 if(n===2&&select==='Steps')point.line='You’ve walked 10,820 steps today.';
 if(n===2&&select==='Training')point.line='You trained for 45 minutes today.';
 if(n===9&&select==='Flow')point.line='Here’s where your monthly income goes.';
 if(select){
  const picked=data.entities.find(v=>v.name===select||v.name.startsWith(select+' · '));
  if(picked&&[1,4,5,8,10].includes(n))point.line=[picked.name,picked.fields.next||picked.fields.next_step||picked.fields.experience||picked.fields.reflection].filter(Boolean).join(' · ')
 }
 return point
}

export function composeBrief(req:any,s:any,measures:any):Brief{
 const relevant=daily(s,measures);
 if(req.gallery)return {cards:names.map((_,n)=>subjectCard(n,'',relevant,s)),title:'Twelve pillars.',lead:'Scroll or swipe to explore.',target:2,auto:false,overview:false,gallery:true};
 const count=/\b(?:four|4)\b/.test(req.query)?4:3;
 const limit=/\b(?:two|2)\b/.test(req.query)&&req.overview?2:count;
 const cards:Point[]=req.prior?.slice()||(req.overview?relevant.slice(0,limit):req.ids.slice(0,4).map(n=>subjectCard(n,req.query,relevant,s)));
 const target=req.ids.length?Math.max(0,cards.findIndex(p=>p.n===req.ids[0])):0;
 const choose=!req.auto&&req.ids.length===2;
 if(!req.overview&&cards.length===1)for(const other of relevant)if(!cards.some(p=>p.n===other.n)&&cards.length<3)cards.push(other);
 const title=choose?'Which numbers?':req.overview?(cards.length===1?'One thing for today.':(['','','Two','Three','Four'][cards.length]||'')+' things for today.'):'Your '+names[cards[target]?.n]?.toLowerCase()+'.';
 const lead=choose?'Your health or your finances?':req.overview?'Let’s start with '+(cards[0]?names[cards[0].n].toLowerCase():'today')+'.':cards[target]?.line||'';
 return {cards,title,lead,target,auto:req.auto,overview:req.overview}
}
