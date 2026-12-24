// Isolated calendar adapters only. Never send a real calendar request.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(name,context,next){
 if(name==='./showcase'&&context.parentURL.endsWith('/dayContext.ts'))
  return next('data:text/javascript,export const now=()=>new Date()',context);
 return next(['./dayContext','./coachTime','./coachCalendar','./seasonCalendar'].includes(name)?name+'.ts':name,context)
}});
const {checkCareerBlock:check,saveCareerBlock:save,downloadCareerBlock:download}=await import('../day/careerCalendar.ts');
hooks.deregister();
const block={day:'2099-06-01',time:'09:30',zone:'Asia/Singapore',minutes:25,title:'Draft my proposal'};
const query='/api/calendar?'+new URLSearchParams({start:'2099-05-31T16:00:00.000Z',end:'2099-06-01T16:00:00.000Z'});
const post={title:block.title,start:'2099-06-01T01:30:00.000Z',end:'2099-06-01T01:55:00.000Z',all_day:false};
const event={...post,id:'event1'},google={ok:true,connected:true,events:[]},pc={source:'windows-local',editable:true,connected:false,events:[]};
function calendar(initial=google,create=()=>({id:event.id}),readBack=event){
 const calls=[];
 let state=initial;
 const api=async(path,method='GET',data)=>{
  calls.push({path,method,data});
  if(method==='GET'){
   if(state instanceof Error)throw state;
   return state
  }
  state=readBack instanceof Error?readBack:{...initial,events:readBack?[typeof readBack==='function'?readBack(data):readBack]:[]};
  return create(data)
 };
 return {calls,api,change:data=>{state=data}}
}
const writes=f=>f.calls.filter(c=>c.method!=='GET');
for(const patch of [{day:'2026-02-30'},{day:'2018-01-01'},{time:'23:59'},{title:'ABC\nATTENDEE:b'},{minutes:0},{minutes:1.5},
 {zone:'invalid'},{zone:'America/New_York',day:'2099-03-08',time:'02:15'},{zone:'America/New_York',day:'2099-11-01',time:'01:30'}]){
 const f=calendar(),input={...block,...patch};
 assert.equal((await check(f.api,input)).status,'invalid');assert.equal((await save(f.api,input)).status,'invalid');
 assert.equal(f.calls.length,0)
}
for(const raw of [new Error('offline'),{connected:false,events:[]},{...google,source:'cache'},{...google,editable:false},
 {...google,readonly:true},{...google,accessRole:'reader'},{...google,events:[{}]},{...google,events:[{...event,end:'invalid'}]},
 {...google,events:[{...event,start:'2099-06-01T01:30:00'}]}, {...google,events:Array(250).fill(event)},pc]){
 const f=calendar(raw);
 assert.equal((await check(f.api,block)).status,'import');assert.equal((await save(f.api,block)).status,'import');
 assert.equal(writes(f).length,0)
}
for(const row of [{title:'Meeting',start:event.start,end:event.end},{all_day:true,start:'2099-05-31',end:'2099-06-02'},
 {...event,title:'Overlap',start:'2099-06-01T09:54:59+08:00',end:'2099-06-01T10:00:00+08:00'}]){
 const f=calendar();assert.equal((await check(f.api,block)).status,'available');
 f.change({...google,events:[row]});
 assert.equal((await save(f.api,block)).status,'conflict');assert.equal(writes(f).length,0)
}
{
 const f=calendar({...google,events:[{...event,start:'2099-06-01T00:30:00Z',end:event.start},{...event,start:event.end,end:'2099-06-01T02:30:00Z'},{...event,cancelled:true}]});
 const proposal={...block,privateNote:'Never send this',attendees:['Nobody']};
 const status=await check(f.api,proposal);
 assert.equal(status.status,'available');assert.equal(status.calendar,'Google Calendar');assert.equal(writes(f).length,0);
 const first=save(f.api,proposal),second=save(f.api,proposal);
 proposal.title='Edited elsewhere';
 const outcomes=await Promise.all([first,second]);
 assert.deepEqual(outcomes.map(s=>s.status),['saved','saved']);
 assert.deepEqual(f.calls.map(c=>c.path),[query,query,'/api/calendar',query]);
 assert.deepEqual(writes(f),[{path:'/api/calendar',method:'POST',data:post}]);
 assert.equal((await save(f.api,block)).status,'existing');
 assert.equal(writes(f).length,1)
}
{
 let active=true;
 const f=calendar(),promise=save(f.api,block,()=>active);active=false;
 assert.equal((await promise).status,'invalid');assert.equal(writes(f).length,0)
}
for(const [worker,after,expected] of [
 [()=>{throw Error('lost')},event,'existing'],[()=>{throw Error('lost')},null,'uncertain'],
 [()=>{throw Error('403 forbidden')},null,'import'],[()=>({id:'other'}),event,'uncertain'],
 [()=>({id:event.id}),new Error('unavailable'),'uncertain'],[()=>({id:event.id}),{...event,title:'different'},'uncertain']]){
 const f=calendar(google,worker,after);
 assert.equal((await save(f.api,block)).status,expected);
 if(expected==='uncertain')await save(f.api,block);
 assert.equal(writes(f).length,1)
}
{
 // A timeout and unavailable readback must not lead to a duplicate import.
 let state=google;
 const signals=[];
 const api=async(path,method='GET',data,signal)=>{
  if(method==='GET'){
   if(state instanceof Error)throw state;
   return state
  }
  signals.push(signal);state=new Error('Offline');
  throw new DOMException('Timeout','TimeoutError')
 };
 assert.equal((await save(api,block)).status,'uncertain');
 assert.equal((await check(api,block)).status,'uncertain');
 assert.equal((await save(api,block)).status,'uncertain');
 assert.equal(signals.length,1);
 assert(signals[0] instanceof AbortSignal);
 state={...google,events:[event]};
 assert.equal((await check(api,block)).status,'existing')
}
{
 const f=calendar(pc,data=>({id:data.request_id}),data=>({...event,id:data.request_id,source:pc.source}));
 assert.equal((await save(f.api,{...block,local:true})).status,'saved');
 const [c]=writes(f);assert.equal(c.data.start,'2099-06-01T09:30');assert.equal(c.data.tz,block.zone);
 assert.equal(c.data.source,pc.source);assert.match(c.data.request_id,/^[0-9a-f-]{36}$/)
}
{
 let file,clicked=0,removed=0;
 globalThis.document={body:{append(){}},createElement:()=>({click(){clicked++},remove(){removed++}})};
 globalThis.window={setTimeout:f=>f()};URL.createObjectURL=blob=>{file=blob;return 'blob:local'};
 download({...block,title:'Write, review; repeat'});
 const text=await file.text();
 assert.equal(clicked,1);assert.equal(removed,1);
 assert.equal(text.split('BEGIN:VEVENT').length,2);
 assert.match(text,/SUMMARY:Write\\, review\\; repeat/);
 assert.match(text,/DTSTART:20990601T013000Z/);assert.match(text,/DTEND:20990601T015500Z/);
 assert(!text.includes('ATTENDEE'));assert.throws(()=>download({...block,time:'24:00'}))
}
console.log('PASS career calendar · Singapore and DST, verified Mac/paired and Windows writes, conflict checks, cancellation, concurrent taps, uncertain outcomes and private ICS');
