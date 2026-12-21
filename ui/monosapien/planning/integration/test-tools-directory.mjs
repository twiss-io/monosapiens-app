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
for(const [width,height,local] of [[1338,841,true],[390,844,false],[320,620,false],[1024,680,true]]){
 const phone=width<500;
 const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,reducedMotion:'reduce',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
 const api={'/api/life':{person:{alias:'Jeremy',timezone:'Asia/Singapore'},chatModels:{typing:'gpt-6.3-astra',voice:'gpt-6.3-astra'},pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0})),activity:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},'/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}};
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
 const open=()=>page.locator('.dcHeader [data-act="tools-all"]').click();
 await open();
 const sheet=page.locator('.sheet.liveTools'),search=sheet.getByRole('searchbox'),results=sheet.locator('.ltResults');
 await sheet.waitFor();
 await page.evaluate(()=>document.fonts.ready);
 await sheet.screenshot({path:join(dir,'tools-'+width+'.png'),animations:'disabled'});
 const fits=async()=>assert(await sheet.evaluate(n=>n.scrollWidth<=n.clientWidth+2),'Directory overflows at '+width);
 await fits();
 assert.equal(await sheet.locator('.ltEveryday button:visible').count(),6);
 assert.equal(await sheet.locator('.ltTile:visible').count(),9);
 assert(await sheet.locator('.ltCoach[data-act="coach"]').isVisible());
 assert.equal(await sheet.locator('.ltOriginal').count(),Number(local));
 assert.equal(await sheet.locator('button[data-act="devices"]').count(),Number(local));
 assert.equal(await sheet.locator('button[data-act="queue"]').count(),Number(local));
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
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('All tools passed',width,height,local?'local':'remote');
}
}finally{await browser.close()}
