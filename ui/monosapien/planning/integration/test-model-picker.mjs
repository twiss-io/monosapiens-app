// Run against the packaged client. The entire PC, including its subscription,
// is simulated here. No real provider, microphone, messages or vault access.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=new URL('../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const base=new URL('https://cockpit.invalid/hud/cockpit/');
const pc='qwen3.5-4b-instruct',provider='openai-codex',plan='gpt-6.3-astra';
const options=[{provider:'local',models:[pc]},{provider,models:['gpt-test',plan]}];
const selection={provider,model:plan,confirm:true};
const models=model=>({typing:model,voice:model});

async function exercise(browser,width,height,remote){
 const mobile=width<=390;
 const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
  reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Singapore'});
 page.setDefaultTimeout(8000);
 const writes=[],errors=[];
 let current={provider:'local',model:pc},reads=0;
 const data={
  '/api/life':{person:{alias:'Jeremy',timezone:'Asia/Singapore'},activity:[],
   pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0}))},
  '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},
  '/api/chats':{main:{id:'main',title:'Main'},chats:[]},
  '/api/chats/main/messages':{messages:[{role:'user',via:'hud',content:'When is my next lesson?'},
   {role:'assistant',via:'hud',content:'Piano practice is on Sunday.'}]}
 };
 page.on('pageerror',e=>errors.push(e.message));
 page.context().on('page',popup=>{errors.push('Unexpected window');void popup.close()});
 await page.context().routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
 await page.context().route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  const headers={'X-Monosapiens-Native':'windows',...!remote&&path==='/api/life'?
   {'X-Monosapien-Settings':'local','X-Monosapien-Session':'local'}:{}};
  const ok=body=>route.fulfill({headers,json:{ok:true,...body}});
  if(url.origin===base.origin){
   if(req.method()==='GET'){
    if(path===base.pathname)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/api/life')return ok({...data[path],chatModels:models(current.model)});
    if(path==='/api/chat/models'){reads++;return ok({options,current,codexOffline:reads===1,chatModels:models(current.model)})}
    if(data[path])return ok(data[path])
   }
   if(req.method()==='POST'&&path==='/api/chat/models'){
    const body=req.postDataJSON();writes.push(body);
    current={provider:body.provider,model:body.model};
    return ok({chatModels:models(current.model)})
   }
  }
  errors.push(req.method()+' '+path);return route.abort()
 });
 await page.addInitScript(relay=>{
  window.monosapiensNative=true;
  if(relay)window.trialFetch=window.fetch.bind(window);
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   window.unexpectedMic=true;throw new DOMException('Microphone disabled','NotAllowedError')
  }});
 },remote);
 const el=s=>page.locator(s),press=l=>mobile?l.tap():l.click();
 const picker=el('dialog#modelPicker'),profile=el('#arrivalProfile'),name=profile.locator('#arrivalName');
 const trigger=profile.locator('button#arrivalPlan'),cloud=picker.locator('[data-provider="openai-codex"]');
 const choice=picker.locator('select#planModel'),apply=picker.locator('button#applyPlan');
 const snapshot=async label=>{
  await page.evaluate(async()=>{await document.fonts.ready});
  await page.screenshot({animations:'disabled',path:fileURLToPath(new URL(label+'-'+width+'.png',dir))})
 };
 const fits=async node=>assert(await node.evaluate(n=>{
  const r=n.getBoundingClientRect();
  return r.left>=-1&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+2
 }),'Horizontal clipping at '+width);
 async function open(button){
  await press(button);await picker.waitFor();await cloud.waitFor();
  assert(await picker.evaluate(d=>d.open&&d.matches(':modal')),'Expected a modal plan picker');
  await fits(picker);
  if(remote)assert.equal(await picker.locator('a[href*="_hermes"],input[type=password]').count(),0)
 }
 async function cancel(escape){
  if(escape)await page.keyboard.press('Escape');else await press(picker.locator('#cancelPlan'));
  await picker.waitFor({state:'hidden'})
 }
 async function draftCheck(container,input,escape){
  const chip=el(container+' .chatModel'),text='Keep this draft while I check the model.';
  await chip.waitFor();assert.match(await chip.innerText(),/GPT-6\.3 Astra/);
  await input.fill(text);await open(chip);await cancel(escape);
  assert(await input.isVisible());assert.equal(await input.inputValue(),text);
  assert.deepEqual(writes,[selection]);assert.deepEqual(errors,[])
 }
 try{
  await page.goto(base+'?open=welcome');await press(el('#arrivalNext'));await trigger.waitFor();
  assert.equal(await el('#arrivalSteps').getAttribute('aria-label'),'Step 2 of 3');
  await fits(profile);
  await name.fill('Avery Tan');await press(profile.locator('label:has(input[name=voice][value=text])'));
  await open(trigger);await press(cloud);await choice.waitFor();
  assert.match(await picker.innerText(),/offline list/i);
  await press(picker.locator('#checkPlan'));await choice.waitFor();
  assert.doesNotMatch(await picker.innerText(),/offline list/i);
  await cancel(true);
  assert.equal(await name.inputValue(),'Avery Tan');assert(await profile.isVisible());
  assert.deepEqual(writes,[]);
  await open(trigger);await press(cloud);await choice.waitFor();
  const option=choice.locator('option').filter({hasText:'GPT-6.3 Astra'});
  await choice.selectOption({index:await option.evaluate(n=>n.index)});
  const copy=await picker.innerText();
  assert.match(copy,/chatgpt/i);assert.match(copy,/local|on this pc|on your pc|this computer/i);
  assert.match(copy,/prompt|context|messages|conversation|chat data/i);
  assert.match(copy,/sent|send|share|go to|goes to|receive/i);
  assert.equal(await picker.getByRole('combobox',{name:/./}).count(),1,'The model selector needs a label');
  assert.equal(await apply.isEnabled(),true);assert(reads>0);
  assert.deepEqual(writes,[],'Choosing a provider or a model alone must not apply it');
  await fits(picker);await snapshot('plan');
  await press(apply);await picker.waitFor({state:'hidden'});
  assert.deepEqual(writes,[selection]);assert.equal(await name.inputValue(),'Avery Tan');
  assert(await profile.locator('input[name=voice][value=text]').isChecked());
  assert.equal(await el('#arrivalSteps').getAttribute('aria-label'),'Step 2 of 3');
  assert.equal(await page.evaluate(()=>localStorage.getItem('monosapiens.arrival.v1')),null);
  await fits(profile);await snapshot('profile-plan');
  // Restore the original name to verify the rest of onboarding without a vault write.
  await name.fill('Jeremy');await press(profile.locator('#arrivalSave'));
  await el('#phone[data-meeting="3"] #arrivalTitle').waitFor();await press(el('#arrivalSkip'));
  await draftCheck('.dcTalk',el('#dcInput'),false);
  assert(!await page.evaluate(()=>window.unexpectedMic));
  await page.goto(base+'?open=chat');
  await el('.mainComposer .chatModel').waitFor();
  await snapshot('model-chat');
  await draftCheck('.mainComposer',el('.mainComposer textarea'),true);
  assert(await el('.wfLog').isVisible());assert(!await page.evaluate(()=>window.unexpectedMic));
  assert.deepEqual(errors,[]);
  console.log('PASS model picker, explicit confirmation, preserved profile and drafts',width,remote?'remote':'local')
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio','--use-fake-device-for-media-stream'
]});
try{
 for(const size of [[390,844,true],[1440,900,false],[320,710,true]])await exercise(browser,...size)
}finally{await browser.close()}
