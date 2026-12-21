// Pure text in, editable hints out. No browser or backend required.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const resolver=registerHooks({resolve(name,context,next){
 return next(name==='./seasonPlan'?'./seasonPlan.ts':name,context)
}});
const {splitGoals,rhythmHint,targetHint}=await import('../day/conversationHints.ts');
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
assert.deepEqual(rhythmHint('I could spare 30 minutes 5 times a week for 10 weeks'),{});
assert.deepEqual(rhythmHint('not mornings'),{});
assert.deepEqual(rhythmHint('15 or 25 minutes'),{});
assert.deepEqual(rhythmHint('45 minutes each morning and evening'),{minutes:45});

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
