// Glass cards → dashboard → individual world → same dashboard → same card, against a private in-memory vault.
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
 page.setDefaultTimeout(14500);
 page.on('pageerror',error=>issues.push(error.stack));
 page.on('dialog',async dialog=>{issues.push(dialog.message());await dialog.dismiss()});
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 const file='study-'+'a'.repeat(32)+'.jpg';
 const photo={id:pillars[5].folder+'/field-workshop',title:'Photo · 2026-07-13 · Field workshop'};
 api['/api/vault/pillars/'+pillars[5].folder].notes.push(photo);
 api['/api/vault/notes/'+photo.id]={...photo,body:'We practised landscape composition.\n\nPhoto copy · inbox/files/'+file};
 const image=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=840;canvas.height=600;
   const g=canvas.getContext('2d'),gradient=g.createLinearGradient(0,0,0,600);
   gradient.addColorStop(0,'#426a81');gradient.addColorStop(.52,'#ffc087');gradient.addColorStop(1,'#2b5357');
   g.fillStyle=gradient;g.fillRect(0,0,840,600);g.fillStyle='#ffe9b3';g.beginPath();g.arc(526,230,86,0,Math.PI*2);g.fill();
   for(let i=0;i<4;i++){g.fillStyle=['#9a6657','#6e514b','#373d42','#142832'][i];g.beginPath();g.moveTo(0,600);
    for(let x=0;x<=840;x+=5)g.lineTo(x,255+i*75+58*Math.cos(x/76+i*7)+30*Math.sin(x/98));g.lineTo(840,600);g.fill()}
   return canvas.toDataURL('image/jpeg')
 });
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
   if(req.method()==='GET'&&path==='/api/vault/study-image'&&url.searchParams.get('name')===file){
    return route.fulfill({json:{ok:true,image}})
   }
  }
  if(req.method()!=='GET')writes.push(req.method()+' '+path);
  issues.push(req.method()+' '+path);return route.abort()
 });
 const shot=async name=>{
  if(!process.env.MS_MAC_SHOTS)return;
  await page.mouse.move(1,1);await page.waitForTimeout(350);
  await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-world-'+name+'.png')})
 };
 const tap=el=>phone?el.tap():el.click();
 const pills=page.locator('.dcHeader [data-act=pillars],.liveDock [data-act=pillars]').filter({visible:true}).first();
 const gallery=page.locator('#briefRow'),world=page.locator('dialog.msWorld[open]');
 const card=page.locator('dialog.worldCard[open]');
 let step='original glass gallery';
 try{
  await page.clock.setFixedTime(new Date(today+'T09:15:00+08:00'));
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  await tap(pills);
  await gallery.locator('.brNow[data-card="2"]').waitFor({state:'attached'});
  assert.equal(await gallery.locator('.brPlate').count(),12);
  assert.equal(await page.locator('#brWorld, .msWorld').count(),0);
  await shot('original');
  const order=process.env.ONLY?process.env.ONLY.split(',').map(Number):[2,0,3,8,4,1,6,7,9,10,11,5];
  for(const n of order){
   const name=names[n],sheet=page.locator('.psSheet[data-pillar="'+n+'"]');
   step=name+' via card';
   await tap(gallery.locator('[data-dot="'+n+'"]'));
   await tap(gallery.locator('#brView').filter({hasText:name}));
   if(n===5){
    const study=sheet.locator('.stWalk[data-position="0"]');
    await tap(study.locator('.stInspect').filter({hasText:'Field workshop'}));
    const detail=page.locator('dialog.stCard[open]');
    await detail.locator('.stDetail img').waitFor();
    assert.match(await detail.innerText(),/landscape composition/);
    await shot('memory');
    await tap(detail.locator('[aria-label="Close details"]'));
    await tap(study.locator('.stReturn'));
   }else{
    const enter=sheet.locator('.psVisit');await enter.waitFor();
    if(n===2||n===3)await shot('desk-'+name);
    await tap(enter);
    step='inside '+name;
    const view=world.locator(n===0?'.snView':'.msLens');
    await view.waitFor();assert.equal(await world.getAttribute('data-pillar'),String(n));
    await page.waitForTimeout(n?210:700);await shot(name);
    if(n===0){
     await view.press('ArrowLeft');await tap(world.locator('.snBack'));
    }else{
     if(n===2||n===3){
      await view.press('ArrowLeft');await view.press('Home');
      await page.waitForTimeout(240);
      const center={position:{x:Math.floor(width/2),y:Math.floor(height/2)}};
      if(phone)await view.tap(center);else await view.click(center);
      await page.waitForTimeout(200);
      await card.waitFor();await tap(card.locator('.worldClose'));
     }
     await tap(world.locator('.msRead'));
     await card.filter({hasText:name}).waitFor();
     if(n===2)await shot('briefing');
     assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Details too wide');
     if(n===3||n===4||n===8)await tap(card.locator('.worldEnter'));
     else{
      await tap(card.locator('.worldClose'));await tap(world.locator('header button').first())
     }
    }
    await world.waitFor({state:'hidden'});await sheet.waitFor();
    if(n===3)await sheet.locator('.timePlanner .tpGrid').waitFor();
    step='back from '+name;await tap(sheet.locator('[data-act=brief-back]'));
   }
   await gallery.locator('.brNow[data-card="'+n+'"]').waitFor({state:'attached'});
   assert.equal(await page.locator('.msWorld').count(),0);
   assert.equal(await gallery.locator('.brPlate').count(),12);
   console.log('PASS',width,name,'card, room, dashboard, gallery')
  }
  step='direct request for Faith';
  await tap(gallery.locator('#brDone'));await gallery.waitFor({state:'hidden'});
  const prompt=page.locator('#dcInput');await prompt.fill('Bring me to my sanctuary');
  if(phone)await tap(page.locator('#dcSend'));else await prompt.press('Enter');
  await world.locator('.snView').waitFor();await tap(world.locator('.snReflect'));
  await page.locator('.psSheet[data-pillar="0"]').waitFor();
  assert.deepEqual(writes,[]);assert.deepEqual(issues,[]);
  console.log('PASS',width,'direct visit, Faith reflection, no writes or JavaScript errors')
 }catch(err){
  console.error(width,step,err.message,issues,(await page.locator('body').innerText({timeout:2000}).catch(()=>'')).slice(-1100));
  await shot('error').catch(()=>{});throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 if(!process.env.MS_PHONE_ONLY)await check(browser,false);
 if(!process.env.MS_DESKTOP_ONLY)await check(browser,true)
}finally{await browser.close()}
