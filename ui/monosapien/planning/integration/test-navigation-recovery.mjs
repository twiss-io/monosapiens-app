// Exercises failed-then-restored calendar responses and unsaved edits on a synthetic account.
import assert from 'node:assert/strict';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
const dir=new URL(process.env.MS_TEST_DIR||'../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const base='https://cockpit.invalid/hud/cockpit/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader','--disable-background-networking']});
try{
for (const [width,height] of [[1378,840],[390,844]]){
 const page=await browser.newPage({viewport:{width,height},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
 let writes=0;const pending=Promise.withResolvers();
 const today='2026-12-21';
 const api={'/api/life':{today,person:{alias:'Tester',timezone:'Asia/Singapore'},pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar '+(i+1),pct:0})),activity:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/settings/app':{settings:[]},'/api/vault/doc/profile':{meta:{alias:'Tester'},body:'Saved Profile',version:'new'},'/api/vault/doc/north-star':{body:'Saved vision',version:'new',meta:{}}};
 let calendars=0,failCalendar=true;
 await page.addInitScript(()=>{window.monosapiensNative=true;localStorage.setItem('monosapiens.arrival.v1','seen');window.confirm=(msg)=>{(window.prompts??=[]).push(msg);return false}});
 await page.routeWebSocket('**/*',ws=>{errors.push('Unexpected network socket');ws.close()});
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin==='https://cockpit.invalid'&&req.method()==='PUT'&&path==='/api/vault/doc/profile'){
   writes++;await pending.promise;
   return r.fulfill({json:{ok:true}});
  }
  if(url.origin==='https://cockpit.invalid'&&req.method()==='GET'){
   if(path==='/hud/cockpit/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
   const headers={'X-Monosapiens-Native':'windows'};
   if(path==='/api/life')headers['X-Monosapien-Settings']='local';
   if(path==='/api/calendar'){
    calendars++;if(failCalendar)return r.fulfill({status:503,headers,json:{ok:false}});
    return r.fulfill({headers,json:{ok:true,source:'windows-local',connected:true,editable:true,events:[{id:'a',title:'Pickup boxes',start:'2026-12-21T09:00:00+08:00',end:'2026-12-21T10:00:00+08:00'}]}})
   }
   if(api[path])return r.fulfill({headers,json:{ok:true,...api[path]}})
  }
  errors.push(req.method()+' '+path);return r.abort()
 });
 await page.clock.setFixedTime(new Date('2026-12-21T12:00:00+08:00'));
 await page.goto(base);
 const el=s=>page.locator(s);const click=async s=>await el(s).first().click();
 const done=()=>click('#dialog .sheetTop [data-act=close]');const reset=async()=>{await page.evaluate(()=>window.confirm=()=>true);if(await el('#dialog').isVisible())await done();await page.evaluate(()=>{window.prompts=[];window.confirm=(msg)=>{window.prompts.push(msg);return false}})}
 await el('#phone[data-source="Windows vault"]').waitFor();await page.waitForFunction(()=>document.getElementById('events').textContent.includes('unavailable'));
 await click((width>980?'#dcActivity':'#date')+' [data-act=timeline]');
 await el('[data-act=timeline-retry]').waitFor();failCalendar=false;const before=calendars;
 await click('[data-act=timeline-retry]');
 await el('#timelineEntries').getByText('Pickup boxes',{exact:true}).waitFor();
 assert.equal(calendars,before+1);
 assert((await el('#events').textContent()).includes('Pickup boxes'));
 await click('.tmPicker [aria-label="Next day"]');await el('[aria-pressed=true][data-day="2026-12-22"]').waitFor();
 await el('#timelineEntries[aria-busy=false]').waitFor();
 await el('#timelineEntries').getByRole('button',{name:'Open calendar',exact:true}).click();
 await el('.wfDay[aria-pressed=true]').waitFor();
 assert.match(await el('.wfDay[aria-pressed=true]').getAttribute('aria-label'),/22 December 2026/);
 await el('#dialog').getByRole('button',{name:'New event'}).click();
 assert.equal(await el('#dialog input[name=date]').inputValue(),'2026-12-22');
 await click('#dialog .sheetBack');
 await el('.wfDay[aria-pressed=true]').waitFor();
 await page.keyboard.press('Escape');
 await el('#timelinePanel [aria-pressed=true][data-day="2026-12-22"]').waitFor();
 assert.equal(await el('#dialog .sheetBack').count(),0);
 await done();
 const profile=async()=>{await click('.dcHeader [data-act=personal]');await click('.personalSpace [data-act=guide-profile]');await el('.lsField [name=alias]').waitFor()};
 const prompts=()=>page.evaluate(()=>window.prompts?.length||0);
 const beforeUnload=()=>page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));
 await profile();
 const name=el('.lsField [name=alias]');
 assert.equal(await beforeUnload(),false);
 await name.fill('Revised');
 assert.equal(await beforeUnload(),true);
 await done();await page.keyboard.press('Escape');await click('#dialog .lsBody [data-act=personal]');
 assert.equal(await prompts(),3);
 assert.equal(await name.inputValue(),'Revised');
 await name.fill('Tester');
 const interest=el('.lsView input[name=focus]').first();
 await interest.evaluate(b=>b.click());await done();
 assert.equal(await prompts(),4);
 await interest.evaluate(b=>b.click());
 assert.equal(await beforeUnload(),false);
 await click('#dialog .lsBody [data-act=personal]');
 await el('#dialog .personalSpace').waitFor();await done();
 await click('.dcHeader [data-act=tools-all]');const search=el('.liveTools input[type=search]');await search.fill('goals');await search.press('Enter');
 const goal=el('.lsField [name=body]');await goal.fill('A goal to keep');await done();await click('#dialog [data-act=tools-all]');
 assert.equal(await goal.inputValue(),'A goal to keep');
 assert.equal(await prompts(),6);
 assert.equal(writes,0);
 await page.evaluate(()=>window.confirm=()=>true);await done();
 await profile();await name.fill('A new name');await el('.lsBody').getByRole('button',{name:'Save profile',exact:true}).click();
 await el('.lsView[aria-busy=true]').waitFor();await done();await page.keyboard.press('Escape');
 assert.equal(await name.inputValue(),'A new name');
 pending.resolve();await el('#dialog').waitFor({state:'hidden'});assert.equal(writes,1);
 assert.equal(await beforeUnload(),false);
 assert.deepEqual(errors,[]);
 console.log('PASS calendar retry, selected date, unsaved profile, interests, North Star and pending save',width);
 await page.close();
}
}finally{await browser.close()}
