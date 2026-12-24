// Exercise OCR on a synthetic image and protect private drafts. No uploads, sending or real contact access.
import assert from 'node:assert/strict';
import {chooseTool} from './choose-tool.mjs';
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

 const today='2026-12-21';let noteAttempts=0;
 const task={id:3,text:'Call Anna',tags:['on-2026-12-23'],done:false,star:false,project:'marketing'};
 const api={'/api/life':{today,person:{alias:'Tester',timezone:'Asia/Singapore'},pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar '+(i+1),pct:0})),activity:[]},'/api/vault/tasks':{tasks:[task],version:'v1'},'/api/vault/pillars':{pillars:[]},'/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/settings/app':{settings:[]},'/api/vault/doc/profile':{meta:{alias:'Tester'},body:'Saved Profile',version:'new'},'/api/vault/doc/north-star':{body:'Saved vision',version:'new',meta:{}}};

 const ann={id:'ann-smith',name:'Ann Smith',orgs:[],last_met:'2026-12-20',role:'Product Manager',circle:'Work',version:'2',notes:'Phone · +65 8123 4567\nEmail · ann.smith@example.com'};
 api['/api/vault/people']={people:[ann]};api['/api/vault/people/ann-smith']=ann;
 api['/api/vault/files']={files:[{name:'My report.pdf',path:'inbox/files/My report.pdf',size:4453,dir:false}]};
 api['/api/vault/journal']={days:[]};api['/api/vault/journal/2026-12-21']={body:'',version:'1'};
 await page.addInitScript(()=>{window.monosapiensNative=true;localStorage.setItem('monosapiens.arrival.v1','seen');window.confirm=(msg)=>{(window.prompts??=[]).push(msg);return false}});
 await page.routeWebSocket('**/*',ws=>{errors.push('Unexpected network socket');ws.close()});
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin==='https://cockpit.invalid'&&req.method()==='POST'&&path==='/api/vault/notes'){
   noteAttempts++;return r.abort()
  }
  if(url.origin==='https://cockpit.invalid'&&req.method()==='GET'){
   if(path==='/hud/cockpit/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
   const headers={'X-Monosapiens-Native':'windows'};
   if(path==='/api/life')headers['X-Monosapien-Settings']='local';
   if(path==='/api/calendar'){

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
 await el('#phone[data-source="Windows vault"]').waitFor();

 const beforeUnload=()=>page.evaluate(()=>!window.dispatchEvent(new Event('beforeunload',{cancelable:true})));

 const attachment=async()=>{
  await click('#dcComposer .dcAttach');
  await el('#dialog .iaBoard [data-source=file]').setInputFiles({name:'example.txt',mimeType:'text/plain',buffer:Buffer.from('Hello file.')});
  await el('.iaReview .iaRaw pre').waitFor();
  await el('.iaReview .iaNote textarea').fill('Keep my note');
 }
 const prompts=()=>page.evaluate(()=>window.prompts?.length||0);
 const thought=el('.iaNote textarea');
 await attachment();assert.equal(await beforeUnload(),true);
 await done();await click('.iaReview [data-act=capture]');await page.keyboard.press('Escape');
 assert.equal(await prompts(),3);assert.equal(await thought.inputValue(),'Keep my note');
 await thought.fill('');assert.equal(await beforeUnload(),false);await done();assert.equal(await prompts(),3);
 await click('#dcComposer .dcAttach');await click('[data-act=rec-scan]');
 await el('.liveRecords [name=name]').waitFor();
 const card=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=1180;c.height=585;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.fillStyle='#000';g.font='45px Arial';['Ann Smith','Product Manager','Example Labs Ltd','ann.smith@example.com','+65 8123 4567'].forEach((s,i)=>g.fillText(s,80,80+i*97));return c.toDataURL().split(',')[1]});
 await el('.recHost input[type=file]').setInputFiles({name:'card.png',mimeType:'image/png',buffer:Buffer.from(card,'base64')});
 await page.waitForFunction(()=>!document.querySelector('.recHost[data-scanning]'),null,{timeout:36000});
 assert.match(await el('.recScanStatus').textContent(),/Review the details/);
 for(const [field,value] of Object.entries({name:'Ann Smith',role:'Product Manager',company:'Example Labs Ltd',phone:'+65 8123 4567',email:'ann.smith@example.com'}))
  assert.equal(await el('.recHost [name='+field+']').inputValue(),value);
 await done();assert.equal(await prompts(),4);await reset();
 const contact=async()=>{await click('#dcComposer .dcAttach');await click('[data-act=rec-addPerson]');await click('#dialog [data-act=rec-people]');await click('#dialog [data-act=rec-person-ann-smith]');await click('.recDisclosure summary');await el('.recDisclosure [name=message]').fill('Personal draft to send later')};
 await contact();assert.equal(await beforeUnload(),true);
 const mobile=el('.recDisclosure [name=mobile]'),whatsapp=el('.recWA');
 await mobile.fill('8123 4567');assert.equal(await whatsapp.getAttribute('href'),null);
 assert.match(await el('.recPhoneHint').innerText(),/country code/);
 await mobile.fill('+65 8123 4567');
 assert.equal(await whatsapp.getAttribute('href'),'https://wa.me/6581234567?text=Personal%20draft%20to%20send%20later');
 await done();await click('.recAsk');await click('#dialog [data-act=rec-editPerson-ann-smith]');
 assert.equal(await prompts(),3);assert.equal(await el('.recDisclosure [name=message]').inputValue(),'Personal draft to send later');
 await reset();assert.equal(await beforeUnload(),false);
 await click('.dcHeader [data-act=tools-all]');await chooseTool(page,'rec-files');
 await click('.recFile summary');assert.equal(await el('.recFile code').innerText(),'inbox/files/My report.pdf');
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>window.copied=value}}));
 await click('.recCopyLocation');assert.equal(await page.evaluate(()=>window.copied),'inbox/files/My report.pdf');
 await el('.recSearch').fill('unknown');assert(await el('.recFile').isHidden());await done();
 await click('.dcHeader [data-act=tools-all]');await click('#dialog .ltEveryday [data-act=rec-journal]');
 const entry=el('.recHost textarea[name=body]');await entry.fill('Private journal draft');
 await done();await click('.recCalendar [data-act=rec-day-2026-12-22]');
 assert.equal(await prompts(),2);assert.equal(await entry.inputValue(),'Private journal draft');
 await reset();
 // Line IDs can now refer to another task with the same name.
 await click('.dcHeader [data-act=tools-all]');await chooseTool(page,'rec-tasks');
 await el('.recHost [data-act=rec-task-3]').waitFor();
 task.project='personal';
 await click('.recHost [data-act=rec-task-3]');
 await el('.recHost').filter({hasText:'list has changed'}).waitFor();
 assert.equal(await el('.recHost [data-act=rec-save]').count(),0);await done();
 // A POST can succeed on the host even if the response is lost. Check before retrying.
 await click('.dcHeader [data-act=tools-all]');await chooseTool(page,'rec-notes');
 await click('.recHost [data-act=rec-addNote]');
 await el('.recHost [name=title]').fill('Meeting');
 await el('.recHost textarea[name=body]').fill('Private notes');
 await click('.recHost [data-act=rec-save]');
 await el('.recMsg').filter({hasText:'Check your notes'}).waitFor();
 const before=await prompts();await click('.recHost [data-act=rec-save]');
 assert.equal(noteAttempts,1);assert.equal(await prompts(),before+1);
 assert.equal(await el('.recHost textarea[name=body]').inputValue(),'Private notes');
 assert.deepEqual(errors,[]);
 console.log('PASS attachment notes, card OCR, draft message and journal navigation',width);
 await page.close();
}
}finally{await browser.close()}
