// Return through ?tour=all with an existing profile and device preferences.
// Intercept every request, including the already-paired phone's status poll.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://tour.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>({title,id:String(n+1).padStart(2,'0'),answered:5,total:5,pct:100,parts:{card:100}}));
const api={
 '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},assistantName:'Mira',today:'2026-12-21',pillars,activity:[]},
 '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
 '/api/vault/tasks':{tasks:[{id:42,text:'Review the garden plan',done:false,tags:['today']}],version:'t1'},
 '/api/vault/doc/current-season':{body:'Keep evenings free.',version:'s3'},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},
 '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
};
const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'tour.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};

async function exercise(browser,phone){
 const mode=phone?'paired phone':'desktop',issues=[];
 const page=await browser.newPage({
  viewport:phone?{width:390,height:844}:{width:1200,height:780},isMobile:phone,hasTouch:phone,
  reducedMotion:phone?'reduce':'no-preference',serviceWorkers:'block',timezoneId:'Asia/Singapore',
  storageState:{cookies:phone?[cookie]:[],origins:[{origin,localStorage:Object.entries(prefs).map(([name,value])=>({name,value}))}]}
 });
 page.setDefaultTimeout(15000);
 page.on('pageerror',error=>issues.push(error.message));
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.addInitScript(()=>{
  window.micRequests=0;
  navigator.mediaDevices.getUserMedia=async()=>{window.micRequests++;throw Error('Unexpected microphone request')}
 });
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(req.method()==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&!(await req.headerValue('cookie'))?.includes(cookie.name+'='+cookie.value)){
    issues.push('Phone lost its paired session');return route.abort()
   }
   if(phone&&req.method()==='POST'&&path==='/api/pairing/status'&&req.postData()==='{}'){
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
   }
   if(req.method()==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
  }
  // No personal pillar details, profile changes, task creation or new pairing.
  issues.push(req.method()+' '+path);return route.abort()
 });
 const tap=el=>phone?el.tap():el.click();
 const tour=page.locator('#glide');
 try{
  // The release page embeds large images. Begin as soon as the interactive
  // tour mounts, without waiting for the browser's window.load event.
  await page.goto(origin+entry+'?tour=all',{waitUntil:'commit'});
  const intro=page.locator('#phone[data-glide=hello] #glide[data-interview=intro]');
  // Desktop is already focused. Only a real draft should hold this stop.
  if(!phone)await intro.locator('.glInput input').fill('Tour all');
  else await intro.locator('#glExplore').waitFor();
  assert.equal(await intro.locator('.glInput input').isVisible(),true);
  assert.equal(await page.locator('#firstMeeting,#arrivalProfile').count(),0,'Existing user sent to onboarding');
  const inView=async selector=>{
   const box=await tour.locator(selector).boundingBox();
   assert(box&&box.x>=0&&box.x+box.width<=page.viewportSize().width,selector+' left the aisle');
  };
  const capture=async name=>{
   if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,(phone?'390':'1200')+'-walk-'+name+'.png'),timeout:16000})
  };
  const aisle=tour.locator('.glAisle');
  assert.equal(await aisle.isVisible(),false,'The gallery should follow the orbit');
  const ring=intro.locator('.glOrbit');
  await ring.waitFor();
  assert.equal(await ring.locator('img:visible').count(),12);
  await page.waitForFunction(()=>[...document.querySelectorAll('.glOrbit img')].every(el=>el.naturalWidth>0));
  assert.deepEqual((await aisle.locator('.glGlass b').allTextContents()).reverse(),names);
  assert.equal(await aisle.getAttribute('aria-hidden'),'true');
  assert.equal(await aisle.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  await page.waitForFunction(()=>document.querySelectorAll('.glGlass img').length===12&&[...document.querySelectorAll('.glGlass img')].every(el=>el.naturalWidth>0));
  const angle=()=>ring.locator('img').first().evaluate(el=>el.style.top);
  const startAngle=await angle();
  if(phone)await page.waitForTimeout(480);
  else await page.waitForFunction(start=>document.querySelector('.glOrbit img')?.style.top!==start,startAngle);
  if(phone)assert.equal(await angle(),startAngle,'Reduced motion moved the orbit');
  else assert.notEqual(await angle(),startAngle,'The opening orbit was still');
  await inView('.glOrbit');
  await capture('entrance');
  if(phone){
   // Advance with the public controls. Wait for each matching gallery card
   // and dashboard example, rather than relying on a particular frame rate.
   const next=page.locator('#glideNext');
   // Replay must move even with sound and animation turned off.
   await page.locator('#phone[data-glide=memory]').waitFor();
   assert.equal(await aisle.isVisible(),false);
   assert.equal(await tour.locator('.glOrbit').isVisible(),false);
   await tap(next);await page.locator('#phone[data-glide=day]').waitFor();
   await tap(next);await page.locator('#phone[data-glide=growth] .gsStory').waitFor();
   let advance=next;
   for(const [n,name] of names.entries()){
    await tap(advance);
    advance=next;
    const stop='#phone[data-glide="'+name.toLowerCase()+'"]';
    await page.locator(stop+' #briefRow.brCeremony .brNow[data-card="'+n+'"]').waitFor({state:'attached'});
    await page.locator(stop+' #glide .glVisit[data-pillar="'+n+'"][data-phase="show"] .glTarget').waitFor();
    assert.equal(await page.locator('.psSheet').count(),0,name+' opened a live dashboard');
    if(n===2){
     await tap(page.locator('#glTry'));
     const question=page.locator(stop+' #glide[data-interview=pillar]');
     await question.locator('.glInput input').fill('A morning walk');
     await question.locator('.glInput button[type=submit]').waitFor();
     assert(await question.locator('#glExplore').isHidden(),'Hide Continue while entering a real answer');
     await question.locator('.glInput input').fill('');
     advance=question.locator('#glExplore')
    }
   }
   await tap(next);await page.locator('#phone[data-glide=return]').waitFor();
   await tap(next)
  }else{
   // The spoken gallery shortcut and the button lead to the same traversal.
   await intro.locator('.glInput input').fill('Tour all 12 pillars');
   await tap(intro.locator('.glInput button[type=submit]'));
   await page.locator('#phone[data-glide=memory]').waitFor();
   await page.waitForFunction(()=>parseFloat(document.querySelector('.fsStory').style.opacity)>.8);
   assert.equal(await aisle.isVisible(),false);
   await tap(page.locator('#glidePause'));
   const focus=page.locator('.fsStage');
   const paused=await focus.innerHTML();
   await page.waitForTimeout(200);
   assert.equal(await focus.innerHTML(),paused);
   await inView('.fsStory');await capture('memory');
   await tap(page.locator('#glidePause'));
   await page.locator('#phone[data-glide=day]').waitFor();
   await page.waitForTimeout(1300);await inView('.fsStory');await capture('day');
   // Desktop can finish early without touching a profile or restarting setup.
   await tap(page.locator('#glideSkip'))
  }
  await tour.waitFor({state:'detached'});
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  assert.equal(await page.locator('#dcSpeak').getAttribute('aria-label'),'Talk to Mira');
  assert.equal(await page.locator('#firstMeeting,#arrivalProfile,#briefRow:visible,.psSheet').count(),0);
  assert.equal(await page.evaluate(()=>window.micRequests),0);
  assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(prefs)),prefs);
  if(phone)assert((await page.context().cookies(origin)).some(c=>c.name===cookie.name&&c.value===cookie.value));
  assert.deepEqual(issues,[]);
  console.log('PASS ?tour=all',mode,phone?'12 visits':'early exit','existing identity and settings preserved, no writes')
 }catch(error){
  console.error(mode,issues,(await page.locator('body').innerText()).slice(-350));throw error
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await exercise(browser,false);
 await exercise(browser,true)
}finally{await browser.close()}
