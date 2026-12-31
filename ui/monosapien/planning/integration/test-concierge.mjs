import assert from 'node:assert/strict'
import {weeklyDecisions} from '../day/laneRecords/weeklyDecisions.js'
import {flowering} from '../day/laneRecords/seasons.js'
import {registerHooks} from 'node:module'
const hook=registerHooks({resolve(n,c,next){
 return next(n.startsWith('.')&&!/\.[jt]s$/.test(n)?n+'.ts':n,c)
}})
const {createDailyMemory}=await import('../day/laneRecords/dailyMemory.js')
const {noteRequest,parseCards,cardData}=await import('../day/laneRecords/boardData.js')
const {strategySignals}=await import('../day/strategySignals.ts')
hook.deregister()
const date='2026-10-01', today=()=>date
const records=[
 {id:'one',date,pillar:'Career',fields:{stage:'Achieved'}},
 {id:'one',date,pillar:'Career',fields:{stage:'Achieved'}},
 {id:'two',date,pillar:'Finance',fields:{stage:'Achieved',review:date}},
 {id:'three',date,pillar:'Time',fields:{status:'Planned',minutes:100}},
 {id:'four',date,pillar:'Health',private:true,fields:{review:date}},
 {id:'five',date,pillar:'Work',fields:{review:date}}]
const review=weeklyDecisions(records,date)
assert.equal(review.length,2)
assert.match(review[0].text,/1 marked/)
assert.equal(review[1].room,'Work')
assert.equal(flowering(records,date).level,2)
assert.equal(flowering(records.slice(2),date).level,0)
console.log('PASS weekly outcomes, duplicate, private and planned activity, tree milestones')
const plan={index:6,goal:'Hand over proposals',metric:'Independent decisions',start:date,days:90,day:date,step:'Align with Maya',minutes:20,review:'2026-10-07',phases:['Trial','Review','Delegate']}
for(const d of [1,3,7,14,30,60,90]){
 const day=new Date(Date.parse(date)+(d-1)*86400000).toISOString().slice(0,10)
 const result=strategySignals({today:day,strategies:[plan],events:[],seasons:[],life:{today:day},book:{version:'v',tasks:[]}})
 assert.match(result.find(x=>x.index===6).headline,new RegExp('Day '+d+' of 90'))
}
console.log('PASS 7 review checkpoints')
const multi='I slept 7 hours. I finished reading The Art of Learning.'
assert.equal(noteRequest(multi,date),multi)
for(const s of ['I slept 7 hours.',multi+' Can you help me make a plan?', 'I am ready for a 90 day plan for my company.'])assert.equal(noteRequest(s,date),undefined)
console.log('PASS multi-pillar board routing and ordinary conversation')
const alex={id:'people/alex',title:'Alex Tan',pillar:'People',version:1,date,fields:{profileKind:'person'}}
let db=[alex],saved=0,undone=0,automatic=false
const memory=createDailyMemory({today,archive:{},rooms:{list:async()=>db,save:async row=>{saved++;db=[row];return row},undo:async()=>{undone++;db=[alex]}},quickSaves:()=>automatic})
const ask='Remember that Alex likes cycling'
const draft=await memory.handle(ask)
assert(draft.preview&&draft.quickOption)
assert.match(draft.message,/cycling/)
assert.equal(saved,0)
await memory.handle('Discard')
automatic=true
assert((await memory.handle(ask+' only sometimes')).preview)
assert.equal(saved,0)
await memory.handle('Discard')
assert((await memory.handle(ask)).saved)
assert.equal(db[0].fields.recreation,'cycling')
assert.equal(saved,1)
await memory.handle(ask)
assert.equal(saved,1)
await memory.handle('Undo')
assert.equal(undone,1)
db=[alex,{...alex,title:'Alex Wang',id:'people/wang'}]
assert.match((await memory.handle(ask)).message,/more than one/)
assert.equal(saved,1)
console.log('PASS opt-in interest capture, undo, duplicate and ambiguity protection')

const restricted=['Finance','Work','People','Learning','Time','Health'].map((pillar,i)=>({id:'restricted'+i,title:'Restricted title',pillar,date,fields:{review:date},...([{}, {private:true},{archived:true},{hidden:true},{unconfirmed:true},{guess:true}][i])}))
const oldWork={id:'w',pillar:'Work',title:'A handover',date:'2026-08-01',fields:{review:'2026-09-30'}}
const askDaily=async(rows,msg)=>createDailyMemory({rooms:{list:async()=>rows},archive:{list:async()=>[]},today}).handle(msg)
const agenda=await askDaily([...restricted,oldWork],'Review my week')
assert.deepEqual(agenda.decisions,weeklyDecisions([oldWork],date))
assert.equal(agenda.decisions[0].id,'w')
assert(!JSON.stringify(agenda).includes('Restricted'))
assert(!(await askDaily(restricted,'Review my week')).entries)
assert.match((await askDaily([{...alex,fields:{recreation:'cycling',favourite:'laksa'}}],'What does Alex like?')).message,/cycling, laksa/)
assert.doesNotMatch((await askDaily([{...alex,fields:{recreation:'cycling',favourite:'laksa'}}],"What's Alex's favourite dish?")).message,/cycling/)
const {dailyInsight}=await import('../day/dailyInsight.ts')
const cue=dailyInsight({approvals:[{}],events:[{title:'Meeting',time:'12:00'}],now:new Date('2026-12-31T10:00:00Z'),clock:()=> '10:00',timeFor:()=> '12:00'})
assert.equal(cue.action,'queue')
console.log('PASS shared agenda privacy, old commitments, interest vs dish, approval routing')


const goals="I'm trying to grow my business, get fitter and spend more time with my family."
const org='I want to restructure my three companies and review which decisions the directors should own.'
for(const example of [goals,org])assert.equal(noteRequest(example,date),example)
assert.deepEqual(parseCards(goals,date).map(t=>cardData(t,date).pillar),['Time','Career','Health','People'])
assert.equal(parseCards(org,date).filter(t=>t.placeholder).length,3)
assert.equal(noteRequest('I do not want to restructure my three companies.',date),undefined)
assert.equal(noteRequest("I am tired and don't want to work.",date),undefined)
const linked=weeklyDecisions([oldWork,{id:'home',date,pillar:'People',fields:{next:date}}],date)
assert.equal(linked.find(x=>x.label.includes('trade-off')).id,'w')
const {ledger}=await import('../day/laneRecords/ledger.js')
const sample=(id,kind,amount,currency='SGD',when=date)=>({id,date:when,title:'Deposit',fields:{kind,amount,currency}})
const money=ledger([sample('a','Asset',400),sample('b','Asset',1,'SGD','2026-09-30'),sample('c','Liability',30),sample('d','Inflow',50),sample('e','Outflow',8),sample('f','Outflow',5,'USD'),sample('d','Inflow',50),sample('g','Inflow',3,'SGD','2026-11-01')],date)
assert.equal(money.length,2)
assert.equal(money[0].Asset-money[0].Liability,370)
assert.equal(money[0].Inflow-money[0].Outflow,42)
assert.equal(money[1].Outflow,5)
console.log('PASS linked goal and company drafts, cross-room challenge, per-currency balances and transactions')



// A direct conflict is stronger evidence than an older unrelated task.
const paired=weeklyDecisions([oldWork,
 {id:'w2',date,pillar:'Career',fields:{review:date}},
 {id:'person',date,pillar:'People',fields:{next:date}},
 {id:'training',date:'2026-09-20',pillar:'Health',fields:{status:'Done'}},
 {id:'due',date,pillar:'Work',fields:{status:'Decided'}},
 {id:'unknown',date,pillar:'Health',fields:{guess:true,status:'Done'}}],date)
assert.equal(paired.find(d=>d.label.includes('trade-off')).id,'w2')
assert.match(paired[0].text,/1 marked.*Previous seven days · 1 marked/)
assert.equal(paired.filter(d=>d.label==='Across two weeks').length,1)
assert.equal(weeklyDecisions([oldWork,{date,pillar:'People',fields:{next:'2026-10-07'}}],date).some(d=>d.label.includes('trade-off')),false)
const baseline=Array.from({length:100},(_,i)=>({date:new Date(Date.UTC(2026,1,i+1)).toISOString().slice(0,10)}))
for(const flag of ['hidden','private','archived','guess','unconfirmed']){
 const stamp='2026-10-02'
 const entry={date:stamp,pillar:'Learning',kind:'certificate',fields:{[flag]:true}}
 assert.equal(flowering([entry],stamp).level,0)
 assert.deepEqual(weeklyDecisions([entry],stamp),[])
}
const bloom=n=>flowering(baseline.slice(0,n),'2026-10-02').level
assert.equal(bloom(1),0);assert(bloom(5)<bloom(17));assert.equal(bloom(30),1)
assert.equal(bloom(30),bloom(100))
const delayed=dailyInsight({now:new Date('2026-10-01T10:00:00Z'),life:{person:{timezone:'UTC'}},clock:()=> '10:00',timeFor:()=>'',open:[{id:1,due:'2026-10-01'},{id:2,due:'2026-09-20'}]})
assert.equal(delayed.action,'rec-task-2')
assert.match(delayed.question,/11 days ago/)
console.log('PASS date ranking, evidence comparison, privacy, progressive flowering and older task handoff')

const {comparisonLead}=await import('../day/laneRecords/recordCompare.js')
const prevEntry={title:'Balance',date:'2026-09-30',fields:{account:'Main',amount:100,kind:'Asset',currency:'SGD',hours:6,energy:6}}
const latestEntry={...prevEntry,date,fields:{...prevEntry.fields,hours:6.5,energy:8,amount:140}}
assert.match(comparisonLead('health',prevEntry,latestEntry),/30 min more sleep, energy up 2/)
assert.equal(comparisonLead('health',prevEntry,latestEntry),comparisonLead('health',latestEntry,prevEntry))
assert.equal(comparisonLead('health',prevEntry,{date}),"")
assert.equal(comparisonLead('finance',prevEntry,latestEntry),'Balance change · SGD +40')
assert.equal(comparisonLead('finance',prevEntry,{...latestEntry,fields:{...latestEntry.fields,currency:'USD'}}),'')
assert.equal(comparisonLead('finance',prevEntry,{...latestEntry,title:'Equipment'}),'')
console.log('PASS comparison order, missing readings, mixed currencies and unmatched assets')
