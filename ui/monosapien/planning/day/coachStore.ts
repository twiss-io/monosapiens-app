import {clean,readSeason,writeSeason,seasonPath,taskPath,validBook,ownTasks,taskDay,topicId,coachPrompt,suggestions} from './seasonPlan';
import type {Season,SeasonDoc,CoachApi,FocusTask,TaskBook} from './seasonPlan';

type Read={doc:SeasonDoc,book:TaskBook};
const sameText=(a:string,b:string)=>a.replace(/\r\n/g,'\n').trim()===b.replace(/\r\n/g,'\n').trim();
const changed='This plan changed on another device. Reopen it to see the latest version.';
const check=(active:()=>boolean)=>{if(!active())throw Error('This session ended.')};
export function coachStore(api:CoachApi,active:()=>boolean){
 async function tasks(){
  const book=await api(taskPath);
  check(active);
  if(!validBook(book))throw Error('Tasks are unavailable. Try again when your workspace reconnects.');
  return book
 }
 async function read():Promise<Read>{
  const [doc,book]=await Promise.all([api(seasonPath),tasks()]);check(active);readSeason(doc);
  return {doc,book}
 }
 // Read after any write, even if a response is lost. A duplicate tap, stale
 // version, or transient failure must never replace an unrelated task.
 async function save(doc:SeasonDoc,season:Season,archive:boolean,target?:string){
  const body=writeSeason(doc,season,archive,target);
  check(active);
  try{await api(seasonPath,'PUT',{body,meta:{},version:doc.version},AbortSignal.timeout(30000))}catch{}
  check(active);
  const latest=await api(seasonPath);
  check(active);readSeason(latest);
  if(!sameText(body,latest.body))throw Error(latest.version!==doc.version?changed:'I couldn’t verify your season. Your draft is still here.');
  return latest as SeasonDoc
 }
 async function add(book:TaskBook,s:Season,day:string,title:string){
  check(active);
  const exists=(b:TaskBook)=>ownTasks(b,s).some(t=>taskDay(t)===day&&clean(t.text)===title);
  if(exists(book))return book;
  try{await api(taskPath,'POST',{title,star:true,tags:['focus',s.tag,'on-'+day],version:book.version},AbortSignal.timeout(30000))}catch{}
  check(active);
  const after=await tasks();
  if(!exists(after))throw Error('The task wasn’t confirmed. Check your tasks before trying again.');
  return after
 }
 async function finish(book:TaskBook,t:FocusTask){
  check(active);
  try{await api(taskPath+'/'+t.id,'PATCH',{done:true,expect:t.text,version:book.version},AbortSignal.timeout(30000))}catch{}
  check(active);
  const after=await tasks();
  if(!after.tasks.some(a=>a.done&&a.text===t.text&&a.id===t.id&&t.tags.every(tag=>a.tags.includes(tag))))throw Error('I couldn’t verify completion. Reopen your tasks to check for changes.');
  return after
 }
 async function suggest(s:Season,book:TaskBook){
  check(active);
  let id=s.coach;
  if(!id){
   const data=await api('/api/chats','POST',{title:('Season coach · '+s.goal).slice(0,78)});
   check(active);
   id=data?.id
  }
  // Match the relay's path allowlist on both new and saved IDs. Native
  // session IDs can include a literal + while the relay rejects % escapes.
  if(!topicId(id))throw Error('No coaching chat available.');
  s.coach=id;
  const input=coachPrompt(s,s.minutes,ownTasks(book,s).filter(t=>t.done).map(t=>t.text));
  const result=await api('/api/chats/'+id+'/send','POST',{input});
  check(active);
  const text=typeof result.text==='string'?result.text.trim():'';
  if(!text)throw Error('No suggestions received.');
  return {text,advice:suggestions(text)}
 }
 return {read,save,tasks,add,finish,suggest}
}
