// In-memory checks only. No PC, model, microphone, chat, or vault access.
import assert from 'node:assert/strict';
import {journalIntent,appendJournal} from '../day/journalCapture.ts';

for(const [text,body,focus=''] of [
 ['Journal: My first day here.','My first day here.'],
 ['Dear journal, the sun came out!','the sun came out!'],
 ['Dear journal, that was a wonderful day.','that was a wonderful day.'],
 ['Journal: That was unexpected.','That was unexpected.'],
 ['Add to my journal: Tomorrow I start a new job.','Tomorrow I start a new job.','Career'],
 ['Hey Monosapien, add to my journal that I got promoted!','I got promoted!','Career'],
 ['Hey Monosapiens, add to my journal that I got promoted!','I got promoted!','Career'],
 ['Could you please log this in my journal: I passed the exam.', 'I passed the exam.','Learning'],
 ['I earned my MBA. Log this in my journal, please.','I earned my MBA.','Learning'],
 ['I just got promoted log this in my journal','I just got promoted','Career'],
 ['Journal this: I got rejected for the job.', 'I got rejected for the job.'],
 ['I spoke with a friend, can you add that to my diary?','I spoke with a friend'],
 ['Journal entry: I felt happy.\nIt was a good day.','I felt happy.\nIt was a good day.'],
 ['Dear diary, 今天真开心。','今天真开心。']
])assert.deepEqual(journalIntent(text),{body,automatic:true,focus},text);
for(const [text,focus] of [
 ['I was promoted at work today.','Career'], ['I’ve finally completed my first coding course.','Learning'],
 ['Today I landed a new job.','Career'],['I just learned a new skill!','Learning']
])assert.deepEqual(journalIntent(text),{body:text,automatic:false,focus},text);
for(const text of [
 'Open my journal','Journal:','Can you please journal this?', 'Please log this in my journal for me.',
 'Please add to my journal what I just said.',
 'Please add to my journal everything I said earlier.', 'Can you add this to my journal later?',
 'Can you add to my journal on the phone?', 'Can you put this in my journal for tomorrow?',
 'Journal: I accepted. Wait until I confirm before adding this.',
 'If I say yes, add this to my journal.', 'I might graduate. If I confirm, add that to my journal.',
 'Journal: I graduated. Check with me first.', 'Journal: I earned my degree. Not yet, please.',
 'Save to my journal if I confirm.', 'Add this to my journal, but wait for me to confirm.',
 'Journal: I earned my degree. Ask me before saving.',
 'How do I add this to my journal?', 'Tell me what I wrote in my journal yesterday.',
 'I passed my exam. Do not add this to my journal.', 'Please don’t write this in my journal.',
 'Journal: I passed my exam, but please don’t save it.', 'This is private. Log this in my journal.',
 'I earned my degree. Keep this between us.', 'Off the record, I got promoted.',
 'Dear diary, I changed my mind. Scratch that.', 'I got fired from my job.',
 'My friend got promoted.', 'If I passed my exam, would that count?', 'I want to learn a new skill.',
 'I finished breakfast.', 'I got a job offer. Should I take it?', 'I learned how to log this in my journal?'
])assert.equal(journalIntent(text),null,text);

const day='2026-12-21',path='/api/vault/journal/'+day;
const entry='I passed my exam. 🎓',original='Old thought.\r\n';
function rig({existing=original,read,write}={}){
 const state={valid:true,day,version:existing?'v1':'0',body:existing,calls:[],writes:[]};
 async function api(url,method='GET',payload){
  state.calls.push([url,method]);
  if(method==='GET'){
   if(read)return read(state);
   return {day:state.day,version:state.version,body:state.body}
  }
  state.writes.push(payload);
  if(write)return write(state,payload);
  if(payload.version!==state.version)throw Error('This changed elsewhere.');
  state.body=payload.body;state.version='v2';
  return {version:state.version}
 }
 return {state,run:(date=day,body=entry)=>appendJournal(api,date,body,()=>state.valid)}
}
for(const existing of [original,'','First','First\n\n']){
 const {run,state}=rig({existing});
 assert.equal(await run(),'saved');
 assert.deepEqual(state.calls,[[path,'GET'],[path,'PUT'],[path,'GET']]);
 assert.equal(state.writes[0].version,existing?'v1':'0');
 assert.equal(state.body,existing+(existing===''||existing.endsWith('\n\n')?'':existing.endsWith('\n')?'\n':'\n\n')+entry+'\n');
 assert.equal(await run(),'exists');
 assert.equal(state.writes.length,1)
}
{
 const {run,state}=rig();
 assert.equal(await run('../other'),'unknown');
 assert.equal(await run('2026-02-30'),'unknown');
 assert.equal(await run(day,'  '),'unknown');
 state.valid=false;
 assert.equal(await run(),'cancelled');
 assert.equal(state.calls.length,0)
}
for(const [options,expected,writes] of [
 [{existing:'First\n\n'+entry+'\n\nLater'},'exists',0],
 [{read:()=>({body:'missing version'})},'unknown',0],
 [{read:()=>({day:'2026-12-22',body:'wrong day',version:'v1'})},'unknown',0],
 [{read:s=>{s.valid=false;return s}},'cancelled',0],
 [{read:()=>{throw Error('Unavailable')}},'unknown',0],
 [{write:()=>({version:'v2'})},'unknown',1],
 [{write:()=>{throw Error('Timeout')}},'unknown',1],
 [{write:()=>{throw Error('This changed elsewhere. Copy any edits before reopening the record.')}},'conflict',1],
 [{write:s=>{s.valid=false;return {version:'v2'}}},'cancelled',1],
 [{write:s=>{s.version='v3';s.body='A different edit';return {version:'v2'}}},'conflict',1],
 [{write:(s,p)=>{s.version='v2';s.body=p.body;throw Error('Timeout')}},'exists',1],
 [{write:s=>{s.version='v2';s.body+=entry;throw Error('409')}},'exists',1]
]){
 const {state,run}=rig(options);
 assert.equal(await run(),expected);
 assert.equal(state.writes.length,writes)
}
const concurrent=rig();
assert.deepEqual(await Promise.all([concurrent.run(),concurrent.run()]),['saved','exists']);
assert.equal(concurrent.state.body.split(entry).length,2);
console.log('PASS journal requests, progress suggestions, privacy, readback, conflicts and cancellation');
