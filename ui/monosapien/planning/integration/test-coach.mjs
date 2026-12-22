// Packaged UI, synthetic profile and in-memory writes only. No account or relay.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const host='https://coach.invalid',day='2026-12-21',zone='Asia/Singapore';
const docPath='/api/vault/doc/current-season',taskPath='/api/vault/tasks',chatPath='/api/chats';
const original='# Personal notes\n\nLeave Friday afternoons free.\n';
const goal='Give a five-minute talk in Japanese',why='I want to speak with my colleagues in Tokyo';
const week='Introduce my project in Japanese without notes';
const step='Write and practise three opening sentences';
const starting='I can speak for one minute without notes',routine='I practise with a friend each Friday';
const blocker='I lose my place when someone asks a question',measure='Minutes speaking without notes';
const observed='I described the project and answered a question without notes.';
const support='Practise a short opening on my walk',review='Weekly';
const health='Understand my evening meals',check='As agreed with my clinician';
const meal='Takeaway',mealNote='I had rice and vegetables after my last call and took my time.';
const topic='coach-1';
const titles=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height] of [[1338,841],[390,844],[320,620]]){
  const remote=width<500,entry=remote?'/':'/hud/cockpit/';
  const html=await readFile(join(dir,'Monosapiens-'+(remote?'Remote':'Connected')+'.html'));
  const page=await browser.newPage({viewport:{width,height},isMobile:remote,hasTouch:remote,
   reducedMotion:'reduce',timezoneId:zone,serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  const errors=[],writes=[],reads=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.clock.setFixedTime(new Date(day+'T09:00:00+08:00'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off');
  },remote);
  const doc={body:original,version:'notes-v1'};
  let docVersion=1,taskVersion=1;
  const unrelated={id:1,text:'Return the library books',tags:[],done:false};
  const book={version:'tasks-v1',tasks:[{...unrelated}]};
  const chats={main:{id:'main',title:'Main'},chats:[]};
  const api={
   '/api/native/focus-activity':{enabled:false,active:false,records:[]},
   '/api/life':{person:{alias:'Jeremy',timezone:zone},today:day,activity:[],
    pillars:titles.map((title,i)=>({id:String(i+1).padStart(2,'0'),title,pct:0}))},
   '/api/calendar':{connected:true,source:'windows-local',events:[
    {id:'1',title:'Weekly review',start:day+'T09:00:00+08:00',end:day+'T10:00:00+08:00'}]},
   '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
   '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/chats/main/messages':{messages:[]},
   [taskPath]:book,[docPath]:doc,[chatPath]:chats
  };
  const cards=['06-learning','03-health'].map(id=>({id,goals:'Another personal note.',version:'v1'}));
  const cardWrites=[];
  const sendPath=chatPath+'/'+topic+'/send';
  const createChat='POST '+chatPath,askCoach='POST '+sendPath,saveDoc='PUT '+docPath,
   addTask='POST '+taskPath,complete='PATCH '+taskPath+'/2';
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname,op=req.method()+' '+path;
   const headers={'X-Monosapiens-Native':'windows'};
   if(!remote&&path==='/api/life')headers['X-Monosapien-Settings']='local';
   const ok=data=>route.fulfill({headers,json:{ok:true,...data}});
   if(url.origin===host){
    if(op==='GET '+entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(op==='GET /favicon.ico')return route.fulfill({status:204});
    const card=cards.find(c=>path==='/api/vault/pillars/'+c.id);
    if(card&&req.method()==='GET')return ok(card);
    if(card&&req.method()==='PUT'){
     const body=req.postDataJSON();
     assert.equal(body.version,card.version);
     assert(body.goals.startsWith('Another personal note. • '));
     cardWrites.push(card.id);card.version='v'+(1+cardWrites.length);card.goals=body.goals;
     return ok({version:card.version})
    }
    if(req.method()==='GET'&&api[path]){reads.push(path);return ok(api[path])}
    if([createChat,askCoach,saveDoc,addTask,complete].includes(op)){
     const data=req.postDataJSON();writes.push({op,data});
     if(op===createChat){chats.chats.push({id:topic,title:data.title,messages:0});return ok({id:topic})}
     if(op===askCoach)return ok({text:'This week: '+week+'\nNext step: '+step});
     if(op===saveDoc&&data.version===doc.version){
      doc.version='notes-v'+(++docVersion);doc.body=data.body;return ok({version:doc.version})
     }
     if(op===addTask&&data.version===book.version){
      const id=book.tasks.length+1;
      book.tasks.push({id,text:data.title,tags:data.tags,star:data.star,done:false});
      book.version='tasks-v'+(++taskVersion);return ok({id,version:book.version})
     }
     if(op===complete&&book.tasks[1]&&data.version===book.version&&data.expect===book.tasks[1].text){
      book.tasks[1].done=data.done;book.version='tasks-v'+(++taskVersion);return ok({version:book.version})
     }
    }
   }
   errors.push('Unexpected request or stale version: '+op);return route.abort()
  });
  const sheet=page.locator('#dialog .coachSheet .sc');
  const field=name=>sheet.locator('[name="'+name+'"]');
  const action=(key,n)=>sheet.locator('[data-sc="'+key+'"]'+(n?'[data-number="'+n+'"]':''));
  const top=()=>sheet.evaluate(n=>{n.closest('.coachSheet').scrollTop=0});
  const snapshot=async name=>{
   assert.deepEqual(errors,[]);
   assert(await sheet.evaluate(n=>[n,n.closest('.coachSheet')].every(node=>{
    const r=node.getBoundingClientRect();
    return r.width>0&&r.left>=-2&&r.right<=innerWidth+2&&node.scrollWidth<=node.clientWidth+2
   })),'Horizontal overflow at '+width+' on '+name);
   await page.screenshot({path:join(dir,'coach-'+name+'-'+width+'.png'),animations:'disabled'})
  };
  const expectWrites=(...ops)=>assert.deepEqual(writes.map(w=>w.op),ops);
  await page.goto(host+entry+'?open=coach');
  await page.locator('#phone[data-source="Windows vault"]').waitFor();
  await page.locator('.jr [data-j=manual]').click();
  await field('goal').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  await field('goal').fill(goal);
  await field('pillar').selectOption({label:'Learning'});
  await field('why').fill(why);
  await action('weeks',8).click();
  await top();
  await snapshot('start');
  await action('build').click();
  await field('now').fill(starting);
  await field('routine').fill(routine);
  await field('obstacle').fill(blocker);
  await field('measure').fill(measure);
  await field('from').fill('1');
  await field('to').fill('5');
  await top();
  await snapshot('reality');
  await action('path').click();
  assert.equal(await field('window').inputValue(),'Any time');
  await field('window').selectOption('Morning');
  await field('support').fill(support);
  await field('review').selectOption(review);
  await top();
  await snapshot('path');
  await action('day').click();
  await field('week').waitFor();
  assert((await field('week').inputValue()).trim());
  assert((await field('step').inputValue()).trim());
  assert.equal(await field('day').inputValue(),day);
  await sheet.locator('[name=time]:enabled').waitFor();
  assert.equal(await field('time').inputValue(),'10:15','Leave a short break after the 09:00–10:00 event');
  await field('time').fill('09:30');
  assert(await action('save').isDisabled(),'A meeting is in progress at 09:30');
  await field('time').fill('10:15');
  await action('minutes',25).click();
  await sheet.locator('[name=time]:enabled').waitFor();
  assert(await action('save').isEnabled());
  await snapshot('plan');
  expectWrites();
  await action('ask').click();
  await action('use').waitFor();
  expectWrites(createChat,askCoach);
  assert(writes[0].data.title.includes(goal));
  const prompt=writes[1].data.input;
  for(const part of [goal,why,'8 weeks','25 minutes',starting,routine,blocker,measure,'Morning',support,review])assert(prompt.includes(part),part);
  assert(!prompt.includes('Friday afternoons'));
  assert(!prompt.includes(unrelated.text));
  await snapshot('suggestion');
  await action('use').click();
  assert.equal(await field('week').inputValue(),week);
  assert.equal(await field('step').inputValue(),step);
  expectWrites(createChat,askCoach);
  await action('save').click();
  await action('finish').waitFor();
  expectWrites(createChat,askCoach,saveDoc,addTask);
  assert(doc.body.startsWith(original),'Previous notes were overwritten');
  for(const part of ['Goal: '+goal,'Why: '+why,'Pillar: Learning','Weeks: 8','Start: '+day,'This week: '+week,
   'Focus minutes: 25','Coach chat: '+topic,'Starting point: '+starting,'Current routine: '+routine,
   'Friction: '+blocker,'Measure: '+measure,'Baseline: 1','Target: 5','Preferred time: Morning',
   'Support: '+support,'Review rhythm: '+review])assert(doc.body.includes(part),part);
  const tag=doc.body.match(/- Task tag: (season-[a-z0-9-]+)/)?.[1];
  assert(tag);
  assert.deepEqual(book.tasks[1],{id:2,text:'10:15 · '+step+' · 25 min',done:false,star:true,tags:['focus',tag,'on-'+day]});
  await snapshot('today');
  const beforeReload=reads.length;
  await page.reload();
  await action('finish').waitFor();
  assert(reads.slice(beforeReload).includes(docPath));
  assert((await sheet.innerText()).includes(goal));
  expectWrites(createChat,askCoach,saveDoc,addTask);
  await Promise.all([
   page.waitForResponse(r=>r.request().method()==='GET'&&new URL(r.url()).pathname===taskPath&&book.tasks[1].done===true),
   action('finish').click()
  ]);
  await action('finish').waitFor({state:'hidden'});
  await action('next').waitFor();
  expectWrites(createChat,askCoach,saveDoc,addTask,complete);
  assert.equal(book.tasks[1].done,true);
  assert.deepEqual(book.tasks[0],unrelated);
  await snapshot('done');
  // One finished task is not a completed day. Extra steps stay within
  // their season so the user needn't search the global task list.
  for(let id=3;id<=6;id++)book.tasks.push({...book.tasks[1],id,text:'Practice '+id,done:false});
  await page.reload();await sheet.locator('.scDays .partial').waitFor();
  assert.match(await sheet.locator('.scDays .partial b').getAttribute('aria-label'),/1 of 5 completed/);
  await sheet.locator('.scMore summary').click();
  assert.equal(await sheet.locator('.scMore .scTask').count(),1);
  assert(!(await sheet.locator('.scMore').innerText()).includes(unrelated.text));
  book.tasks.splice(2);await page.reload();await sheet.locator('.scDays .done').waitFor();
  const first=[createChat,askCoach,saveDoc,addTask,complete];
  await action('checkin').click();
  await field('reading').fill('2');
  await field('observation').fill(observed);
  await snapshot('checkin');
  expectWrites(...first);
  await action('log-save').click();
  await action('add').waitFor();
  expectWrites(...first,saveDoc);
  assert(doc.body.includes(day+' | 2 | '+observed));
  const learningBlock=doc.body.slice(doc.body.indexOf('## Guided season'),doc.body.indexOf('<!-- /monosapien-season -->')).trim();
  assert(learningBlock.includes(goal)&&learningBlock.includes(observed));
  await snapshot('progress');

  await action('add').click();
  await page.locator('.jr [data-j=manual]').click();
  await field('goal').fill(health);
  await field('pillar').selectOption({label:'Health'});
  await action('build').click();
  await field('now').fill('Dinner often happens after nine');
  await field('routine').fill('I order dinner after client calls');
  await field('check').selectOption(check);
  await top();
  await snapshot('health-reality');
  await action('path').click();
  await field('window').selectOption('Evening');
  await action('day').click();
  await sheet.locator('[name=time]:enabled').waitFor();
  assert.equal(await field('time').inputValue(),'17:00');
  assert((await field('week').inputValue()).trim());
  assert((await field('step').inputValue()).trim());
  await snapshot('health-plan');
  expectWrites(...first,saveDoc);
  await action('save').click();
  await action('meal').waitFor();
  const second=[...first,saveDoc,saveDoc,addTask];
  assert.deepEqual(cardWrites,['06-learning','03-health']);
  assert(cards[0].goals.includes(goal)&&cards[1].goals.includes(health));
  expectWrites(...second);
  assert(doc.body.includes('Checkup preference: '+check));
  assert(doc.body.includes('Goal: '+health));
  assert(doc.body.startsWith(original)&&doc.body.includes(learningBlock));
  assert.equal(book.tasks.length,3);
  assert(!book.tasks[2].tags.includes(tag));
  assert.equal(book.tasks[1].done,true);
  await snapshot('health');
  await action('meal').click();
  await field('meal').selectOption(meal);
  await field('observation').fill(mealNote);
  await snapshot('health-meal');
  expectWrites(...second);
  await action('log-save').click();
  await action('meal').waitFor();
  const finalWrites=[...second,saveDoc];
  expectWrites(...finalWrites);
  assert(doc.body.includes(day+' | – | Meal · '+meal+' · '+mealNote));
  assert(doc.body.startsWith(original)&&doc.body.includes(learningBlock));
  await sheet.locator('.scProgress details summary').click();
  await sheet.getByText(mealNote,{exact:false}).last().waitFor();
  await snapshot('health-progress');
  await action('switch').filter({hasText:'Learning'}).click();
  await action('next').waitFor();
  assert((await sheet.innerText()).includes(goal));
  assert(await action('meal').isHidden());
  expectWrites(...finalWrites);
  await action('next').click();
  await field('step').waitFor();
  assert.equal(await field('step').inputValue(),'');
  assert.equal(await field('week').inputValue(),week);
  await sheet.locator('[name=time]:enabled').waitFor();
  await field('step').fill('Try the full talk with a friend');
  doc.version='changed-by-another-device';
  await action('save').click();
  await sheet.locator('.scStatus').filter({hasText:'another device'}).waitFor();
  assert.equal(await field('step').inputValue(),'Try the full talk with a friend');
  expectWrites(...finalWrites);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS coach wizard, time preferences, approval, reload, completion, check-in, Health, meal, switch, stale edits',width)
 }
}finally{await browser.close()}
