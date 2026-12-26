// Run the shipped evidence engine without a live vault, network or browser.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';

const file=relative=>fileURLToPath(new URL(relative,import.meta.url));
const bundle=await build({
 configFile:false,publicDir:false,logLevel:'error',root:file('../day/'),
 build:{write:false,lib:{entry:file('../day/growthEvidence.ts'),formats:['es']}}
});
const js=[bundle].flat()[0].output.find(o=>o.type==='chunk'&&o.isEntry).code;
const {age,analyse,collect,dateReader,hasGrowth,preferences,skills,stages}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));

const today='2026-12-23';
const life={today,vault:'/private/vault-one',person:{id:'founder-one',alias:'Drew',timezone:'Asia/Singapore'}};
const defaults=()=>({goals:{},omitted:[],quiet:[]});
const user=(content,ts=today,extra={})=>({role:'user',via:'hud',content,ts,...extra});
const analysis=(n,rows,days=7,prefs=defaults())=>analyse(n,rows,today,days,prefs);
const chat=(n,messages,days,prefs)=>analysis(n,collect(life,n,messages,[]),days,prefs);
const delegation=(messages,days,prefs)=>chat(6,messages,days,prefs).find(a=>a.label==='Delegation');
const noClaim=axes=>axes.every(axis=>axis.start===null&&axis.now===null&&!axis.challenge);

assert.deepEqual(Array.from({length:12},(_,n)=>n).filter(hasGrowth),[1,2,3,5,6,9]);
assert.equal(stages.length,4);
assert.equal(chat(1,[user('I said no to another request.')]).find(a=>a.label==='Boundaries').now,3);
assert.equal(chat(2,[user('I ran 3 board meetings.')]).find(a=>a.label==='Endurance').now,null);
assert.equal(chat(2,[user('I ran 5km yesterday.')]).find(a=>a.label==='Endurance').now,3);
assert.equal(chat(6,[user('I practised strategic planning.')]).find(a=>a.label==='Strategy').now,2);
for(const n of [1,2,3,5,6,9]){
 const blank=analysis(n,[]);
 assert.equal(blank.length,skills[n].length);
 assert.ok(noClaim(blank)&&blank.every(a=>!a.rows.length&&a.goal===null&&a.practice));
}
for(const n of [0,4,7,8,10,11])assert.deepEqual(analysis(n,[]),[]);

// An instant can land on another day in the owner's zone. A civil date cannot.
const day=dateReader(life),midnight=Date.parse('2026-12-22T16:00:00Z');
for(const stamp of [midnight,midnight/1000,String(midnight),String(midnight/1000),'2026-12-22T16:00:00Z',today])
 assert.equal(day(stamp),today);
assert.equal(day(midnight-1),'2026-12-22');
assert.equal(day('2026-12-23T00:30:00+09:00'),'2026-12-22');
assert.equal(day(null),'');
assert.equal(age(today,'2026-02-30'),Infinity);
assert.equal(age(today,'2026-12-17'),6);
const applied='I delegated the sales review to Maya.';
assert.equal(delegation([user(applied,midnight-1)],1).now,null);
assert.equal(delegation([user(applied,midnight)],1).now,3);
assert.equal(delegation([user(applied,'2026-12-17')]).now,3);
assert.equal(delegation([user(applied,'2026-12-16')]).now,null);
assert.equal(delegation([user(applied,'2026-09-25')],90).now,3);
assert.equal(delegation([user(applied,'2026-09-24')],90).now,null);

// Never treat conversation partners, drafts, scheduling or hypotheses as growth.
const rejected=[
 user(applied,today,{role:'assistant'}),user(applied,today,{role:'system'}),
 user(applied,today,{unconfirmed:true}),user(applied,today,{hidden:true}),
 user(applied,'2026-12-23T16:00:00Z'),user(applied,'invalid'),user(applied,null),
 user('I did not delegate the sales review.'),user('I didn’t delegate the sales review.'),
 user('I will delegate the sales review tomorrow.'),user('I want to delegate the sales review.'),
 user('I said “I delegated the team review.”'),user('I delegated the sales review?'),
 user('I almost delegated the sales review.'),user('Imagine I delegated the review.'),
 user('I read about delegation at https://invalid.example'),null,{},user(42)
];
const activity={pillars:['07'],note:applied,kind:'milestone',ts:today};
const task={text:'Practise delegation',done:true,completed_at:today};
const ignored=collect({...life,calendar:{events:[{title:applied,start:today}]},activity:[
 {...activity,kind:'scheduled'},{...activity,kind:'draft'},{...activity,kind:'cancelled'},
 {...activity,kind:'unknown'},{...activity,unconfirmed:true},{...activity,hidden:true},
 {...activity,pillars:['03']},{...activity,ts:'2026-12-24'},null
]},6,rejected,[{...task,done:false},{...task,unconfirmed:true},{...task,hidden:true},{...task,completed_at:'2026-12-24'},null]);
assert.deepEqual(analysis(6,ignored).flatMap(a=>a.rows.map(v=>v.text)),[]);
assert.ok(noClaim(analysis(6,collect(life,6,[],[{text:'Practise delegation',done:true,tags:['on-'+today]}]))));
assert.equal(analysis(6,collect(life,6,[],[task]))[0].now,2);
assert.equal(analysis(6,collect({...life,activity:[activity]},6,[],[]))[0].now,3);
assert.ok(noClaim(analysis(6,[{text:applied,source:'Pillar note',kind:'note',day:''}])));

// Learning, rehearsal, real use and repeated use are different observations.
const learned=user('I read a book about delegation.','2026-12-18');
const rehearsed=user('I practised delegation.','2026-12-19');
const used=user(applied,'2026-12-20',{via:'voice'});
const repeated=user('I delegated the budget review.','2026-12-21');
const steps=[learned,rehearsed,used,repeated];
for(let count=1;count<=4;count++){
 const axis=delegation(steps.slice(0,count).reverse());
 assert.equal(axis.start,1);
 assert.equal(axis.now,count);
 assert.equal(axis.rows.length,count);
}
const oneDay=delegation([used,user(applied.toLowerCase().slice(0,-1),used.ts),user('I delegated a project.',used.ts)]);
assert.equal(oneDay.rows.length,2);
assert.equal(oneDay.now,3);
assert.ok(oneDay.rows.some(v=>v.source==='Voice'));
const twoBooks=[learned,user('I studied delegation.','2026-12-19')];
assert.equal(delegation(twoBooks).challenge.proof.length,2);
assert.equal(delegation([...twoBooks,used]).challenge,undefined);
assert.equal(delegation([learned,learned]).challenge,undefined);
assert.equal(analysis(2,[{source:'Sleep check-in',day:today,text:'Last night: 7 hours of sleep',kind:'check'}]).find(a=>a.label==='Sleep').now,2);
assert.equal(analysis(5,[{source:'Saved lesson',day:today,text:'Recall',kind:'lesson'}]).find(a=>a.label==='Recall').now,1);

// A repeated obstacle is a question with dated evidence, never a low score.
const friction=[user('I took over the sales review.','2026-12-21'),user('I stepped in to approve a discount.','2026-12-22')];
const stuck=delegation(friction),idea=stuck.challenge;
assert.equal(stuck.now,null);
assert.ok(idea.why&&idea.prompt.endsWith('?'));
assert.deepEqual(idea.proof.map(row=>row.text),friction.map(m=>m.content).reverse());
assert.equal(delegation([friction[0],{...friction[1],ts:friction[0].ts}]).challenge,undefined);
assert.equal(delegation([...friction,user(applied)]).challenge,undefined);
assert.equal(delegation(friction,1).challenge,undefined);
const quiet={...defaults(),quiet:[idea.id]};
assert.equal(delegation(friction,7,quiet).challenge,undefined);
assert.ok(delegation([...friction,user('I took back the hiring decision.')],7,quiet).challenge);
const omitted={...defaults(),omitted:[idea.proof[0].id]};
const corrected=delegation(friction,7,omitted);
assert.equal(corrected.challenge,undefined);
assert.deepEqual(corrected.omitted.map(row=>row.id),omitted.omitted);
assert.equal(corrected.rows.length,1);
assert.ok(chat(3,[user('I worked late.','2026-12-21'),user('I worked overtime.')]).some(a=>a.challenge?.proof.length===2));

// Stub storage in this process only. Never read or change the user's settings.
const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
const storage=new Map();
try{
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
  getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)
 }});
 const settings=preferences(life,6);
 assert.deepEqual(settings.prefs,defaults());
 Object.assign(settings.prefs,{goals:{0:4},omitted:omitted.omitted,quiet:[idea.id]});
 assert.equal(settings.save(),true);
 assert.deepEqual(preferences(life,6).prefs,settings.prefs);
 assert.equal(delegation([],7,settings.prefs).goal,4);
 assert.equal(delegation([],7,settings.prefs).now,null);
 assert.deepEqual(preferences(life,3).prefs,defaults());
 assert.deepEqual(preferences({...life,vault:'/other'},6).prefs,defaults());
 assert.deepEqual(preferences({...life,person:{...life.person,id:'another'}},6).prefs,defaults());
 assert.equal(preferences({person:{}},6).save(),false);
 assert.equal(storage.size,1);
 const serialized=JSON.stringify([...storage]);
 for(const text of [life.vault,life.person.alias,life.person.id,...friction.map(m=>m.content),idea.why,idea.prompt])
  assert.ok(!serialized.includes(text));
 const key=[...storage.keys()][0];
 storage.set(key,'invalid');
 assert.deepEqual(preferences(life,6).prefs,defaults());
 storage.set(key,JSON.stringify({goals:{0:5,1:-1,2:'4',555:1},omitted:['A private observation!'],quiet:[null]}));
 assert.deepEqual(preferences(life,6).prefs,defaults());
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Blocked')}});
 assert.equal(preferences(life,6).save(),false);
}finally{
 if(original)Object.defineProperty(globalThis,'localStorage',original);
 else delete globalThis.localStorage;
}
console.log('Growth evidence passed: scope, dates, privacy, filtering, progression, challenges and corrections.');
