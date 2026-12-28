// Packaged clients, synthetic Health record, intercepted networking. No live vault.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {registerHooks} from 'node:module';

// Exercise intent without routing rejected phrases to a chat provider.
const hooks=registerHooks({resolve(name,ctx,next){
 if(ctx.parentURL?.endsWith('/healthConversation.ts')&&name.startsWith('./'))
  return next('data:text/javascript,export default null;export const engraving=null,icon=null,pulse=null,readPillar=null,saveAnswer=null,makeDictation=null,dictationStatus=null,showSavedGoal=null;',ctx);
 return next(name,ctx)
}});
const {healthIntent}=await import('../day/healthConversation.ts');
hooks.deregister();
for(const text of [
 'I want to be in 70kg in 3 months','I would like to weigh 70 kg','I’m aiming for 75kg',
 'My goal is to get down to 70 kg by January 2027','I want to go from 78 kg to 70kg in 3 months',
 'Hey Monosapiens, I want to weigh 71 kilos in three months.', 'Please set my weight goal to 169 lb.'
])assert(healthIntent(text),text);
for(const text of [
 'I want to reach a 70kg bench press','I want to hit 70kg on a deadlift','I want to be lifting 70kg',
 'My brother’s target weight is 70kg','I want my dad to reach 70 kg','My friend says “I want to be 70 kg”',
 'I want to weigh 70-80kg','I want to weigh 70 or 80 kg','I want to weigh 70kg or 75kg',
 'I don’t want to weigh 70 kg','I want to weigh 70 kg. Is it safe?','I want to reach -70kg',
 'I want to be 70kg in my backpack','70kg','I weighed 70kg today','My goal is 0kg','Monosapiens, 70kg'
])assert(!healthIntent(text),text);

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const output=join(dir,'first-day');
const origin='https://health.invalid',today='2026-12-21',timezone='Asia/Singapore';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>({id:String(n+1).padStart(2,'0'),title,pct:n===2?8:0,answered:0,total:2,parts:{card:n===2?8:0}}));
const path='/api/vault/pillars/03-health',goal='I want to be in 70kg in 3 months',routine='I usually walk to work and cook dinner at home.';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 await mkdir(output,{recursive:true});
 for(const [width,height] of [[1380,888],[390,844]]){
  const mobile=width===390,entry=mobile?'/':'/hud/cockpit/';
  const html=await readFile(join(dir,'Monosapiens-'+(mobile?'Remote':'Connected')+'.html'));
  const page=await browser.newPage({viewport:{width,height},timezoneId:timezone,reducedMotion:'reduce',serviceWorkers:'block',isMobile:mobile,hasTouch:mobile});
  page.setDefaultTimeout(12000);
  const errors=[],writes=[];
  const card={id:'03-health',version:'v1',onboarding_version:'a1',goals:'Move more often',why:'My family',
   current_state:'I walk at weekends.',onboarding:[{q:'How are you?',a:'Doing well.'}]};
  const original=structuredClone(card);
  const data={
   '/api/life':{today,person:{alias:'Sam',timezone},activity:[],pillars},
   '/api/chat/approvals':{approvals:[]},'/api/calendar':{connected:true,source:'windows-local',editable:!mobile,events:[]},
   '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[],version:'v1'},
   '/api/vault/doc/current-season':{body:'',version:'v1'},
   '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
   '/api/vault/notes':{notes:[]},'/api/entities':{entities:[]},'/api/pillars/measures':{},
   '/api/pillars/03':{entities:[],numbers:{},links:[]},[path]:card
  };
  let conflict=false,allowClip=false,clips=0,holdWrite,holdRead;
  page.on('pageerror',err=>errors.push(err.message));
  await page.clock.setFixedTime(new Date(today+'T09:00:00+08:00'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off');
   window.micCount=0;window.micTracks=[];
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    window.micCount++;
    const ctx=new AudioContext(),output=ctx.createMediaStreamDestination(),tone=ctx.createOscillator();
    tone.frequency.value=335;tone.connect(output);tone.start();await ctx.resume();
    const track=output.stream.getAudioTracks()[0],stop=track.stop.bind(track);
    window.micTracks.push(track);
    track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
    return output.stream
   }});
  },mobile);
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   const headers={'X-Monosapiens-Native':'windows',...!mobile&&{'X-Monosapien-Settings':'local'}};
   const ok=body=>route.fulfill({headers,json:{ok:true,...body}});
   if(url.origin===origin){
    if(req.method()==='GET'){
     if(p===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
     if(p==='/favicon.ico')return route.fulfill({status:204});
     if(p===path&&holdRead)await holdRead;
     if(data[p])return ok(data[p])
    }
    if(req.method()==='POST'&&p==='/api/trial/transcribe'&&allowClip){
     allowClip=false;clips++;
     assert(req.postDataBuffer().length>0);
     return ok({text:'An editable dictated note.'})
    }
    if(req.method()==='PUT'&&p===path){
     const body=req.postDataJSON();writes.push(body);
     if(holdWrite)await holdWrite;
     if(conflict){
      conflict=false;card.version='changed';card.goals+=' • Added from desktop';
      return route.fulfill({headers,status:409,json:{ok:false}})
     }
     const key=body.goals!==undefined?'goals':'current_state';
     assert.deepEqual(Object.keys(body).sort(),[key,'version']);
     assert.equal(body.version,card.version);
     card[key]=body[key];card.version='v'+(writes.length+1);
     return ok({version:card.version})
    }
   }
   errors.push(req.method()+' '+p);return route.abort()
  });
  const field=page.locator('#dcInput'),body=page.locator('.healthPanel .hcBody');
  const stage=s=>page.locator('[data-health-stage="'+s+'"]').waitFor();
  const click=key=>page.locator('[data-health="'+key+'"]').click();
  const dashboard=async value=>{
   await body.waitFor({state:'detached'});
   const panel=page.locator('.psSheet[data-pillar="2"]');
   await panel.locator('.psLayouts').waitFor();
   const receipt=panel.locator('.psGoalSaved');
   await receipt.waitFor();
   assert.equal((await receipt.locator('strong').textContent()),value);
   assert(await receipt.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().top<innerHeight));
   assert.equal(await panel.locator('.psGoalSaved').count(),1);
   return receipt
  };
  const confirm=async(run,accept=false)=>{
   let shown=false;
   page.once('dialog',async d=>{shown=true;assert.equal(d.type(),'confirm');await(accept?d.accept():d.dismiss())});
   await run();assert(shown,'Expected a warning before discarding unsaved edits')
  };
  const points={};
  const shot=async (name,target)=>{
   await page.evaluate(()=>document.fonts.ready);
   if(await body.count())assert(await body.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   if(target){
    const el=page.locator(target).first();
    await el.scrollIntoViewIfNeeded();
    const b=await el.boundingBox();
    points['health-'+name]=[b.x/width,b.y/height,b.width/width,b.height/height]
   }
   await page.screenshot({path:join(output,'health-'+name+'-'+width+'.jpg'),quality:90,animations:'disabled'})
  };
  const open=async text=>{
   await field.fill(text);await page.locator('#dcSend').click();await stage('review');
   assert.equal(await body.locator('textarea').inputValue(),text)
  };
  await page.goto(origin+entry);
  await page.locator('[data-source="Windows vault"]').waitFor();
  await field.fill(goal);await shot('start','#dcSend');
  await open(goal);
  assert.equal(await body.locator('[data-hc=amount]').textContent(),'70 kg');
  assert.equal(await body.locator('[data-hc=horizon]').textContent(),'3 months');
  await shot('review','[data-health=save]');
  await body.locator('textarea').fill('I want to be 70-80 kg');
  assert(await body.locator('[data-health=save]').isDisabled());
  await body.locator('textarea').fill('My target weight is 69.5kg in four months.');
  assert.equal(await body.locator('[data-hc=amount]').textContent(),'69.5 kg');
  await confirm(()=>page.keyboard.press('Escape'));
  await confirm(()=>page.locator('.healthPanel [data-act=close]').click());
  assert.equal(await body.locator('textarea').inputValue(),'My target weight is 69.5kg in four months.');
  await confirm(()=>click('cancel'),true);assert.deepEqual(writes,[]);
  assert.equal(await field.inputValue(),goal);
  let resume;
  holdRead=new Promise(resolve=>resume=resolve);
  await page.locator('#dcSend').click();await stage('loading');await page.keyboard.press('Escape');
  await body.waitFor({state:'detached'});assert.equal(await field.inputValue(),goal);
  resume();holdRead=undefined;
  await open(goal);
  holdWrite=new Promise(resolve=>resume=resolve);
  await click('save');await page.keyboard.press('Escape');
  assert.equal(await body.getAttribute('aria-busy'),'true');
  assert.equal(await page.locator('.psGoalSaved').count(),0);
  resume();holdWrite=undefined;await dashboard(goal);
  assert.equal(writes.length,1);
  assert.equal(card.goals,original.goals+' • '+goal);
  assert.equal(card.current_state,original.current_state);
  await shot('saved','.psGoalSaved');
  await click('routine');await stage('saved');
  await body.locator('textarea').fill(routine);
  await body.locator('textarea').blur();
  await stage('routine');await shot('routine','[data-health=save-routine]');await click('save-routine');
  const receipt=await dashboard(goal);
  assert.equal(await receipt.locator('p').textContent(),routine);
  assert.equal(writes.length,2);
  assert.equal(card.current_state,original.current_state+' • '+routine);
  await shot('complete','[data-health=plan]');
  await click('plan');
  assert((await field.inputValue()).includes(goal));
  assert((await field.inputValue()).includes(routine));
  await shot('draft');
  await writeFile(join(output,'health-spots-'+width+'.json'),JSON.stringify(points));
  await open(goal);await click('save');
  assert.match(await (await dashboard(goal)).innerText(),/Already in Health/);
  await click('routine');await stage('saved');
  assert.equal(writes.length,2,'An identical goal is not appended twice');
  assert.equal(await page.evaluate(()=>window.micCount),0);
  const record=async()=>{
   await click('speak');
   await body.locator('.hcStatus').filter({hasText:/Dictating · 0:0[1-9]/}).waitFor();
   assert(await body.locator('[data-health=save-routine]').isDisabled())
  };
  await record();await click('discard');
  assert.equal(clips,0);
  assert.equal(await body.locator('textarea').inputValue(),'');
  await record();await page.keyboard.press('Escape');await body.waitFor({state:'detached'});
  assert(await page.evaluate(()=>window.micTracks.every(t=>t.readyState==='ended')));
  assert.equal(clips,0);assert.equal(writes.length,2);
  await open('i want to be in 70 kg in 3 months.');
  assert.match(await body.locator('[data-health=save]').textContent(),/Already saved/);
  await click('save');await dashboard('i want to be in 70 kg in 3 months.');
  await click('routine');await stage('saved');assert.equal(writes.length,2);
  await record();allowClip=true;await click('speak');await stage('routine');
  assert.equal(await body.locator('textarea').inputValue(),'An editable dictated note.');
  assert.equal(clips,1);assert.equal(writes.length,2);
  await confirm(()=>click('skip'));
  assert.equal(await body.locator('textarea').inputValue(),'An editable dictated note.');
  await confirm(()=>click('skip'),true);await dashboard('i want to be in 70 kg in 3 months.');await click('sources');
  assert.match(await field.inputValue(),/evidence/);
  assert(!(await field.inputValue()).includes(routine));
  assert(!(await field.inputValue()).includes('editable dictated'));
  const revised='My target weight is 71 kg in four months.';
  await open(revised);
  conflict=true;await click('save');await stage('conflict');
  assert.equal(await page.locator('.psGoalSaved').count(),0);
  assert.equal(writes.length,3);
  assert(!card.goals.includes(revised));
  await click('reload');await stage('review');
  assert.equal(await body.locator('textarea').inputValue(),revised);
  assert.equal(writes.length,3);
  await click('save');await dashboard(revised);
  assert.equal(card.goals,[original.goals,goal,'Added from desktop',revised].join(' • '));
  assert.equal(card.why,original.why);assert.deepEqual(card.onboarding,original.onboarding);
  // A second device removes the goal while the routine is being edited.
  // Restoring the goal must neither save the routine nor claim it was saved.
  await click('routine');await stage('saved');
  const newRoutine='I walk to the park on Tuesdays.';
  await body.locator('textarea').fill(newRoutine);
  card.goals=original.goals;conflict=true;
  await click('save-routine');await stage('conflict');
  await click('reload');await stage('review');
  await click('save');await stage('routine');
  assert.equal(await page.locator('.psGoalSaved').count(),0);
  assert(!card.current_state.includes(newRoutine));
  assert.equal(await body.locator('textarea').inputValue(),newRoutine);
  await click('save-routine');
  assert.equal(await (await dashboard(revised)).locator('p').textContent(),newRoutine);
  assert(card.current_state.includes(newRoutine));
  await page.locator('.psSheet [data-act=close]').click();
  assert.equal(await page.evaluate(()=>window.micCount),3);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS Health goal review, cancel, verified saves, deduplication, conflict recovery and optional questions',width)
 }
}finally{await browser.close()}
