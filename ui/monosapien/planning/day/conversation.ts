import {mountFocusOptIn} from './focusActivity';
import {localDates} from './dailyInsight';
import {control} from './conversationRoom';
import {conversationRoom} from './conversationRoom';
import type {RoomOptions,ConversationRoom} from './conversationRoom';
import {pillarCourse} from './pillarCourse';
import {goalJourney} from './goalJourney';

type Options=RoomOptions & {
 local:()=>boolean,zone:()=>string|undefined,name:()=>string,refresh:()=>void,
 planned?:()=>void,manual:(n?:number)=>void,details:(n:number)=>void,finish:()=>void,later:()=>void,link:(k:string)=>void
};

// One conversation retains the actual WebGL portrait, voice preference and
// transcript when moving between pillar onboarding and calendar planning.
export function makeConversation(opts:Options){
 let room:ConversationRoom|undefined;
 function dispose(){
  room?.dispose();
  room=undefined
 }
 function open(kind:'course'|'goal'|'focus'|'resume'|'chapters'|'unsure'|'quick',index?:number,words=''){
  dispose();
  const session=room=conversationRoom(opts);
  const end=(leave:()=>void)=>{
   if(!session.canLeave())return;
   dispose();leave()
  };
  const common={
   ...opts,
   finish:()=>end(opts.finish),
   details:(n:number)=>end(()=>opts.details(n)),
   manual:(n?:number)=>end(()=>opts.manual(n))
  };
  const insights=(back?:()=>void)=>{
   if(!opts.local())return;
   session.ask({key:'focus-insights',group:'Time',kicker:'Focus insights',prompt:'When do you work best?',back,
    content:'<p class="jrCaption">Try a focus timer during a real task. As you build a history, I can suggest a time and length for your next block.</p><div class="jrFocus"></div>',
    respond:control('finish','Back to overview')+control('plan','Plan a focus block','jrPrimary','next'),
    actions:{finish:common.finish,plan:()=>plan(3,'Protect time for deep work',true)}});
   session.onExit(mountFocusOptIn(session.get('.jrFocus'),{api:opts.api,local:opts.local,today:()=>localDates(opts.zone())(new Date())}))
  };
  const course=(n?:number|'resume'|'chapters'|'unsure')=>pillarCourse(session,{...common,plan,link:k=>end(()=>opts.link(k)),insights:opts.local()?insights:undefined},n);
  const plan=(n?:number,goal?:string,quick=false)=>goalJourney(session,{...common,restart:()=>course(),course:n=>course(n??'chapters')},n,goal,quick);
  if(kind==='quick')plan(index,words,true);
  else if(kind==='resume'||kind==='chapters'||kind==='unsure')course(kind);else if(kind==='course')course(index);else if(kind==='focus')insights();else plan(index)
 }
 return {open,dispose,canLeave:()=>room?.canLeave()??true,dirty:()=>room?.dirty()??false}
}
