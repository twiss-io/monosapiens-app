// Isolated chat data. No requests to the PC, relay, account or microphone.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const dir=new URL(process.env.MS_TEST_DIR || (process.argv.includes('--isolated')?'../chat-review/':'../release-review/'),import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const base='https://cockpit.invalid/hud/cockpit/';
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio','--disable-gpu','--enable-unsafe-swiftshader']});
try{
 for(const width of [390,1440,320,1024]){
  const mobile=width<500;
  const page=await browser.newPage({viewport:{width,height:width===320?680:mobile?844:900},hasTouch:mobile,isMobile:mobile,
   serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'America/New_York'});
  const errors=[],writes=[],reads=[],topicPosts=[];
  page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));
  const topics=[
   {id:'12',title:'Kyoto with family',messages:6,updated:Date.parse('2026-12-20T18:00:00Z')/1000},
   {id:'24',title:'Leadership coaching',messages:3,updated:String(Date.parse('2026-12-16T16:55:00Z')/1000)},
   {id:'56',title:'Annual reflection',messages:5,updated:Date.parse('2026-12-01T05:25:00Z')},
   {id:'78',title:'<img src=x onerror="throw 1">',messages:0}
  ];
  const messages=[
   {role:'user',content:'I met Anya at lunch.',ts:'2026-12-18T15:42:01Z',via:'voice'},
   {role:'assistant',content:'How was lunch?',ts:'2026-12-18T15:42:01Z',via:'voice'},
   {role:'user',content:'What went well today?',ts:'2026-12-20T12:30:00Z',via:'hud'},
   {role:'assistant',content:'You finished your first draft.',ts:'2026-12-20T12:30:00Z',via:'hud'},
   ...Array.from({length:9},(_,n)=>[
    {role:'user',content:n?'What comes next?':'Help me plan a quiet morning.',ts:'2026-12-20T23:0'+n+':00Z',via:'hud'},
    {role:'assistant',content:'Let’s make some space on your calendar.',ts:'2026-12-20T23:0'+n+':00Z',via:'hud'}
   ]).flat()
  ];
  const data={
   '/api/life':{person:{alias:'Avery',timezone:'Asia/Singapore'},activity:[],pillars:Array.from({length:12},(_,n)=>({id:String(n+1).padStart(2,'0'),title:'Pillar',pct:0}))},
   '/api/calendar':{events:[],connected:false},'/api/chat/approvals':{approvals:[]},
   '/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},
   '/api/chats':{main:{id:'main',title:'Main'},chats:topics},'/api/chats/main/messages':{messages},
   '/api/chats/12/messages':{messages:[{role:'user',content:'Show me the trip plan.'}]}
  };
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   const ok=o=>route.fulfill({json:{ok:true,...o},headers:{'X-Monosapiens-Native':'windows'}});
   if(url.origin===new URL(base).origin){
    if(path==='/hud/cockpit/')return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(req.method()==='GET'&&data[path]){reads.push(path);return ok(data[path])}
    if(req.method()==='POST'&&path==='/api/chats/12/send'){
     topicPosts.push(req.postDataJSON().input);return route.abort()
    }
    if(req.method()==='POST'&&path==='/api/chats'){
     const {title}=req.postDataJSON();writes.push(title);
     topics.push({id:'new',title,messages:0});data['/api/chats/new/messages']={messages:[]};
     return ok({id:'new'})
    }
    if(req.method()==='PATCH'&&path==='/api/chats/new'){
     const {title}=req.postDataJSON();writes.push(title);topics.at(-1).title=title;
     return ok({})
    }
   }
   errors.push(req.method()+' '+url.pathname);return route.abort()
  });
  await page.clock.setFixedTime(new Date('2026-12-21T05:00:00Z'));
  await page.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'));
  const el=s=>page.locator(s),click=name=>page.getByRole('button',{name,exact:true}).click();
  const item=title=>el('.chatItem').filter({hasText:title});
  const search=el('.chatDirectory input');
  await page.goto(base+'?open=chat');
  await el('.mainComposer textarea').fill('Keep this draft');
  await click('All chats');
  await item('quiet morning').waitFor();
  assert.deepEqual(await el('.chatResults h3').allTextContents(),['Today','Yesterday','Past 7 days','Earlier','Undated']);
  assert.equal(await el('.chatResults img').count(),0);
  assert.equal(await el('.chatItem').count(),topics.length+3);
  assert.match(await item('quiet morning').innerText(),/18 messages/);
  assert(await el('.chatDirectory').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
  await page.screenshot({path:fileURLToPath(new URL('chat-directory-'+width+'.png',dir)),animations:'disabled'});
  await search.fill('Anya');
  await item('Anya').click();
  await el('.chatMatch').waitFor();
  assert.match(await el('.chatMatch').innerText(),/Anya/);
  assert(await el('.chatMatch').evaluate(n=>n.getBoundingClientRect().top>=n.parentElement.getBoundingClientRect().top-1));
  assert.equal(await el('.mainComposer textarea').inputValue(),'Keep this draft');
  await click('All chats');
  await search.waitFor();assert.equal(await search.inputValue(),'Anya');
  await search.fill('FIRST DRAFT');await item('finished').waitFor();
  await search.fill('');await click('Topics');
  const names=await el('.chatItem b').allTextContents();
  assert.deepEqual(names,topics.map(t=>t.title).sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:'base',numeric:true})));
  assert(!reads.includes('/api/chats/12/messages'));
  await item('Kyoto').click();await el('.wfLog').getByText('Show me the trip plan.').waitFor();
  const topic=el('.wfInline textarea');
  assert.equal(await topic.evaluate(n=>document.activeElement===n),!mobile);
  if(!mobile){
   await el('.wfLog').focus();await page.keyboard.type('I can type here');
   assert.equal(await topic.inputValue(),'I can type here');
   assert.equal(await el('#dcInput').inputValue(),'Keep this draft');
   await topic.fill('')
  }
  await topic.fill('Send this once.');
  await el('.wfInline [type=submit]').click();
  await el('.wfBody [role=alert]').filter({hasText:'No reply received'}).waitFor();
  let warned=false;
  page.once('dialog',async d=>{warned=true;await d.dismiss()});
  await el('.wfInline [type=submit]').click();
  assert(warned);assert.deepEqual(topicPosts,['Send this once.']);
  assert.equal(await topic.inputValue(),'Send this once.');await topic.fill('');
  const mainReads=()=>reads.filter(path=>path==='/api/chats/main/messages').length;
  const previous=mainReads();
  await click('All chats');await item('Kyoto').waitFor();
  assert.equal(mainReads(),previous,'Opening Topics should not fetch Main chat');
  assert.equal(await el('.chatSwitch [aria-pressed=true]').innerText(),'Topics');
  await click('New chat');await el('input[name=title]').fill('Business launch');await click('Create chat');
  await el('.wfInline').waitFor();await click('Rename');await el('input[name=title]').fill('Launch');await click('Rename');
  await el('.wfInline').waitFor();assert.equal(await el('#sheetTitle').innerText(),'Launch');
  assert.deepEqual(writes,['Business launch','Launch']);
  if(width===320||width===1440){
   // A busy account. Real API responses contain at most 200 main exchanges.
   const history=Array.from({length:200},(_,n)=>{
    const ts=Date.parse('2026-12-20T10:00:00Z')-(199-n)*86400000;
    return [{role:'user',ts,content:'Review milestone '+n},{role:'assistant',ts,content:'Recorded '+n}]
   }).flat();
   data['/api/chats/main/messages'].messages=history;
   data['/api/chats/12/messages'].messages=history;
   topics.push(...Array.from({length:120},(_,i)=>({id:'plan'+i,title:'Project '+i+' '+'Q'.repeat(65),messages:i})));
   await page.goto(base+'?open=chat');
   const log=el('.wfLog');
   await log.getByText('Recorded 199',{exact:true}).waitFor();
   assert.equal(await log.locator('article').count(),60);
   await log.evaluate(n=>n.scrollTop=0);
   await log.getByText('Review milestone 140',{exact:true}).waitFor();
   assert.equal(await log.locator('article').count(),120);
   assert(await log.evaluate(n=>n.scrollTop>n.clientHeight),'Reading position lost when prepending history');
   await click('All chats');await el('.chatScope').filter({hasText:'200 exchanges'}).waitFor();
   assert.equal(await el('.chatItem').count(),30);
   await el('.chatMore').click();
   assert.equal(await el('.chatItem').count(),60);
   await search.fill('Project');
   await el('.chatScope').filter({hasText:'30 of 120'}).waitFor();
   assert(await el('.chatDirectory').evaluate(n=>n.scrollWidth<=n.clientWidth+1));
   await search.fill('Review milestone 11');
   await item('Review milestone 11').first().click();
   await el('.chatMatch').waitFor();
   assert.match(await el('.chatMatch').innerText(),/Review milestone 11/);
   assert(await el('.chatMatch').evaluate(n=>Math.abs(n.getBoundingClientRect().top-n.parentElement.getBoundingClientRect().top)<10));
   await click('All chats');await search.fill('Kyoto');
   await item('Kyoto').click();
   await log.getByText('Recorded 199',{exact:true}).waitFor();
   assert.equal(await log.locator('article').count(),60);
   await log.evaluate(n=>n.scrollTop=0);
   await log.getByText('Review milestone 140',{exact:true}).waitFor();
   assert.equal(await log.locator('article').count(),120);
   console.log('PASS 200 days, 120 topics, anchored scrollback, older message jump',width)
  }
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS chronology, search, exact jump, preserved draft, topic sort, create, rename',width)
 }
}finally{await browser.close()}
