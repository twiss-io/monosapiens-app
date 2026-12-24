// Synthetic calendars only. Load the real day-boundary utility without the preview UI.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(name,context,next){
 if(name==='./showcase'&&context.parentURL.endsWith('/dayContext.ts'))
  return next('data:text/javascript,export const now=()=>new Date()',context);
 return next(name==='./dayContext'?'./dayContext.ts':name,context)
}});
const {canReserve,reserveFocus,matchingFocus,focusInterval}=await import('../day/coachCalendar.ts');
hooks.deregister();

const input={day:'2099-06-01',time:'09:30',title:'Focus · Read chapter 1',minutes:25,zone:'Asia/Singapore',local:true};
const empty={source:'windows-local',editable:true,connected:false,events:[]};
const event={id:'original',title:input.title,start:'2099-06-01T01:30:00+00:00',end:'2099-06-01T01:55:00+00:00',all_day:false};
const query='/api/calendar?'+new URLSearchParams({start:'2099-05-31T16:00:00.000Z',end:'2099-06-01T16:00:00.000Z'});
function fixture(before=empty,after=row=>row,lost=false){
 const calls=[];
 let written;
 const api=async(path,method='GET',data)=>{
  calls.push({path,method,data});
  if(method==='POST'){
   written={...event,id:data.request_id};
   if(lost)throw Error('Response lost');
   return {id:written.id}
  }
  return written?{...empty,events:[after(written)]}:before
 };
 return {calls,run:(change={})=>reserveFocus(api,{...input,...change})}
}
// Partial pages and floating dates are never evidence a time is clear.
for(const patch of [{hasMore:true},{truncated:true},{nextPageToken:'p2'},
 {events:[{...event,start:'2099-06-01T09:30:00',end:'2099-06-01T09:55:00'}]},
 {events:[{...event,start:'2099-02-30T09:30:00+08:00',end:'2099-03-05T09:55:00+08:00'}]}]){
 const f=fixture({...empty,...patch});
 await assert.rejects(f.run());
 assert.deepEqual(f.calls.map(c=>c.method),['GET'])
}
for(const [zone,day,time] of [['Australia/Lord_Howe','2027-04-04','01:45'],
 ['Australia/Lord_Howe','2027-10-03','02:15'],['Pacific/Apia','2011-12-30','09:00']]){
 assert.throws(()=>focusInterval({...input,zone,day,time}),/clocks change/)
}
assert.equal(await fixture({...empty,events:[{...event,cancelled:true}]}).run(),'saved');
assert.equal(await fixture({...empty,events:[{...event,title:'Cancelled',status:'cancelled'}]}).run(),'saved');
{
 const writes=[],signals=[];let verified=false;
 const api=async(path,method='GET',data,signal)=>{
  if(method==='GET')return verified?{...empty,events:[{...event,id:writes[0]}]}:empty;
  writes.push(data.request_id);signals.push(signal);verified=writes.length>1;
  throw new DOMException('Timed out','TimeoutError')
 };
 await assert.rejects(reserveFocus(api,input),/confirm/);
 assert.equal(writes.length,1);
 assert.equal(await reserveFocus(api,input),'saved');
 assert.deepEqual(writes,[writes[0],writes[0]],'Manual retry generated a different event ID');
 assert(signals.every(signal=>signal instanceof AbortSignal))
}
assert(canReserve(empty,true));
assert(!canReserve(empty,false));
for(const change of [{source:'google',connected:true},{editable:false},{source:undefined},{ok:false}]){
 const data={...empty,...change};
 assert(!canReserve(data,true));
 const f=fixture(data);
 await assert.rejects(f.run(),/Windows app/);
 assert.equal(f.calls.length,1)
}
for(const change of [{local:false},{day:'2099-02-29'},{time:'23:35'},{time:'9:15'},{minutes:0},
 {title:' '},{title:'x'.repeat(251)},{zone:'Missing/Timezone'},
 {zone:'America/New_York',day:'2099-03-08',time:'02:00'},
 {zone:'America/New_York',day:'2099-11-01',time:'01:30'}]){
 const f=fixture();
 await assert.rejects(f.run(change));
 assert.equal(f.calls.length,0,JSON.stringify(change))
}
for(const lost of [false,true]){
 const f=fixture({...empty,events:[{...event,start:'2099-06-01T00:00:00Z',end:event.start},
  {...event,start:event.end,end:'2099-06-01T03:00:00Z'}]},undefined,lost);
 assert.equal(await f.run(),'saved');
 assert.deepEqual(f.calls.map(c=>[c.method,c.path]),[['GET',query],['POST','/api/calendar'],['GET',query]]);
 const {request_id,...data}=f.calls[1].data;
 assert.match(request_id,/^[0-9a-f-]{36}$/);
 assert.deepEqual(data,{source:'windows-local',title:input.title,tz:input.zone,all_day:false,
  start:input.day+'T09:30',end:input.day+'T09:55'});
 assert.equal(await f.run(),'existing');
 assert.equal(f.calls.length,4)
}
for(const change of [
 {events:[{...event,title:'Another event'}]},
 {events:[{...event,source:'google',readonly:true}]},
 {events:[{all_day:true,start:'2099-05-31',end:'2099-06-02'}]},
 {events:[{...event,end:'invalid'}]}, {events:null},
 {google:{connected:false,message:'Google Calendar could not refresh.'}},
 {google:{connected:true,message:'Google Calendar could not refresh.'}}
]){
 const f=fixture({...empty,...change});
 await assert.rejects(f.run());
 assert.deepEqual(f.calls.map(c=>c.method),['GET'])
}
{
 const row={...event,id:'9318ab5a-a5bc-4c3b-9e3a-08e47e72ef29',version:'event-1',tz:input.zone,description:'',location:''};
 const match=(patch={},events=[row],calendar={})=>matchingFocus({...empty,events,...calendar},{...input,...patch});
 assert.equal(match().id,row.id);
 assert.equal(match({title:'Read chapter 1'}).id,row.id);
 for(const patch of [{local:false},{time:'09:31'},{day:'2099-06-02'},{title:'Other'}, {minutes:35}])assert.equal(match(patch),undefined);
 for(const change of [{editable:false},{source:'google'},{ok:false}])assert.equal(match({},[row],change),undefined);
 for(const change of [{source:'google'},{version:''},{id:'other'},{tz:'UTC'},{series:{}},{repeat:'daily'},{readonly:true},
  {location:'Park'},{description:'Note'},{remind:0},{all_day:true},{cancelled:true}])assert.equal(match({},[{...row,...change}]),undefined);
 assert.equal(match({},[row,{...row,id:'other'}]),undefined);
 const move={...input,time:'09:35'},writes=[];
 let stored={...row};
 const api=async(path,method='GET',body)=>{
  if(method==='GET')return {...empty,events:[stored]};
  writes.push({method,path,body});stored={...stored,version:'event-2',start:body.start+':00+08:00',end:body.end+':00+08:00'};
  throw Error('Lost response')
 };
 assert.equal(await reserveFocus(api,move,match()),'saved');
 assert.equal(await reserveFocus(api,move,match()),'existing');
 assert.deepEqual(writes,[{method:'PUT',path:'/api/calendar/'+row.id,body:{source:'windows-local',title:input.title,tz:input.zone,
  all_day:false,start:input.day+'T09:35',end:input.day+'T10:00',version:row.version}}]);
 assert.equal(match({day:'2000-01-01'},[{...row,start:'2000-01-01T01:30:00Z',end:'2000-01-01T01:55:00Z'}]),undefined);
}
{
 const f=fixture();
 await assert.rejects(f.run({day:'2000-01-01'}),/passed/);
 assert.equal(f.calls.length,1)
}
for(const after of [row=>({...row,id:'wrong'}),row=>({...row,title:'Edited'}),row=>({...row,end:row.start}),
 ()=>{throw Error('Lost the readback')} ]){
 const f=fixture(empty,after);
 await assert.rejects(f.run(),/confirm/);
 assert.equal(f.calls.length,3)
}
console.log('PASS approved desktop calendar writes, profile times, overlaps, lost responses and duplicate detection')
