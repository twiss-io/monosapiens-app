import {names} from './craft';
import {clean,topicId,type CoachApi} from './seasonPlan';
import {strategyPrompt} from './strategyReason';

export function needsOutcome(goal:string){
 const words=clean(goal).toLowerCase().replace(/[-.,!?]/g,' ').split(/\s+/).filter(Boolean);
 const general='please can could would will you i want need help me give make build draft create prepare design plan my a the for next over 90 ninety days day three 3 month months roadmap strategy turn that this it into same goal priority'.split(' ');
 return words.every(word=>general.includes(word))
}

// The voice transport owns this job until the last audio frame hands it to
// the editor. All planning routes use the same topic, prompt and model.
export type StrategyRequest=ReturnType<typeof requestStrategy>;
export function requestStrategy(api:CoachApi,goal:string,start:string,index:number,context:string[]=[],answer='',topic=''){
 const run=new AbortController(),{signal}=run;
 const limit=window.setTimeout(()=>run.abort(),75000);
 const input=strategyPrompt(goal,start,context.slice(-6),answer);
 async function send(){
  if(!topic){
   const chat=await api('/api/chats','POST',{title:'90-day plan'+(names[index]?' · '+names[index]:'')},signal);
   if(signal.aborted||!topicId(chat?.id))return;
   topic=chat.id
  }
  if(!topicId(topic)||signal.aborted)return;
  const result=await api('/api/chats/'+topic+'/send','POST',{input},signal);
  if(!signal.aborted)return result?.text
 }
 // A model can finish or fail while the device is still speaking the opening.
 const result=send().catch(()=>undefined).finally(()=>clearTimeout(limit));
 return {goal,start,result,get topic(){return topic},abort(){clearTimeout(limit);run.abort()}}
}
