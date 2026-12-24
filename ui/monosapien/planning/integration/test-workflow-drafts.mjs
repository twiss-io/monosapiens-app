// External navigation and writes never leave these browser fixtures.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chooseTool} from './choose-tool.mjs';
const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const client=await readFile(join(dir,'Monosapiens-Connected.html'));
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const width of [1380,390,1240]){
  const mac=width===1240;
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<500,hasTouch:width<500,timezoneId:'Asia/Singapore',reducedMotion:'reduce',serviceWorkers:'block'});
  const origin='https://drafts.invalid',entry='/hud/cockpit/',now='2026-12-21',errors=[];
  await page.clock.setFixedTime(new Date(now+'T08:00:00+08:00'));
  await page.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'));
  const data={
   '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},activity:[],pillars:[],today:now},
   '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[],version:'1'},'/api/chat/approvals':{approvals:[]},
   '/api/calendar':{source:mac?'google':'windows-local',connected:true,editable:true,events:[]},
   '/api/vault/projects':{projects:[],version:'p1'},'/api/vault/business':{ventures:[],version:'b1'},
   '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]}
  };
  const l=s=>page.locator(s).first(),sheet=l('#dialog');
  let discard=false,confirmations=0,release,calls=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>{
   if(d.type()==='confirm')confirmations++;
   return discard?d.accept():d.dismiss()
  });
  await page.route('**/*',async r=>{
   const req=r.request(),url=new URL(req.url()),p=url.pathname;
   const headers=mac?{'X-Monosapiens-Pairing':'desktop'}:{'X-Monosapiens-Native':'windows','X-Monosapien-Settings':'local'};
   if(url.origin===origin){
    if(p===entry)return r.fulfill({contentType:'text/html;charset=utf-8',body:client});
    if(p==='/favicon.ico')return r.fulfill({status:204});
    if(req.method()==='GET'&&data[p])return r.fulfill({headers,json:{ok:true,...data[p]}});
    if(req.method()==='POST'&&p==='/api/calendar'){
     calls++;
     await new Promise(resolve=>{release=resolve});
     return r.fulfill({headers,status:503,json:{ok:false,error:'Temporary failure'}})
    }
   }
   errors.push(req.method()+' '+p);return r.abort()
  });
  page.setDefaultTimeout(6000);
  await page.goto(origin+entry);
  await l(mac?'#phone[data-source="Vault"]':'#phone[data-source="Windows vault"]').waitFor();
  const close=l('#dialog button[data-act=close]');
  for(const [key,title] of [['calendar','New event'],['tools-projects','New project'],['tools-business','Add venture'],['tools-chat','New chat']]){
   await l('.dcHeader [data-act=tools-all]').click();await chooseTool(page,key);
   await sheet.getByRole('button',{name:title,exact:true}).click();
   const input=l('.wfBody form input[type=text]');
   await input.fill('My unsaved work');
   const base=confirmations;
   await page.keyboard.press('Escape');
   assert.equal(confirmations,base+1,key+' warns on Escape');
   await l('.wfBack').click();await close.click();
   assert.equal(confirmations,base+3);assert.equal(await input.inputValue(),'My unsaved work');
   if(key==='calendar'){
    const request=page.waitForRequest(r=>r.method()==='POST'&&r.url().includes('/api/calendar'));
    await l('.wfBody form [type=submit]').click();await request;
    try{
     await page.keyboard.press('Escape');assert(await close.isDisabled());assert(await sheet.isVisible());
     assert.equal(calls,1)
    }finally{release()}
    await l('.wfBody [role=alert]').filter({hasText:'Temporary failure'}).waitFor();
    assert(await close.isEnabled());assert(await input.isEditable());assert.equal(await input.inputValue(),'My unsaved work');
    if(mac){
     await l('.wfBody form [type=submit]').click();
     assert.equal(confirmations,base+4);assert.equal(calls,1);
     assert.equal(await input.inputValue(),'My unsaved work')
    }
    await input.fill('');await close.click();assert.equal(confirmations,base+(mac?4:3),'reverting edits removes the warning')
   }else{
    discard=true;await close.click();discard=false;
    assert.equal(confirmations,base+4)
   }
   assert(await sheet.isHidden())
  }
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS',width,'calendar, project, business, new chat, cancelled and accepted discard, pending and failed save')
 }
}finally{await browser.close()}
