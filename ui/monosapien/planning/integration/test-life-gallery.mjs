// Built connected client, deterministic vault replies. No production requests or writes.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://gallery.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:1,total:3,pct:33,parts:{card:33}}
});
const api={
 '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},today:'2026-12-21',pillars,activity:[]},
 '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
 '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
 '/api/vault/doc/current-season':{version:'s1',body:''},'/api/vault/doc/north-star':{version:'n1',body:''},
 '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
 '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},
 '/api/pillars/measures':{}
};
const title=n=>n===2?'Waterfront walk before breakfast':n===11?'Grandmother’s handwritten recipes':'Filed in '+names[n];
for(const [n,{id,folder}] of pillars.entries()){
 api['/api/pillars/'+id]={entities:[],links:[],numbers:{}};
 api['/api/vault/pillars/'+folder]={id:folder,version:'v1',notes:[{title:title(n),id:'record-'+id}]}
}

async function check(browser,width,height,reduced){
 const phone=width<600,issues=[],reads=[];
 const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block',
  reducedMotion:reduced?'reduce':'no-preference',timezoneId:'Asia/Singapore'});
 page.setDefaultTimeout(15000);
 page.on('pageerror',err=>issues.push(err.message));
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(req.method()==='GET'&&url.origin===origin){
   if(path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(path==='/favicon.ico')return route.fulfill({status:204});
   if(api[path]){
    reads.push(path);
    return route.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...api[path]}})
   }
  }
  issues.push(req.method()+' '+path);return route.abort()
 });
 await page.addInitScript(()=>{
  window.monosapiensNative=true;
  localStorage.setItem('monosapiens.arrival.v1','seen');
  localStorage.setItem('ms.interaction.speak','off')
 });
 const tap=locator=>phone?locator.tap():locator.click();
 const gallery=page.locator('#briefRow');
 const focus=async n=>{
  await gallery.locator('.brNow[data-card="'+n+'"]').waitFor({state:'attached'});
  await gallery.locator('#brView').filter({hasText:names[n]}).waitFor();
  if(!reduced)await page.locator('#briefRow.brWorld:not(.brWorldInside)').waitFor()
 };
 const opened=async n=>{
  const sheet=page.locator('.psSheet[data-pillar="'+n+'"]');
  await sheet.locator('[data-act="rec-note-record-'+pillars[n].id+'"]').filter({hasText:title(n)}).first().waitFor();
  assert(reads.includes('/api/pillars/'+pillars[n].id));
  assert(reads.includes('/api/vault/pillars/'+pillars[n].folder));
  if(!reduced)await page.locator('#briefRow.brWorldInside').waitFor({state:'attached'});
  assert.equal(await page.locator('.psSheet.psPreview').count(),0)
 };
 try{
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  await tap(page.locator('.dcHeader [data-act=pillars],.liveDock [data-act=pillars]').filter({visible:true}).first());
  await focus(2);
  assert.equal(await gallery.locator('.brPlate').count(),12);
  if(reduced)assert.equal(await page.locator('#briefRow.brWorld').count(),0);
  else await page.waitForFunction(()=>[...document.querySelectorAll('#briefRow.brWorld canvas')].some(canvas=>
   !canvas.closest('ms-art')&&canvas.clientWidth>innerWidth*.65&&canvas.clientHeight>innerHeight*.5&&
   canvas.getContext('webgl2')?.isContextLost()===false));
  assert(!reads.some(p=>/^\/api\/(pillars\/\d|vault\/pillars\/)/.test(p)),'Browsing fetched private records');
  await tap(gallery.locator(phone?'[data-dot="3"]':'[data-turn="1"]'));await focus(3);
  if(phone)await tap(gallery.locator('[data-dot="2"]'));
  else await page.keyboard.press('ArrowLeft');
  await focus(2);
  await tap(gallery.locator(phone?'#brView':'.brNow'));
  await opened(2);
  const layouts=page.locator('.psSheet .psLayouts');
  for(const [mode,panel] of [['goals','psGoal'],['activity','psActivity'],['default','psFocus']]){
   const option=layouts.locator('[data-layout-mode='+mode+']');
   await tap(option);
   assert.equal(await option.getAttribute('aria-pressed'),'true');
   await page.locator('.psSheet .psLayouts + .'+panel).waitFor();
   assert.equal(await layouts.evaluate(el=>el.scrollWidth>el.clientWidth+1),false,'Layout options clipped');
  }
  await tap(page.locator('.psSheet [data-act=brief-back]'));
  await focus(2);
  await page.locator('#dialog').waitFor({state:'hidden'});
  if(reduced){
   await gallery.locator('.galleryTour').waitFor();
   for(const [n,name] of names.entries()){
    await tap(gallery.locator('[data-dot="'+n+'"]'));await focus(n);
    await tap(gallery.locator('#brView'));await opened(n);
    await tap(page.locator('.psSheet [data-act=brief-back]'));await focus(n);
   }
   console.log('PASS all 12 real dashboard routes with isolated vault notes')
  }
  if(!phone){
   await page.keyboard.press('End');await focus(11);
   await page.keyboard.press('ArrowRight');await focus(0);
   await page.keyboard.press('ArrowLeft');await focus(11);
   await page.keyboard.press('Enter');await opened(11);
   await page.keyboard.press('Escape');await focus(11)
  }
  await tap(gallery.locator('#brDone'));
  await gallery.waitFor({state:'hidden'});
  assert.equal(await gallery.locator('canvas').count(),0,'Gallery retained its renderer after exit');
  if(!reduced){
   // The orbit keeps rotating. Wait out the return transition without freezing
   // its animation, then tap the actual screen position with room for drift.
   const point=await page.waitForFunction(()=>{
    const pin=document.querySelector('#orbit [data-act="pillar-4"]');
    if(!pin||pin.closest('[inert],.inBrief,[hidden]'))return false;
    for(let node=pin.parentElement;node;node=node.parentElement){
     if(node.getAnimations().some(a=>a.playState==='running'&&Number.isFinite(a.effect.getComputedTiming().endTime)))return false
    }
    const before=window.previousOrbitPoint;
    window.previousOrbitPoint=pin.getBoundingClientRect();
    if(!before)return false;
    const box=pin.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2;
    if(Math.hypot(box.x-before.x,box.y-before.y)>9)return false;
    if(![[0,0],[10,0],[-10,0],[0,10],[0,-10]].every(([dx,dy])=>pin.contains(document.elementFromPoint(x+dx,y+dy))))return false;
    return {x,y}
   });
   const {x,y}=await point.jsonValue();
   if(phone)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
   await opened(4);
   await tap(page.locator('.psSheet [data-act=brief-back]'));
   await focus(4)
  }
  if(!phone&&process.argv.slice(3).includes('--ritual')){
   const before=reads.length;
   await tap(gallery.locator('.galleryTour'));
   await tap(page.locator('#glide[data-interview=intro] #glExplore'));
   await page.locator('#phone[data-glide=memory]').waitFor();
   for(const [n,name] of names.entries()){
    const stop='#phone[data-glide="'+name.toLowerCase()+'"]';
    const visit=stop+' #glide .glVisit[data-pillar="'+n+'"]';
    await page.locator(stop+' #briefRow.brCeremony .brNow[data-card="'+n+'"]').waitFor({state:'attached',timeout:n===0?55000:20000});
    await page.locator(visit+'[data-phase="show"] .glTarget').waitFor({state:'visible',timeout:12000});
    assert.equal(await page.locator('.psSheet').count(),0,name+' opened a live dashboard');
    await page.locator(visit+'[data-phase="example"] .glExample').waitFor({state:'visible',timeout:12000});
    if(process.env.MS_MAC_SHOTS){
     await page.waitForTimeout(600);
     await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-ritual-'+name.toLowerCase()+'.png'),timeout:18000})
    }
    assert.equal(await page.locator('.psSheet').count(),0,name+' opened a live dashboard')
   }
   await page.locator('#phone[data-glide=return]').waitFor({timeout:20000});
   await page.locator('#glide').waitFor({state:'detached',timeout:20000});
   assert.deepEqual(reads.slice(before).filter(p=>/^\/api\/(pillars\/|entities\/|vault\/)/.test(p)),[],'Ritual fetched private records');
   console.log('PASS full ritual, all 12 interiors and examples in order without opening private records')
  }
  assert.deepEqual(issues,[]);
  console.log('PASS',width+'x'+height,reduced?'reduced motion':'3D gallery and orbit','vault notes, navigation, return and no writes')
 }catch(error){
  console.error(width,issues,await gallery.getAttribute('class'),(await page.locator('body').innerText()).slice(-400));
  throw error
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 await check(browser,320,720,true);
 await check(browser,1320,840,false);
 await check(browser,390,844,false)
}finally{await browser.close()}
