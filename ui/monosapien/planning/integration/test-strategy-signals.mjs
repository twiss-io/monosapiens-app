// Synthetic snapshots only. Never read the owner's profile, tasks or calendar.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(name,context,next){
 return next(name.startsWith('.')&&!name.endsWith('.ts')?name+'.ts':name,context)
}});
const {strategySignals}=await import('../day/strategySignals.ts');
const {strategyTag,reviewTitle}=await import('../day/strategyExecute.ts');
hooks.deregister();

const today='2026-12-23',yesterday='2026-12-22',tomorrow='2026-12-24';
const life={today,person:{timezone:'Asia/Singapore'},vault:'/private/example'};
const run=(extra={})=>strategySignals({today,life,seasons:[],events:[],book:{version:'v1',tasks:[]},...extra});
const get=(n,extra)=>run(extra).find(s=>s.index===n);
const tasks=(...tasks)=>({version:'v1',tasks});
const task=(tag,day,text,extra={})=>({id:1,tags:['focus',tag,'on-'+day],text,done:false,...extra});
const season=(pillar,other={})=>({pillar,goal:'A goal for '+pillar,week:'First experiment',tag:'season-'+pillar.toLowerCase(),
 start:today,weeks:12,minutes:25,coach:'',why:'',...other});
const empty=run();
assert.deepEqual(empty.map(s=>s.index),Array.from({length:12},(_,i)=>i));
assert.ok(empty.every(s=>s.priority===0&&!s.evidence&&s.question.endsWith('?')&&s.headline&&s.action));
assert.equal(new Set(empty.map(s=>s.question)).size,12);
assert.deepEqual(strategySignals({}),empty);
assert.deepEqual(run({life:{pillars:[{id:'01',pct:0,xp:1},{id:'09',pct:100,xp:9000}]}}),empty);

const plan={index:8,goal:'Increase monthly business cash flow from $6k to $20k in 90 days',metric:'Monthly cash flow',
 start:today,days:90,day:tomorrow,step:'Confirm payment dates',minutes:30,review:'2026-12-30',phases:['Check','Test','Review']};
const tag=strategyTag(plan);
const cash=get(8,{strategies:[plan],book:tasks(task(tag,plan.day,plan.step),task(tag,plan.review,reviewTitle(plan)))});
assert.ok(cash.priority>=3);
assert.match(cash.evidence,/90-day.*[Cc]ash flow.*\$14,000.*month/);
assert.match(cash.question,/payments/);
for(const goal of ['Monthly business cash flow from SGD 6k to USD 20k','Cash flow from $6k to $20k in 90 days'])
 assert.doesNotMatch(get(8,{strategies:[{...plan,goal}]}).evidence,/14,000/);
const finance=season('Finance',{goal:plan.goal,measure:plan.metric,from:'6000',to:'20000',start:yesterday,
 history:[today+' | 10000 | Personal observation',yesterday+' | 7000 | First reading',tomorrow+' | 20000 | Future']});
const gap=get(9,{seasons:[finance]});
assert.match(gap.evidence,/2026-12-23 reading \$10,000.*gap \$10,000/);
assert.doesNotMatch(JSON.stringify(gap),/Personal observation|First reading|Future/);
const less=season('Time',{from:'5',to:'2',measure:'Evening meetings',history:[today+' | 1 | A note']});
assert.ok(get(3,{seasons:[less]}).priority<3);
assert.match(get(3,{seasons:[less]}).headline,/reached/);
assert.match(get(3,{seasons:[{...less,history:[today+' | 6 | A note']}]}).headline,/baseline/);

const health=season('Health',{goal:'Spend more evenings outside',start:'2026-12-16'});
const walk=task(health.tag,today,'17:30 · Take a walk · 20 min');
assert.match(get(2,{seasons:[health],book:tasks(walk)}).headline,/review/);
assert.match(get(2,{seasons:[health],book:tasks(task(health.tag,yesterday,'Walk',{done:true}))}).evidence,/Steps planned since.*1 of 1 marked done/);
const review={kind:'weekly_review',pillars:['03'],ts:'2026-12-22T16:15:00Z',note:'Sensitive observations'};
const reviewed=get(2,{life:{...life,activity:[review]},seasons:[health],book:tasks(walk)});
assert.ok(reviewed.priority>0&&reviewed.priority<3);
assert.equal(get(2,{life:{...life,activity:[review]}}).evidence,'Review recorded on '+today+'.');
assert.doesNotMatch(JSON.stringify(reviewed),/Sensitive|private/);
assert.equal(get(2,{seasons:[{...health,review:'Monthly'}],book:tasks(walk)}).priority,2);
assert.ok(get(2,{seasons:[{...health,start:tomorrow}]}).priority<3);
assert.ok(get(2,{seasons:[{...health,start:today}],book:null}).priority<3);

const family=season('People',{goal:'More time with family'});
const split=get(4,{seasons:[family],book:tasks(task('work',today,'Prepare pitch'),task('work',tomorrow,'Run trial'))});
assert.ok(split.priority>=3);
assert.match(split.evidence,/2 open steps planned for Work/);
assert.match(split.question,/Work.*People/);
const event={start:'2026-12-23T09:30:00Z',end:'2026-12-23T10:30:00Z',title:'Doctor visit',pillars:['05']};
const conflict={events:[event],seasons:[health],book:tasks(walk)};
assert.match(get(2,conflict).headline,/overlap/);
assert.match(get(4,conflict).evidence,/planned/);
assert.doesNotMatch(JSON.stringify(run(conflict)),/Doctor visit|completed/);
for(const extra of [{title:'Focus · Take a walk',end:'2026-12-23T09:50:00Z'},{status:'cancelled'},{hidden:true},{start:tomorrow},{end:null}])
 assert.doesNotMatch(get(2,{...conflict,events:[{...event,...extra}]}).headline,/overlap/);
const priority=run({seasons:[health,family],book:tasks(walk,task(family.tag,yesterday,'Call home'),
 task('legacy',today,'Find a mentor',{blocked:true}),task('faith',yesterday,'Private reflection',{done:true}))});
assert.ok(priority.every((s,i)=>i===0||s.priority<=priority[i-1].priority));
assert.deepEqual(priority.slice(0,2).map(s=>s.index),[4,11]);
assert.match(priority[0].evidence,/Call home.*2026-12-22/);
assert.match(priority[1].headline,/blocked/);
assert.ok(priority.find(s=>s.index===0).priority<3);
assert.doesNotMatch(JSON.stringify(priority),/Private reflection/);
assert.deepEqual(run({life:{...life,activity:[{...review,ts:tomorrow},{...review,hidden:true},{...review,unconfirmed:true},null]},
 events:[null,{...event,private:true}],seasons:[null],book:tasks(null,{...walk,n:2,unconfirmed:true})}),empty);
console.log('PASS 12 strategy signals, gaps, review dates, priorities, planning conflicts, trade-offs and privacy');
