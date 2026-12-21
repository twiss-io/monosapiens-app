// Run after node planning/day/build.mjs --connected --release. Uses no live vault.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--enable-unsafe-swiftshader','--disable-background-networking','--mute-audio','--force-color-profile=srgb']});
try{
const body=read(new URL('../release-review/Monosapiens-Connected.html',import.meta.url));
const labels=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=labels.map((title,i)=>({title,id:String(i+1).padStart(2,'0'),answered:0,total:5,pct:0}));
const api={
 '/api/life':{person:{alias:'Jeremy',timezone:'Asia/Singapore'},pillars,activity:[],today:'2026-12-21'},
 '/api/calendar':{connected:false,events:[]},
 '/api/vault/tasks':{tasks:[]},
 '/api/vault/people':{people:[]},
 '/api/chat/approvals':{approvals:[]},
};
for(const [width,height,reduced] of [[1440,900,false],[390,844,false],[320,710,true]]){
 const phone=width<980,errors=[];
 const page=await browser.newPage({viewport:{width,height},isMobile:phone,hasTouch:phone,colorScheme:'dark',reducedMotion:reduced?'reduce':'no-preference',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.text().includes('Static engraving'))errors.push(m.text())});
 await page.route('**/*',route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(req.method()==='GET'){
   if(path==='/hud/cockpit/')return route.fulfill({contentType:'text/html;charset=utf-8',body});
   if(path==='/favicon.ico')return route.fulfill({status:204});
   if(path.startsWith('/api/'))return route.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...(api[path]||{entities:[],numbers:{},notes:[]})}});
  }
  errors.push('Unexpected request '+req.method()+' '+path);
  return route.abort();
 });
 await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
 await page.addInitScript(()=>{window.monosapiensNative=true; localStorage.setItem('monosapiens.arrival.v1','seen')});
 await page.goto('https://cockpit.invalid/hud/cockpit/');
 await page.waitForTimeout(reduced?750:2700);
 assert.deepEqual(errors,[]);
 const snap=async name=>{
  if(process.argv.includes('--screenshots'))await page.screenshot({path:'planning/release-review/orbit-'+width+'-'+name+'.png'});
 };
 await snap('overview');
 assert(await page.locator('#orbit button').evaluateAll(els=>els.every(b=>{
  b.classList.add('cmActive','dayFocus');
  const clean=[b,b.querySelector('.gem'),b.querySelector('ms-art')].every(el=>{
   const cs=getComputedStyle(el);
   return cs.boxShadow==='none'&&!cs.filter.includes('drop-shadow')&&!cs.filter.includes('blur(')
  })&&getComputedStyle(b.querySelector('ms-art')).filter.includes('orbitInk');
  b.classList.remove('cmActive','dayFocus');
  return clean
 })));
 const states=()=>page.locator('#orbit button').evaluateAll(pins=>pins.map((el,n)=>{
  const box=el.getBoundingClientRect(),x=box.x+box.width/2,y=box.y+box.height/2,art=el.querySelector('ms-art');
  return {hit:el.contains(document.elementFromPoint(x,y)),x,y,button:Math.min(box.width,box.height),size:el.querySelector('.gem').getBoundingClientRect().width,a:Number(getComputedStyle(el).opacity),n:Number(art.dataset.n),key:el.dataset.act,aria:el.getAttribute('aria-label'),sameArt:art.querySelector('img').src===window.pictures.signatures[n],pixels:art.querySelector('canvas')?.toDataURL()};
 }));
 if(!reduced)await page.waitForFunction(()=>document.querySelectorAll('#orbit ms-art canvas').length===12);
 const first=await states();await page.waitForTimeout(800);const end=await states();
 assert.equal(first.length,12);
 assert.equal(end.length,12);
 for(const [n,v] of first.entries()){
  assert.equal(v.n,n);assert.equal(v.key,'pillar-'+n);assert.equal(v.aria,labels[n]);assert(v.sameArt);assert(v.hit&&v.button>=47.99);
  if(reduced)assert(!v.pixels);else assert(v.pixels&&end[n].pixels&&v.pixels!==end[n].pixels,'Static '+labels[n]);
 }
 const sorted=first.toSorted((a,b)=>a.size-b.size),far=sorted[0],near=sorted.at(-1);
 assert(near.size>=1.6*far.size&&far.a>0&&near.a>far.a);
 const drift=Math.max(...first.map((v,n)=>Math.hypot(v.x-end[n].x,v.y-end[n].y)));
 assert(reduced?drift<.1:drift>.25);
 const pin=end[far.n];
 if(phone)await page.touchscreen.tap(pin.x,pin.y);else await page.mouse.click(pin.x,pin.y);
 await page.locator('.psSheet[data-pillar="'+far.n+'"] .psScene ms-art[data-n="'+far.n+'"]').waitFor();
 await page.waitForTimeout(900);
 await page.locator('#dialog .sheetTop [data-act="close"]').click();
 await page.locator('.dcHeader [data-act="pillars"],.liveDock [data-act="pillars"]').filter({visible:true}).first().click();
 await page.locator('.brNow ms-art').waitFor();await page.waitForTimeout(1550);
 await snap('gallery');
 const cards=await page.locator('.brPlate').evaluateAll(cards=>cards.map((el,n)=>Number(el.querySelector('ms-art').dataset.n)===n&&el.querySelector('ms-art img').src===window.pictures.signatures[n]&&!el.querySelector('.brTop svg')));
 assert.equal(cards.length,12);assert(cards.every(Boolean));
 await page.locator('#brDone').click();await page.waitForTimeout(900);
 assert.deepEqual(await page.locator('.dcTools button:visible').evaluateAll(buttons=>buttons.map(b=>b.dataset.act)),['tools-all','personal']);
 await page.locator('.dcTools .cmSwitch').click();
 const motion=page.locator('.personalSpace [data-motion]');
 assert.equal(await motion.isVisible(),reduced);
 if(reduced){
  await motion.click();
  assert.equal(await motion.getAttribute('aria-checked'),'true');
  await page.locator('.personalSpace button[data-act=close]').click();
  await page.waitForFunction(()=>document.querySelectorAll('#orbit ms-art canvas').length===12);
  assert((await states()).every(v=>v.pixels));
 }
 assert.deepEqual(errors,[]);console.log(width+'x'+height,'all 12 orbit symbols and gallery engravings matched,',reduced?'reduced motion and opt-in passed':'motion and hit targets passed');await page.close();
}
}finally{await browser.close()}
