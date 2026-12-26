// Run against the distributed cockpit and a private, read-only in-memory vault.
// No network, real messages, calendar changes or writes to a user's profile.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://growth.invalid',entry='/hud/cockpit/',today='2026-12-23';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const included=new Set([1,2,3,5,6,9]);
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:3,total:5,pct:60,parts:{card:60}}
});
const earlier='I had to take over the sales review again.';
const recent='I stepped in again to approve a discount.';
const decoy='I stepped in again to approve an assistant-only purchase.';
const negative='I did not practise negotiation.';
function vault(){
 const messages=[
  {role:'user',content:'I studied delegation.',ts:'2026-12-17'},
  {role:'user',content:'I practised delegation.',ts:'2026-12-18'},
  {role:'user',content:'I learned about leadership. I read a book about negotiation.',ts:'2026-12-19'},
  {role:'user',content:'I led the team review. I negotiated a new lease. I closed a deal.',ts:'2026-12-20'},
  {role:'user',content:'I practised a strategy exercise. I practised a launch.',ts:'2026-12-20'},
  {role:'user',content:'I led the team meeting. I pitched to a customer. I shipped the release.',ts:'2026-12-21'},
  {role:'user',content:earlier,ts:'2026-12-21T05:15:00Z',via:'voice'},
  {role:'assistant',content:decoy,ts:'2026-12-21T05:15:12Z',via:'voice'},
  {role:'user',content:negative,ts:'2026-12-22T04:25:00Z',via:'hud'},
  {role:'assistant',content:'I practised negotiation in a fictional roleplay.',ts:'2026-12-22T04:26:00Z',via:'hud'},
  {role:'user',content:recent,ts:'2026-12-23T00:20:00Z',via:'hud'}
 ];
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
 for(const [n,slug,title,body] of [
  [2,'energy-check-2026-12-22','Energy check 2026-12-22','Last night: 7.5 hours of sleep\nEnergy: Good (4/5)'],
  [5,'lesson-spaced-repetition','Lesson · Spaced repetition','Spaced repetition\n2026-12-20\n\nI used a lesson to train a colleague.']
 ]){
  const folder=pillars[n].folder,id=folder+'/'+slug;
  api['/api/vault/pillars/'+folder].notes.push({id,title});
  api['/api/vault/notes/'+id]={id,folder,title,body,version:'v1'}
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
 const gallery=page.locator('#briefRow');
 const focus=async n=>{
  await gallery.locator('.brNow[data-card="'+n+'"]').waitFor({state:'attached'});
  await gallery.locator('#brView').filter({hasText:names[n]}).waitFor()
 };
 const shot=async name=>{
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-growth-'+name+'.png')})
 };
 let step='open gallery';
 try{
  await page.clock.setFixedTime(new Date(today+'T09:15:00+08:00'));
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  if(process.env.MS_GROWTH_ROUTE){
   step='proactive invitation';
   await tap(page.locator('[data-act=growth-review]').filter({visible:true}).first());
   const gr=page.locator('.psSheet[data-pillar="6"] .growthReview');
   await gr.locator('.grPrompt').filter({hasText:'team'}).waitFor();
   await tap(gr.locator('[data-gr=dismiss]'));
   await gr.locator('[data-gr=unmute]').waitFor();
   await tap(gr.locator('[data-gr=unmute]'));
   await tap(gr.locator('[data-gr=discuss]'));
   const input=page.locator('#dcInput');
   await input.waitFor();assert.match(await input.inputValue(),/approve a discount/);
   step='direct command';
   await input.fill('Show my Career growth');
   if(phone)await tap(page.locator('#dcSend'));else await input.press('Enter');
   await gr.locator('.grPrompt').waitFor();
   await gr.locator('.gwAxis').first().focus();
   await page.keyboard.press('ArrowRight');
   await gr.locator('h3').filter({hasText:'Leadership'}).waitFor();
   assert.deepEqual(issues,[]);
   console.log('PASS',width,'proactive question, dismissal and restore, editable unsent prompt, direct request and keyboard navigation');
   return
  }
  await tap(page.locator('.dcHeader [data-act=pillars],.liveDock [data-act=pillars]').filter({visible:true}).first());
  await focus(2);
  // Finish with Career so the unsaved draft never needs to be discarded.
  for(const n of process.env.MS_ART_MOTION?[2,3,11,6]:[0,1,2,3,4,5,7,8,9,10,11,6]){
   step=names[n];
   await tap(gallery.locator('[data-dot="'+n+'"]'));await focus(n);
   await tap(gallery.locator('#brView'));
   const sheet=page.locator('.psSheet[data-pillar="'+n+'"]');
   const group=sheet.locator('.psLayouts');
   const growth=group.locator('[data-growth]');
   const review=sheet.locator('.psView[data-growth-open] .growthReview');
   const mode=key=>group.locator('[data-layout-mode="'+key+'"]');
   await group.waitFor();
   if(process.env.MS_ART_MOTION)await page.waitForTimeout(1300);
   if([2,3,6,11].includes(n))await shot('view-'+n);
   if(n===2||n===11){
    const enlarge=sheet.locator('.psEnlarge');
    await tap(enlarge);await group.waitFor({state:'hidden'});await shot('art-'+n);
    if(phone)await tap(enlarge);else await page.keyboard.press('Escape');
    await group.waitFor()
   }
   assert.equal(await growth.count(),included.has(n)?1:0,step+' Growth availability');
   assert.equal(await group.locator('[data-layout-mode]').count(),3,step+' missing layout');
   if(included.has(n)){
    const draft=sheet.locator('.paTool [name=subject]');
    const unsaved='Draft for tomorrow’s launch';
    if(n===6)await draft.fill(unsaved);
    await tap(growth);
    await review.waitFor();
    const axes=review.locator('.gwAxis');
    await axes.nth(5).waitFor();
    assert.equal(await axes.count(),6);
    assert.equal(new Set(await axes.locator('span').allTextContents()).size,6,step+' duplicate axes');
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    assert(!await sheet.evaluate(el=>el.scrollWidth>el.clientWidth+2),step+' horizontal overflow');
    const offscreen=await axes.evaluateAll(els=>els.filter(el=>{
     const r=el.getBoundingClientRect();
     return !r.width||r.left< -1||r.right>innerWidth+1
    }).map(el=>el.textContent));
    assert.deepEqual(offscreen,[],step+' inaccessible labels');
    if(n===2||n===5){
     await tap(axes.filter({hasText:n===2?'Sleep':'Recall'}));
     const entry=review.locator('.grSource').filter({hasText:n===2?'7.5 hours of sleep':'Spaced repetition'});
     await entry.getByRole('button',{name:'Open note'}).waitFor();
     assert.match(await entry.innerText(),n===2?/22 Dec.*Practice/i:/20 Dec.*Learning/i);
     if(n===5){
      await tap(axes.filter({hasText:'Application'}));
      assert.equal(await review.locator('.grSource').filter({hasText:'train a colleague'}).count(),0,'Proposed exercise counted as an outcome');
     }
    }
    if(n===6){
     const period=async days=>tap(review.locator('[data-period="'+days+'"]'));
     const pick=async label=>{
      const axis=axes.filter({hasText:label});
      await tap(axis);
      assert.equal(await axis.getAttribute('aria-pressed'),'true');
      await review.locator('.grDetail').filter({hasText:label}).waitFor()
     };
     const source=text=>review.locator('.grSource').filter({hasText:text});
     step='Career evidence';
     await period(7);await pick(/delegat/i);
     await review.locator('select').selectOption('4');
     assert.equal(await review.locator('.gwPoints .gw-goal').count(),1);
     await source(earlier).waitFor();await source(recent).waitFor();
     assert.equal(await source(decoy).count(),0,'Assistant statement used as evidence');
     await shot('delegation');
     await pick(/negotiat/i);
     assert.equal(await source(negative).count(),0,'Negation treated as practice');
     assert.equal(await source('fictional roleplay').count(),0,'Assistant roleplay counted as practice');
     step='Change review period';
     await period(1);await pick(/delegat/i);
     await source(recent).waitFor();
     assert.equal(await source(earlier).count(),0,'Today includes an older entry');
     await period(90);await pick(/delegat/i);
     await source(earlier).waitFor();await source(recent).waitFor();
     step='Correct evidence';
     await tap(source(earlier).locator('.grOmit'));
     await source(earlier).waitFor({state:'hidden'});
     await source(recent).waitFor();
     await tap(review.locator('[data-gr=restore]'));
     await source(earlier).waitFor();
     step='Reach a personal target from two separate days of real use';
     const tree=sheet.locator('.gtHero');
     assert.equal(await tree.getAttribute('data-level'),'2');
     assert.equal(await tree.getAttribute('data-earned'),'false');
     const one='I delegated the customer meeting to Sam.';
     const two='I handed off the operations review to Rachel.';
     api['/api/chats/main/messages'].messages.push(
      {role:'user',content:one,ts:'2026-12-22'},
      {role:'user',content:two,ts:'2026-12-23',via:'voice'}
     );
     await tap(growth);await review.waitFor({state:'hidden'});
     await tap(growth);await review.locator('.gtProof').waitFor();
     assert.equal(await tree.getAttribute('data-level'),'4');
     assert.equal(await tree.getAttribute('data-earned'),'true');
     await tree.locator('.gtReveal').waitFor();
     await sheet.evaluate(el=>{el.scrollTop=0});
     await shot('earned');
     if(phone)await tap(review.locator('.grJump.gtReached'));
     else await tap(review.locator('.gtProof summary'));
     await review.locator('.gtProof[open]').waitFor();
     const receipt=await review.locator('.gtProof').innerText();
     assert(receipt.includes(one)&&receipt.includes(two),'Expected two proof dates');
     await period(1);
     assert.equal(await tree.getAttribute('data-earned'),'true','Zooming into one day took away a milestone');
     await tap(source(two).locator('.grOmit'));
     assert.equal(await tree.getAttribute('data-earned'),'false','Excluded example kept credit');
     await tap(review.locator('[data-gr=restore]'));
     assert.equal(await tree.getAttribute('data-earned'),'true');
     assert.equal(await tree.locator('.gtReveal').count(),0,'Restored example replayed the award');
     await tap(review.locator('[data-gr=demo]'));
     await page.locator('#growthDemo[open]').waitFor();
     await page.keyboard.press('Escape');
     await page.locator('#growthDemo').waitFor({state:'detached'});
     await review.waitFor();
     const local=await page.evaluate(()=>JSON.stringify(localStorage));
     for(const text of [earlier,recent,negative,one,two])assert(!local.includes(text),'Private quote in local storage');
    }
    step=names[n]+' layouts';
    for(const key of ['goals','activity','default']){
     await tap(mode(key));
     await review.waitFor({state:'hidden'});
     assert.equal(await mode(key).getAttribute('aria-pressed'),'true');
     if(n===6)assert.equal(await draft.inputValue(),unsaved,'Growth lost the open draft')
    }
   }
   if(n!==6){await tap(sheet.locator('[data-act=brief-back]'));await focus(n)}
   assert.deepEqual(writes,[],'Growth wrote data without approval');
   assert.deepEqual(issues,[])
  }
  console.log('PASS',width,'Growth on six pillars, skill web, evidence, period filters, correction, layouts, drafts and read-only vault')
 }catch(err){
  console.error(width,step,err.message,issues,(await page.locator('body').innerText({timeout:2000}).catch(()=>'')).slice(-1100));
  await shot('error').catch(()=>{});throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 if(!process.env.MS_PHONE_ONLY)await check(browser,false);
 await check(browser,true)
}finally{await browser.close()}
