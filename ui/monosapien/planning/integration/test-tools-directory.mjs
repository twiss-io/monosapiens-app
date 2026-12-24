// Only an isolated release with synthetic responses. No account, vault or live server.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chooseTool} from './choose-tool.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const base='https://cockpit.invalid/hud/cockpit/';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
for(const [width,height,local] of [[1338,841,true],[390,844,false],[320,620,false],[1024,640,true],[640,360,false]]){
 const phone=width<=980;
 const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,reducedMotion:'reduce',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
 const api={'/api/life':{person:{alias:'Jeremy',timezone:'Asia/Singapore'},chatModels:{typing:'gpt-6.3-astra',voice:'gpt-6.3-astra'},pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0})),activity:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},'/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}};
 // The app uses the profile clock even if the server reports a different
 // day. Keep this synthetic journal on its assigned date across midnight.
 await page.clock.setFixedTime(new Date('2026-12-21T09:00:00+08:00'));
 api['/api/life'].today='2026-12-21';
 api['/api/settings/app']={settings:[]};
 await page.addInitScript(isLocal=>{
  window.monosapiensNative=true;
  localStorage.setItem('monosapiens.arrival.v1','seen');
  if(!isLocal)window.trialFetch=window.fetch.bind(window)
 },local);
 await page.routeWebSocket('**/*',ws=>{errors.push('Unexpected network socket');ws.close()});
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin==='https://cockpit.invalid'&&req.method()==='GET'){
   if(path==='/hud/cockpit/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
   const headers={'X-Monosapiens-Native':'windows'};
   if(local&&path==='/api/life')headers['X-Monosapien-Settings']='local';
   if(api[path])return r.fulfill({headers,json:{ok:true,...api[path]}})
  }
  errors.push(req.method()+' '+path);return r.abort()
 });
 await page.goto(base);
 await page.locator('#phone[data-source="Windows vault"]').waitFor();
 const checkFocus=async selector=>page.waitForFunction(s=>{
  const el=document.activeElement;
  if(!el.matches(s))return false;
  const box=el.getBoundingClientRect();
  return el.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2))
 },selector);
 const keyboard=page.keyboard;
 assert.deepEqual(await page.locator('.dcTab:visible,.liveTab:visible').evaluateAll(nodes=>nodes.map(b=>b.dataset.act)),['home','chat-main','pillars']);
 if(!phone){
  await page.locator('.tmDock [data-act=timeline-next]').click();
  await page.locator('.tmDock [data-act=timeline-today]').click();
  await checkFocus('.tmDock .tmOpen')
 }
 const open=()=>page.locator('.dcHeader [data-act="tools-all"]').click();
 await open();
 const sheet=page.locator('.sheet.liveTools'),search=sheet.getByRole('searchbox'),results=sheet.locator('.ltResults');
 await sheet.waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await sheet.screenshot({path:join(dir,'tools-'+width+'.png'),animations:'disabled'});
 const fits=async()=>assert(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+2),'Directory overflows at '+width);
 await fits();
 assert.deepEqual(await sheet.locator('.ltEveryday button:visible').evaluateAll(bs=>bs.map(b=>b.dataset.act)),['calendar','rec-tasks','rec-journal']);
 assert.equal(await sheet.locator('.ltTile:visible').count(),6);
 assert(await sheet.locator('.ltCoach[data-act="meet"]').isVisible());
 assert.equal(await sheet.locator('a,[data-act="devices"],[data-act="queue"],[data-act="guide-current-season"]').count(),0);
 assert.equal(await sheet.locator('.ltGrid .ltTile:not(:has(small))').count(),0);
 assert.equal(await sheet.locator('path[d="undefined"]').count(),0);
 const groups=sheet.locator('details.ltSection');
 assert.equal(await groups.count(),4);
 for(const g of await groups.all()){
  await g.locator(':scope > summary').click();
  assert(await g.locator('.ltTile').first().isVisible());
  await fits();
  assert.equal(await sheet.locator('details.ltSection[open]').count(),1)
 }
 await search.fill('no such option');
 await sheet.getByText(/No matching tools/).waitFor();
 await search.press('Escape');
 assert.equal(await search.inputValue(),'');
 await search.fill('sources');
 assert(await results.locator('button[data-act="rec-sources"]').isVisible());
 await search.fill('advanced settings');
 assert.equal(await results.locator('button[data-act="cc-admin"]').count(),Number(local));
 for(const [q,a] of [['How do I pair my phone?','devices'],['approvals','queue'],['focus insights','focus']]){
  await search.fill(q);
  assert.equal(await results.locator('[data-act="'+a+'"]').count(),Number(local),q)
 }
 for(const [q,a] of [['Where do I start?','meet'],['follow up','rec-people'],['I want to scan a business card','rec-scan'],['upload a file','capture'],['take a note','rec-notes'],['record meeting','meeting'],['journal','rec-journal'],['AI models','cc-connections'],['goals','guide-north-star'],['personal profile','guide-profile'],['continue setup','guide-resume']]){
  if(!local&&q==='AI models')continue;
  await search.fill(q);
  assert.equal(await results.locator('button').first().getAttribute('data-act'),a,q);
  await fits()
 }
 await sheet.getByRole('button',{name:'Show all tools'}).click();
 assert(await sheet.locator('.ltCoach').isVisible());
 assert.equal(await sheet.locator('details.ltSection[open]').count(),1);
 // Returning from a nested action must preserve the search and expanded
 // group, while a completely new visit should never show the last query.
 await search.fill('settings');
 await search.press('Enter');
 await page.locator('#dialog .ccBody:not([aria-busy])').waitFor();
 await checkFocus('.sheet .sheetBack');
 await page.locator('.ccBar [data-act=tools-all]').click();
 await checkFocus('.ltResults [data-act=tools-settings]');
 assert.equal(await search.inputValue(),'settings');
 await keyboard.press('Escape');
 assert.equal(await search.inputValue(),'');
 assert.equal(await sheet.locator('details.ltSection[open]').count(),1);
 await sheet.locator('.ltPersonal [data-act=personal]').click();
 await page.locator('.personalSpace [data-act=tools-settings]').click();
 await page.locator('.ccBar [data-act=personal]').click();
 await checkFocus('.personalSpace [data-act=tools-settings]');
 await page.locator('.personalSpace [data-act=tools-all]').click();
 await checkFocus('.ltPersonal [data-act=personal]');
 assert.equal(await sheet.locator('.sheetBack').count(),0,'Returning to the directory must not loop through Profile');
 await search.fill('settings');
 await search.press('Enter');
 await page.locator('.ccBody:not([aria-busy])').waitFor();
 await keyboard.press('Escape');
 await checkFocus('.ltResults [data-act=tools-settings]');
 assert.equal(await search.inputValue(),'settings');
 await search.press('Enter');
 await page.locator('.ccBody:not([aria-busy])').waitFor();
 await page.locator('#dialog .sheetBack').click();
 await checkFocus('.ltResults [data-act=tools-settings]');
 assert.equal(await search.inputValue(),'settings');
 await keyboard.press('Escape');
 await keyboard.press('Escape');
 await checkFocus('.dcHeader [data-act=tools-all]');
 await open();
 assert.equal(await search.inputValue(),'');
 assert.equal(await sheet.locator('details.ltSection[open]').count(),0);
 await search.fill('contact');
 await search.press('ArrowDown');
 assert(await results.locator('button').first().evaluate(n=>document.activeElement===n));
 await page.keyboard.press('ArrowUp');
 assert(await search.evaluate(n=>document.activeElement===n));
 await search.fill('timeLine');
 await search.press('Enter');
 await page.locator('#timelinePanel').waitFor();
 await page.locator('#dialog button[data-act="close"]').click();
 await open();
 await chooseTool(page,'timeline');
 await page.locator('#timelinePanel').waitFor();
 // Opening each path on an empty profile should reach a usable destination
 // without sending a message, starting capture or writing to the account.
 if(width===1338||width===390){
  const day='2026-12-21';
  api['/api/life'].today=day;
  const names=['faith','identity','health','time','people','learning','career','brand','work','finance','lifestyle','legacy'];
  Object.assign(api,{
   '/api/vault/journal':{days:[]},['/api/vault/journal/'+day]:{body:'',version:'new'},
   '/api/vault/files':{files:[]},'/api/memory':{user:[],memory:[]},
   '/api/vault/doc/north-star':{body:'',version:'new',meta:{}},'/api/vault/doc/profile':{meta:{alias:'Jeremy'},body:'',version:'new'},
   '/api/vault/pillars':{pillars:[]},'/api/pillars/measures':{},'/api/thread':{rows:[]},
   '/api/vault/projects':{projects:[]},'/api/vault/business':{ventures:[]},'/api/automations':{automations:[]},
   '/api/onboarding/questions':{questions:names.map((name,n)=>({pillar:String(n+1).padStart(2,'0')+'-'+name,answered:false}))},
   '/api/native/focus-activity':{enabled:false,active:false,records:[]},
   '/api/sources':{hermes:false,vault:true},'/api/connections':{models:{subscriptions:[]},connections:[]},
   '/api/plugins':{plugins:[],tools:[],skills:[]},'/api/connections/devices':{online:false,devices:[]}
  });
  const routes={
   'meet':'.jr[data-turn=invitation]','calendar':'.wfHint','rec-tasks':'[data-act=rec-addTask]','rec-journal':'textarea[name=body]',
   'rec-people':'[data-act=rec-addPerson]','rec-scan':'.recScan','meeting':'.memoSheet',
   'tools-chat':'.chatDirectory','rec-notes':'[data-act=rec-addNote]','capture':'.iaBoard','rec-files':'.recCrumbs',
   'rec-inbox':'[data-act=rec-addNote]','recall-history':'.rrTabs','rec-memory':'[data-act=rec-about]','rec-knowledge':'.recLinks',
   'guide-resume':'.jr[data-turn=course]','guide-north-star':'.lsField','guide-measures':'.lsHours','tools-chronicle':'.chronRange',
   'tools-projects':'.wfStages','tools-business':'.wfEmpty','tools-automations':'.wfHint',
   'personal':'.personalSpace','tools-settings':'.ccBody:not([aria-busy])','rec-sources':'.recServices','rec-inventory':'.recTiles',
   'guide-profile':'input[name=alias]','widgets':'#widgetContents','cc-connections':'.ccBody:not([aria-busy])','tools-plugins':'.ccBody:not([aria-busy])','tools-guild':'.ccBody:not([aria-busy])',
   ...(local?{'queue':'#sheetTitle','focus':'.scActivity','cc-admin':'.ccPanel a'}:{})
  };
  for(const [action,target] of Object.entries(routes)){
   await page.locator('#dialog button[data-act=close]:visible').first().click();
   await open();
   await chooseTool(page,action);
   const dialog=page.locator('#dialog');
   try{
    await sheet.waitFor({state:'detached'});
    await dialog.locator(target).first().waitFor();
    assert.equal(await dialog.locator('.ccStatus.ccError').count(),0);
    assert.deepEqual(errors,[]);
   }catch(error){
    console.error('Failed to open',action,(await dialog.innerText()).slice(0,200),errors);
    throw error
   }
  }
  if(local){
   await page.locator('#dialog button[data-act=close]:visible').first().click();
   await open();
   await chooseTool(page,'devices');
   await page.locator('#deviceSession').getByText(/Private link offline/).waitFor();
   await page.locator('#closeDevices').click()
  }
  await page.locator('#dialog button[data-act=close]:visible').first().click();
  await open();
  await chooseTool(page,'pillars');
  await page.locator('#briefRow').waitFor();
  assert.equal(await page.locator('#brTrack .brPlate').count(),12);
  await page.locator('#brDone').click();
  await open();
  await chooseTool(page,'guide');
  await page.locator('#arrivalSkip').waitFor();
  // Returning users should be able to reopen a plan or start a different one.
  api['/api/vault/tasks']={version:'tasks-1',tasks:[{id:1,text:'Go for a walk',tags:['focus','season-1','on-'+day],done:false}]};
  api['/api/vault/doc/current-season']={version:'season-1',body:[
   '<!-- monosapien-season -->','## Guided season','- Goal: Walk twice','- Why: Get outdoors','- Pillar: Health','- Start: '+day,
   '- Weeks: 4','- This week: Go outside','- Focus minutes: 30','- Task tag: season-1','- Coach chat:','<!-- /monosapien-season -->'
  ].join('\n')};
  await page.reload();
  await page.locator('#phone[data-source="Windows vault"]').waitFor();
  await open();
  await search.fill('get started');
  assert.equal(await results.locator('button').first().getAttribute('data-act'),'coach');
  await search.press('Escape');
  await sheet.locator('.ltCoach[data-act=coach]').click();
  await page.locator('.coachSheet .sc').getByText('Walk twice',{exact:true}).first().waitFor();
  await page.locator('#dialog button[data-act=close]:visible').first().click();
  await open();
  await chooseTool(page,'goal');
  await page.locator('.jr[data-turn=goal-intake]').waitFor();
  console.log('Checked first visits and returning plan at '+width)
 }
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('All tools passed',width,height,local?'local':'remote');
}
}finally{await browser.close()}
