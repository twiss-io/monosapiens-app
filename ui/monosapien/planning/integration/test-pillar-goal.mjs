// Run with Node against an in-memory replica of the pillar API. No live vault.
import assert from 'node:assert/strict';
import {readGoal,readPillar,saveGoal,saveAnswer} from '../day/pillarGoal.ts';

const folders='01-faith 02-identity 03-health 04-time 05-people 06-learning 07-career 08-brand 09-work 10-finance 11-lifestyle 12-legacy'.split(' ');
const season={pillar:'Learning',tag:'season-2026-12-21-learning',start:'2026-12-21',goal:'Complete the course'};
const active=()=>true;
const endpoint='/api/vault/pillars/';
function fixture(id='06-learning'){
 const data={id,version:'10-120',goals:'Study each Saturday • 读书',why:'Build confidence',current_state:'A beginner',
  onboarding_version:'3-90',onboarding:[{q:'First?',a:'One'},{q:'Second?',a:'',example:'Two',options:['Two','Three']},{q:'Third?',a:'Three'}],
  body:'Keep these notes.',notes:[{title:'An attachment'}]};
 const puts=[];
 let version=11;
 async function api(path,method='GET',payload){
  assert.equal(path,endpoint+id);
  if(method==='GET')return structuredClone(data);
  assert.equal(method,'PUT');
  puts.push(structuredClone(payload));
  const {version:expected,answers,onboarding_version,...fields}=payload;
  if(expected!==data.version||answers&&onboarding_version!==data.onboarding_version)throw Error('Conflict');
  if(answers){
   assert(answers.every(a=>typeof a==='string'));
   for(const [i,a] of answers.entries())data.onboarding[i].a=a;
   data.onboarding_version=version+'-90'
  }
  Object.assign(data,fields);
  data.version=String(version++)+'-120';
  return {ok:true,version:data.version}
 }
 return {api,data,puts}
}
// On timeout verify once. A client can lose the response before or after
// the versioned write reached the vault.
for(const applied of [false,true]){
 const {api}=fixture(),calls=[];
 let timeout;
 const delayed=async(path,method='GET',payload,signal)=>{
  calls.push(method);
  if(method==='GET')return api(path);
  timeout=signal;
  if(applied)await api(path,method,payload);
  throw new DOMException('Timed out','TimeoutError')
 };
 assert.equal(await saveGoal(delayed,season,active),applied);
 assert.deepEqual(calls,['GET','PUT','GET']);
 assert(timeout instanceof AbortSignal)
}
for(const folder of folders){
 const {api,data}=fixture(folder),pillar=folder[3].toUpperCase()+folder.slice(4);
 assert.equal(await readGoal(api,pillar),data.goals);
 assert.equal((await readPillar(api,pillar)).id,folder)
}
{
 const {api,data,puts}=fixture(),before=structuredClone(data);
 assert(await saveGoal(api,season,active));
 const first=before.goals+' • Season (21 Dec 2026): “Complete the course”';
 assert.equal(data.goals,first);
 assert.deepEqual(puts,[{goals:first,version:before.version}]);
 assert(await saveGoal(api,season,active));
 assert.equal(puts.length,1);
 const next={...season,goal:'Prepare a workshop',tag:season.tag+'-2'};
 assert(await saveGoal(api,next,active));
 data.goals+=' • Keep this note too';
 const prior=data.goals;
 const goal='Prepare “Hello”\r\nin Mandarin';
 assert(await saveGoal(api,{...season,goal},active));
 assert.equal(data.goals,prior.replace(season.goal,'Prepare “Hello” in Mandarin'));
 assert(await saveGoal(api,{...season,goal},active));
 assert.equal(puts.length,3);
 assert.deepEqual({...data,goals:before.goals,version:before.version},before);
 for(const changed of [first+' • '+first,first.slice(0,-1),'Season (21 Dec 2026): my own note',
  'Book note about Season (21 Dec 2026): “Leave this alone”','x'.repeat(131072)]){
  data.goals=changed;assert(!await saveGoal(api,season,active));assert.equal(data.goals,changed)
 }
 assert.equal(puts.length,3)
}
{
 const {api,puts,data}=fixture(),before=await readPillar(api,season.pillar);
 let record=await saveAnswer(api,before,1,'Two\nlines',active);
 assert.deepEqual(puts[0],{version:before.version,onboarding_version:before.onboarding_version,answers:['One','Two lines','Three']});
 assert.equal(record.onboarding[1].a,'Two lines');
 assert.equal(record.onboarding[1].example,'Two');
 assert.deepEqual(record.onboarding[1].options,['Two','Three']);
 assert.equal(before.onboarding[1].a,'');
 assert.deepEqual(await saveAnswer(api,record,1,'Two lines',active),record);
 assert.equal(puts.length,1);
 for(const field of ['goals','why','current_state']){
  const previous=record.version;
  record=await saveAnswer(api,record,field,'Edited '+field,active);
  assert.deepEqual(puts.at(-1),{version:previous,[field]:'Edited '+field});
  assert.equal(data[field],'Edited '+field)
 }
 assert.equal(data.body,'Keep these notes.');
 for(const invalid of [-1,0.25,3,'body','__proto__'])await assert.rejects(saveAnswer(api,record,invalid,'Unsafe',active));
 await assert.rejects(saveAnswer(api,record,1,'Unsafe',()=>false));
 assert.equal(puts.length,4);
 await assert.rejects(saveAnswer(api,before,1,'Stale',active));
 data.onboarding_version='999-900';data.onboarding[1].a='Edited on phone';
 await assert.rejects(saveAnswer(api,record,1,'Stale',active));
 assert.equal(data.onboarding[1].a,'Edited on phone')
}
{
 const {api,data,puts}=fixture();
 const concurrent=async(...args)=>{
  if(args[1]==='PUT'){data.version='20-7';data.goals='Written on phone'}
  return api(...args)
 };
 assert(!await saveGoal(concurrent,season,active));
 assert.equal(data.goals,'Written on phone');assert.equal(puts.length,1);
 const lost=async(...args)=>{const result=await api(...args);if(args[1]==='PUT')throw Error('Lost response');return result};
 assert(await saveGoal(lost,season,active));
 assert.equal(puts.length,2);
 assert.equal((await saveAnswer(lost,await readPillar(api,'Learning'),2,'Updated',active)).onboarding[2].a,'Updated');
 assert.equal(puts.length,3);
 const wrong=async(...args)=>{const result=await api(...args);if(args[1]==='PUT'){data.onboarding[1].a='Changed';data.goals='Different'}return result};
 assert(!await saveGoal(wrong,{...season,goal:'New goal'},active));
 await assert.rejects(saveAnswer(wrong,await readPillar(api,'Learning'),1,'Requested',active))
}
{
 const {api,puts,data}=fixture();
 let alive=true;
 const ended=async(...args)=>{const result=await api(...args);alive=false;return result};
 assert(!await saveGoal(ended,season,()=>alive));
 assert(!await saveGoal(api,season,()=>false));
 assert(!await saveGoal(api,{...season,goal:'Unsafe\u001cwhy: other'},active));
 assert.equal(puts.length,0);
 let calls=0;
 const count=async()=>{calls++;return data};
 assert.equal(await readGoal(count,'../07-career'),'');
 assert(!await saveGoal(count,{...season,pillar:'00-core'},active));
 assert.equal(calls,0);
 for(const broken of [async()=>{throw Error('Unavailable')},async()=>({...data,id:'07-career'}),async()=>({...data,version:''})]){
  assert.equal(await readGoal(broken,'Learning'),'');
  assert(!await saveGoal(broken,season,active));
  await assert.rejects(readPillar(broken,'Learning'))
 }
}
console.log('PASS 12 pillar routes, isolated season edits, individual fields and answers, version conflicts, readback and lost responses')
