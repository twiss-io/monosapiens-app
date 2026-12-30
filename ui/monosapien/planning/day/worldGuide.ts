import {names} from './craft';
import {localDates} from './dailyInsight';
import type {Signal} from './strategySignals';

// Each invitation leads to the tool in that pillar, even with an empty vault.
// First visit, first question, returning question, primary action, chat starter.
const invitations=[
 ['A moment of quiet','What are you grateful for today?','What could help you feel grounded today?','Reflect','Help me find a quiet moment in my day. Ask what keeps me grounded.'],
 ['One intention for today','Which value do you want to live by today?','What choice today could reflect your values?','Set an intention','Help me turn a value I care about into one choice I can make today.'],
 ['Sleep and energy','How did you wake up feeling?','What gave you the most energy this week?','Check in','Ask me about last night’s sleep and how my energy has changed today.'],
 ['Room in your day','What deserves an uninterrupted hour?','Which part of your day would you like to protect?','Plan my day','Help me find a quiet hour for my top priority. Show me a time before booking anything.'],
 ['Someone on your mind','Who would you like to see again?','Who could use a note from you today?','Plan a follow-up','Help me write a warm note to someone I want to reconnect with. Ask who first.'],
 ['An idea to try','What would you love to learn next?','Where could you try what you’ve learned?','Save a lesson','Help me choose one skill and design a quick way to practise it this week.'],
 ['The next step in your career','What would you like to be doing a year from now?','What achievement would you like to build on?','Explore my career','Ask me about the role I want next and help me plan one way to show I’m ready.'],
 ['A story worth telling','Who would you love to reach?','What moment would make a good opening?','Draft a story','Help me write a short story in my own voice. Ask who it’s for before we begin.'],
 ['One thing to finish','What could you finish in one sitting?','What would you like to finish next?','Plan my work','Help me turn a project into one task I can finish in a single sitting.'],
 ['Something to save for','What would you like to save for?','What could you comfortably put aside each month?','Try a savings plan','Ask me about my savings target and compare two monthly amounts using my numbers.'],
 ['A change of scenery','Where would you spend a free weekend?','What dates would work for a short break?','Plan a getaway','Help me sketch a weekend away. Ask about my dates and budget first.'],
 ['A letter for later','Who would you write to today?','Which memory would you want to pass on?','Write a letter','Help me turn one memory into a letter. Ask who I’m writing to first.']
];

const turns:Partial<Record<NonNullable<Signal['kind']>,[string,string]>>={
 blocked:['One step is blocked','What would help you get unstuck?'],
 repeated:['A few steps are still open','Would a ten-minute start fit better?'],
 overdue:['A step is still open','Would you make time for it again today?'],
 overlap:['Two plans overlap','Which commitment would you like to keep in place?'],
 crowded:['A busy day ahead','Would you prefer a shorter session or another day?'],
 followUp:['First step done','What did you learn from trying it?'],
 reached:['You reached your target','What helped most along the way?'],
 ended:['Time to look back','What would you take into your next plan?'],
 stalled:['A chance to adjust','What would you like to try differently this week?'],
 review:['Ready for a check-in','What’s changed since your last plan?'],
 gap:['A target to check','What would tell you the next step is working?'],
 unplanned:['A goal to make time for','When could you take a small first step?']
};
const visible=(x:any)=>x&&!x.private&&!x.hidden&&!x.deleted&&!x.unconfirmed&&!x.cancelled&&x.visibility!=='private'&&
 !['cancelled','canceled','draft','declined','hidden','private','deleted'].includes(x.status);
const rows=(a:any)=>Array.isArray(a)?a.filter(visible):[];
function shortGoal(value:unknown){
 if(typeof value!=='string')return '';
 const s=value.replace(/\s+/g,' ').trim();
 if(!s||/https?:|\S+@\S+|[<>]|\b(?:private|password|secret|passcode|inferred|mock)\b|^(?:none|n\/a|tbd|skip|unsure|[-–—.?]+)$/i.test(s))return '';
 const chars=Array.from(s);
 return chars.length<=120?s:chars.slice(0,119).join('').trimEnd()+'…'
}

// Only return plain text. A chat starter is editable and never carries the
// user's verbatim goals, notes, meeting titles or names into a conversation.
export function worldGuide(ctx:any,n:number){
 const name=names[n];
 if(!name)throw RangeError('Unknown pillar');
 const [first,ask,again,label,starter]=invitations[n];
 const life=ctx?.life;
 const signal:Signal|undefined=rows(ctx?.signals).find(s=>s.index===n&&s.priority>0);
 const turn=signal?.kind&&Object.hasOwn(turns,signal.kind)?turns[signal.kind]:undefined;
 const season=rows(ctx?.seasons).find(v=>v.pillar===name);
 const strategy=rows(ctx?.strategies).find(v=>v.index===n);
 const plan=strategy&&(!season||strategy.start>=season.start)?strategy:season;
 const card=rows(life?.pillars).find(p=>Number(p.id)===n+1);
 const goal=shortGoal(plan?.goal||card?.goals);
 if(turn){
  const [status,line]=turn;
  return {headline:goal||status,line,label,secondary:'Help me think through my '+name+' plan. '+status+'. Start by asking me “'+line+'”'}
 }
 const date=localDates(life?.person?.timezone);
 const today=life?.today;
 const linked=(row:any)=>row.n===n||Array.isArray(row.pillars)&&row.pillars.some((p:any)=>Number(p?.id??p)===n+1);
 const logged=today&&rows(life?.activity).some(v=>linked(v)&&typeof v.ts==='string'&&date(v.ts)===today);
 const open=rows(ctx?.tasks).filter(v=>v.done===false&&linked(v)).length;
 let headline=goal;
 if(!headline&&n===3&&today&&['Calendar','Monosapiens calendar'].includes(ctx?.calendarState)){
  // The calendar snapshot is already filtered to the profile’s civil day.
  const count=rows(ctx?.events).filter(v=>!v.done).length;
  if(count)headline=count+' event'+(count===1?'':'s')+' today'
 }
 if(!headline&&open)headline=open+' open task'+(open===1?'':'s');
 if(!headline&&logged)headline='Updated today';
 if(!headline&&Number.isInteger(card?.notes)&&card.notes>0)headline=card.notes+' saved note'+(card.notes===1?'':'s');
 const secondary=goal?'Help me take one step towards my '+name+' goal. Ask me “'+again+'”':starter;
 return {headline:headline||first,line:headline?again:ask,label,secondary}
}
