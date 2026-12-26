// Synthetic vault only. The adapter records every request, including failed writes.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {seasonPath,taskPath,readSeasons,writeSeason} from '../day/seasonPlan.ts';

const hooks=registerHooks({resolve(name,context,next){
 return next(name.startsWith('.')&&!name.endsWith('.ts')?name+'.ts':name,context)
}});
const {executeStrategy,readStrategies,strategyTag,reviewTitle}=await import('../day/strategyExecute.ts');
hooks.deregister();

const plan={index:6,goal:'Lead a team project',metric:'Three team decisions made independently',
 phases:['Agree on decision rights','Delegate one decision','Review the result together'],
 start:'2028-02-28',days:90,day:'2028-02-29',minutes:25,step:'List two decisions to delegate',review:'2028-03-06'};
const season={goal:'Keep a portfolio',why:'',pillar:'Career',start:'2028-02-01',weeks:4,
 week:'Choose one sample',minutes:25,tag:'season-old',coach:'',history:['2028-02-11 | 1 | First sample']};
const original={body:'# My own notes\r\n\r\n原稿',version:'d1'};
const doc={...original,body:writeSeason(original,season)+'\nOther text to keep.'};
const book={version:'b1',tasks:[{id:0,text:plan.step,tags:['focus',season.tag,'on-'+plan.day],star:true,done:false}]};
const full={saved:true,action:true,review:true,error:''};
function fixture(){
 const state=structuredClone({doc,book,active:true}),calls=[],writes=[];
 const api=async(path,method='GET',body,signal)=>{
  const call={path,method,body,signal};
  calls.push(call);
  if(method==='GET')return structuredClone(path===seasonPath?state.doc:state.book);
  writes.push(call);
  const target=path===seasonPath?state.doc:state.book;
  if(body.version!==target.version||state.block===writes.length)return {ok:false};
  if(path===seasonPath){
   state.doc={version:'d'+(Number(state.doc.version.slice(1))+1),body:body.body};
   if(state.corrupt)state.doc.body=state.doc.body.replace(plan.phases[1],'Something else');
  }else{
   state.book.tasks.push({id:state.book.tasks.length,text:body.title,tags:body.tags,star:body.star,done:false});
   if(state.wrongDate)state.book.tasks.at(-1).tags.pop();
   state.book.version='b'+state.book.tasks.length
  }
  if(state.cancel===writes.length)state.active=false;
  if(state.lost)throw Error('Lost response');
  return {ok:true,version:path===seasonPath?state.doc.version:state.book.version}
 };
 return {state,calls,writes,run:(p=plan,d=doc,b=book)=>executeStrategy(api,()=>state.active,p,d,b)}
}

for(let index=0;index<12;index++){
 const f=fixture(),p={...plan,index},tag=strategyTag(p);
 f.state.lost=true;
 assert.deepEqual(await Promise.all([f.run(p),f.run(p)]),[full,full]);
 assert.deepEqual(f.writes.map(({path,method,body})=>[path,method,body.version]),
  [[seasonPath,'PUT','d1'],[taskPath,'POST','b1'],[taskPath,'POST','b2']]);
 assert(f.writes.every(call=>call.signal instanceof AbortSignal));
 assert(f.calls.every(call=>[seasonPath,taskPath].includes(call.path)));
 assert(f.state.doc.body.startsWith(doc.body));
 assert.deepEqual(readSeasons(f.state.doc),[season]);
 assert.deepEqual(readStrategies(f.state.doc),[p]);
 assert.deepEqual(f.state.book.tasks[0],book.tasks[0]);
 assert.deepEqual(f.writes.slice(1).map(w=>w.body),[
  {title:p.step,tags:['focus',tag,'on-'+p.day],version:'b1',star:true},
  {title:reviewTitle(p),tags:['focus',tag,'on-'+p.review],version:'b2',star:true}
 ]);
 f.state.book.tasks[1].done=true;
 assert.deepEqual(await f.run(p),full);
 assert.deepEqual(await f.run(p,f.state.doc,f.state.book),full);
 assert.equal(f.writes.length,3)
}
{
 const f=fixture(),next={...plan,goal:'Mentor a colleague',metric:'One feedback session'};
 await f.run();
 assert.deepEqual(await f.run(next,f.state.doc,f.state.book),full);
 assert.notEqual(strategyTag(plan),strategyTag(next));
 const updated={...f.state.doc,body:writeSeason(f.state.doc,{...season,week:'Try again'}).replace(/\r?\n/g,'\r\n')};
 assert.deepEqual(readStrategies(updated),[next,plan]);
 assert.throws(()=>readStrategies({...updated,body:updated.body.replace('- Phase 2:', '- Edited:')}));
 assert.throws(()=>readStrategies({...updated,body:updated.body.replace('<!-- /monosapien-strategy -->','')}));
}
for(const change of [{index:-1},{index:12},{days:6},{days:367},{minutes:14},{minutes:121},{minutes:15.5},
 {goal:' '},{goal:'x'.repeat(351)},{metric:'x'.repeat(181)},{step:'x'.repeat(141)},{phases:['one','two']},
 {phases:['a','b','x'.repeat(261)]},{phases:['a',null,'b']},{phases:['a','<!-- /monosapien-season -->','b']},
 {step:'Call Pat #urgent'},{step:'Call +project'},{step:'Call ⭐'},{step:'Call\n- [ ] New task'},
 {goal:'Goal\u2028extra'},{metric:'<b>bad</b>'},{day:'2028-02-30'},{start:'2028-02-29T01:00Z'},
 {review:'2028-02-29'},{day:'2028-02-27'},{review:'2028-05-28'}]){
 const f=fixture();
 assert((await f.run({...plan,...change})).error,JSON.stringify(change));
 assert.equal(f.calls.length,0)
}
for(const update of [s=>s.active=false,s=>s.doc.version='stale',s=>s.book.version='stale',
 s=>s.doc.body+='Changed',s=>s.book.tasks.push(null)]){
 const f=fixture();update(f.state);
 assert((await f.run()).error);
 assert.equal(f.writes.length,0)
}
for(const block of [1,2,3]){
 const f=fixture();f.state.block=block;
 const result=await f.run();
 assert(result.error);
 assert.deepEqual([result.saved,result.action,result.review],[block>1,block>2,false]);
 assert.equal(f.writes.length,block);
 delete f.state.block;
 assert.deepEqual(await f.run(),full);
 assert.equal(f.writes.length,4);
 assert.equal(f.state.book.tasks.length,3)
}
for(const cancel of [1,2,3]){
 const f=fixture();f.state.cancel=cancel;
 assert((await f.run()).error);
 assert.equal(f.writes.length,cancel)
}
for(const mode of ['corrupt','wrongDate']){
 const f=fixture();f.state[mode]=true;
 const result=await f.run();
 assert(result.error&&!result.action&&!result.review);
 assert.equal(result.saved,mode==='wrongDate');
 assert.equal(f.writes.length,mode==='wrongDate'?2:1);
 assert((await f.run()).error);
 assert.equal(f.writes.length,mode==='wrongDate'?2:1)
}
console.log('PASS 12 pillars, exact 90-day plans, preserved goals, dated tasks, conflicts, validation, cancellation and verified retries')
