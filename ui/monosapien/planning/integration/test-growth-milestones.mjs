// Exercise the shipped engine with synthetic observations and browser storage.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
const file=relative=>fileURLToPath(new URL(relative,import.meta.url));
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',root:file('../day/'),
 build:{write:false,lib:{entry:file('../day/growthMilestones.ts'),formats:['es']}}});
const js=[bundle].flat()[0].output.find(o=>o.type==='chunk'&&o.isEntry).code;
const {readMilestones}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));

const today='2026-12-23',yesterday='2026-12-22';
const life={today,vault:'/private/sam',person:{id:'owner-sam',alias:'Sam'}};
const row=(id,level,day=today)=>({id,day,level,friction:false,text:'Private quote '+id});
const axis=(goal,rows=[],omitted=[])=>({goal,rows,omitted});
const practice=row('practice',2),used=row('used',3),earlier=row('earlier',3,yesterday);
const review=(a,ack)=>readMilestones(life,6,[a],ack)[0];
const db=new Map(),original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
let writes=0;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:key=>db.get(key)??null,setItem:(key,value)=>{writes++;db.set(key,value)}
}});
try{
 const invalid=[row('undated',3,''),row('future',3,'2026-12-24'),row('old',3,'2026-09-24'),
  row('context',0),{...used,friction:true}];
 assert.equal(review(axis(null,[used])).goal,0);
 assert.deepEqual(review(axis(1,invalid),-1),
  {level:0,goal:1,earned:false,already:false,celebrate:false,days:0,day:'',proof:[]});
 assert.equal(writes,0);
 const applied=axis(3,[used,practice]);
 assert.equal(review(axis(3,[practice])).level,2);
 const count=writes;
 assert.ok(review(applied,-1).celebrate&&review(applied,-1).celebrate);
 assert.equal(writes,count,'Preview acknowledged an achievement');
 assert.deepEqual(review(applied,0),{level:3,goal:3,earned:true,already:false,
  celebrate:true,days:1,day:today,proof:[used]});
 assert.ok(review(applied).already);
 assert.equal(review(axis(3,[practice],[used])).earned,false);
 assert.ok(review(applied).already,'Undo replayed the reveal');
 assert.ok(review(axis(2,[used])).already);
 review(axis(null,[]));review(axis(3,[]));
 assert.ok(review(applied).already,'Reset and re-select replayed a lower stage');

 const start=axis(4,[earlier,row('also earlier',3,yesterday)]);
 const twice=axis(4,[used,earlier]);
 assert.equal(review(start).days,1);
 assert.equal(review(start).earned,false);
 const mark=review(twice);
 assert.ok(mark.celebrate);
 assert.deepEqual(mark.proof,[earlier,used]);
 assert.equal(mark.day,today);
 assert.equal(mark.days,2);
 assert.ok(readMilestones({...life,today:'2026-12-24'},6,[twice])[0].already);
 assert.equal(readMilestones({...life,today:'2027-03-23'},6,[twice])[0].earned,false);

 db.clear();
 readMilestones(life,6,[axis(3),axis(3)],0);
 assert.equal(db.size,1);
 assert.ok(readMilestones(life,6,[applied,applied],1)[1].already);
 assert.ok(readMilestones(life,6,[applied,applied],0)[0].celebrate);
 assert.equal(db.size,2);
 db.clear();
 review(axis(3));
 for(const [person,n] of [[{...life,person:{id:'another'}},6],[{...life,vault:'another'},6],[life,5]]){
  assert.ok(readMilestones(person,n,[applied])[0].already,'Leaked progress across profiles or pillars')
 }
 assert.ok(review(axis(3,[earlier])).already,'Backfilled older observations produced a new reveal');
 db.clear();
 review(axis(3,[],[used]));
 assert.ok(review(applied).already);
 const serialized=JSON.stringify([...db]);
 for(const value of ['Private quote',life.vault,life.person.id,life.person.alias,used.id])assert(!serialized.includes(value));
 db.set([...db.keys()][0],'bad data');
 assert.ok(review(applied).already);
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('Blocked')}});
 assert.ok(review(applied).already);
}finally{
 if(original)Object.defineProperty(globalThis,'localStorage',original);
 else delete globalThis.localStorage
}
console.log('PASS milestone proof, separate use days, preview, one-time reveal, goal changes, correction and profile isolation');
