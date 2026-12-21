// Pure text in, editable hints out. No browser or backend required.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const resolver=registerHooks({resolve(name,context,next){
 return next(name==='./seasonPlan'?'./seasonPlan.ts':name,context)
}});
const {splitGoals,rhythmHint,targetHint,timePreference}=await import('../day/conversationHints.ts');
resolver.deregister();

assert.deepEqual(splitGoals('I want to earn $20k a month, run 5k and learn Japanese'),[
 {goal:'earn $20k a month',pillar:'Finance'},{goal:'run 5k',pillar:'Health'},{goal:'learn Japanese',pillar:'Learning'}
]);
assert.deepEqual(splitGoals('Earn $20,000 a month, spend time with friends and family, and read a book.'),[
 {goal:'Earn $20,000 a month',pillar:'Finance'},{goal:'spend time with friends and family',pillar:'People'},{goal:'read a book',pillar:'Learning'}
]);
assert.deepEqual(splitGoals('1. Run a small business\n2. I want to start a podcast\n• Save time on admin').map(x=>x.pillar),['Work','Brand','Time']);
assert.deepEqual(splitGoals('I want $20k a month. I make 6k today, 3.5k recurring per signed client.').map(x=>x.pillar),['Finance']);
assert.equal(splitGoals('Speak French and Japanese with friends and family').length,1);
assert.deepEqual(splitGoals('   \n;'),[]);

assert.deepEqual(rhythmHint('twice a week for 25 minutes in the mornings'),{count:2,minutes:25,window:'Morning'});
assert.deepEqual(rhythmHint('An 8-week plan, 3x a week, 45 mins each afternoon.'),{weeks:8,count:3,minutes:45,window:'Afternoon'});
assert.deepEqual(rhythmHint('twelve weeks, fifteen minutes once a week, any time'),{weeks:12,count:1,minutes:15,window:'Any time'});
assert.deepEqual(rhythmHint('An hour on two evenings per week for four weeks'),{weeks:4,count:2,minutes:60,window:'Evening'});
assert.deepEqual(rhythmHint('I could spare 30 minutes 5 times a week for 10 weeks'),{minutes:30});
assert.deepEqual(rhythmHint('not mornings'),{});
assert.deepEqual(rhythmHint('15 or 25 minutes'),{});
assert.deepEqual(rhythmHint('45 minutes each morning and evening'),{minutes:45});

const monday='2026-12-21';
for(const [text,minutes,preference] of [
 ['Walk for 30 minutes every Tuesday at 7 am',30,{day:'2026-12-22',at:'07:00'}],
 ['Walk on Tuesday at 7 a.m. for thirty minutes',30,{day:'2026-12-22',at:'07:00'}],
 ['I want to learn Spanish on Sundays after 6 pm for 30 minutes',30,{day:'2026-12-27',after:1081}],
 ['Take a break at 12:15 pm tomorrow for 30m',30,{day:'2026-12-22',at:'12:15'}],
 ['Stretch at 06:30 today for ten minutes',10,{day:monday,at:'06:30'}],
 ['Focus 90 min before noon next Monday',90,{day:'2026-12-28',before:720}],
 ['Deep work on 2026-12-31 at 11:25 for 1.5 hours',90,{day:'2026-12-31',at:'11:25'}],
 ['Write a chapter on January 2 at 9:15am for half an hour',30,{day:'2027-01-02',at:'09:15'}],
 ['Call my family on 23 Dec 2026 at 7pm for 20 mins',20,{day:'2026-12-23',at:'19:00'}]
]){
 assert.equal(rhythmHint(text).minutes,minutes,text);
 assert.deepEqual(timePreference(text,monday),preference,text)
}
for(const text of ['Walk on Tuesday or Thursday','Run on weekdays','Study Spanish at 7','Read every night','Call Dad on Tuesday at 7pm EST',
 'I could spare 30 minutes 5 times a week for 10 weeks','No mornings','Run for 3 hours','Walk on 2026-02-29 at 9am',
 'Never Tuesday','Run on Tuesday at 6 am and Thursday at 9pm','Tomorrow at 30:00','Walk before dinner'])
 assert(timePreference(text,monday).clarify,text);

const measure='Monthly income';
assert.deepEqual(targetHint('from $6k to $20k a month, $3500 per sale'),{from:'6000',to:'20000',rate:'3500',measure});
assert.deepEqual(targetHint('I want $20k a month. I make 6k today, 3.5k recurring per signed client.'),{from:'6000',to:'20000',rate:'3500',measure});
assert.deepEqual(targetHint('I want 20k monthly income'),{to:'20000',measure});
assert.deepEqual(targetHint('I want to earn $20,000 per month'),{to:'20000',measure});
assert.deepEqual(targetHint(splitGoals('I want to earn $20k a month, run 5k and learn Japanese')[0].goal),{to:'20000',measure});
assert.deepEqual(targetHint('I make SGD6000 per month and want to earn SGD20k'),{from:'6000',to:'20000',measure:'Monthly income in SGD'});
assert.deepEqual(targetHint('From SGD 6,000 to SGD 20,000 in monthly revenue'),{from:'6000',to:'20000',measure:'Monthly revenue in SGD'});
assert.deepEqual(targetHint('I currently earn 6.5k per month'),{from:'6500',measure});
assert.deepEqual(targetHint('I want to reach £12.5k monthly profit'),{to:'12500',measure:'Monthly profit in GBP'});
for(const text of ['I want a raise','run 5k a month','I want 20k followers a month','Save $20k monthly',
 'from $6k a month to $100k a year','from SGD 6k to USD 10k monthly','25 minutes twice a week',
 'I want 15k or 20k monthly income','I want 20k a year','spending $500 a month','I earn $50 per sale'])
 assert.deepEqual(targetHint(text),{},text);
console.log('PASS conversational goals, rhythm, monthly amounts, uncertain and unsupported inputs');
