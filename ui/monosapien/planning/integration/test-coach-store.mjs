// All API responses are synthetic. No server, account, vault, or model access.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {
 readSeason,readSeasons,writeSeason,slotTitle,taskDay,ownTasks,matchPillar,firstSteps,suggestions,coachPrompt
} from '../day/seasonPlan.ts';
import {distance,checkpoint,guides} from '../day/coachPillars.ts';

// Resolve the extensionless Vite import when running the TypeScript directly in Node.
const resolver=registerHooks({resolve(name,context,next){
 return next(name==='./seasonPlan'?'./seasonPlan.ts':name,context)
}});
const {coachStore}=await import('../day/coachStore.ts');
resolver.deregister();

const day='2026-12-21';
const season={goal:'Pass the MBA exam',why:'Change careers',pillar:'Learning',start:day,weeks:8,
 week:'Try one practice set',minutes:25,tag:'season-winter',coach:''};
const doc={version:'d1',body:'# Current season\r\n\r\nMy own notes: 学习'};
const suffix='\r\n## Other notes\r\nKeep these, too.\r\n';
assert.equal(readSeason(doc),undefined);
const saved={version:'d2',body:writeSeason(doc,season).replace(/\r?\n/g,'\r\n')+suffix};
assert.deepEqual(readSeason(saved),season);
{
 const finance={...season,pillar:'Finance',goal:'Grow monthly income',measure:'Monthly income in SGD',from:'6000',to:'20000',rate:'3500',tag:'season-finance'};
 assert.equal(Object.keys(guides).length,12);
 assert.match(distance(finance),/14,000.+4 more sales/);
 assert.doesNotMatch(distance({...finance,rate:''}),/sales/);
 const pair={...saved,body:writeSeason(saved,finance,false,'+')};
 assert.deepEqual(readSeasons(pair),[season,finance]);
 const promoted={...pair,body:writeSeason(pair,finance,false,'main')};
 assert.deepEqual(readSeasons(promoted),[finance,season]);
 const health={...season,pillar:'Health',tag:'season-health',measure:'Meals a week',from:'3',to:'5',check:'Yearly',history:[day+' | 4 | Sensitive example']};
 assert.match(checkpoint(health).read,/1 to your target/);
 assert.doesNotMatch(coachPrompt(health,25,[]),/Sensitive example|Yearly/);
 const replaced={...promoted,body:writeSeason(promoted,health,true,season.tag)};
 assert.deepEqual(readSeasons(replaced),[finance,health]);
 assert(replaced.body.includes('## Previous season'));
 assert.throws(()=>writeSeason(replaced,health,false,'+'));
}
const next={...season,goal:'Complete a course',why:'',coach:'chat-42',tag:'season-next'};
for(const archive of [false,true]){
 const body=writeSeason(saved,next,archive);
 assert(body.startsWith(doc.body)&&body.endsWith(suffix));
 assert.equal(body.includes(season.goal),archive);
 assert.equal(body.includes('## Previous season'),archive);
 assert.deepEqual(readSeason({...saved,body}),next)
}
for(const change of [{start:'2026-02-30'},{minutes:0},{weeks:9},{coach:'main'},{coach:'../other'},
 {tag:'other'},{week:' '},{why:'<!-- /monosapien-season -->'}]){
 assert.throws(()=>writeSeason(doc,{...season,...change}))
}
for(const body of [saved.body+saved.body,saved.body.replace('<!-- monosapien-season -->',''),
 saved.body.replace('- Goal:', '- Notes:')]){
 assert.throws(()=>writeSeason({...saved,body},next))
}
assert.throws(()=>readSeason({...saved,version:''}));
assert.equal(matchPillar(season.goal),5);
assert.equal(matchPillar('Reach my savings target'),9);
assert.match(firstSteps(5,season.goal)[1],/practice questions/i);
assert.match(firstSteps(5,'Read a book')[1],/read/i);
for(let i=0;i<12;i++)assert.deepEqual(firstSteps(i,'').map(Boolean),[true,true]);
for(const [goal,pillar,action] of [
 ['Say a prayer every night',0,/quiet moment/i],
 ['Build confidence',1,/how I want to respond/i],
 ['Start running',2,/familiar route/i],
 ['Finish a 5K',2,/familiar route/i],
 ['Train for my first half marathon',2,/familiar route/i],
 ['Save two hours',3,/repeated task/i],
 ['See old friends more often',4,/invitation/i],
 ['Pass my first certification',5,/practice questions/i],
 ['Finish reading a book',5,/read/i],
 ['Find a new job',6,/requirements/i],
 ['Write a book',7,/first paragraph/i],
 ['Build an app',8,/feature/i],
 ['Run a business',8,/customer/i],
 ['Save for a house',9,/expenses/i],
 ['Save $5K for travel',9,/expenses/i],
 ['Plan a trip home',10,/two options/i],
 ['Volunteer at a school',11,/offer/i]
]){
 assert.equal(matchPillar(goal),pillar,goal);
 assert.match(firstSteps(pillar,goal)[1],action,goal)
}
assert.deepEqual(firstSteps(4,'Finish a 5K with my family'),firstSteps(4,''));

const docPath='/api/vault/doc/current-season',tasksPath='/api/vault/tasks';
const title=slotTitle('  Do five\n questions ',25,'09:30');
assert.equal(title,'09:30 · Do five questions · 25 min');
const tags=['focus',season.tag,'on-'+day];
const task={id:7,text:title,tags,star:true,done:false};
const unrelated=[{...task,id:1,tags:['focus',next.tag,'on-'+day]},{...task,id:2,tags:[season.tag]}];
const book={version:'b1',tasks:unrelated};
const added={version:'b2',tasks:[...unrelated,task]};
const finished={version:'b3',tasks:[...unrelated,{...task,done:true}]};
assert.equal(taskDay(task),day);
assert.deepEqual(ownTasks(added,season),[task]);

// Assert the whole call log outside the API, since the store deliberately catches
// write failures before reading back the server's copy.
function setup(...responses){
 const calls=[];
 let active=true;
 const store=coachStore(async(path,method='GET',data)=>{
  calls.push(data===undefined?[path,method]:[path,method,structuredClone(data)]);
  const result=responses.shift();
  if(result instanceof Error)throw result;
  return structuredClone(typeof result==='function'?result():result)
 },()=>active);
 return {store,calls,end(){active=false}}
}
const conflict=new Error('409 version conflict'),lost=new Error('Response lost');
{
 const {store,calls}=setup(doc,book);
 assert.deepEqual(await store.read(),{doc,book});
 assert.deepEqual(calls,[[docPath,'GET'],[tasksPath,'GET']]);
 await assert.rejects(setup({tasks:[]}).store.tasks(),/unavailable/i);
 await assert.rejects(setup({...doc,version:''},book).store.read(),/season/i)
}
const body=writeSeason(doc,season),confirmed={body:body.replace(/\r?\n/g,'\r\n'),version:'d2'};
{
 const savedCopies=[confirmed,added,finished],signals=[],methods=[];
 const store=coachStore(async(path,method='GET',body,signal)=>{
  methods.push(method);
  if(method==='GET')return savedCopies.shift();
  signals.push(signal);
  throw new DOMException('Timed out','TimeoutError')
 },()=>true);
 assert.deepEqual(await store.save(doc,season,false),confirmed);
 assert.deepEqual(await store.add(book,season,day,title),added);
 assert.deepEqual(await store.finish(added,task),finished);
 assert(signals.every(s=>s instanceof AbortSignal));
 assert.deepEqual(methods,['PUT','GET','POST','GET','PATCH','GET'])
}
const saveCalls=[[docPath,'PUT',{body,meta:{},version:doc.version}],[docPath,'GET']];
for(const result of [{version:'d2'},lost]){
 const {store,calls}=setup(result,confirmed);
 assert.deepEqual(await store.save(doc,season,false),confirmed);
 assert.deepEqual(calls,saveCalls)
}
for(const [error,current,message] of [[conflict,saved,/changed/i],[lost,doc,/verify/i]]){
 const {store,calls}=setup(error,current);
 await assert.rejects(store.save(doc,season,false),message);
 assert.deepEqual(calls,saveCalls)
}
const addCalls=[[tasksPath,'POST',{title,star:true,tags,version:book.version}],[tasksPath,'GET']];
for(const result of [{version:'b2'},lost,conflict]){
 const {store,calls}=setup(result,added);
 const after=await store.add(book,season,day,title);
 assert.deepEqual(after,added);
 // A second tap or another device saving the same task must not create a duplicate.
 assert.deepEqual(await store.add(after,season,day,title),added);
 assert.deepEqual(calls,addCalls)
}
{
 const wrongDay={...task,tags:['focus',season.tag,'on-2026-12-22']};
 const {store,calls}=setup(conflict,{version:'b2',tasks:[...unrelated,wrongDay]});
 await assert.rejects(store.add(book,season,day,title),/confirm/i);
 assert.deepEqual(calls,addCalls)
}
const finishCalls=[[tasksPath+'/7','PATCH',{done:true,expect:title,version:added.version}],[tasksPath,'GET']];
{
 const {store,calls}=setup(lost,finished);
 assert.deepEqual(await store.finish(added,task),finished);
 assert.deepEqual(calls,finishCalls)
}
for(const change of [{id:8},{tags:unrelated[0].tags},{text:'Someone else’s task'},{done:false}]){
 const {store,calls}=setup(conflict,{version:'b3',tasks:[{...task,done:true,...change}]});
 await assert.rejects(store.finish(added,task),/verify/i);
 assert.deepEqual(calls,finishCalls)
}

const reply='**This week:** Pass one mock exam\r\n• Next step — Try five questions';
const advice={week:'Pass one mock exam',step:'Try five questions'};
assert.deepEqual(suggestions(reply),advice);
assert.equal(suggestions('This week: Pass one mock exam'),null);
assert.equal(suggestions('This week: A\nNext step: '+'x'.repeat(181)),null);
{
 const draft={...season};
 const history={...book,tasks:[
  {...task,done:true,text:'Too old'},...['First','Second','Third'].map(text=>({...task,done:true,text})),
  {...task,text:'Pending'},{...unrelated[0],done:true,text:'Another season'}
 ]};
 const {store,calls}=setup({id:'ms_20261221-42'},{text:reply},{text:'Can you tell me more?'});
 assert.deepEqual(await store.suggest(draft,history),{text:reply,advice});
 assert.equal(draft.coach,'ms_20261221-42');
 assert.deepEqual(await store.suggest(draft,history),{text:'Can you tell me more?',advice:null});
 const input=calls[1][2].input;
 for(const part of [season.goal,season.why,'8 weeks','25 minutes','First','Second','Third','advice only'])assert(input.includes(part));
 assert.doesNotMatch(input,/Too old|Pending|Another season/);
 const send=['/api/chats/ms_20261221-42/send','POST',{input}];
 assert.deepEqual(calls,[['/api/chats','POST',{title:'Season coach · '+season.goal}],send,send])
}
for(const id of ['main','../other','',null,'a%2Bb','chat#1','x'.repeat(121)]){
 const {store,calls}=setup({id});
 await assert.rejects(store.suggest({...season},book),/chat/i);
 if(id)await assert.rejects(store.suggest({...season,coach:id},book),/chat/i);
 assert.equal(calls.length,1)
}
{
 const id='ms_20261221+0800';
 const {store,calls}=setup({id},{text:reply},{text:reply});
 const draft={...season};
 await store.suggest(draft,book);
 await store.suggest(readSeason({...doc,body:writeSeason(doc,draft)}),book);
 assert.deepEqual(calls.map(c=>c[0]),['/api/chats','/api/chats/'+id+'/send','/api/chats/'+id+'/send'])
}
await assert.rejects(setup({text:' '}).store.suggest(next,book),/suggestions/i);
{
 const {store,calls,end}=setup(()=>{end();return {id:'coach-1'}});
 await assert.rejects(store.suggest({...season},book),/session ended/i);
 await assert.rejects(store.save(doc,season,false),/session ended/i);
 await assert.rejects(store.add(book,season,day,title),/session ended/i);
 await assert.rejects(store.add(added,season,day,title),/session ended/i);
 await assert.rejects(store.finish(added,task),/session ended/i);
 assert.equal(calls.length,1)
}
console.log('PASS season notes, CAS and lost responses, task identity, chat suggestions and session expiry')
