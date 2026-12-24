// Only a synthetic calendar. No server, network, files or personal records.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(name,context,next){
 if(name==='./showcase'&&context.parentURL.endsWith('/dayContext.ts'))
  return next('data:text/javascript,export const now=()=>new Date()',context);
 return next(['./dayContext','./coachTime','./coachCalendar'].includes(name)?name+'.ts':name,context)
}});
const {proposeWeek,bookWeek,calendarFile}=await import('../day/seasonCalendar.ts');
hooks.deregister();

const day='2099-06-01',zone='Asia/Singapore';
const request={day,zone,local:true,minutes:25,window:'Morning',tasks:[],
 titles:['Outline one section','Draft it','Read it aloud','Extra'],now:new Date(day+'T03:35:00Z')};
const calendar={source:'windows-local',editable:true,connected:false,events:[]};
const calls=[];
const slots=await proposeWeek(async(path,method='GET')=>{
 calls.push([path,method]);
 return {...calendar,events:[
  {all_day:true,start:'2099-06-02',end:'2099-06-04',title:'Travel'},
  {source:'google',start:'2099-06-04T00:00:00Z',end:'2099-06-04T01:00:00Z',title:'Review'}
 ]}
},{...request,tasks:[{text:'09:15 · Already planned · 25 min',tags:['on-2099-06-04','focus'],done:false}]});
assert.deepEqual(calls,[['/api/calendar?'+new URLSearchParams({start:'2099-05-31T16:00:00.000Z',end:'2099-06-07T16:00:00.000Z'}),'GET']]);
assert.deepEqual(slots.map(s=>[s.day,s.time,s.title]),[
 ['2099-06-04','09:45','Outline one section'],['2099-06-05','08:00','Draft it'],['2099-06-06','08:00','Read it aloud']
]);
assert(slots.every(slot=>slot.writable&&slot.known&&slot.minutes===25));
const paired=await proposeWeek(async()=>({...calendar,editable:false}),{...request,local:false,window:'Evening'});
assert.equal(paired.length,3);
assert(paired.every(s=>!s.writable&&s.known&&s.time==='17:00'));
// One-off, user-specified times are binding, even outside automatic hours.
const tuesday={...request,window:'Any time',minutes:30,day:'2026-12-21',now:new Date('2026-12-21T01:00Z'),
 preference:{day:'2026-12-22',at:'07:00'},titles:['Go for a walk']};
const exact=await proposeWeek(async()=>calendar,tuesday);
assert.deepEqual(exact.map(({day,time,minutes})=>[day,time,minutes]),[['2026-12-22','07:00',30]]);
const spanish=await proposeWeek(async()=>calendar,{...tuesday,preference:{day:'2026-12-27',after:1081}});
assert.deepEqual(spanish.map(({day,time,minutes})=>[day,time,minutes]),[['2026-12-27','18:15',30]]);
const conflict={...calendar,events:[{start:'2026-12-22T07:15+08:00',end:'2026-12-22T08:00+08:00'}]};
assert.deepEqual(await proposeWeek(async()=>conflict,tuesday),[]);
assert.deepEqual(await proposeWeek(async()=>calendar,{...tuesday,tasks:[{text:'07:00 · Breakfast · 30 min',tags:['on-2026-12-22']}]}),[]);
assert.deepEqual(await proposeWeek(async()=>calendar,{...tuesday,preference:{day:'2026-12-21',at:'07:00'}}),[]);
assert.deepEqual(await proposeWeek(async()=>calendar,{...tuesday,day:'2027-03-14',zone:'America/New_York',preference:{day:'2027-03-14',at:'02:15'}}),[]);
const tasksOnly=await proposeWeek(async()=>({connected:false,events:[]}),{...tuesday,allowTaskOnly:true});
assert.equal(tasksOnly.length,1);
assert.equal(tasksOnly[0].known,false);
assert.equal(tasksOnly[0].writable,false);
const noCalendar={source:'none',connected:false,events:[]};
assert.deepEqual(await proposeWeek(async()=>noCalendar,{...tuesday,allowTaskOnly:true}),tasksOnly);
assert.deepEqual(await proposeWeek(async()=>noCalendar,tuesday),[]);
assert.deepEqual(await proposeWeek(async()=>({...noCalendar,connected:true}),{...tuesday,allowTaskOnly:true}),[]);
const one=await proposeWeek(async()=>({...calendar,events:[{all_day:true,start:day,end:'2099-06-07'}]}),request);
assert.deepEqual(one.map(s=>s.day),['2099-06-07']);
for(const result of [null,{}, {events:[],connected:false},{...calendar,events:null},
 {...calendar,ok:false},{...calendar,events:[{}]},
 {...calendar,events:[{start:'bad',end:'worse'}]},
 {...calendar,events:[{start:'2099-06-06',end:'2099-06-04',all_day:true}]},
 {...calendar,google:{connected:false,message:'Google Calendar could not refresh.'}},
 {...calendar,google:{connected:true,message:'Google Calendar could not refresh.'}},
 {...calendar,events:[{all_day:true,start:day,end:'2099-06-08'}]}]){
 assert.deepEqual(await proposeWeek(async()=>result,request),[])
}
for(const patch of [{truncated:true},{nextPageToken:'more'},{hasMore:true},{source:'cache'},
 {events:Array(250).fill({start:day,end:'2099-06-02',all_day:true})},
 {events:[{start:'2099-06-01T09:00',end:'2099-06-01T10:00'}]}]){
 assert.deepEqual(await proposeWeek(async()=>({connected:true,events:[],...patch}),request),[])
}
assert.deepEqual(await proposeWeek(async()=>{throw Error('Offline')},request),[]);
for(const change of [{zone:'Unknown/Zone'},{day:'2099-02-29'},{minutes:-1},{titles:[]}]){
 let reads=0;
 assert.deepEqual(await proposeWeek(async()=>{reads++;return calendar},{...request,...change}),[]);
 assert.equal(reads,0)
}

// Simulate the native GET/POST/GET contract, including a dropped response
// after the first write, a stale second day, and a later retry.
const opts={zone,local:true,active:()=>true};
const rows=[],writes=[];
let blocked=true;
const api=async(path,method='GET',data)=>{
 if(method==='GET'){
  const query=new URL(path,'https://invalid.test').searchParams;
  const events=rows.filter(e=>Date.parse(e.start)>=Date.parse(query.get('start'))&&Date.parse(e.start)<Date.parse(query.get('end')));
  if(blocked&&query.get('start')==='2099-06-04T16:00:00.000Z')
   events.push({start:'2099-06-05T00:00:00Z',end:'2099-06-05T00:30:00Z',title:'New meeting'});
  return {...calendar,events}
 }
 writes.push({path,method,data});
 rows.push({id:data.request_id,title:data.title,start:data.start+':00+08:00',end:data.end+':00+08:00',all_day:false});
 if(rows.length===1)throw Error('Lost response');
 return {id:data.request_id}
};
{
 const posts=[];let row;
 const adapter=async(path,method='GET',data)=>{
  if(method==='GET')return {...calendar,events:row?[row]:[]};
  posts.push(data);row={id:data.request_id,title:data.title,start:data.start+':00+08:00',end:data.end+':00+08:00'}
 };
 const twice=await Promise.all([bookWeek(adapter,slots,opts),bookWeek(adapter,slots,opts)]);
 assert.equal(posts.length,slots.length,'A weekly plan was submitted twice');
 assert(twice.every(r=>r.saved.length===slots.length&&!r.remaining.length))
}
const partial=await bookWeek(api,slots,opts);
assert.deepEqual(partial,{saved:slots.slice(0,1),remaining:slots.slice(1)});
assert.equal(writes.length,1);
blocked=false;
assert.deepEqual(await bookWeek(api,[...slots,slots[0]],opts),{saved:slots,remaining:[]});
assert.equal(writes.length,3);
assert.deepEqual(writes.map(w=>w.data.title),request.titles.slice(0,3));
assert(writes.every(w=>w.method==='POST'&&w.path==='/api/calendar'&&w.data.source==='windows-local'));
assert.deepEqual(await bookWeek(api,slots,opts),{saved:slots,remaining:[]});
assert.equal(writes.length,3);
for(const [choices,params] of [[paired,opts],[slots,{...opts,local:false}],[slots,{...opts,active:()=>false}]]){
 let attempts=0;
 assert.deepEqual(await bookWeek(async()=>{attempts++},choices,params),{saved:[],remaining:choices});
 assert.equal(attempts,0)
}
{
 let alive=true,attempts=0;
 const close=async()=>{alive=false;attempts++;return calendar};
 assert.deepEqual(await bookWeek(close,slots,{...opts,active:()=>alive}),{saved:[],remaining:slots});
 assert.equal(attempts,1)
}
{
 let attempts=0;
 const unverified=async()=>{attempts++;return calendar};
 assert.deepEqual(await bookWeek(unverified,slots,opts),{saved:[],remaining:slots});
 assert.equal(attempts,3)
}

const file=calendarFile([...paired,paired[0]],zone);
assert(file.startsWith('BEGIN:VCALENDAR\r\n'));
assert(file.endsWith('END:VCALENDAR\r\n'));
assert.equal(file.match(/BEGIN:VEVENT/g).length,3);
assert.equal(file.match(/CLASS:PRIVATE/g).length,3);
assert.match(file,/DTSTART:20990601T090000Z\r\nDTEND:20990601T092500Z/);
assert.deepEqual(file.match(/^UID:.+$/gm),calendarFile(paired,zone).match(/^UID:.+$/gm));
assert.doesNotMatch(file,/ATTENDEE|ORGANIZER|VALARM|METHOD:REQUEST/);
const title='A,B;C\\D\r\nATTENDEE:example\r\nBEGIN:VALARM '+('努力🌱'.repeat(24));
const safe=calendarFile([{...paired[0],title}],zone);
assert(!/^ATTENDEE:|^BEGIN:VALARM/m.test(safe));
assert(safe.split('\r\n').every(line=>Buffer.byteLength(line)<=75));
assert(safe.replaceAll('\r\n ','').includes('SUMMARY:A\\,B\\;C\\\\D ATTENDEE:example BEGIN:VALARM '+('努力🌱'.repeat(24))));
const ny='America/New_York';
const spring=await proposeWeek(async()=>calendar,{...request,zone:ny,day:'2099-03-07',now:new Date('2099-03-07T00:00Z')});
const travel=calendarFile(spring,ny);
assert.match(travel,/DTSTART:20990307T130000Z/);
assert.match(travel,/DTSTART:20990308T120000Z/);
for(const patch of [{day:'2099-03-08',time:'02:15'},{day:'2099-11-01',time:'01:15'},{time:'23:55'},{known:false}])
 assert.throws(()=>calendarFile([{...paired[0],...patch}],ny));
assert.throws(()=>calendarFile([],ny));
console.log('PASS weekly previews, desktop-only booking, partial retries, paired calendar export, escaping and DST')
