// Exercise both packaged clients. All traffic stays inside an in-memory test vault.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const host='https://reminder.invalid';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const profile={alias:'Jeremy',timezone:'Asia/Singapore'};
const snapshot=(today,complete=false)=>({
 person:profile,today,activity:[],
 pillars:names.map((title,n)=>{
  const id=String(n+1).padStart(2,'0');
  const answered=complete||n>=1&&n<=6?2:n===7?1:0;
  return {id,title,folder:id+'-'+title.toLowerCase(),pct:50*answered,answered,total:2}
 })
});
const questions=p=>['What matters to you in '+p.title+'?','What is your next step in '+p.title+'?']
 .map((q,i)=>({q,a:i<p.answered?'Private saved answer':'',example:'',options:[]}));

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height] of [[1338,870],[390,844],[320,650],[1024,720]]){
  const remote=width<500,entry=remote?'/':'/hud/cockpit/';
  const html=await readFile(new URL('Monosapiens-'+(remote?'Remote':'Connected')+'.html',new URL(process.env.MS_TEST_DIR||'../release-review/',import.meta.url)));
  const page=await browser.newPage({viewport:{width,height},isMobile:remote,hasTouch:remote,
   reducedMotion:'reduce',timezoneId:'UTC',serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  // The profile rolls over at 16:00 UTC, before midnight on the test device.
  let life=snapshot('2026-12-21');
  await page.clock.setFixedTime(new Date('2026-12-21T15:55:00Z'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off')
  },remote);
  const api={
   '/api/calendar':{source:'windows-local',connected:true,events:[]},
   '/api/vault/doc/profile':{meta:profile,body:'',version:'profile-1'},
   '/api/vault/tasks':{tasks:[],version:'tasks-1'},'/api/vault/people':{people:[]},
   '/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},
   '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
  };
  if(width===1024)api['/api/calendar'].events=[9,12,15].map(h=>({
   title:'Project review',start:life.today+'T'+String(h).padStart(2,'0')+':00:00+08:00'
  }));
  const brand='/api/vault/pillars/08-brand';
  const store={id:'08-brand',version:'card-1',goals:'',why:'',current_state:'',
    onboarding_version:'questions-1',onboarding:questions(life.pillars[7])};
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   const headers={'X-Monosapiens-Native':'windows'};
   if(!remote&&path==='/api/life')headers['X-Monosapien-Settings']='local';
   const ok=data=>route.fulfill({headers,json:{ok:true,...data}});
   if(url.origin===host&&path===brand&&req.method()==='PUT'){
    assert.deepEqual(req.postDataJSON(),{version:'card-1',onboarding_version:'questions-1',answers:['Private saved answer','Share one story']});
    store.onboarding[1].a='Share one story';store.version='card-2';store.onboarding_version='questions-2';
    life.pillars[7].answered=2;
    return ok({version:store.version})
   }
   if(url.origin===host&&req.method()==='GET'){
    if(path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/favicon.ico')return route.fulfill({status:204});
    if(path==='/api/life')return ok(life);
    if(path==='/api/onboarding/questions')return ok({questions:life.pillars.flatMap(p=>questions(p).map(({q,a})=>({
     pillar:p.folder,q,answered:!!a,options:[],example:''
    })))});
    if(path==='/api/vault/pillars')return ok({pillars:life.pillars.map(p=>({...p,id:p.folder}))});
    if(path===brand)return ok(store);
    const p=life.pillars.find(p=>'/api/vault/pillars/'+p.folder===path);
    if(p)return ok({id:p.folder,version:'card-1',goals:'',why:'',current_state:'',
     onboarding_version:'questions-1',onboarding:questions(p)});
    if(api[path])return ok(api[path])
   }
   errors.push('Unexpected '+req.method()+' '+path);return route.abort()
  });

  const card=page.locator('#setupNudge');
  const resume=card.locator('[data-setup=continue]'),later=card.locator('[data-setup=later]');
  const refresh=async()=>{
   await page.locator('.dcTools .cmSwitch').click();
   await page.locator('.personalSpace [data-act=refresh]').click()
  };
  const ready=()=>page.locator('#phone[data-source="Windows vault"]').waitFor({state:'attached'});
  await page.goto(host+entry);
  await ready();
  await card.waitFor();
  const text=await card.textContent();
  assert.match(text,/6 of 12/);
  assert.match(text,/Brand/);
  assert.doesNotMatch(text,/Private saved answer/);
  await page.evaluate(()=>document.fonts.ready);
  for(const el of [card,resume,later]){
   const box=await el.boundingBox();
   assert(box&&box.x>=-1&&box.y>=-1&&box.x+box.width<=width+1&&box.y+box.height<=height+1,
    'Reminder outside '+width+'×'+height+' '+JSON.stringify(box))
  }
  const output=new URL(process.env.MS_TEST_DIR || '../release-review/',import.meta.url);
  await page.screenshot({path:fileURLToPath(new URL('setup-reminder-'+width+'.png',output))});
  await resume.click();
  const room=page.locator('#dialog .jr');
  await room.locator('.jrTurn h3').filter({hasText:questions(life.pillars[7])[1].q}).waitFor();
  assert.equal(await room.locator('textarea[name=answer]').inputValue(),'');
  await room.locator('[data-act=close]').click();
  await later.click();
  await card.waitFor({state:'hidden'});
  await page.reload();
  await ready();
  assert.equal(await card.isVisible(),false,'Snooze should survive a reload');
  life=snapshot('2026-12-22');
  await page.clock.setFixedTime(new Date('2026-12-21T16:05:00Z'));
  await refresh();
  await card.waitFor();
  await resume.click();
  await room.locator('textarea[name=answer]').fill('Share one story');
  await room.locator('[data-j=send]').click();
  await room.locator('.jrTurn h3').filter({hasText:'Brand is complete.'}).waitFor();
  await room.locator('[data-j=pause]').click();
  await room.waitFor({state:'hidden'});
  assert.equal(await card.isVisible(),false);
  await page.locator('.cmSwitch').click();
  const setting=page.locator('[data-option=setup]');
  await setting.click();
  assert.equal(await setting.getAttribute('aria-checked'),'false');
  await page.locator('#dialog .disc[data-act=close]').click();
  await page.reload();await ready();
  assert.equal(await card.isVisible(),false);
  await page.locator('.cmSwitch').click();
  await setting.click();
  await page.locator('#dialog .disc[data-act=close]').click();
  await card.waitFor();
  assert.match(await card.textContent(),/7 of 12/);
  assert.match(await card.textContent(),/Work/);
  life=snapshot('2026-12-22',true);
  await refresh();
  await card.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS reminder layout, resume, snooze, profile midnight, completion',width)
 }
}finally{await browser.close()}
