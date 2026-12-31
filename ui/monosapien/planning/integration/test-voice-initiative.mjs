import assert from 'node:assert/strict'
import {createDailyMemory} from '../day/laneRecords/dailyMemory.js'
import {requestedCertificate} from '../day/laneRecords/certificateIntent.js'
const day='2026-12-30'
const origin='Review the lease for Forma in London tomorrow.'
let tick=0
function scenario(seed=[],canDiscuss=false){
 const rows=structuredClone(seed),before=new Map()
 const db={
  list:async key=>structuredClone(rows.filter(r=>!key||r.pillar===key)),
  async save(row){
   const existing=rows.findIndex(r=>r.id===row.id)
   if(row.id&&rows[existing]?.version!==row.version)throw Error('Changed elsewhere')
   const item={...row,id:row.id||'entry'+tick,version:++tick}
   if(existing>=0){before.set(tick,rows[existing]);rows[existing]=item}else rows.push(item)
   return item
  },
  async undo(item){const i=rows.findIndex(r=>r.version===item.version);assert(i>=0);rows.splice(i,1,...(before.has(item.version)?[before.get(item.version)]:[]))},
  async addGroup(group){return Promise.all(group.map(r=>db.save(r)))},
  async undoGroup(group){for(const row of group)await db.undo(row)}
 }
 const memory=createDailyMemory({today:()=>day,canDiscuss,rooms:db,archive:{...db,list:async()=>rows.filter(r=>r.kind)}})
 return {rows,memory,say:text=>memory.handle(text,{voice:true})}
}
{
 const {rows,say}=scenario()
 assert((await say(origin)).saved)
 assert.equal(rows[0].fields.review,'2026-12-31')
 assert(!rows[0].fields.checkIn)
 const id=rows[0].id
 assert((await say('Change tomorrow to Friday.')).saved)
 assert.equal(rows.length,1)
 assert.equal(rows[0].id,id)
 assert.equal(rows[0].fields.review,'2027-01-01')
 assert.equal(rows[0].fields.location,'London')
 assert.match((await say('Review my week')).spoken,/lease.*1 January/i)
 await say('Undo that')
 assert.equal(rows[0].fields.review,'2026-12-31')
 assert.match((await say(origin)).message,/already in Work/)
 assert.equal(rows.length,1)
}
{
 const {rows,say}=scenario()
 await say(origin)
 rows[0].version++
 assert.match((await say('Move it to Friday')).message,/changed elsewhere/i)
 assert.equal(rows[0].fields.review,'2026-12-31')
}
const maya={id:'m',version:1,title:'Maya Tan',pillar:'People',date:day,fields:{profileKind:'person',company:'Acme'}}
const meal='Maya loves spicy noodles.'
for(const seed of [[],[maya]]){
 const {rows,say}=scenario(seed)
 assert((await say(meal)).saved)
 assert.match((await say('What does Maya like?')).message,/spicy noodles/)
 assert(!(await say(meal)).saved)
 assert.equal(rows.length,1)
 assert((await say('Maya loves pizza.')).preview)
 assert.equal(rows[0].fields.favourite,'spicy noodles')
 await say('Discard')
 await say('Undo')
 assert.deepEqual(rows,seed)
}
{
 const {say,rows}=scenario([maya,{...maya,id:'m2',title:'Maya Lim'}])
 assert.match((await say(meal)).message,/Maya Tan.*Maya Lim/)
 assert((await say('two')).preview)
 assert(!rows.some(r=>r.fields.favourite))
}
{
 const {say,rows}=scenario()
 await say('Ask me before saving.')
 assert((await say(meal)).preview)
 await say('discard')
 await say('Turn on quick saves')
 assert((await say('I finished reading The Great Gatsby.')).saved)
 await say('Undo')
 assert.equal(rows.length,0)
}
for(const line of ['Nobody likes pizza.', 'She loves rice.', 'Just listen. Maya likes rice.',"Maya loves spicy noodles but don't save this.",'Review the lease for Forma tomorrow and email the team.', 'I slept 7 hours.', 'I am grateful for my family.', 'Maya might like pasta.', 'Transfer 20 dollars to Maya.', 'Do not record this. Maya likes sushi.','If we review the lease for Forma tomorrow.']){
 const {say,rows}=scenario()
 await say(line)
 assert.equal(rows.length,0,line)
}
{
 const {say}=scenario([{id:'f',date:day,pillar:'People',fields:{next:'2026-12-31'}}])
 assert.match((await say('I need to review the lease for Forma tomorrow.')).spoken,/People follow-up.*delegating/)
 assert.match((await say('Review my week')).spoken,/same day.*delegate/i)
 assert.match((await say('What am I missing this week?')).spoken,/same day.*delegate/i)
}
for(const f of [{private:true},{status:'Done'},{archived:true},{hidden:true}]){
 const {say}=scenario([{id:'f',date:day,pillar:'People',fields:{next:'2026-12-31',...f}}])
 assert.doesNotMatch((await say(origin)).spoken,/follow-up/)
}
{
 const {memory,say,rows}=scenario()
 assert((await say('Save in Career: Speak at the founders conference.')).saved)
 assert((await memory.keepPlan('Career','Start with the customer interviews.')).saved)
 assert.equal(rows.length,2)
 await say('Undo')
 assert.equal(rows.length,1)
 assert((await memory.handle('Save in Career: Ask about partnerships.')).preview)
}
{
 const {rows,memory,say}=scenario([],true)
 assert((await memory.handle('Save in Career: Mentor a new manager.')).preview)
 assert.equal(await memory.handle("I'm not sure."),null)
 assert.equal(memory.pending,false)
 assert.equal(memory.paused,true)
 assert.equal(memory.draftPillar,'Career')
 assert.equal(await say('Yes.'),null)
 assert.equal(await say('Why would that help?'),null)
 assert.equal(rows.length,0)
 assert((await say('Resume draft')).preview)
 assert((await say('Save it')).saved)
 assert.equal(rows.length,1)
 assert.equal(memory.paused,false)
 assert((await memory.handle('I slept 6 hours.')).preview)
 memory.pauseDraft()
 assert.equal(await say('Yes.'),null)
 assert((await say('Discard draft')).message.includes('discarded'))
 assert.equal(memory.paused,false)
 assert.equal(rows.length,1)
}
{
 const {memory,say,rows}=scenario([],true)
 for(const line of ["I learned that sales are down, help me decide what to do",
  "I finished reading The Great Gatsby, what do you think of the ending",
  "My career goal is to expand, challenge my assumptions", "What am I missing?"]){
   assert.equal(await say(line),null,line)
   assert(!memory.pending)
 }
 assert.equal(rows.length,0)
}
const frame='Save this certificate. The title is Leading Teams. The skill is delegation. I will let Amir lead the next review.'
const patch={kind:'certificate',title:'Leading Teams',skill:'delegation',apply:'I will let Amir lead the next review.'}
assert(requestedCertificate(frame,patch))
for(const other of [{title:'Leading'},{apply:''},{skill:'Leading Teams'},{issuer:'Someone'},{title:'Other course'},{kind:'practice'},{date:'2026-12-01'}])assert(!requestedCertificate(frame,{...patch,...other}))
for(const text of ['Maybe '+frame,frame+' Wait.',frame+' Ask first.',frame+' Do not save it.'])assert(!requestedCertificate(text,patch))
console.log('PASS voice captures, review edits, conflicts, named contacts, duplicates, opt-out, undo, cross-pillar review, certificate grounding')
