// Exercise the actual board and People tree against fictional in-memory records.
// Run with node planning/integration/test-board.mjs. Nothing is built to disk.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const entry=fileURLToPath(new URL('../day/thoughtBoard.ts',import.meta.url));
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',build:{
 write:false,target:'es2022',lib:{entry,name:'Board',formats:['iife']}
}});
const code=[bundle].flat()[0].output.find(part=>part.type==='chunk').code;
const sentence='Maya Tan is my friend. Her birthday is 18 May. She loves chilli crab. Maya introduced me to Daniel Lim. Budget S$180 for her dinner.';
const browser=await chromium.launch({channel:'chrome',args:['--disable-background-networking','--mute-audio']});
async function check(width){
 const page=await browser.newPage({viewport:{width,height:840},serviceWorkers:'block',hasTouch:width<700,reducedMotion:width<700?'reduce':'no-preference'});
 const errors=[];
 page.setDefaultTimeout(4000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.routeWebSocket('**/*',ws=>{errors.push('Unexpected socket');ws.close()});
 await page.route('**/*',r=>{errors.push(r.request().method()+' '+r.request().url());return r.abort()});
 await page.setContent('<style>body{margin:0;background:#111}button{border:none;background:none}</style><div id="board"></div>');
 await page.addScriptTag({content:code});
 const find=s=>page.locator(s);
 const button=k=>'[data-tb="'+k+'"]';
 const click=s=>width<700?find(s).tap():find(s).click();
 const save=()=>click(button('save'));
 const state=()=>page.evaluate(()=>window.fixture);
 const clickTwice=()=>page.evaluate(()=>{
  const save=document.querySelector('[data-tb="save"]');
  save.click();save.click()
 });
 async function open(initial='',people=[],fail=''){
  await page.evaluate(({initial,people,fail})=>{
   window.cleanup?.();
   const host=document.getElementById('board');
   const f=window.fixture={notes:[],people,fail,actions:[],opened:[],unexpected:[]};
   const ctx={
    life:()=>({today:'2026-12-22',pillars:[]}),
    openSavedNote:id=>f.opened.push(id),
    api:async(path,method='GET',payload)=>{
     if(path==='/api/vault/people'&&method==='GET')return {connectionSupported:true,people:structuredClone(f.people)};
     f.actions.push({path,method,payload});
     await new Promise(ok=>setTimeout(ok,20));
     if(path==='/api/vault/people'&&method==='POST'){
      const id=payload.name.toLowerCase().replaceAll(' ','-');
      f.people.push({...payload,id,version:'100-24'});return {id}
     }
     if(method==='PUT'&&path.startsWith('/api/vault/people/')){
      const p=f.people.find(person=>path==='/api/vault/people/'+person.id);
      if(!p||p.version!==payload.version)throw Error('Version conflict');
      Object.assign(p,payload,{version:'200-27'});return {version:p.version}
     }
     if(path==='/api/vault/notes'&&method==='POST'){
      if(f.fail===payload.folder){f.fail='';throw Error('Synthetic write error')}
      const id=payload.folder+'/note-'+(1+f.notes.length);
      f.notes.push({...payload,id});return {id}
     }
     f.unexpected.push(method+' '+path);throw Error('Unexpected endpoint')
    }
   };
   window.cleanup=Board.mountThoughtBoard(host,ctx,initial)
  },{initial,people,fail})
 }
 try{
  await open();
  await find('.tbSource').fill(sentence);
  const nodes=find('[data-node]');
  const values=await nodes.allTextContents();
  assert.equal(values.length,3);
  assert.match(values[0],/People.*Maya Tan.*18 May.*chilli crab/);
  assert.match(values[1],/Daniel Lim.*Introduced by Maya Tan/);
  assert.match(values[2],/Finance.*180/);
  assert.equal((await state()).actions.length,0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await click('[data-node="1"]');
  assert.equal(await find('[data-key=introducedBy]').inputValue(),'Maya Tan');
  await clickTwice();
  await find('#board[data-dirty="0"][data-saving="0"]').waitFor();
  const f=await state();
  assert.deepEqual(f.unexpected,[]);
  assert.equal(f.actions.length,4);
  assert.deepEqual(f.people.map(p=>p.name),['Maya Tan','Daniel Lim']);
  assert.equal(f.people[0].circle,'Friend');
  assert.deepEqual(JSON.parse(f.people[0].connection),{birthday:'05-18',dish:'chilli crab'});
  assert.equal(JSON.parse(f.people[1].connection).by,f.people[0].id);
  assert.deepEqual(f.notes.map(n=>n.folder),['10-finance','inbox']);
  assert.match(f.notes[0].body,/Budget S\$180/);
  assert.ok(!f.notes[0].body.includes('chilli crab'));
  assert.match(f.notes[1].title,/2026-12-22/);
  for(const p of f.people)assert.ok(f.notes[1].body.includes('people/'+p.id));
  assert.ok(f.notes[1].body.includes(f.notes[0].id));
  await save();assert.deepEqual((await state()).opened,[f.notes[1].id]);

  // Changing and rejecting suggestions must affect the actual payload.
  await open('I went to the gym. A $25 lunch.');
  await click('[data-node="0"]');await click(button('remove'));
  assert.equal(await nodes.count(),1);await click(button('undo'));assert.equal(await nodes.count(),2);
  await click(button('remove'));await click('[data-node="1"]');
  await find('[data-key=folder]').selectOption('10');
  const edited='Lunch at <b>Marina</b>';
  await find('[data-key=text]').fill(edited);
  assert.equal(await find('.tbBranches b b').count(),0);
  await click('.tbEdit summary');assert.match(await find('.tbEdit details').textContent(),/\$25/);
  await save();await find('#board[data-dirty="0"]').waitFor();
  const changed=await state();
  assert.deepEqual(changed.notes.map(n=>n.folder),['11-lifestyle','inbox']);
  assert.ok(changed.notes[0].body.startsWith(edited));
  assert.ok(!JSON.stringify(changed.actions).includes('gym'));

  // A failed board index must never replay accepted writes.
  await open(sentence,[{id:'maya-tan',name:'Maya Tan',connection:'{"reminder":"2027-01-01"}',version:'100-23'}],'inbox');
  await save();await find('#board[data-saving="0"]').waitFor();
  const failed=await state();
  assert.deepEqual(failed.actions.map(a=>a.method),['PUT','POST','POST','POST']);
  assert.equal(failed.actions[0].payload.version,'100-23');
  assert.equal(JSON.parse(failed.people[0].connection).reminder,'2027-01-01');
  assert.equal(await find('#board').getAttribute('data-dirty'),'1');
  await clickTwice();await find('#board[data-dirty="0"]').waitFor();
  const retry=await state();
  assert.equal(retry.actions.length,5);assert.equal(retry.actions.at(-1).payload.folder,'inbox');

  await open(sentence,[{id:'maya-a',name:'Maya Tan'},{id:'maya-b',name:'Maya Tan'}]);
  await save();await find('.tbEdit [role=alert]').waitFor();
  assert.equal((await state()).actions.length,0);
  assert.ok(await find('[data-key=name]').isEditable());
  assert.deepEqual(errors,[]);
  console.log('Thought board passed',width,'including contacts, destination changes, partial retry and ambiguous names')
 }finally{await page.close()}
}
try{for(const width of [1000,390,280])await check(width)}finally{await browser.close()}
