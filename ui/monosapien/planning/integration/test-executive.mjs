// Conversation → board → People → annual entry, against a private in-memory vault.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://pillars.invalid',entry='/hud/cockpit/',today='2026-12-23';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:3,total:5,pct:60,parts:{card:60}}
});
function vault(){
 const api={
  '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},today,pillars,activity:[]},
  '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
  '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
  '/api/vault/doc/current-season':{body:'',version:'s1'},'/api/vault/doc/north-star':{body:'',version:'n1'},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},
  '/api/pillars/measures':{}
 };
 for(const {id,folder} of pillars){
  api['/api/pillars/'+id]={entities:[],links:[],numbers:{}};
  api['/api/vault/pillars/'+folder]={id:folder,version:'v1',notes:[]}
 }
 return api
}

async function check(browser,phone){
 const api=vault(),issues=[],writes=[];
 const width=phone?Number(process.env.W||390):1200,height=phone?844:870;
 const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'pillars.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};
 const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
 const page=await browser.newPage({
  viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block',
  reducedMotion:'reduce',timezoneId:'Asia/Singapore',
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

   if(req.method()==='POST'&&path==='/api/vault/people'){
    const id='person-'+(1+people.length);people.push({...req.postDataJSON(),id,version:'1'});writes.push(id);return route.fulfill({json:{ok:true,id}})
   }
   if(req.method()==='PUT'&&path.startsWith('/api/vault/people/')){
    const p=people.find(p=>path.endsWith('/'+p.id)),body=req.postDataJSON();
    if(p&&body.version===p.version){
     Object.assign(p,body,{version:String(Number(p.version)+1)});writes.push('edit');return route.fulfill({json:{ok:true,version:p.version}})
    }
   }
   if(req.method()==='POST'&&path==='/api/vault/notes'){
    const body=req.postDataJSON(),id=body.folder+'/test-'+writes.length;
    writes.push(body.folder);api[path].notes.push({...body,id});api[path+'/'+id]={...body,id};return route.fulfill({json:{ok:true,id}})
   }
  }
  if(req.method()!=='GET')writes.push(req.method()+' '+path);
  issues.push(req.method()+' '+path);return route.abort()
 });
 const shot=async name=>{
  if(!process.env.MS_MAC_SHOTS)return;
  await page.mouse.move(1,1);await page.waitForTimeout(350);
  await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-executive-'+name+'.png')})
 };
 const tap=el=>phone?el.tap():el.click();
 const pills=page.locator('.dcHeader [data-act=pillars],.liveDock [data-act=pillars]').filter({visible:true}).first();
 const people=api['/api/vault/people'].people;
 const desk=page.locator('.boardDesk'),source=desk.locator('.tbSource'),submit=desk.locator('[data-tb=save]');
 const prompt=page.locator('#dcInput');
 const sentence='Maya Tan is my friend. Her birthday is 18 May. She loves chilli crab. Maya introduced me to Daniel Lim. Budget S$180 for her dinner.';
 let step='open the board';
 try{
  await page.clock.setFixedTime(new Date(today+'T09:15:00+08:00'));
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  const button=page.locator('.dcHeader [data-act=thought-board],.liveDock [data-act=thought-board]').filter({visible:true}).first();
  await tap(button);await source.fill(sentence);
  await desk.locator('[data-node="2"]').waitFor();
  assert.equal(await desk.locator('.tbMap [data-node]').count(),3);
  await shot('board');assert.deepEqual(writes,[]);
  assert.ok(await desk.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'board too wide');
  step='test out-of-date server and retry';
  await tap(submit);await desk.locator('.tbStatus').filter({hasText:'Reopen'}).waitFor();
  assert.deepEqual(writes,[]);api['/api/vault/people'].connectionSupported=true;
  await tap(submit);await submit.filter({hasText:'Open index'}).waitFor();
  assert.deepEqual(writes,['person-1','person-2','10-finance','inbox']);
  assert.equal(JSON.parse(people[1].connection).by,people[0].id);
  await tap(desk.locator('.boardClose'));await desk.waitFor({state:'hidden'});
  step='people profile';
  await tap(pills);
  const gallery=page.locator('#briefRow');
  await tap(gallery.locator('[data-dot="4"]'));
  await tap(gallery.locator('#brView').filter({hasText:'People'}));
  const maya=page.locator('.ptPerson').filter({hasText:'Maya Tan'});
  await maya.waitFor();await maya.scrollIntoViewIfNeeded();
  await page.locator('.ptFacts').filter({hasText:'chilli crab'}).waitFor();
  await shot('people');
  await tap(page.locator('.ptChildren [data-pt]').filter({hasText:'Daniel Lim'}));await page.locator('.ptPerson').filter({hasText:'Daniel Lim'}).waitFor();
  await tap(page.locator('.ptMap [data-pt]').filter({hasText:'Maya Tan'}));
  step='annual time and money';
  await tap(maya);const editor=page.locator('dialog[open]').filter({has:page.locator('.ptSave')});
  for(const [key,value] of [['hours','3'],['target','24'],['spent','160'],['budget','1000']])await editor.locator('[name='+key+']').fill(value);
  await shot('annual');await tap(editor.locator('.ptSave'));await editor.waitFor({state:'hidden'});
  const data=JSON.parse(people[0].connection);assert.equal(data.years['2026'].hours,3);assert.equal(data.dish,'chilli crab');
  await page.locator('.ptMeasure').filter({hasText:'24'}).first().waitFor();
  await page.locator('.ptMeasure').first().scrollIntoViewIfNeeded();await shot('totals');
  step='typed board command';
  await page.reload();await prompt.fill('Map this out: '+sentence);if(phone)await tap(page.locator('#dcSend'));else await prompt.press('Enter');await source.waitFor();
  assert.equal(await source.inputValue(),sentence);assert.equal(writes.length,5);assert.deepEqual(issues,[]);
  console.log('PASS',width,'board, compatibility, 2 profiles, Finance, index, relationships, year, natural language')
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
