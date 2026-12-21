// Entirely synthetic clocks and meetings. No server, task writes or calendar.
import assert from 'node:assert/strict';
import {planSlot,conflicts} from '../day/coachTime.ts';

const day='2026-12-21';
const plan=(events=[],options={})=>planSlot({
 day,zone:'Asia/Singapore',now:new Date('2026-12-20T23:00:00Z'),minutes:25,
 events,tasks:[],...options
});
function expectTime(slot,start,end){
 assert.equal(slot.start,start);
 assert.equal(slot.end,end);
 assert.equal(slot.available,!!start)
}
const open=plan();
expectTime(open,'08:00','08:25');
assert.deepEqual([open.busy,open.blocks,open.obstacles],[false,[],[]]);
expectTime(plan([],{now:new Date('2026-12-21T00:10:00Z')}),'08:15','08:40');
expectTime(plan([],{now:new Date('2026-12-21T00:10:00.001Z')}),'08:30','08:55');
expectTime(plan([],{now:new Date('2026-12-21T11:25:00Z'),minutes:30}),'19:30','20:00');
expectTime(plan([],{now:new Date('2026-12-21T11:26:00Z')}),'','');
expectTime(plan([],{day:'2026-12-20'}),'','');
expectTime(plan([],{day:'2026-12-22'}),'08:00','08:25');
for(const minutes of [0,-10,1.5,NaN,1441])expectTime(plan([],{minutes}),'','');

const events=[
 {start:'2026-12-20T23:35:00+08:00',end:'2026-12-21T00:10:00Z',title:'Late flight'},
 {start:'08:30',end:'08:55',title:'Briefing'},
 {time:'09:20',duration_minutes:15,summary:'Team'},
 {start:'2026-12-21T10:05',end:'2026-12-21T10:35',title:'Review'},
 {date:'2026-12-22',time:'08:00',end:'14:00',title:'Tomorrow'},
 {start:'10:40',end:'13:00',status:'cancelled'}
];
const booked=plan(events);
expectTime(booked,'10:45','11:10');
assert.equal(booked.busy,true);
assert.deepEqual(booked.obstacles,['Late flight','Briefing','Team','Review']);
assert.deepEqual(booked.blocks.map(b=>[b.start,b.end]),[[0,490],[510,535],[560,575],[605,635]]);
assert.equal(conflicts(booked.blocks,'08:10',20),false);
assert.equal(conflicts(booked.blocks,'08:10',21),true);
assert.equal(conflicts(booked.blocks,'08:31',2),true);
assert.equal(conflicts([],'23:55',5),false);
assert.equal(conflicts([],'23:55',6),true);
assert.equal(conflicts([],'05:00',30),false);
for(const bad of ['24:00','24:15','12:60','noon','', '9:00'])assert(conflicts([],bad,10));
assert(conflicts([],'10:00',0));
assert(conflicts([],'10:00',NaN));

const prior={text:'08:00 · Sketch ideas · 25 min',tags:['focus','on-'+day]};
const tasks=[prior,{...prior,text:'08:30 · Check the numbers · 30 min',done:true},
 {...prior,text:'08:30 · Call Alex · 60 min',tags:['on-2026-12-20']},{...prior,text:'Annual review'}];
const bookedTask=plan([],{tasks});
expectTime(bookedTask,'08:30','08:55');
assert.deepEqual(bookedTask.obstacles,['Sketch ideas']);
const trip={all_day:true,start:'2026-12-20',end:'2026-12-22',title:'Trip'};
const away=plan([trip]);
expectTime(away,'','');
assert.deepEqual(away.obstacles,['Trip']);
assert(conflicts(away.blocks,'03:30',10));
expectTime(plan([trip],{day:'2026-12-22'}),'08:00','08:25');
expectTime(plan([{all_day:true,date:day}]),'','');
expectTime(plan([{all_day:true,time:'00:00'}]),'','');
expectTime(plan([{time:'08:00',end:'10:00',date:'2026-12-22'}]),'08:00','08:25');
expectTime(plan([{start:'2026-12-20T23:30:00Z',end:'09:10'}]),'09:15','09:40');
expectTime(plan([{start:'2026-12-20T23:00:00',end:'2026-12-22T09:00:00'}]),'','');
expectTime(plan([{time:'08:00'}]),'09:15','09:40');
expectTime(plan([{time:'08:30',end:'09:00'}]),'08:00','08:25');
expectTime(plan([{time:'08:29',end:'09:00'}]),'09:15','09:40');
// On the spring transition, the 08:00 New York meeting is 12:00 UTC.
expectTime(plan([{start:'2027-03-14T12:00:00Z',end:'2027-03-14T13:00:00Z'}],
 {day:'2027-03-14',zone:'America/New_York',now:new Date('2027-03-14T10:00:00Z')}),'09:15','09:40');
console.log('PASS focus suggestions, buffers, multi-day events, time zones, tasks and manual conflicts')
