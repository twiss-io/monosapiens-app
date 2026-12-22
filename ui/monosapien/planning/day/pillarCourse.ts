import {thinkTogether} from './thinkTogether';
import {icon,names} from './craft';
import {chapterOrder,conversational,opening,lesson,suggestedGoal,nextChapter} from './chapterGuide';
import {engraving} from './pillarMotion';
import {card,colour,control} from './conversationRoom';
import type {ConversationRoom} from './conversationRoom';
import {readPillar,saveAnswer} from './pillarGoal';
import type {PillarRecord} from './pillarGoal';
import type {CoachApi} from './seasonPlan';

type Options={
 api:CoachApi,escape:(s:string)=>string,name:()=>string,refresh:()=>void,later:()=>void,link:(k:string)=>void,
 insights?:(back:()=>void)=>void,plan:(n?:number,goal?:string,quick?:boolean)=>void,details:(n:number)=>void,finish:()=>void
};
type Index=number|'goals'|'why'|'current_state';
type Question={id:Index,q:string,a:string,example?:string,options?:string[]};
type Actions=Record<string,()=>void>;

const starters=[
 'A belief, a practice or a value is enough. Share only what feels right.',
 'Try finishing the sentence “I’m someone who…”',
 'Start with how you’ve felt this week. Leave out anything you’d prefer to keep private.',
 'A rough estimate from an ordinary week is fine.',
 'First names or relationships are enough. You can always add more later.',
 'Think of something you learned recently or often help someone else understand.',
 'Try one example from your last project.',
 'Think of what you’d like someone to say when they introduce you.',
 'Start with the project taking most of your attention.',
 'A rough monthly figure is enough. Leave out account and card numbers.',
 'Think of a day you’d love to repeat.',
 'Start with one person or cause that matters to you.'
];
const caption=(html:string)=>'<p class="jrCaption">'+html+'</p>';
const direction=(d:PillarRecord):Question[]=>[
 {id:'goals',q:'What would you like to achieve here?',a:d.goals},
 {id:'why',q:'Why does that matter to you?',a:d.why},
 {id:'current_state',q:'Where are you starting from?',a:d.current_state}
];
// An older pillar may have a README without an onboarding questionnaire.
// In that case the three editable fields are the entire chapter.
const questions=(d:PillarRecord):Question[]=>d.onboarding.length?d.onboarding.map((q,id)=>({...q,id})):direction(d);
const answered=(q:Question)=>!!q.a.trim();
const chaptersLink=()=>control('chapters','All chapters');
const detailsLink=()=>control('details','All answers');

export function pillarCourse(room:ConversationRoom,{api,escape:e,name,refresh,plan,details,finish,insights,later,link}:Options,start?:number|'resume'|'chapters'|'unsure'){
 let shortVisit=start==='resume';
 const records:(PillarRecord|undefined)[]=names.map(()=>undefined);
 const summary:({count:number,total:number,complete:boolean}|undefined)[]=names.map(()=>undefined);
 const raw=name().trim().split(/\s+/)[0].slice(0,40);
 const firstName=raw.slice(0,1).toLocaleUpperCase()+raw.slice(1);
 const number=(n:number)=>chapterOrder.indexOf(n)+1;
 const personal=(sentence:string)=>firstName?firstName+', '+(sentence.startsWith('I’')?'I':sentence[0].toLowerCase())+sentence.slice(1):sentence;
 const progress=(n:number)=>{
  const d=records[n];
  if(!d)return summary[n]||{count:0,total:0,complete:false};
  const rows=questions(d),count=rows.filter(answered).length;
  return {count,total:rows.length,complete:!!rows.length&&count===rows.length}
 };
 const next=(n:number)=>{
  for(let step=1;step<names.length;step++){
   const i=chapterOrder[(number(n)-1+step)%names.length];
   if(progress(i).total&&!progress(i).complete)return i
  }
  return -1
 };
 const clear=()=>{room.get<HTMLTextAreaElement>('textarea').value='';room.edit(false)};
 function leave(action:()=>void){
  if(room.dirty()&&!window.confirm('Discard this unsent answer? Your saved answers will stay in your pillars.'))return;
  clear();action()
 }
 async function load(n:number){
  try{records[n]=await readPillar(api,names[n])}catch{records[n]=undefined;summary[n]=undefined}
 }
 function welcome(invite=false){
  if(!room.active())return;
  const stats=names.map((_,n)=>progress(n)),available=stats.filter(s=>s.total).length;
  const done=stats.filter(s=>s.complete).length,complete=done===names.length;
  const saved=stats.reduce((v,s)=>v+s.count,0),total=stats.reduce((v,s)=>v+s.total,0);
  // Each chapter has the same weight as its segment on the overview card,
  // including older chapters that only have three questions.
  const fraction=stats.reduce((v,s)=>v+(s.total?s.count/s.total:0),0)/names.length;
  const percent=complete?100:Math.min(99,Math.round(100*fraction));
  const resume=nextChapter(stats);
  const actions:Actions={plan:()=>plan(),finish,'start-course':()=>chapter(resume),'retry-chapter':()=>void prepare()};
  if(invite){
   const startNow=(value:string,n?:number)=>{
    clear();room.remember(value);plan(n,value,true)
   };
   const intro=firstName?firstName+', what would you':'What would you';
   const moments:[number,string,string][]=[[2,'Take a walk','health'],[3,'Deep work','focus'],[4,'Family time','people']];
   const shortList=()=>room.ask({key:'help-choose',group:'One small step',back:()=>welcome(true),
    prompt:'What would make today feel a little lighter?',
    content:secondary('clear','A quiet moment to myself')+secondary('finish-one','Getting one thing off my mind')+
     secondary('someone','Hearing a familiar voice')+caption('I’ll suggest one small step. You decide whether to keep it.'),
    actions:{clear:()=>startNow('Take a quiet break for 10 minutes',10),'finish-one':()=>startNow('Work on one unfinished task for 15 minutes',3),
     someone:()=>startNow('Call someone I miss for 10 minutes',4)}});
   function secondary(id:string,s:string){return control(id,s,'jrSecondary','chev')}
   if(start==='unsure'){start=undefined;shortList();return}
   for(const [n,text,id] of moments)actions[id]=()=>leave(()=>startNow(text,n));
   room.ask({key:'invitation',group:'',kicker:'One small step',
    prompt:intro+' make time for?',emphasis:'make time for?',
    content:caption('Pick one or tell me your own. I’ll suggest a time this week. You decide what to save.')+
     '<div class="jrMoments">'+moments.map(([n,text,id])=>card(n,text,id)).join('')+'</div>'+
     control('unsure','I’m not sure. Help me choose','jrLink','next'),
    respond:control('journal','Write in my journal','jrLink','pen')+control('chapters','Explore 12 pillars','jrLink','star')+
     (insights?control('pair','Pair my phone','jrLink','plus'):''),
    placeholder:'Try “Learn Spanish on Sunday at 6 pm”',limit:900,
    answer:value=>/^(?:hi|hello|hey|help(?: me)?|i (?:don.t know|am not sure)|i.m not sure|not sure|no idea|where (?:do i|to) start)[?.! ]*$/i.test(value)?
     (clear(),shortList()):startNow(value),
    actions:{...actions,chapters:()=>leave(()=>available?welcome():void prepare()),unsure:()=>leave(shortList),
     pair:()=>link('devices'),journal:()=>link('rec-journal')}
   });return
  }
  const chapters=chapterOrder.map(n=>{
   const label=names[n];
   const s=stats[n],id='chapter-'+n;
   const status=!s.total?'unavailable':s.complete?'done':n===resume?'next':s.count?'started':'blank';
   const text=!s.total?'Unavailable':s.complete?'Complete':s.count?s.count+' of '+s.total+' saved':n===resume?'Up next':s.total+' questions';
   actions[id]=()=>chapter(n);
   return '<button class="jrChapter" data-j="'+id+'" data-status="'+status+'" type="button" style="--swatch:'+colour(n)+'">'+
    engraving(n)+'<span><b>'+label+'</b><small>'+text+'</small></span>'+icon(s.complete?'tick':'chev',16)+'</button>'
  }).join('');
  const intro=complete?'You’ve shared a little of who you are in each chapter. Let’s put it to work today.':
   saved?'You can pick up where you left off, or choose any chapter below.':
   'Pick one part of your life to start. You can skip questions and come back anytime.';
  const cta=complete?control('finish','Go to my overview','jrPrimary','next'):
   resume>=0?control('start-course',(saved?'Resume with ':'Start with ')+names[resume],'jrPrimary','next'):
   control('retry-chapter','Try again','jrPrimary','reset');
  const missing=names.length-available;
  const counts=total?done+' of '+names.length+' chapters complete'+(saved?' · '+saved+' answers saved':''):'Progress unavailable';
  room.ask({key:'course',group:'Your 12 pillars',prompt:complete?'Your twelve pillars.':saved?'Welcome back.':'Where shall we start?',actions,back:()=>welcome(true),
   content:caption(e(personal(intro)))+
    '<div class="jrCourseProgress"><span>'+counts+'</span>'+
    '<div class="jrCourseBar" role="progressbar" aria-label="Onboarding" aria-valuenow="'+percent+'"><i style="width:'+percent+'%"></i></div></div>'+
    cta+control('plan','Start with a goal','jrSecondary','star')+
    (missing?caption(missing+(missing===1?' chapter is':' chapters are')+' unavailable. Select a chapter to try again.'):'')+
    '<div class="jrChapters">'+chapters+'</div>'})
 }
 async function chapter(n:number){
  if(!room.active()||!names[n])return;
  if(!records[n]){
   room.lock(true,'Opening '+names[n]+'…');
   await load(n);if(!room.active())return
  }
  const d=records[n];
  if(!d){
   room.ask({key:'course-unavailable',group:names[n],prompt:'I couldn’t open this chapter.',back:()=>welcome(),
    content:caption('Check your connection and try again. You can explore other chapters while you wait.')+
     control('retry-chapter','Try again','jrPrimary','reset')+chaptersLink(),
    actions:{chapters:welcome,'retry-chapter':()=>chapter(n)}});
   return
  }
  const q=questions(d).find(q=>!answered(q));
  if(q)question(n,q.id);else recap(n)
 }
 function recap(n:number){
  const d=records[n]!,s=progress(n),other=next(n);
  const allDone=names.every((_,i)=>progress(i).complete);
  const target=other>=0?other:s.complete?-1:n;
  const draft=suggestedGoal(n,d);
  const actions:Actions={chapters:welcome,details:()=>details(n),plan:()=>plan(n,draft||undefined),
   finish,'next-chapter':()=>chapter(target)};
  const rows=questions(d);
  function item(q:Question){
   const id='edit-'+q.id;
   // Fill skipped questions in one pass. Editing a saved answer or an
   // optional direction field still returns directly to this review.
   actions[id]=()=>question(n,q.id,answered(q)||!rows.includes(q));
   return '<button class="jrAnswer" type="button" data-j="'+id+'"><small>'+e(conversational(q.q))+'</small><span>'+
    (answered(q)?e(q.a):'Add an answer')+'</span>'+icon('edit',16)+'</button>'
  }
  const cta=allDone?control('finish','Go to my overview','jrPrimary','next'):
   target>=0?control('next-chapter',(target===n?'Return to ':'Next · ')+names[target],'jrPrimary','next'):
   control('chapters','Review unavailable chapters','jrPrimary','next');
  room.ask({key:'course-recap',pillar:names[n],group:'Chapter '+number(n)+' of 12',kicker:names[n],progress:s.count/s.total*100,
   prompt:s.complete?(allDone?'You’ve finished all 12 chapters.':names[n]+' is complete.'):'Let’s pause here.',
   content:caption(s.count+' of '+s.total+' answers saved in '+names[n]+'. '+(s.complete?lesson[n]:'You can return to the questions you skipped.'))+
    (draft?'<div class="jrPlan"><small>In your words</small><strong>'+e(draft)+'</strong></div>':'')+
    cta+control('plan',draft?'Plan my '+names[n]+' goal':'Set a goal for '+names[n],'jrSecondary','star')+
    '<div class="jrAnswers">'+[...rows].sort((a,b)=>Number(answered(a))-Number(answered(b))).map(item).join('')+
    (d.onboarding.length?caption('Your direction · Optional')+direction(d).map(item).join(''):'')+'</div>',
   respond:(target>=0||allDone?chaptersLink():'')+detailsLink(),actions,back:welcome})
 }
 function prefill(value:string,focus=true){
  const field=room.get<HTMLTextAreaElement>('textarea');
  field.value=value;field.dispatchEvent(new Event('input',{bubbles:true}));
  if(focus)field.focus({preventScroll:true})
 }
 // The overview offers a single question. Give the person a natural stopping
 // point after the verified save, even in the middle of a long chapter.
 function checkIn(n:number,advance:()=>void){
  shortVisit=false;
  const s=progress(n),done=names.filter((_,i)=>progress(i).complete).length;
  if(done===names.length){recap(n);return}
  const other=s.complete?next(n):n;
  const feedback=s.complete?lesson[n]:'You can stop here. I’ll keep your place in '+names[n]+'.';
  room.ask({key:'course-check-in',pillar:names[n],group:done+' of 12 pillars complete',
   kicker:names[n]+' · '+s.count+' of '+s.total+' saved',progress:s.count/s.total*100,
   prompt:s.complete?names[n]+' is complete.':'Thank you'+(firstName?', '+firstName:'')+'.',
   content:caption(e(feedback))+
    control('continue',other<0?'See my progress':s.complete?'Next · '+names[other]:'Keep going','jrPrimary','next')+
    control('pause','That’s enough for today','jrSecondary','moon'),
   respond:chaptersLink()+control('recap','Review '+names[n]),
   actions:{continue:()=>other<0?welcome():s.complete?chapter(other):advance(),
    pause:()=>{later();finish()},chapters:welcome,recap:()=>recap(n)},back:()=>recap(n)})
 }
 function question(n:number,index:Index,editing=false,conflict=false){
  const d=records[n]!,label=names[n],rows=questions(d),s=progress(n);
  const position=rows.findIndex(row=>row.id===index);
  const q=position>=0?rows[position]:direction(d).find(row=>row.id===index)!;
  const back=()=>leave(()=>editing?recap(n):position>0?question(n,rows[position-1].id):welcome());
  const advance=()=>{
   const nextQ=questions(records[n]!).find((row,i)=>i>position&&!answered(row));
   if(editing||!nextQ)recap(n);else question(n,nextQ.id)
  };
  const actions:Actions={chapters:()=>leave(welcome),details:()=>leave(()=>details(n)),insights:()=>leave(()=>insights?.(()=>question(n,index,editing)))};
  actions.discuss=()=>thinkTogether(room,api,e,label,conversational(q.q),draft=>{
   question(n,index,editing,conflict);if(draft)prefill(draft)
  });
  const options=Array.from(new Set((q.options||[]).map(o=>o.trim()).filter(o=>o&&o.length<=96&&
   !/[<>\p{Cc}\p{Cf}]|https?:|javascript:/iu.test(o)))).slice(0,12);
  // Explicitly choosing privacy is a valid answer. The chip only fills the
  // draft, so sending it (unlike skipping) is a deliberate, editable choice.
  if(position>=0&&[0,2,9].includes(n)&&d.onboarding.length&&!options.includes('Prefer not to say'))options.unshift('Prefer not to say');
  let lastChoice='';
  const chips=options.map((text,i)=>{
   const id='option-'+i;
   actions[id]=()=>{
    const draft=room.get<HTMLTextAreaElement>('textarea').value;
    if(draft.trim()&&draft!==q.a&&draft!==text&&draft!==lastChoice&&
       !window.confirm('Replace your unsent answer with “'+text+'”?'))return;
    lastChoice=text;prefill(text,!matchMedia('(pointer:coarse)').matches)
   };
   return control(id,e(text),'jrChip')
  }).join('');
  const hint=q.q.startsWith('Write who you will be')?'For example, “I am a father who’s present at dinner, even on busy days.”':
   q.example?.trim()?'For example, '+q.example.trim().split(/; | \/ /)[0]:position>=0?starters[n]:'A few words are enough.';
  const speaker=position<0?'Your direction':label+' · '+(position+1)+' of '+rows.length;
  const note=conflict?caption('Currently saved here · '+e(q.a||'No answer yet')):'';
  room.ask({key:'course-question',group:'Chapter '+number(n)+' of 12',kicker:speaker,pillar:label,
   prompt:conversational(q.q),intro:position===0&&!editing?personal(opening[n]):'',
   content:note+caption(e(hint))+(chips?'<div class="jrChips">'+chips+'</div>':'')+
    (n===3&&position===0&&insights?control('insights','Learn from my focus sessions','jrSecondary','time'):'')+
    caption('Send to save in '+label+'. Your AI may use saved answers for context.')+detailsLink(),
   prefill:q.a,limit:Math.max(1200,q.a.length),progress:s.count/s.total*100,actions,back,
   respond:control('discuss','Talk it through','jrLink','chat')+chaptersLink(),skip:()=>leave(editing?()=>recap(n):advance),
   answer:async value=>{
    room.lock(true,'Saving to '+label+'…');
    try{records[n]=await saveAnswer(api,d,index,value,room.active)}
    catch{
     if(!room.active())return;
     // A second device may have changed this answer. Show the current
     // version beside the unsent draft. Never silently repeat a write.
     const fresh=await readPillar(api,label).catch(()=>undefined);
     if(!room.active())return;
     if(fresh){
      records[n]=fresh;
      if(typeof index==='number'&&fresh.onboarding[index]?.q!==q.q){
       room.ask({key:'course-change',group:label,prompt:'The questions have changed.',back:()=>welcome(),
        content:caption('Your unsent answer · '+e(value))+control('retry-chapter','Review this chapter','jrPrimary','next')+chaptersLink(),
        actions:{'retry-chapter':()=>chapter(n),chapters:welcome}});return
      }
      question(n,index,editing,true);prefill(value)
     }else room.lock(false);
     room.issue('I couldn’t verify this answer. Check it before sending again.');
     return
    }
    if(!room.active())return;
    room.remember(value);clear();
    if(shortVisit&&!editing)checkIn(n,advance);else advance();
    refresh()
   }});
  if(chips){
   const field=room.get<HTMLTextAreaElement>('textarea');
   const choices=room.get('.jrChips').querySelectorAll('button');
   const sync=()=>choices.forEach((choice,i)=>choice.setAttribute('aria-pressed',String(options[i]===field.value.trim())));
   sync();field.addEventListener('input',sync);
   room.onExit(()=>field.removeEventListener('input',sync))
  }
 }
 async function prepare(){
  room.ask({key:'course-loading',group:'',prompt:'Let’s begin.'});
  // One lightweight read returns saved flags, without personal answers.
  // Only open full records on demand or if missing from that index.
  const result=await api('/api/onboarding/questions').catch(()=>undefined);
  if(!room.active())return;
  if(Array.isArray(result?.questions))names.forEach((label,n)=>{
   const folder=String(n+1).padStart(2,'0')+'-'+label.toLowerCase();
   const rows=result.questions.filter((q:any)=>q?.pillar===folder);
   if(rows.length&&rows.every((q:any)=>typeof q.answered==='boolean')){
    const count=rows.filter((q:any)=>q.answered).length;
    summary[n]={count,total:rows.length,complete:count===rows.length}
   }
  });
  const queue=names.map((_,i)=>i).filter(i=>!records[i]&&!summary[i]);
  async function worker(){while(room.active()&&queue.length)await load(queue.shift()!)}
  await Promise.all([worker(),worker(),worker(),worker()]);
  if(!room.active())return;
  if(start==='resume'){
   const n=nextChapter(names.map((_,i)=>progress(i)));
   if(n>=0)chapter(n);else{welcome();refresh()}
  }else if(typeof start==='number'&&names[start])chapter(start);else welcome()
 }
 // No pillar contents or questionnaire requests on the first screen.
 if(start===undefined||start==='unsure')welcome(true);else void prepare()
}
