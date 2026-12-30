import {names} from './craft';

// Model suggestions are data, never application commands. Keep the allowed
// destinations separate from the (much larger) navigation/action registry.
const actions=['open','time','goal','plan','reflect','growth','clarify','discuss'] as const;
type Action=typeof actions[number];
export type Proposal={action:Action,index:number,title:string,why:string,explicit:boolean};
const privateText=/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069<>{}\x60•]|https?:|[^\s]+@[^\s]+|\b(?:password|passcode|private|secret|api[_ -]?key|access token|pin code|diary entry)\b/iu;
function label(s:unknown){
 return typeof s==='string'&&s.length<=180&&!privateText.test(s)?s.trim():''
}
export function proposal(raw:unknown):Proposal|undefined{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
 const x=raw as Record<string,unknown>;
 if(Object.keys(x).some(k=>!['action','pillar','title','why','explicit'].includes(k)))return;
 const action=x.action as Action;
 if(!actions.includes(action)||('explicit' in x&&typeof x.explicit!=='boolean'))return;
 const index=typeof x.pillar==='string'?names.indexOf(x.pillar):-1;
 if(action==='growth'&&index>=0&&![1,2,3,5,6,9].includes(index))return;
 if(index<0&&('pillar' in x||action==='open'||action==='goal'))return;
 const title=label(x.title),why=label(x.why);
 if(('title' in x&&!title)||('why' in x&&!why))return;
 if(['time','goal','plan'].includes(action)&&(!/[\p{L}\p{N}]/u.test(title)||/Season \(|^\/|ignore (?:prior|previous|all)|system prompt/iu.test(title)))return;
 return {action,index,title,why,explicit:x.explicit===true&&action!=='discuss'&&action!=='clarify'}
}

const optOut=/\b(?:just listen|just talk|no suggestions?|no action|no thanks?|never mind|nevermind|forget (?:this|that|it)|leave it|stop(?:$|[.!, ]*(?:suggesting|now|that|this|please|[.!?]$))|cancel|discard|delete|without (?:opening|saving|scheduling)|(?:do not|don['’]?t|never|no need to|not to) (?:\w+ ){0,2}(?:show|open|save|schedule|book|create|plan|draft|add|change|act|do|file|start|move))\b/i;
const decline=/^(?:not now|no(?: thank(?:s| you))?|maybe later|skip(?: it)?|leave it|dismiss)[.!?, ]*$/i;
const accepts=/^(?:(?:ok(?:ay)?|yes|yeah|yep|sure|please)[, ]*)?(?:do (?:it|that)|let['’]?s do (?:it|that)|show me(?: that)?|go ahead|sounds good|that works)(?: please)?[.! ]*$/i;
const uncertain=/\b(?:maybe|might|what if|suppose|for example|hypothetically|should i|how would|if i|not sure|instead of|just curious|explain|pretend|imagine)\b|["“”\n]/i;
export function shouldOffer(text:string){
 return !!text.trim()&&!decline.test(text.trim())&&!optOut.test(text)&&!privateText.test(text)&&!text.trim().startsWith('/')
}
export function automatic(p:Proposal,prompt:string){
 // A new planning topic involves a second model call. Require an explicit
 // choice for inferred plans. Opening any other destination is read-only.
 return p.explicit&&p.action!=='plan'&&shouldOffer(prompt)&&!uncertain.test(prompt)&&
  !/\b(?:not|no|never|don['’]?t|can['’]?t|couldn['’]?t|wouldn['’]?t|shouldn['’]?t)\b/i.test(prompt)
}
export function actionLabel(p:Proposal){
 switch(p.action){
  case 'growth':return 'Review '+(names[p.index]?names[p.index]+' ':'')+'growth';
  case 'time':return 'Preview a time';
  case 'reflect':return 'Reflect on today';
  case 'plan':return 'Draft a 90-day plan';
  case 'goal':return 'Review '+names[p.index]+' goal';
  case 'open':return 'Open '+names[p.index];
  default:return ''
 }
}

// Short-lived focus supplements Hermes history for actions handled locally.
// Nothing from a private record or previous signed-in session is persisted.
export function guideThread(now=()=>Date.now()){
 let last:{index:number,topic:string,until:number,observations:string[]}|undefined;
 let offer:{item:Proposal,until:number}|undefined;
 function clear(){last=offer=undefined}
 function remember(index:number,topic='',prompt=''){
  const safe=label(topic);
  const prior=focus(),note=label(prompt);
  const observations:string[]=[];
  // A new planning conversation cannot see main chat. Carry at most two
  // user observations for an explicit follow-up, never an entire thread.
  if(safe&&index>=0&&note&&shouldOffer(note)&&!/\b(?:journal|diary|confidential|passphrase|otp)\b|\d{7,}/i.test(note)){
   const terms=(s:string)=>(s.toLowerCase().match(/[\p{L}]{5,}/gu)||[]).map(w=>w.replace(/([^s])s$/,'$1')).filter(
    word=>!['about','please','could','would','should','every','under','after','before','thing','these','those','their','approach','change','improve','build','create','start','today'].includes(word));
   const keywords=new Set(terms(safe));
   if(prior?.index===index&&terms(prior.topic).some(word=>keywords.has(word))){
    const earlier=prior.observations.at(-1);
    if(earlier&&earlier!==note)observations.push(earlier)
   }
   observations.push(note)
  }
  last={index,topic:safe,until:now()+15*60000,observations};
  offer=undefined
 }
 function focus(){
  if(last&&last.until<=now())clear();
  return last
 }
 function context(signals:string[]){
  const current=focus();
  const offered=preview();
  return {version:1,...(offered?{offer:offered.action}:{}),...(current&&names[current.index]?{pillar:names[current.index]}:{}),
   ...(current?.topic?{topic:current.topic}:{}),...(signals.length?{signals:signals.slice(0,3)}:{})}
 }
 function suggest(p:Proposal){offer={item:p,until:now()+2*60000}}
 function preview(){
  if(offer&&offer.until<=now())offer=undefined;
  return offer?.item
 }
 // An affirmative only opens the current preview. It never approves a write.
 function accept(text:string){
  const item=preview(),line=text.trim();
  if(item&&decline.test(line)){clear();return 'dismiss' as const}
  if(optOut.test(line)){clear();return}
  if(!item)return;
  if(accepts.test(line)||/^(?:yes|yeah|yep|sure|ok(?:ay)?|show me)(?:,? please)?[.!?, ]*$/i.test(line))return item;
  offer=undefined
 }
 function planGoal(text:string){
  const current=focus();
  if(!current?.topic||!/\b(?:that|it|this|the same|my goal|my priority|the goal|this goal)\b/i.test(text))return text;
  const line=text+' — '+current.topic;
  return line.length<=350?line:text
 }
 function planNotes(text:string){
  return planGoal(text)===text?[]:(focus()?.observations||[]).map(line=>'Earlier in this conversation · '+line)
 }
 return {clear,remember,context,focus,suggest,accept,preview,planGoal,planNotes,
  dismiss(){offer=undefined},pending:(item:Proposal)=>preview()===item}
}
