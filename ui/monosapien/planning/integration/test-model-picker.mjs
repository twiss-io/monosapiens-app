// Run against the packaged client. The entire PC, including its subscription,
// is simulated here. No real provider, microphone, messages or vault access.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=new URL(process.env.MS_TEST_DIR || '../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const base=new URL('https://cockpit.invalid/hud/cockpit/');
const pc='qwen3.5-4b-instruct',provider='openai-codex',plan='gpt-6.3-astra';
const options=[{provider:'local',models:[pc]},{provider,models:['gpt-test',plan]},
 {provider:'hermes-anthropic',models:['claude-test']}];
const selection={provider,model:plan,confirm:true};
const models=model=>({typing:model,voice:model});

async function exercise(browser,width,height,remote){
 const mobile=width<=390;
 const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
  reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Singapore'});
 page.setDefaultTimeout(8000);
 const writes=[],errors=[];
 let current={provider:'local',model:pc},reads=0,failLoad=false,failSave=false,large=false;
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
    if(path==='/api/chat/models'){
     reads++;
     if(failLoad){failLoad=false;return ok({ok:false})}
     const choices=large?[{provider,models:[...Array.from({length:24},(_,i)=>'gpt-test-'+i),plan]},options[0]]:options;
     return ok({options:choices,current,codexOffline:reads===1,chatModels:models(current.model)})
    }
    if(data[path])return ok(data[path])
   }
   if(req.method()==='POST'&&path==='/api/chat/models'){
    const body=req.postDataJSON();writes.push(body);
    if(failSave){failSave=false;return ok({ok:false})}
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
 const menu=el('dialog#quickModels'),rows=menu.locator('[role="menuitemradio"]');
 const checked=menu.locator('[aria-checked=true]');
 async function quick(button){
  await press(button);await checked.waitFor();
  assert.equal(await rows.count(),4);
  assert.equal(await button.getAttribute('aria-expanded'),'true');
  assert(await picker.isHidden(),'Clicking the model should not open AI plan settings');
  assert.equal(await checked.textContent(),await button.textContent());
  await fits(menu);
  const bounds=await menu.boundingBox(),trigger=await button.boundingBox();
  assert(bounds.width<=280&&bounds.height<=350&&bounds.y>=0&&bounds.y+bounds.height<=height);
  assert(bounds.y+bounds.height<=trigger.y||bounds.y>=trigger.y+trigger.height,'Menu overlaps its trigger');
 }
 async function dismiss(button,escape){
  if(escape)await page.keyboard.press('Escape');
  else if(mobile)await page.touchscreen.tap(7,10);
  else await page.mouse.click(7,10);
  await menu.waitFor({state:'hidden'});
  assert.equal(await button.getAttribute('aria-expanded'),'false');
 }
 async function draftCheck(container,input,escape){
  const before=writes.length;
  const chip=el(container+' .chatModel'),text='Keep this draft while I check the model.';
  await chip.waitFor();assert.match(await chip.innerText(),/GPT-6\.3 Astra/);
  const overview=container==='.dcTalk';
  const bar=el(overview?'#dcComposer':'.chatEntry');
  assert.equal(await bar.locator('.chatModel').count(),1);
  const bounds=await bar.boundingBox();
  assert.equal(bounds.height,overview?60:58,'The empty composer should stay one line high');
  const checkButton=async()=>{
   await fits(bar);
   const box=await bar.boundingBox(),b=await chip.boundingBox(),t=await input.boundingBox();
   const normal=await chip.evaluate(n=>{
    const container=n.closest('#dcComposer,.chatEntry');
    n.hidden=true;
    const {width,height}=container.getBoundingClientRect();
    n.hidden=false;
    return {width,height}
   });
   assert.equal(box.width,normal.width,'Picking a model should not widen the composer');
   assert.equal(box.height,normal.height,'Picking a model should not add another row');
   assert(b.height>=44&&b.width>=44&&b.x>=box.x&&b.y>=box.y&&b.x+b.width<=box.x+box.width&&b.y+b.height<=box.y+box.height);
   assert(t.width>=48&&(t.x+t.width<=b.x+1||t.y+t.height<=b.y+1),'Picker overlaps the text');
  };
  await checkButton();
  await quick(chip);await snapshot(overview?'model-overview-menu':'model-chat-menu');
  await dismiss(chip,false);
  assert.equal(await input.inputValue(),'');
  await input.fill(text);await checkButton();await snapshot(overview?'model-overview-writing':'model-chat-writing');
  await quick(chip);await dismiss(chip,escape);
  assert(await input.isVisible());assert.equal(await input.inputValue(),text);
  assert.equal(writes.length,before);assert.deepEqual(errors,[])
 }
 try{
  await page.goto(base+'?open=welcome');await press(el('#arrivalNext'));await trigger.waitFor();
  assert.equal(await el('#arrivalSteps').getAttribute('aria-label'),'Step 2 of 2');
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
  assert.equal(await el('#arrivalSteps').getAttribute('aria-label'),'Step 2 of 2');
  assert.equal(await page.evaluate(()=>localStorage.getItem('monosapiens.arrival.v1')),null);
  await fits(profile);await snapshot('profile-plan');
  // Restore the original name to verify the rest of onboarding without a vault write.
  await name.fill('Jeremy');await press(profile.locator('#arrivalSave'));
  await page.locator('#glideSkip').click();await el('#firstMeeting').waitFor({state:'detached'});
  assert.equal(await el('.jr').count(),0);
  assert.match(await el('#hello').textContent(),/Jeremy/i);
  await draftCheck('.dcTalk',el('#dcInput'),false);
  const overview=el('#dcComposer .chatModel');
  failLoad=true;await press(overview);await press(menu.locator('.quickRetry'));
  await checked.waitFor();
  await press(menu.locator('.quickSettings'));await choice.waitFor();
  assert(await menu.isHidden());await cancel(true);
  assert.equal(await el('#dcInput').inputValue(),'Keep this draft while I check the model.');
  await quick(overview);
  await page.keyboard.press('ArrowUp');
  assert.equal(await menu.locator(':focus').textContent(),'GPT-test');
  await page.keyboard.press('Enter');await menu.waitFor({state:'hidden'});
  const alternate={provider,model:'gpt-test',confirm:true};
  assert.deepEqual(writes,[selection,alternate]);
  assert.equal(await overview.textContent(),'GPT-test');
  await quick(overview);await press(rows.filter({hasText:'Astra'}));await menu.waitFor({state:'hidden'});
  assert.deepEqual(writes,[selection,alternate,selection]);
  assert.equal(await el('#dcInput').inputValue(),'Keep this draft while I check the model.');
  const saved=[selection,alternate,selection];
  large=true;
  await press(overview);await checked.waitFor();await fits(menu);
  assert.equal(await rows.count(),26);
  const visible=await checked.evaluate(n=>{
   const rect=n.getBoundingClientRect(),box=n.closest('[role="menu"]').getBoundingClientRect();
   return rect.top>=box.top-1&&rect.bottom<=box.bottom+1
  });
  assert(visible,'Scroll to the selected model in a long list');
  await page.keyboard.press('Home');assert.equal(await menu.locator(':focus').textContent(),'GPT-test-0');
  await dismiss(overview,true);assert.deepEqual(writes,saved);
  large=false;
  assert(!await page.evaluate(()=>window.unexpectedMic));
  await page.goto(base+'?open=chat');
  await el('.mainComposer .chatModel').waitFor();
  await snapshot('model-chat');
  await draftCheck('.mainComposer',el('.mainComposer textarea'),true);
  // A different provider needs a short, explicit consent, still inside the menu.
  await quick(el('.mainComposer .chatModel'));
  await press(rows.filter({hasText:'claude-test'}));
  assert.match(await menu.innerText(),/Anthropic will receive/);
  assert.deepEqual(writes,saved);await press(menu.getByText('Back'));
  await press(rows.filter({hasText:'Qwen'}));assert.deepEqual(writes,saved);
  failSave=true;await press(menu.getByText('Use model'));
  await menu.locator('.quickRetry').waitFor();
  assert.match(await el('.mainComposer .chatModel').textContent(),/Astra/);
  await press(menu.locator('.quickRetry'));await press(rows.filter({hasText:'Qwen'}));
  await press(menu.getByText('Use model'));await menu.waitFor({state:'hidden'});
  const localPick={provider:'local',model:pc,confirm:true};
  assert.deepEqual(writes,[...saved,localPick,localPick]);
  for(const selector of ['#dcComposer','.chatEntry']){
   assert.match(await el(selector+' .chatModel').textContent(),/Qwen 3\.5 4B Instruct/);
   assert.equal(await el(selector+' textarea').inputValue(),'Keep this draft while I check the model.');
  }
  assert(await el('.wfLog').isVisible());assert(!await page.evaluate(()=>window.unexpectedMic));
  assert.deepEqual(errors,[]);
  console.log('PASS inline models, keyboard switching, provider consent, retry and drafts',width,remote?'remote':'local')
 }finally{await page.close()}
}
// Mac uses the signed-in Hermes catalog and keeps its own optional voice
// pin. Paired browsers may see the active label but cannot change settings.
async function exerciseMac(browser,paired){
 const page=await browser.newPage({viewport:paired?{width:390,height:844}:{width:1280,height:800},
  isMobile:paired,hasTouch:paired,reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[],writes=[];
 let current={provider,model:plan},lookups=0,checks=0;
 const voice={provider:'anthropic',model:'claude-voice'};
 const subscriptions=[{provider,label:'ChatGPT',models:[plan,'gpt-test']},
  {provider:'anthropic',label:'Claude',models:['claude-test']},
  {provider:'openrouter',label:'OpenRouter',models:['vendor/test']}];
 const endpoints={'/api/calendar':{connected:false,events:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},
  '/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},
  '/api/chats/main/messages':{messages:[]}};
 page.setDefaultTimeout(8500);
 page.on('pageerror',err=>errors.push(err.message));
 await page.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'));
 await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');ws.close()});
 await page.route('**/*',r=>{
  const req=r.request(),u=new URL(req.url()),path=u.pathname;
  const ok=body=>r.fulfill({headers:{'X-Monosapiens-Pairing':paired?'phone':'desktop'},json:{ok:true,...body}});
  if(u.origin===base.origin){
   if(req.method()==='GET'){
    if(path===base.pathname)return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/favicon.ico')return r.fulfill({status:204});
    if(path==='/api/life')return ok({person:{alias:'Lee',timezone:'Asia/Singapore'},pillars:[],activity:[],
     macControl:true,chatModels:{typing:current.model,voice:voice.model}});
    if(endpoints[path])return ok(endpoints[path]);
    if(path==='/api/connections'&&!paired){lookups++;return ok({models:{subscriptions,typing:current,voice}})}
    if(path==='/api/voice/options'&&!paired){checks++;return ok({chatModel:current.model,voiceModel:voice.model})}
   }
   if(req.method()==='POST'&&path==='/api/connections/models'&&!paired){
    const body=req.postDataJSON();writes.push(body);current=body.typing;return ok({})
   }
   if(req.method()==='POST'&&path==='/api/pairing/status'&&paired)return ok({status:'paired'})
  }
  errors.push(req.method()+' '+path);return r.abort()
 });
 try{
  await page.goto(base.href);
  const home=page.locator('#dcComposer .chatModel'),menu=page.locator('#quickModels');
  await home.waitFor();assert.match(await home.textContent(),/Astra/);
  if(paired){
   assert.equal(await home.getAttribute('aria-disabled'),'true');
   assert.equal(await home.getAttribute('aria-haspopup'),null);
   assert(await menu.isHidden());assert.equal(lookups,0)
  }else{
   await home.click();await menu.getByText('OpenRouter').waitFor();
   assert.equal(await menu.locator('[role=menuitemradio]').count(),4);
   assert.equal(await menu.locator('.quickSettings').count(),0);
   await menu.getByText('GPT-test',{exact:true}).click();await menu.waitFor({state:'hidden'});
   assert.deepEqual(writes,[{typing:{provider,model:'gpt-test'}}]);assert.equal(checks,1);
   assert.equal(await home.textContent(),'GPT-test')
  }
  await page.goto(base+'?open=chat');
  const input=page.locator('.mainComposer textarea'),chip=page.locator('.mainComposer .chatModel');
  await chip.waitFor();
  if(paired){
   assert.equal(await chip.getAttribute('aria-disabled'),'true');
   assert.match(await chip.textContent(),/Astra/);assert.equal(lookups,0)
  }else{
   await input.fill('Keep my draft');await chip.click();await menu.getByText('claude-test').click();
   await menu.getByText(/Claude will receive/).waitFor();
   await page.keyboard.press('w');assert.equal(await input.inputValue(),'Keep my draft');
   assert.equal(writes.length,1);
   await menu.getByText('Use model').click();await menu.waitFor({state:'hidden'});
   assert.deepEqual(writes[1],{typing:{provider:'anthropic',model:'claude-test'}});
   assert.equal(checks,2);assert.equal(await chip.textContent(),'claude-test');
   assert.equal(await input.inputValue(),'Keep my draft')
  }
  assert.deepEqual(errors,[]);
  console.log('PASS Mac inline model',paired?'paired read-only':'desktop owner, provider consent, independent voice, draft')
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio','--use-fake-device-for-media-stream'
]});
try{
 for(const paired of [false,true])await exerciseMac(browser,paired);
 if(!process.argv.includes('--mac-only'))for(const size of [[390,844,true],[1440,900,false],[320,710,true]])await exercise(browser,...size)
}finally{await browser.close()}
