// A real release page, fabricated empty workspace and no microphone permission.
// An AudioContext decodes the bundled welcome through muted browser output.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://welcome.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height,mode] of [[1360,860,'spoken'],[390,844,'spoken'],[320,640,'text'],[1024,700,'muted'],[390,844,'blocked'],[1280,800,'interrupted']]){
  const page=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600,reducedMotion:'reduce',serviceWorkers:'block'});
  const issues=[];
  page.setDefaultTimeout(5500);
  page.on('pageerror',err=>issues.push(err.message));
  await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected voice connection');return ws.close()});
  await page.addInitScript((mode)=>{
   if(mode==='muted')localStorage.setItem('ms.introduction.sound','off');
   window.welcomeTest={started:0,stopped:0,mic:0};
   navigator.mediaDevices.getUserMedia=async()=>{window.welcomeTest.mic++;throw Error('No microphone allowed')};
   if(mode==='blocked')AudioContext.prototype.resume=async()=>{throw Error('Playback blocked')};
   const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
   AudioBufferSourceNode.prototype.start=function(...args){window.welcomeTest.started++;return start.apply(this,args)};
   AudioBufferSourceNode.prototype.stop=function(...args){window.welcomeTest.stopped++;return stop.apply(this,args)};
  },mode);
  const person={alias:'',timezone:'Asia/Singapore'};
  const pillars=names.map((title,i)=>{const id=String(i+1).padStart(2,'0');return {title,id,folder:id+'-'+title.toLowerCase(),answered:0,total:2,parts:{card:0},pct:0}});
  const api={
   '/api/life':{person,pillars,today:'2026-12-21',activity:[]},
   '/api/calendar':{events:[],source:'none',connected:false},
   '/api/vault/doc/profile':{meta:person,version:'p1',body:''},
   '/api/vault/doc/current-season':{version:'s1',body:''},'/api/vault/tasks':{version:'t1',tasks:[]},
   '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
   '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},'/api/onboarding/questions':{questions:[]},
   '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
   '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
  };
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname;
   const ok=data=>r.fulfill({json:{ok:true,...data}});
   if(url.origin===origin){
    if(path===entry)return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/favicon.ico')return r.fulfill({status:204});
    if(path==='/api/vault/doc/profile'&&req.method()==='PUT'){Object.assign(person,req.postDataJSON().meta);return ok({version:'p2'})}
    if(api[path]&&req.method()==='GET')return ok(api[path])
   }
   issues.push(req.method()+' '+path);return r.abort()
  });
  const welcome=page.locator('#firstDayVoice');
  const stats=()=>page.evaluate(()=>window.welcomeTest);
  await page.goto(origin+entry);
  await page.locator('#arrivalNext').click();
  await page.locator('#arrivalName').fill('Sam');
  if(mode==='text')await page.locator('label:has(input[value=text])').click();
  assert.equal((await stats()).started,0);
  await page.locator('#arrivalSave').click();
  await page.locator('#firstMeeting').waitFor({state:'detached'});
  const card=page.locator('#setupNudge.firstChoice');await card.waitFor();
  assert.match(await card.innerText(),/What would you like to make room for this week/);
  assert.equal(await page.locator('.jr').count(),0,'The guide must not replace Overview');
  if(mode==='text'||mode==='muted'){
   assert.equal(await welcome.count(),0);
   assert.equal((await stats()).started,0)
  }else if(mode==='blocked'){
   await page.getByLabel('Tap to hear the welcome').waitFor();
   assert.equal((await stats()).started,0);
   await page.locator('#dcInput').fill('My first idea')
  }else{
   await page.waitForFunction(()=>window.welcomeTest.started===1);
   assert.equal(await welcome.getAttribute('aria-label'),'Stop welcome');
   const cue=card.locator('.firstDayCaption span').first();
   assert.equal(await cue.textContent(),'Hey, welcome to your first day.');
   await page.evaluate(()=>document.fonts.ready);
   await page.screenshot({path:join(dir,'first-day-voice-'+width+'.png')});
   for(const target of [welcome,card.locator('[data-act=first-help]'),card.locator('[data-setup=later]'),page.locator('#dcInput')]){
    const b=await target.boundingBox();
    assert(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,JSON.stringify(b));
    await target.click({trial:true})
   }
   if(width===1360){
    const initial=await card.locator('.snChoices').boundingBox();
    await page.getByText('I’ll help you find time for what matters.').waitFor();
    await page.waitForFunction(()=>document.querySelector('.firstDayCaption span')?.textContent==='');
    assert.deepEqual(await card.locator('.snChoices').boundingBox(),initial)
   }
   if(mode==='interrupted'){
    await page.locator('#phone').evaluate(node=>node.dataset.voice='listen');
    await page.waitForFunction(()=>window.welcomeTest.stopped===1)
   }else{
    await welcome.click();
    assert.equal((await stats()).stopped,1);
    assert.equal(await cue.textContent(),'');
    await welcome.click();await page.waitForFunction(()=>window.welcomeTest.started===2);
    await page.locator('#dcInput').fill('My first idea');
    await page.waitForFunction(()=>window.welcomeTest.stopped===2)
   }
  }
  assert.equal((await stats()).mic,0);assert.deepEqual(issues,[]);
  await page.reload();await card.waitFor();
  assert.equal(await welcome.count(),0);
  assert.equal(await page.locator('#firstMeeting').count(),0);
  assert.deepEqual(await stats(),{started:0,stopped:0,mic:0});assert.deepEqual(issues,[]);
  await page.close();
  console.log('PASS welcome',width,mode)
 }
}finally{await browser.close()}
