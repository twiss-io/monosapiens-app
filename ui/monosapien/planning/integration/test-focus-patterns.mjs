// Synthetic summaries only. The season planner's calendar is an in-memory response.
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {aggregateRecommendation} from '../day/focusPatterns.ts';
const hooks=registerHooks({resolve(name,context,next){
 if(name==='./showcase'&&context.parentURL.endsWith('/dayContext.ts'))
  return next('data:text/javascript,export const now=()=>new Date()',context);
 return next(['./dayContext','./coachTime','./coachCalendar'].includes(name)?name+'.ts':name,context)
}});
const {proposeWeek}=await import('../day/seasonCalendar.ts');
hooks.deregister();

const today='2028-03-01';
const days=['2028-02-27','2028-02-28','2028-02-29'];
const sample=(time='09:00',minutes=25,active=22)=>days.map(day=>Object.freeze({
 day,time,minutes,active,away:minutes-active,switches:3,finished:true
}));
const morning=Object.freeze(sample());
function noSuggestion(records,count,asOf=today){
 const r=aggregateRecommendation(records,asOf);
 assert.deepEqual([r.window,r.minutes,r.count],[null,null,count]);
 assert(r.description.length>0)
}
noSuggestion([],0);
noSuggestion(morning.slice(0,2),2);
noSuggestion([morning[0],morning[0],morning[0]],1);
noSuggestion(['08:00','09:00','10:00'].map(time=>({...morning[0],time})),3);
noSuggestion(morning.map(r=>({...r,finished:false})),0);
noSuggestion(sample('08:00',15,0),3);
noSuggestion(morning,0,'2028-04-01');
noSuggestion(morning,0,'2028-02-26');
noSuggestion(morning,0,'bad-date');
for(const change of [{day:'2027-02-29'},{day:'2028-02-30'},{day:'2028-2-28'},{day:undefined},
 {time:'24:00'},{time:'08:60'},{time:'9:05'},{time:'07:59'},{time:'11:36'},{time:'16:45'},{time:'19:36'},
 {active:NaN},{away:Infinity},{active:-2},{away:-5},{active:26},{minutes:0},{minutes:1.5},{minutes:120},
 {switches:-1},{switches:3.5},{finished:1}]){
 noSuggestion([{...morning[0],...change}],0)
}
noSuggestion([null,{},false],0);
const edges=['2028-02-02','2028-02-03','2028-02-29',today,'2028-03-02'].map(day=>({...morning[0],day}));
assert.equal(aggregateRecommendation(edges,today).count,3);
assert.deepEqual(aggregateRecommendation(morning),aggregateRecommendation(morning,today));
assert.deepEqual(aggregateRecommendation(morning.map(r=>({...r,switches:95})),today),
 aggregateRecommendation(morning.map(r=>({...r,switches:0})),today));

// Don't manufacture a winner when one window has very little history, or
// when the user spent a similar proportion of time in their app in both.
const evening=sample('17:00',60,52);
noSuggestion([...morning,...evening],6);
const joint=[...morning,...sample('13:00',45,23),...evening.slice(1)];
assert.equal(aggregateRecommendation(joint,today).window,'Morning');
assert.deepEqual(aggregateRecommendation(joint,today),aggregateRecommendation(joint.reverse(),today));
const many=[...morning,...Array.from({length:5},(_,i)=>({...morning[0],time:'10:'+String(i*10).padStart(2,'0'),active:1,away:24}))];
assert.equal(aggregateRecommendation(many,today).minutes,25);
assert.equal(aggregateRecommendation(sample('11:35'),today).window,'Morning');
assert.equal(aggregateRecommendation(sample('16:35'),today).window,'Afternoon');
assert.equal(aggregateRecommendation(sample('19:35'),today).window,'Evening');
assert.equal(aggregateRecommendation(sample('08:00',15,14),today).minutes,15);

// Apply the suggestions to the real planner. Anchor to civil dates in a
// profile east of UTC and across a US daylight-saving transition.
for(const [when,length,active,window,zone,day,first,busyStart,busyEnd,after] of [
 ['08:00',25,24,'Morning','Asia/Singapore',today,'08:00','2028-03-01T00:00:00Z','2028-03-01T00:30:00Z','08:45'],
 ['12:00',45,42,'Afternoon','America/New_York','2028-03-12','12:00','2028-03-12T16:00:00Z','2028-03-12T16:45:00Z','13:00'],
 ['17:00',60,55,'Evening','America/New_York','2028-11-05','17:00','2028-11-05T22:00:00Z','2028-11-05T23:00:00Z','18:15']
]){
 const history=sample(when,length,active).map((r,i)=>({...r,
  day:new Date(Date.parse(day)-(i+1)*86400000).toISOString().slice(0,10)}));
 const recommendation=aggregateRecommendation(history,day);
 assert.deepEqual([recommendation.window,recommendation.minutes,recommendation.count],[window,length,3]);
 assert(recommendation.description.includes(String(active)));
 assert.doesNotMatch(recommendation.description,/distraction|productive|wast/i);
 const options={day,zone,local:true,minutes:recommendation.minutes,window:recommendation.window,tasks:[],
  titles:['Draft a page'],now:new Date(Date.parse(day)-86400000)};
 const plan=(events=[],extra={})=>proposeWeek(async(path,method='GET')=>{
  assert.equal(method,'GET');
  assert.match(path,/^\/api\/calendar\?/);
  return {source:'windows-local',editable:true,events}
 },{...options,...extra});
 const [available]=await plan();
 assert.deepEqual([available.day,available.time,available.minutes],[day,first,length]);
 const [shifted]=await plan([{start:busyStart,end:busyEnd,title:'Meeting'}]);
 assert.deepEqual([shifted.day,shifted.time],[day,after]);
 const [next]=await plan([],{tasks:[{text:first+' · Reserved · 300 min',tags:['on-'+day],done:false}]});
 assert(next.day>day&&next.time===first);
 assert.deepEqual(await plan([{all_day:true,start:day,end:'2029-01-01'}]),[])
}
console.log('PASS focus recommendations, sparse and stale data, civil windows, busy days, switching and DST')
