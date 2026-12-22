// Standard /hud/cockpit/ on macOS. No Windows headers, no network or writes.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const dir=process.argv.find(a=>a.startsWith('--release-dir='))?.slice(14)||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://mac-cockpit.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const today='2026-12-21',person={alias:'Alexandria Tan',timezone:'Asia/Singapore'};
const summary=(total=3,answered=0,score=0)=>names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {id,folder:id+'-'+title.toLowerCase(),title,total,answered,placeholders:0,
  parts:{card:score},pct:score,onboarded:!!total&&answered===total}
});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce',timezoneId:'UTC',serviceWorkers:'block'});
 const issues=[];
 page.setDefaultTimeout(5500);
 page.on('pageerror',e=>issues.push(e.message));
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected WebSocket');return ws.close()});
 await page.clock.setFixedTime(new Date('2026-12-21T15:55:00Z'));
 await page.addInitScript(()=>{
  localStorage.setItem('monosapiens.arrival.v1','seen');
  localStorage.setItem('ms.interaction.speak','off')
 });
 let pillars=summary(0),tasks=null,finishChat;
 const api={
  '/api/calendar':{source:'none',connected:false,events:[]},
  '/api/vault/doc/profile':{meta:person,body:'',version:'p1'},
  '/api/vault/doc/current-season':{version:'s1',body:''},
  '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
  '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
 };
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  const ok=data=>r.fulfill({json:{ok:true,...data}});
  if(url.origin===origin&&path==='/api/chat'&&req.method()==='POST'){
   return new Promise(resolve=>{finishChat=()=>resolve(ok({text:'Yes, I am here.'}))})
  }
  if(url.origin===origin&&req.method()==='GET'){
   if(path===entry)return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
   if(path==='/favicon.ico')return r.fulfill({status:204});
   if(path==='/api/life')return ok({person,today,pillars,activity:[],calendar:{events:[]}});
   if(path==='/api/vault/tasks')return tasks?ok({tasks,version:'t1'}):r.fulfill({status:503,json:{ok:false}});
   if(path==='/api/onboarding/questions')return ok({questions:[]});
   if(path==='/api/vault/pillars')return ok({pillars:pillars.map(p=>({...p,id:p.folder}))});
   const p=pillars.find(p=>'/api/vault/pillars/'+p.folder===path);
   if(p)return ok({id:p.folder,version:'v1',onboarding:[],onboarding_version:'q1',
    goals:p.parts.card?'An existing goal':'',why:p.parts.card>=17?'A reason':'',current_state:p.parts.card===25?'Now':''});
   if(api[path])return ok(api[path])
  }
  issues.push(req.method()+' '+path);return r.abort()
 });
 const card=page.locator('#setupNudge'),resume=card.locator('[data-setup=continue]'),later=card.locator('[data-setup=later]');
 const open=async()=>{
  await page.goto(origin+entry);
  await page.locator('#phone[data-source="Vault"]').waitFor({state:'attached'});
  assert.deepEqual(issues,[])
 };
 const check=async control=>{
  await control.waitFor();await page.evaluate(()=>document.fonts.ready);
  const box=await control.boundingBox(),{width,height}=page.viewportSize();
  assert(box&&box.x>=0&&box.y>=0&&box.x+box.width<=width+1&&box.y+box.height<=height+1,JSON.stringify(box));
  await control.click({trial:true})
 };

 tasks=[];
 const audit=[];
 const sizes=[[320,568],[360,640],[375,667],[390,844],[412,915],[768,1024],[844,390],[980,740],[981,680],[1024,600],[1120,680],[1280,660],[1366,768],[1440,900]];
 for(const phase of ['resume','new']){
 pillars=summary(3);
 if(phase==='resume')pillars[10].answered=2;
 await open();
 for(const [width,height] of sizes){
  await page.setViewportSize({width,height});
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const check=await page.evaluate(()=>{
   let err=[];
   for(const q of ['#dcInput','#dcSpeak','.dayAsk','#setupNudge .snChoices button','#setupNudge [data-setup=later]','#setupNudge [data-act=first-help]','#setupNudge .snStart','.dcTools .dcProfile','.dcAttach','.liveDock .liveTab','.dcHeader nav button']){
    for(const item of document.querySelectorAll(q)){
     let b=item.getBoundingClientRect();if(!b.width) {if(!q.includes('liveDock')&&!q.includes('nav'))err.push(q+' hidden');continue}
     let hit=document.elementFromPoint(b.x+b.width/2,b.top+b.height/2);
     if(!item.contains(hit))err.push(q+' covered by '+(hit?.id||hit?.className||'outside viewport'));
     if(b.top<0||b.left<0||b.right>innerWidth+1||b.bottom>innerHeight+1)err.push(q+' clipped');
    }
   }
   const start=document.querySelector('#setupNudge .snStart')?.getBoundingClientRect();
   const later=document.querySelector('#setupNudge [data-setup=later]')?.getBoundingClientRect();
   if(start&&later&&start.right>later.left)err.push('Resume overlaps Tomorrow');
   return err;
  });
  if(check.length)audit.push({phase,width,height,check});
  if(check.length||process.argv.includes('--screenshots'))await page.screenshot({path:join(dir,'fit-'+phase+'-'+width+'.jpg'),quality:93});
 }
 }
 assert.deepEqual(audit,[]);
 await page.setViewportSize({width:390,height:844});
 await later.click();
 assert(await card.isHidden());
 assert.doesNotMatch(await page.locator('.dayAsk').innerText(),/12 pillars/);
 assert.deepEqual(issues,[]);
 console.log('PASS input, navigation and onboarding before and after progress on',sizes.length,'screen sizes, plus Tomorrow')
}finally{await browser.close()}
