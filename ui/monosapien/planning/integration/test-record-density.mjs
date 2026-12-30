// Exercise large libraries in a completely isolated connected build.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {chooseTool} from './choose-tool.mjs';
const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const day='2026-12-21',origin='https://library.invalid';
const many=(n,f)=>Array.from({length:n},(_,i)=>f(i+1));
const long='Review next quarter’s hiring and operations plans for our very long project name ';
const dates=many(730,i=>new Date(Date.parse(day)-(i-1)*86400000).toISOString().slice(0,10));
const people=many(250,i=>({id:'p-'+i,name:'Partner '+i,orgs:[long],role:'Founder',circle:i%2?'Clients':'Team',last_met:day,version:'1',notes:''}));
const notes=many(1000,i=>({id:'inbox/item-'+i,title:long+'#'+i,folder:'inbox',updated:day,version:'1'}));
const tasks=many(1000,i=>({id:i,text:long+'#'+i,tags:['on-'+day],project:'Alpha',done:i%2===0,star:false}));
const memory=many(90,i=>'Memory '+i);
const api={
 '/api/life':{today:day,person:{alias:'Alexandria Tan',timezone:'Asia/Singapore'},pillars:many(12,n=>({id:String(n).padStart(2,'0'),title:'Area '+n,pct:95})),activity:[]},
 '/api/calendar':{connected:true,source:'windows-local',events:[]},
 '/api/vault/tasks':{tasks,version:'1'},'/api/vault/people':{people},'/api/vault/notes':{notes},
 '/api/vault/notes/inbox/item-1000':{...notes.at(-1),body:'Last match opened'},
 '/api/vault/pillars':{pillars:[]},'/api/vault/journal':{days:dates},'/api/memory':{user:[],memory},
 '/api/vault/files':{files:many(70,i=>({name:'Folder '+i,path:'Folder '+i,dir:true}))},
 '/api/vault/doc/profile':{meta:{alias:'Alexandria Tan'},body:'',version:'1'},'/api/vault/doc/current-season':{version:'1',body:''},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
 '/api/entities':{entities:[]},'/api/settings/app':{settings:[]}
};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height] of [[1200,780],[390,844],[320,568]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<500,isMobile:width<500,reducedMotion:'reduce',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(14000);
  await page.clock.setFixedTime(new Date(day+'T12:00:00+08:00'));
  await page.addInitScript(()=>{window.monosapiensNative=true;localStorage.setItem('monosapiens.arrival.v1','seen')});
  await page.routeWebSocket('**/*',s=>{errors.push('Unexpected socket');s.close()});
  await page.route('**/*',route=>{
   const url=new URL(route.request().url()),path=url.pathname;
   if(url.origin===origin&&route.request().method()==='GET'){
    if(path==='/hud/cockpit/')return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/favicon.ico')return route.fulfill({status:204});
    const headers={'X-Monosapiens-Native':'windows'};
    const ok=data=>route.fulfill({headers,json:{ok:true,...data}});
    if(path.startsWith('/api/vault/journal/'))return ok({day:path.slice(-10),body:'Saved on '+path.slice(-10),version:'1'});
    if(path==='/api/vault/files'&&url.searchParams.get('dir')==='Folder 70')return ok({files:[{name:'Receipts.pdf',path:'Folder 70/Receipts.pdf',size:1234,dir:false}]});
    if(api[path])return ok(api[path])
   }
   errors.push(route.request().method()+' '+path);return route.abort()
  });
  const el=s=>page.locator(s),close=()=>el('#dialog .sheetTop [data-act=close]').click();
  const open=async action=>{
   await el('.dcHeader [data-act=tools-all]').click();
   await chooseTool(page,action)
  };
  const shot=async name=>{
   await page.evaluate(()=>document.fonts.ready);
   const overflow=await el('#dialog .sheet').evaluate(s=>s.scrollWidth-s.clientWidth);
   assert(overflow<=1,width+' '+name+' overflow '+overflow);
   if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(dir,width+'-library-'+name+'.png'),animations:'disabled'})
  };
  try{
   await page.goto(origin+'/hud/cockpit/');
   await el('#phone[data-source="Windows vault"]').waitFor();
   const search=el('.recSearch'),rows=el('.recList>.item'),next=el('.recordPages:visible').first().getByLabel('Next results');
   await open('rec-tasks');await search.waitFor();
   assert.equal(await rows.count(),16);
   await shot('tasks');
   await next.click();assert.match(await rows.first().innerText(),/#33\b/);
   await el('.recTabs button').filter({hasText:'Done'}).click();
   await search.fill('#1000');assert.equal(await rows.count(),1);
   assert.equal(await rows.first().getAttribute('data-act'),'rec-task-1000');
   await search.fill('nothing matches');assert(await el('.recEmpty').isVisible());
   await close();
   await open('rec-notes');await search.fill('#1000');await rows.first().click();
   await el('.recHost').getByText('Last match opened').waitFor();await close();
   await open('rec-people');await search.waitFor();await shot('contacts');
   await el('select.recSelect').selectOption({label:'Team'});await search.fill('Partner 250');
   assert.equal(await rows.count(),1);await close();
   await open('rec-files');await search.fill('Folder 70');await rows.first().click();
   await el('.recFile').getByText('Receipts.pdf',{exact:true}).waitFor();await close();
   await open('rec-memory');await search.fill('Memory 90');await rows.first().click();
   assert.equal(await el('.recHost textarea').inputValue(),'Memory 90');await close();
   await open('rec-journal');await el('details.recDisclosure summary').first().click();
   const month=el('.recMonth');await month.selectOption(dates.at(-1).slice(0,7));
   assert(await el('.recArchive button').count()<=31);
   await shot('journal');
   await el('.recArchive [data-act="rec-day-'+dates.at(-1)+'"]').click();
   await el('.recHost textarea').waitFor();
   assert.equal(await el('.recHost textarea').inputValue(),'Saved on '+dates.at(-1));await close();
   await el((width<500?'#date':'#dcActivity')+' [data-act="timeline"]').click();
   await el('#timelineEntries[aria-busy=false] .tmFind').waitFor();
   await shot('timeline');
   assert.equal(await el('.tmRow').count(),16);
   await el('.tmFind').fill('#1000');
   assert.equal(await el('.tmRow').count(),1);
   assert.equal(await el('.tmRow').getAttribute('data-act'),'rec-task-1000');
   assert.deepEqual(errors,[]);
   console.log('PASS',width,'1,000 tasks, 1,000 notes, 250 contacts, 70 folders, 90 memories, 730 journal days, day timeline')
  }catch(err){
   console.log(width,errors,(await el('body').innerText()).slice(-490));
   await page.screenshot({path:join(dir,width+'-density-error.png')});throw err
  }finally{await page.close()}
 }
}finally{await browser.close()}
