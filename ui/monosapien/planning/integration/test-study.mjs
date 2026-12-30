// Full Learning room against a private, in-memory vault. No real photos or writes.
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
 const api=vault(),issues=[],posts=[],writes=[];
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
 let failOnce=true;const images=new Map();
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
   if(req.method()==='POST'&&path==='/api/vault/upload'){
    const name=url.searchParams.get('name');assert.match(name,/^study-[0-9a-f]{32}\.jpg$/);
    const bytes=req.postDataBuffer();assert.ok(bytes.length<=1048576);assert.equal(bytes.readUInt16BE(0),0xffd8);
    images.set(name,'data:image/jpeg;base64,'+bytes.toString('base64'));
    return route.fulfill({json:{ok:true,path:'inbox/files/'+name}})
   }
   if(req.method()==='GET'&&path==='/api/vault/study-image'){
    return route.fulfill({json:{ok:true,image:images.get(url.searchParams.get('name'))}})
   }
   if(req.method()==='POST'&&path==='/api/vault/notes'){
    const sent=req.postDataJSON();posts.push(sent);
    if(failOnce&&sent.folder===pillars[5].folder){
     failOnce=false;
     return route.fulfill({status:409,json:{ok:false,message:'Changed in another window'}})
    }
    const {folder,title}=sent;
    const record=api['/api/vault/pillars/'+folder];
    if(!record){issues.push('Unknown note folder '+folder);return route.abort()}
    const id=folder+'/entry-'+(writes.length+1);
    writes.push(sent);record.notes.push({id,title});api['/api/vault/notes/'+id]={id,...sent};
    return route.fulfill({json:{ok:true,id}})
   }
  }
  issues.push(req.method()+' '+path);return route.abort()
 });
 const shot=async name=>{
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-action-'+name+'.png')})
 };
 const tap=el=>phone?el.tap():el.click();
 const gallery=page.locator('#briefRow');
 const focus=async n=>{
  await gallery.locator('.brNow[data-card="'+n+'"]').waitFor({state:'attached'});
  await gallery.locator('#brView').filter({hasText:names[n]}).waitFor()
 };
 let step='start';
 try{
  await page.clock.setFixedTime(new Date(today+'T09:15:00+08:00'));
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  await tap(page.locator('.dcHeader [data-act=pillars],.liveDock [data-act=pillars]').filter({visible:true}).first());
  await focus(2);
  assert.equal(await gallery.locator('.brPlate').count(),12);
  const open=async()=>{
   await tap(gallery.locator('[data-dot="5"]'));await focus(5);await tap(gallery.locator('#brView'));await page.locator('.stShell').waitFor()
  };
  await open();
  const room=page.locator('.stRoom'),card=page.locator('.stCard'),shelf=room.locator('.stShelf');
  const close=async()=>{await tap(card.locator('[aria-label="Close details"]'));await card.waitFor({state:'hidden'})};
  const hall=page.locator('.stWalk');
  await page.locator('.stWalk[data-position="0"]').waitFor({timeout:3000});
  await page.waitForTimeout(650);await shot('study-empty');
  await tap(hall.locator('.stDesk'));
  assert.equal(await shelf.locator('button').count(),3);
  await tap(shelf.locator('.stPrint'));
  const png=await page.evaluate(()=>{
   const canvas=document.createElement('canvas');canvas.width=840;canvas.height=600;
   const g=canvas.getContext('2d'),gradient=g.createLinearGradient(0,0,0,600);
   gradient.addColorStop(0,'#426a81');gradient.addColorStop(.52,'#ffc087');gradient.addColorStop(1,'#2b5357');
   g.fillStyle=gradient;g.fillRect(0,0,840,600);g.fillStyle='#ffe9b3';g.beginPath();g.arc(526,230,86,0,Math.PI*2);g.fill();
   for(let i=0;i<4;i++){g.fillStyle=['#9a6657','#6e514b','#373d42','#142832'][i];g.beginPath();g.moveTo(0,600);
    for(let x=0;x<=840;x+=5)g.lineTo(x,255+i*75+58*Math.cos(x/76+i*7)+30*Math.sin(x/98));g.lineTo(840,600);g.fill()}
   return canvas.toDataURL().split(',')[1]
  });
  await card.locator('[name=photo]').setInputFiles({name:'Sample.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  const save=async(title,when)=>{
   await card.locator('[name=title]').fill(title);
   await card.locator('[name=date]').fill(when);
   await card.locator('[name=reflection]').fill('I asked for feedback before the presentation.');
   await tap(card.locator('.stSave'))
  };
  step='first save fails';
  await save('Field workshop','2026-07-13');
  await card.locator('[role=status]').filter({hasText:'retry'}).waitFor();
  await tap(card.locator('.stSave'));await card.waitFor({state:'hidden'});
  assert.equal(images.size,1);await shelf.locator('.stPrint[data-photo=ready]').waitFor();
  for(const [type,title,date] of [['Certificate','Design leadership','2026-11-04'],['Reflection','The art of listening','2026-03-12'],['Reflection','Last year’s goal','2025-11-17']]){
   step=title;await tap(room.locator('.stAdd'));await card.locator('[name=kind]').selectOption(type);
   await save(title,date);await card.waitFor({state:'hidden'})
  }
  step='reload';
  await tap(page.locator('.psSheet [data-act=brief-back]'));await focus(5);await open();
  await shelf.locator('.stPrint[data-photo=ready]').waitFor();
  step='turn, inspect and return';
  const facing=i=>page.locator('.stWalk[data-position="'+i+'"]').waitFor();
  await facing(0);await page.waitForTimeout(800);await shot('room');
  await tap(hall.locator('[aria-label="Turn right"]'));await facing(1);
  await tap(hall.locator('.stInspect'));await card.locator('img').waitFor();
  await close();await facing(1);
  await hall.press('ArrowLeft');await facing(0);
  const canvas=hall.locator('canvas.stModels');
  const point={x:Math.round(width/2),y:Math.round(height*.45)};
  if(phone)await canvas.tap({position:point});else await canvas.click({position:point});
  await card.locator('.stDetail h2').filter({hasText:'Design leadership'}).waitFor();
  await page.waitForTimeout(200);await shot('room-detail');await close();
  assert.equal(await hall.evaluate(el=>Math.round(el.getBoundingClientRect().top)),0,'Dialog scrolled the gallery');
  step='manual pan';
  if(phone){
   const session=await page.context().newCDPSession(page);
   const touch=(type,x)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:point.y}]:[]});
   await touch('touchStart',width*.75);await touch('touchMove',width*.52);
   await touch('touchMove',width*.28);await touch('touchEnd');await session.detach()
  }else{
   await page.mouse.move(width*.7,point.y);await page.mouse.down();
   await page.mouse.move(width*.3,point.y,{steps:5});await page.mouse.up()
  }
  await facing(1);
  step='guided tour';
  await tap(hall.locator('.stPlay'));await facing(2);
  await tap(hall.locator('.stPlay'));assert.equal(await hall.locator('.stPlay').getAttribute('aria-pressed'),'false');
  await tap(hall.locator('.stDesk'));
  const years=room.locator('.stBar select');await years.selectOption('2026');
  await shelf.locator('.stPrint[data-photo=ready]').waitFor();await page.waitForTimeout(220);
  assert.equal(await room.evaluate(el=>el.scrollWidth-el.clientWidth),0);
  await shot('study');
  assert.equal(await room.locator('.stPiece').count(),3);
  assert.equal(await room.locator('.stName').evaluateAll(nodes=>nodes.every(n=>n.getBoundingClientRect().bottom<=n.closest('.stPiece').getBoundingClientRect().bottom+1)),true,'Gallery labels clipped');
  await tap(shelf.locator('.stFrame'));await card.locator('p').filter({hasText:'feedback'}).waitFor();
  await page.keyboard.press('Escape');await card.waitFor({state:'hidden'});
  assert.equal(await years.inputValue(),'2026');
  await tap(shelf.locator('.stPrint'));
  await card.locator('img').waitFor();await shot('memory');await close();
  const find=room.locator('[type=search]');await find.fill('listen');assert.equal(await shelf.locator('button').count(),1);
  await find.fill('');await years.selectOption('2025');assert.match(await shelf.innerText(),/Last year/);
  await tap(room.locator('.stEnter'));await facing(0);await hall.locator('.stInspect').filter({hasText:'Last year'}).waitFor();
  assert.equal(await hall.locator('.stPlay').isVisible(),false);
  await tap(hall.locator('.stDesk'));
  await tap(room.locator('.stAdd'));await card.locator('[name=title]').fill('Unfinished');await page.keyboard.press('Escape');
  await tap(card.getByRole('button',{name:'Keep editing'}));assert.equal(await card.locator('[name=title]').inputValue(),'Unfinished');
  await page.keyboard.press('Escape');await tap(card.getByRole('button',{name:'Discard'}));
  step='back to gallery';
  await tap(room.locator('.stEnter'));await facing(0);await tap(hall.locator('.stReturn'));await focus(5);
  await hall.waitFor({state:'detached'});
  assert.equal(writes.length,4);assert.deepEqual(issues,[]);
  console.log('PASS',width,'study empty, photo, failed save and retry, certificate, reflection, reload, year, search, overlays, draft protection, 3D turning, canvas picking, tour, pause, exit')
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
