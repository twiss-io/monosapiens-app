// Standard /hud/cockpit/ on macOS. No Windows headers, no network or writes.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://mac-cockpit.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const today='2026-12-21',person={alias:'Sam',timezone:'Asia/Singapore'};
const summary=(total=3,answered=0,score=0)=>names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {id,folder:id+'-'+title.toLowerCase(),title,total,answered,placeholders:0,
  parts:{card:score},pct:score,onboarded:!!total&&answered===total}
});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce',timezoneId:'UTC',serviceWorkers:'block'});
 const issues=[];
 page.setDefaultTimeout(5500);
 page.on('pageerror',e=>issues.push(e.message));
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected WebSocket');return ws.close()});
 await page.clock.setFixedTime(new Date('2026-12-21T15:55:00Z'));
 await page.addInitScript(()=>{
  localStorage.setItem('monosapiens.arrival.v1','seen');
  localStorage.setItem('ms.interaction.speak','off')
 });
 let pillars=summary(0),tasks=null,finishChat;
 const api={
  '/api/calendar':{source:'none',connected:false,events:[]},
  '/api/vault/doc/profile':{meta:person,body:'',version:'p1'},
  '/api/vault/doc/current-season':{version:'s1',body:''},
  '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
  '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
 };
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  const ok=data=>r.fulfill({json:{ok:true,...data}});
  if(url.origin===origin&&path==='/api/chat'&&req.method()==='POST'){
   return new Promise(resolve=>{finishChat=()=>resolve(ok({text:'Yes, I am here.'}))})
  }
  if(url.origin===origin&&req.method()==='GET'){
   if(path===entry)return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
   if(path==='/favicon.ico')return r.fulfill({status:204});
   if(path==='/api/life')return ok({person,today,pillars,activity:[],calendar:{events:[]}});
   if(path==='/api/vault/tasks')return tasks?ok({tasks,version:'t1'}):r.fulfill({status:503,json:{ok:false}});
   if(path==='/api/onboarding/questions')return ok({questions:[]});
   if(path==='/api/vault/pillars')return ok({pillars:pillars.map(p=>({...p,id:p.folder}))});
   const p=pillars.find(p=>'/api/vault/pillars/'+p.folder===path);
   if(p)return ok({id:p.folder,version:'v1',onboarding:[],onboarding_version:'q1',
    goals:p.parts.card?'An existing goal':'',why:p.parts.card>=17?'A reason':'',current_state:p.parts.card===25?'Now':''});
   if(api[path])return ok(api[path])
  }
  issues.push(req.method()+' '+path);return r.abort()
 });
 const card=page.locator('#setupNudge'),resume=card.locator('[data-setup=continue]'),later=card.locator('[data-setup=later]');
 const open=async()=>{
  await page.goto(origin+entry);
  await page.locator('#phone[data-source="Vault"]').waitFor({state:'attached'});
  assert.deepEqual(issues,[])
 };
 const check=async control=>{
  await control.waitFor();await page.evaluate(()=>document.fonts.ready);
  const box=await control.boundingBox(),{width,height}=page.viewportSize();
  assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,JSON.stringify(box));
  await control.click({trial:true})
 };
 // No questionnaires and an unavailable tasks endpoint must still offer a start.
 await open();
 await check(card.locator('[data-act=first-help]'));
 await card.locator('[data-act=first-help]').click();
 await page.locator('.jr[data-turn=help-choose]').waitFor();
 tasks=[{id:1,text:'One task',tags:['focus','season-1'],done:false}];
 pillars=summary(3,0,8);
 await open();await check(resume);
 assert.match(await card.innerText(),/Set up my pillars/);
 assert.doesNotMatch(await card.innerText(),/Walk|of 12/i);
 // Legacy chapters without onboarding.md use the three real editable fields.
 pillars=summary(0,0,25);pillars[5].parts.card=17;
 await open();await check(resume);
 assert.match(await card.innerText(),/11 of 12/i);assert.match(await card.innerText(),/Learning/);
 assert.doesNotMatch(await card.innerText(),/An existing goal/);
 await resume.click();
 await page.locator('.jr[data-turn=course-question] h3').filter({hasText:'Where are you starting from?'}).waitFor();
 await page.locator('.jr [data-act=close]').click();
 for(const [width,height] of [[1024,680],[390,844],[320,650],[1440,900]]){
  await page.setViewportSize({width,height});await check(resume);await check(later)
 }
 // Stay anchored in the left column while the middle composer changes.
 const input=page.locator('#dcInput'),anchor=await card.boundingBox();
 const stable=async()=>{
  assert(await card.isVisible(),'Pillar invitation disappeared');
  const box=await card.boundingBox();
  assert(Math.abs(box.y-anchor.y)<2,'Invitation jumped in the left column');
  assert.equal(await card.evaluate(el=>getComputedStyle(el).opacity),'1')
 };
 await input.click();await stable();
 await input.fill('Are you there?');await stable();
 await page.locator('#dcSend').click();
 await page.locator('#dcInput:disabled').waitFor();await stable();
 for(let n=0;n<100&&!finishChat;n++)await page.waitForTimeout(40);
 assert(finishChat,'Chat never submitted');await finishChat();
 await page.locator('#desktop.hasReply #sentence').filter({hasText:'Yes, I am here.'}).waitFor();await stable();
 await page.screenshot({path:join(dir,'mac-onboarding-reply.png')});
 await later.click();await open();assert(!await card.isVisible());
 await page.clock.setFixedTime(new Date('2026-12-21T16:05:00Z'));
 await open();await check(resume);
 pillars=summary(0,0,25);await open();assert(!await card.isVisible());
 pillars=summary(3,3);await open();assert(!await card.isVisible());
 pillars=[];await open();await check(resume);assert.doesNotMatch(await card.innerText(),/of 12|saved/i);
 pillars=summary();delete pillars[0].total; pillars[1].answered=1;
 await open();await check(resume);assert.doesNotMatch(await card.innerText(),/of 12|saved/i);
 await page.evaluate(()=>localStorage.setItem('ms.interaction.setup','off'));
 await open();assert(!await card.isVisible());
 assert.deepEqual(issues,[]);
 console.log('PASS Mac cockpit onboarding, missing tasks, existing plan, legacy and incomplete summaries, snooze, resize, completed and disabled profiles')
}finally{await browser.close()}
