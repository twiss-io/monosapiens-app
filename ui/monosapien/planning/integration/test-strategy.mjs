// Exercise the full approval path with a disposable profile.
// Every request is intercepted, including paired device status and sockets.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://growth.invalid',entry='/hud/cockpit/',today='2026-12-23';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:3,total:5,pct:60,parts:{card:60}}
});
function vault(){
 const messages=[{role:'user',content:'I delegated the private test account to Alex.',ts:'2026-12-21'}];
 const api={
  '/api/life':{person:{id:'sam-growth',alias:'Sam',timezone:'Asia/Singapore'},today,pillars,activity:[]},
  '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
  '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
  '/api/vault/doc/current-season':{body:'',version:'s1'},'/api/vault/doc/north-star':{body:'',version:'n1'},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},
  '/api/pillars/measures':{}
 };
 for(const {id,folder} of pillars){
  api['/api/pillars/'+id]={entities:[],links:[],numbers:{}};
  api['/api/vault/pillars/'+folder]={id:folder,version:'v1',notes:[]}
 }
 return api
}

async function check(browser,phone){
 const api=vault(),issues=[],writes=[];
 const width=phone?390:1366,height=phone?844:900;
 const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'growth.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};
 const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
 const page=await browser.newPage({
  viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block',reducedMotion:process.env.MS_ART_MOTION?'no-preference':'reduce',
  timezoneId:'Asia/Singapore',
  storageState:{cookies:phone?[cookie]:[],origins:[{origin,localStorage:Object.entries(prefs).map(([name,value])=>({name,value}))}]}
 });
 page.setDefaultTimeout(9000);

 const prompts=[],tasks='/api/vault/tasks',doc='/api/vault/doc/current-season';
 const example='Build me a 90-day plan to grow my monthly net business cash flow from $6,000 to $20,000.';
 const reply=process.env.MS_FICTIONAL_REPLY?JSON.parse(await readFile(process.env.MS_FICTIONAL_REPLY,'utf8')):
  {pillar:'Finance',metric:'Monthly net cash flow',challenge:'What if sales come in after the deadline?',question:'How long does collection take?',
   phases:['Check receipts.','Test a change.','Compare net cash flow.'],step:'Check three months of cash receipts and outflows',minutes:30};
 let result=JSON.stringify(reply);
 api[doc].body='Unrelated record. Keep private.';
 api[tasks].tasks.push({id:0,text:'Protect evenings',tags:['health','on-2026-12-21'],done:false});
 api['/api/calendar']={connected:true,events:[]};
 page.on('pageerror',e=>issues.push(e.stack));
 page.on('dialog',dialog=>dialog.accept());
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(req.method()==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&req.method()==='POST'&&path==='/api/pairing/status')return route.fulfill({json:{ok:true,required:true,status:'paired'}});
   if(req.method()==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
   if(req.method()==='POST'&&path==='/api/chats')return route.fulfill({json:{ok:true,id:'strategy-test'}});
   if(req.method()==='POST'&&path==='/api/chats/strategy-test/send'){
    prompts.push(req.postDataJSON().input);return route.fulfill({json:{ok:true,text:result}})
   }
   if((path===doc&&req.method()==='PUT')||(path===tasks&&req.method()==='POST')){
    const b=req.postDataJSON();
    if(b.version!==api[path].version){issues.push('stale');return route.fulfill({status:409,json:{ok:false}})}
    writes.push(path);
    if(path===doc)api[path].body=b.body;
    else api[path].tasks.push({text:b.title,done:false,id:api[path].tasks.length,tags:b.tags,star:b.star});
    api[path].version+='x';
    return route.fulfill({json:{ok:true,version:api[path].version}})
   }
  }
  issues.push(req.method()+' '+path);return route.abort()
 });
 const el=s=>page.locator(s).first();
 const tap=async s=>phone?el(s).tap():el(s).click();
 const home=async text=>{await el('#dcInput').fill(text);await tap('#dcSend')};
 const shot=async name=>{if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-plan-'+name+'.png')})};
 try{
  await page.clock.setFixedTime(new Date('2026-12-23T08:00:00Z'));
  await page.goto(origin+entry);
  await el('#dcInput').waitFor();
  await el('[data-act=strategy]').waitFor();
  await tap('[data-act=strategy]');
  await el('#spArea').waitFor();
  assert.equal(await el('#spArea').inputValue(),'2');
  assert.match(await el('.spProof').innerText(),/Protect evenings/);
  for(let n=0;n<12;n++){
   await el('#spArea').selectOption(String(n));
   assert.ok((await el('.spProof').innerText()).includes(names[n]))
  }
  assert.equal(prompts.length,0);
  await tap('[data-sp=later]');
  await home(example);
  await el('[data-sp=save]').waitFor();
  assert.ok(prompts[0].includes(example));
  assert.doesNotMatch(prompts[0],/Unrelated record|Protect evenings|private test account/);
  assert.equal(await el('#spIndex').inputValue(),'9');
  const text=await el('.spBody').innerText();
  assert.ok(text.includes('$14,000')&&text.includes('233.33%')&&text.includes('22 Mar 2027')&&text.includes(reply.challenge));
  assert.equal(await page.locator('.spRoad li').count(),3);
  assert.equal(await el('.spBody [name=day]').inputValue(),'2026-12-24');
  assert.equal(await el('.spBody [name=review]').inputValue(),'2026-12-29');
  assert.equal(await el('.spBody').evaluate(b=>b.scrollWidth-b.clientWidth<=1),true);
  await page.waitForTimeout(400);
  if(!phone)assert.ok(await page.evaluate(()=>document.querySelector('#dialog .workspaceJump').getBoundingClientRect().right<=document.querySelector('.strategyPanel').getBoundingClientRect().left));
  await shot('review');
  await tap('[data-sp=include]');
  await page.waitForFunction(()=>document.querySelector('.spBody .spTrade')?.innerText.includes('Included in your planning request'));
  assert.ok(prompts[1].includes('Protect evenings'));
  assert.doesNotMatch(prompts[1],/Unrelated record|private test account/);
  assert.deepEqual(writes,[]);
  await el('.spBody [name=review]').fill('2026-12-24');
  await tap('[data-sp=save]');
  await el('.spMessage:not(:empty)').waitFor();assert.deepEqual(writes,[]);
  await el('.spBody [name=review]').fill('2026-12-29');
  await tap('[data-sp=save]');
  await el('[data-sp=time]').waitFor();
  assert.deepEqual(writes,[doc,tasks,tasks]);
  assert.ok(api[doc].body.startsWith('Unrelated record.'));
  assert.ok(api[doc].body.includes('Finance · 90-day plan'));
  assert.equal(api[tasks].tasks[1].text,reply.step);
  assert.ok(api[tasks].tasks[1].tags.includes('on-2026-12-24')&&api[tasks].tasks[2].tags.includes('on-2026-12-29'));
  await shot('saved');
  await tap('[data-sp=time]');
  await el('.tpForm:not([hidden]) [name=title]').waitFor();
  assert.equal(await el('.tpForm [name=title]').inputValue(),reply.step);
  assert.equal(await el('.tpForm [name=minutes]').inputValue(),'30');
  assert.ok((await el('.timePlanner').innerText()).includes('24 Dec'));
  await shot('schedule');
  await page.reload();
  await home('Review my 90-day plan');
  await tap('[data-sp=saved-0]');
  await el('[data-sp=rethink]').waitFor();
  assert.ok((await el('.spBody').innerText()).includes(reply.step));
  await tap('.strategyPanel [data-act=close]');
  await home('Open Finance');
  await tap('.psSheet[data-pillar="9"] .spSaved');
  await el('[data-sp=rethink]').waitFor();
  assert.ok((await el('.spBody').innerText()).includes(reply.step));
  await tap('.strategyPanel [data-act=close]');
  await home('Give me a 90 day plan');
  const outcome=el('.strategyPanel .spTalk .guideEntry input');
  await outcome.waitFor();
  assert.ok(await outcome.isEditable());
  assert.match(await el('.strategyPanel .spBody h3').innerText(),/what would you like to be different in 90 days/i);
  assert.equal(await page.locator('[data-sp=save]').count(),0,'A missing goal cannot produce a ready draft');
  assert.equal(prompts.length,2,'Ask for an outcome first');
  await shot('outcome');
  await tap('.strategyPanel [data-act=close]');
  result='{"act":"run","step":"<script>bad</script>"}';
  await tap('[data-act=chat-main]:visible');
  await el('.mainComposer textarea').fill('Help me build a 90 day plan to learn French');
  await tap('.mainComposer [type=submit]');
  await el('[data-sp=retry]').waitFor();
  assert.equal(await el('#spIndex').inputValue(),'5');
  assert.ok((await el('.spBody').innerText()).includes('local draft'));
  result=JSON.stringify({...reply,pillar:'Learning',step:'Record a short conversation in French'});
  await el('.spTalk input').fill('I can practise each afternoon.');
  await tap('.spTalk [type=submit]');
  await page.waitForFunction(()=>document.querySelector('.spBody [name=step]')?.value.startsWith('Record a short'));
  assert.ok(prompts.at(-1).includes('each afternoon'));
  assert.deepEqual(writes,[doc,tasks,tasks]);
  assert.deepEqual(issues,[]);
  console.log('PASS',width,'proactive challenge, 12 pillars, 90-day plan, preview, approval, verified tasks, calendar handoff, reload, invalid model output and refinement')
 }catch(err){console.log(width,issues, (await page.locator('body').innerText({timeout:2000})).slice(-630));await shot('error');throw err}
 finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{await check(browser,false);await check(browser,true)}finally{await browser.close()}
