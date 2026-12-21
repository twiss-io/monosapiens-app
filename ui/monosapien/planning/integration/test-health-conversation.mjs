// Packaged clients, synthetic Health record, intercepted networking. No live vault.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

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
   [path]:card
  };
  let conflict=false,allowClip=false,clips=0;
  page.on('pageerror',err=>errors.push(err.message));
  await page.clock.setFixedTime(new Date(today+'T09:00:00+08:00'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off');
   window.micCount=0;
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    window.micCount++;
    const ctx=new AudioContext(),output=ctx.createMediaStreamDestination(),tone=ctx.createOscillator();
    tone.frequency.value=335;tone.connect(output);tone.start();await ctx.resume();
    const track=output.stream.getAudioTracks()[0],stop=track.stop.bind(track);
    track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
    return output.stream
   }});
  },mobile);
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname;
   const headers={'X-Monosapiens-Native':'windows',...!mobile&&{'X-Monosapien-Settings':'local'}};
   const ok=body=>route.fulfill({headers,json:{ok:true,...body}});
   if(url.origin===origin){
    if(req.method()==='GET'){
     if(p===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
     if(p==='/favicon.ico')return route.fulfill({status:204});
     if(data[p])return ok(data[p])
    }
    if(req.method()==='POST'&&p==='/api/trial/transcribe'&&allowClip){
     allowClip=false;clips++;
     assert(req.postDataBuffer().length>0);
     return ok({text:'An editable dictated note.'})
    }
    if(req.method()==='PUT'&&p===path){
     const body=req.postDataJSON();writes.push(body);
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
  await body.locator('textarea').fill('My target weight is 69.5kg in four months.');
  assert.equal(await body.locator('[data-hc=amount]').textContent(),'69.5 kg');
  await click('cancel');assert.deepEqual(writes,[]);
  await open(goal);await click('save');await stage('saved');
  assert.equal(writes.length,1);
  assert.equal(card.goals,original.goals+' • '+goal);
  assert.equal(card.current_state,original.current_state);
  await shot('saved','.hcBody textarea');
  await body.locator('textarea').fill(routine);
  await body.locator('textarea').blur();
  await stage('routine');await shot('routine','[data-health=save-routine]');await click('save-routine');
  await stage('complete');
  assert.equal(writes.length,2);
  assert.equal(card.current_state,original.current_state+' • '+routine);
  await shot('complete','[data-health=plan]');
  await click('plan');
  assert((await field.inputValue()).includes(goal));
  assert((await field.inputValue()).includes(routine));
  await shot('draft');
  await writeFile(join(output,'health-spots-'+width+'.json'),JSON.stringify(points));
  await open(goal);await click('save');await stage('saved');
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
  await record();allowClip=true;await click('speak');await stage('routine');
  assert.equal(await body.locator('textarea').inputValue(),'An editable dictated note.');
  assert.equal(clips,1);assert.equal(writes.length,2);
  await click('skip');await stage('complete');await click('sources');
  assert.match(await field.inputValue(),/evidence/);
  assert(!(await field.inputValue()).includes(routine));
  assert(!(await field.inputValue()).includes('editable dictated'));
  const revised='My target weight is 71 kg in four months.';
  await open(revised);
  conflict=true;await click('save');await stage('conflict');
  assert.equal(writes.length,3);
  assert(!card.goals.includes(revised));
  await click('reload');await stage('review');
  assert.equal(await body.locator('textarea').inputValue(),revised);
  assert.equal(writes.length,3);
  await click('save');await stage('saved');
  assert.equal(card.goals,[original.goals,goal,'Added from desktop',revised].join(' • '));
  assert.equal(card.why,original.why);assert.deepEqual(card.onboarding,original.onboarding);
  await click('skip');await stage('complete');await click('done');
  assert.equal(await page.evaluate(()=>window.micCount),2);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS Health goal review, cancel, verified saves, deduplication, conflict recovery and optional questions',width)
 }
}finally{await browser.close()}
