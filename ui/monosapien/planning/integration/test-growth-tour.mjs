// Exercise the packaged tour against an isolated, read-only fake profile.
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
 await page.addInitScript(()=>{
  window.layerIssues=[];
  function inspect(){
   const scene=document.querySelector('#glide.inStory');
   if(scene&&window.layerIssues.length<4){
    for(const selector of ['.fsStage>div','.fsOpen div>*']){
     const visible=Array.from(scene.querySelectorAll(selector)).filter(e=>{
      const css=getComputedStyle(e);return css.visibility==='visible'&&Number(css.opacity)>0
     });
     if(visible.length>1)window.layerIssues.push(selector)
    }
   }
   requestAnimationFrame(inspect)
  }
  requestAnimationFrame(inspect)
 });
 page.on('pageerror',error=>issues.push(error.stack));
 page.on('dialog',async dialog=>{issues.push(dialog.message());await dialog.dismiss()});
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(req.method()==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&!(await req.headerValue('cookie'))?.includes(cookie.name+'='+cookie.value)){
    issues.push('Missing phone session');return route.abort()
   }
   if(phone&&req.method()==='POST'&&path==='/api/pairing/status'&&req.postData()==='{}'){
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
   }
   if(req.method()==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
  }
  if(req.method()!=='GET')writes.push(req.method()+' '+path);
  issues.push(req.method()+' '+path);return route.abort()
 });
 const tap=el=>phone?el.tap():el.click();
 const shot=async name=>{
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-growth-tour-'+name+'.png')})
 };
 const intro=page.locator('#phone[data-glide=hello] #glide[data-interview=intro]');
 const pause=page.locator('#glidePause'),demoButton=page.locator('#glGrowth');
 const modal=page.locator('#growthDemo[open]');
 const replay=page.locator('#tourInvite').filter({hasText:'Replay tour'});
 const level=n=>page.locator('#growthDemo[open][data-level="'+n+'"]');
 const personalProgress=()=>page.evaluate(()=>Object.keys(localStorage).filter(key=>/^ms\.(growth|milestone)\./.test(key)).sort().map(key=>[key,localStorage.getItem(key)]));
 const assertControls=async()=>{
  const controls=await intro.locator('.glTools button:visible').evaluateAll(all=>all.map(el=>{
   const {left,right,top,bottom}=el.getBoundingClientRect();
   return {id:el.id,left,right,top,bottom}
  }));
  assert.deepEqual(controls.map(c=>c.id),['glideSound','glidePause','glExplore','glideSkip']);
  assert.equal(await intro.locator('.glChoices button:visible,.glGlass:visible').count(),0);
  assert.equal(await intro.locator('.glOrbit img:visible').count(),12);
  const shortest=phone?[[320,568],[375,667],[430,932]]:[[1280,720],[1440,790],[844,390]];
  for(const [w,h] of [...shortest,[width,height]]){
   await page.setViewportSize({width:w,height:h});
   // Let the viewport and the app's resize observer settle after rotation.
   await page.waitForFunction(()=>{
    const box=document.querySelector('#glide .glAsk').getBoundingClientRect();
    return box.top>innerHeight*.47&&box.bottom<=innerHeight+1
   });
   const fit=await intro.evaluate(el=>{
    const box=s=>el.querySelector(s).getBoundingClientRect();
    const last=Math.max(...Array.from(el.querySelectorAll('.glOrbit img'),i=>i.getBoundingClientRect().bottom));
    const first=box('.glWelcome').height?box('.glWelcome'):box('#glQuestion');
    return {gap:first.top-last,visible:box('.glInput').bottom<=innerHeight+1,top:first.top,last,height:innerHeight,bottom:box('.glInput').bottom}
   });
   assert.ok(fit.visible&&fit.gap>=0,w+'×'+h+' opening cropped or overlapping '+JSON.stringify(fit))
  }
  for(const [i,c] of controls.entries()){
   assert.ok(c.left>=-1&&c.right<=width+1&&c.top>=0&&c.bottom<=height,c.id+' off screen');
   if(i)assert.ok(c.left>=controls[i-1].right-0.5,c.id+' overlaps previous control')
  }
 };
 const checkScene=async name=>{
  const sizes=phone?[[320,568],[375,667],[430,932]]:[[1280,720],[844,390],[1024,650]];
  for(const [w,h] of [...sizes,[width,height]]){
   await page.setViewportSize({width:w,height:h});
   await page.waitForFunction(()=>Math.abs(document.querySelector('#glide').getBoundingClientRect().height-innerHeight)<2);
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
   const conflicts=await page.evaluate(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const list=['.glTools','.glNarration',...document.querySelector('#glide').classList.contains('growing')?['.gsVisual','.gsRecord']:['.fsStory']];
    const errors=[];
    for(const [i,s] of list.entries()){
     const r=rect(s);
     if(r.top< -1||r.bottom>innerHeight+1||r.left< -1||r.right>innerWidth+1||!r.height)errors.push([s,r.toJSON()]);
     for(const other of list.slice(i+1)){
      const b=rect(other);
      if(Math.min(r.right,b.right)-Math.max(r.left,b.left)>1&&Math.min(r.bottom,b.bottom)-Math.max(r.top,b.top)>1)errors.push([s,other,r.toJSON(),b.toJSON()])
     }
    }
    return errors
   });
   if(conflicts.length)await shot(name+'-'+w+'-conflict');
   assert.deepEqual(conflicts,[],name+' at '+w+'×'+h+': '+JSON.stringify(conflicts))
  }
 };
 let run=0;
 const tryLearning=async()=>{
  await page.locator('#phone[data-glide=memory]').waitFor({timeout:16000});
  if(!run++){
   await page.waitForFunction(()=>Number(document.querySelector('.fsWork').style.opacity)>.97);
   await tap(pause);
   await checkScene('maya');
   await shot('maya')
  }
  for(const stop of ['day','growth','faith','identity','health','time','people','learning']){
   await tap(page.locator('#glideNext'));
   await page.locator('#phone[data-glide='+stop+']').waitFor();
   assert.equal(await demoButton.isVisible(),false)
   if(stop==='day'&&run===1){
    await page.waitForFunction(()=>Number(document.querySelector('.fsOpen b').style.opacity)>.97);
    await tap(pause);
    await checkScene('proposal');
    await shot('proposal')
   }
   if(stop==='growth'){
    const trial=page.locator('#glide.growing');
    await trial.locator('.gsVisual[data-art=web] svg').waitFor();
    await shot('web');
    if(run===1){
     await tap(pause);
     await checkScene('web');
     await tap(pause);
     await trial.locator('.gsStory[data-earned=true]').waitFor({timeout:21000});
     await shot('bloom')
    }
    const reply=async text=>{
     await trial.locator('.glInput input').fill(text);
     await tap(trial.locator('.glInput [type=submit]'));
     await trial.locator('.gsStory[data-phase=reply]').waitFor();
    };
    await reply('I want to delegate a proposal tomorrow');
    assert.match(await trial.locator('.gsFoot').innerText(),/No step counted/);
    await reply('I delegated a client review to Mei.');
    assert.match(await trial.locator('.gsRecord small').textContent(),/Career \/ Delegation/);
    assert.match(await trial.locator('.gsFoot').innerText(),/Applied/);
    assert.equal(await trial.locator('.gsStory').getAttribute('data-earned'),'false');
    await shot('applied');
    await reply('I walked for 20 minutes.');
    assert.match(await trial.locator('.gsRecord small').textContent(),/Health/);
    assert.deepEqual(writes,[])
   }
  }
  await tap(page.locator('#glTry'));
  await demoButton.waitFor();
 };
 const enterSample=async()=>{
  await tap(demoButton);
  await level(1).waitFor();
  assert.equal(await pause.getAttribute('aria-label'),'Resume tour','Tour clock did not pause');
  assert.equal(await modal.evaluate(el=>el.contains(document.activeElement)),true,'Focus escaped the dialog');
  assert.equal(await modal.evaluate(el=>el.scrollWidth>el.clientWidth+2),false,'Growth demo overflows horizontally');
  assert.doesNotMatch(await modal.innerText(),/private test account/,'Sample used private chat')
 };
 let step='open the tour';
 try{
  await page.clock.setFixedTime(new Date(today+'T09:15:00+08:00'));
  await page.goto(origin+entry+'?tour=all');
  await pause.waitFor();
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  await page.waitForTimeout(740);
  assert.match(await intro.locator('#glideSkip').innerText(),/Skip tour/);
  await shot('intro');
  const before=await personalProgress();
  await tap(pause);
  await assertControls();
  assert.equal(await pause.getAttribute('aria-label'),'Resume tour');
  await tap(intro.locator('#glExplore'));
  step='Learning → sample and unlock';
  await tryLearning();
  await enterSample();
  await shot('learning');
  for(let n=2;n<=4;n++){
   await tap(modal.locator('[data-demo=next]'));
   await level(n).waitFor();
   assert.equal(await level(n).locator('.gtCanvas').getAttribute('data-earned'),String(n===4),'Two-day goal earned at wrong stage')
  }
  await level(4).locator('.gtTree').first().waitFor();
  await level(4).locator('[data-demo=again]').waitFor();
  await shot('unlocked');
  await tap(modal.locator('.gtNext[data-demo=done]'));
  await page.locator('#growthDemo').waitFor({state:'detached'});
  await demoButton.waitFor();
  assert.equal(await pause.getAttribute('aria-label'),'Pause tour');
  assert.deepEqual(await personalProgress(),before,'Sample modified live progress');
  step='return to Overview and replay';
  await tap(page.locator('#glideSkip'));
  await intro.waitFor({state:'hidden'});
  await replay.waitFor();
  const [date,play]=await Promise.all([page.locator('#date .dateTimeline').boundingBox(),replay.boundingBox()]);
  assert.ok(date&&play&&play.x>=0&&play.x+play.width<=width+1,'Replay not visible');
  assert.ok(date.x+date.width<=play.x+1||date.y+date.height<=play.y+1,'Replay overlaps date');
  await tap(replay);
  await intro.waitFor();
  assert.equal(await pause.getAttribute('aria-label'),'Pause tour','Replay did not start');
  step='automatic advance → Learning → sample → Escape';
  await tryLearning();
  await enterSample();
  await tap(modal.locator('[data-goal="3"]'));
  for(let n=2;n<=3;n++){
   await tap(modal.locator('[data-demo=next]'));
   await level(n).waitFor();
   assert.equal(await level(n).locator('.gtCanvas').getAttribute('data-earned'),String(n===3),'One-time goal earned at wrong stage')
  }
  await page.keyboard.press('Escape');
  await page.locator('#growthDemo').waitFor({state:'detached'});
  await demoButton.waitFor();
  assert.equal(await pause.getAttribute('aria-label'),'Pause tour','Playback did not resume after Escape');
  await tap(page.locator('#glExplore'));
  await page.locator('#phone[data-glide=career]').waitFor();
  await tap(page.locator('#glideSkip'));
  await replay.waitFor();
  assert.deepEqual(await personalProgress(),before);
  assert.deepEqual(writes,[],'Tour or sample attempted to write');
  assert.deepEqual(await page.evaluate(()=>window.layerIssues),[],'Maya text visible on two layers');
  assert.deepEqual(issues,[]);
  console.log('PASS',width,'tour, four demo stages, unlock, pause restoration, replay, Escape, auto-advance and no writes')
 }catch(err){
  console.error(width,step,err.message,issues,(await page.locator('body').innerText({timeout:2000}).catch(()=>'' )).slice(-1100));
  await shot('error').catch(()=>{});throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 if(!process.env.MS_PHONE_ONLY)await check(browser,false);
 await check(browser,true)
}finally{await browser.close()}
