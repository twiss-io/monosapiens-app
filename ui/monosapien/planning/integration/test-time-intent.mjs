// Synthetic local dates and no application, accounts or calendar.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const resolver=registerHooks({resolve(name,context,next){
 return next(['./conversationHints','./seasonPlan'].includes(name)?name+'.ts':name,context)
}});
const {timeRequest,timeChange}=await import('../day/timeIntent.ts');
resolver.deregister();
const today='2026-12-23',tomorrow='2026-12-24',friday='2026-12-25';
const request=line=>timeRequest(line,today,'Review invoices');
const draft=request('Can you find me half an hour tomorrow morning to work on the handover?');
assert.deepEqual(draft,{title:'work on the handover',day:tomorrow,window:'Morning',minutes:30});
assert.deepEqual(request('Please block thirty minutes for writing on Friday morning.'),{day:friday,minutes:30,window:'Morning',title:'writing'});
assert.deepEqual(request('Schedule 25 minutes after 1 p.m. tomorrow.'),{day:tomorrow,after:781,minutes:25,title:'Review invoices'});
assert.deepEqual(request('Reserve an hour tomorrow at 9 am to review the Q3 budget.'),{day:tomorrow,at:'09:00',minutes:60,title:'review the Q3 budget'});
assert.deepEqual(request('Find me some time tomorrow afternoon'),{day:tomorrow,window:'Afternoon',minutes:30,title:'Review invoices'});
assert.deepEqual(request('Block forty-five minutes for writing'),{minutes:45,title:'writing'});
assert.deepEqual(request('Block a quarter of an hour today before noon.'),{minutes:15,title:'Review invoices',day:today,before:720});
assert.deepEqual(request('Tomorrow morning, could you find me a 30-minute slot for planning?'),{day:tomorrow,window:'Morning',minutes:30,title:'planning'});
assert.deepEqual(request('Schedule an hour this evening'),{day:today,window:'Evening',minutes:60,title:'Review invoices'});
assert.deepEqual(request('Schedule half-an-hour at 9:30 a.m. to practise.'),{at:'09:30',minutes:30,title:'practise'});
const longer=timeChange('Make it 45 minutes.',today,draft);
assert.deepEqual(longer,{...draft,minutes:45});
const moved=timeChange('Move it to Friday instead.',today,longer);
assert.deepEqual(moved,{...longer,day:friday});
assert.deepEqual(timeChange('Actually, move it to Friday at 3 p.m.',today,draft),
 {day:friday,minutes:30,at:'15:00',title:draft.title});
assert.deepEqual(timeChange('make it an hour',today,moved),{...moved,minutes:60});
assert.deepEqual(timeChange('tomorrow afternoon instead',today,moved),{...moved,day:tomorrow,window:'Afternoon'});
for(const s of ['Please do not block half an hour tomorrow','Schedule an hour every Friday','Find half an hour today or tomorrow','Find half an hour tomorrow morning at 2 pm','Find half an hour tomorrow before 9','Schedule 150 minutes','Find time to work on X before my meeting','I had a 30-minute meeting today','Book flights','Give me time to think','Schedule a call','Yes','Save it'])assert.equal(request(s),undefined,s);
for(const s of ['Make it 30 or 45 minutes','Move it to Friday or Monday','Move it to 3','Cancel it','Add to calendar','Maybe tomorrow','I went out yesterday','Make it 45 minutes and save it'])assert.equal(timeChange(s,today,draft),undefined,s);
console.log('PASS time proposals, day/window/duration correction, ambiguous and non-calendar phrases');
