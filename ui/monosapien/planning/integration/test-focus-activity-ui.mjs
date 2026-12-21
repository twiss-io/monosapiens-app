// Synthetic, in-memory API only. All browser requests are intercepted.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const read=name=>readFile(new URL('../day/'+name,import.meta.url),'utf8');
const js=async name=>stripTypeScriptTypes(await read(name+'.ts'));
const src=[await js('focusPatterns'),(await js('focusActivity')).replace("import {aggregateRecommendation} from './focusPatterns';",''),
 await js('coachFocus'),'Object.assign(window,{mountFocus,mountFocusActivity,mountFocusOptIn,recommendedFocus});'].join('\n');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:320,height:650},serviceWorkers:'block'});
 page.setDefaultTimeout(4500);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{
  if(r.request().url()==='https://timer.invalid/')return r.fulfill({contentType:'text/html',
   body:'<main id="timer"></main><section class="jrFocus"></section>'});
  errors.push(r.request().url());return r.abort()
 });
 await page.goto('https://timer.invalid/');
 await page.addStyleTag({content:await read('coachFocus.css')});
 await page.addScriptTag({type:'module',content:src});
 await page.waitForFunction(()=>!!window.mountFocus);
 const logs=()=>page.evaluate(()=>window.logs);
 const click=name=>page.getByRole('button',{name,exact:true}).click();
 await page.evaluate(()=>{
  const data=window.data={enabled:false,active:false,sessionId:'',picking:0,remaining:0,records:[]};
  window.logs=[];
  const api=async(path,method='GET',body)=>{
   if(path!=='/api/native/focus-activity'||method!==(body?'POST':'GET'))throw Error('Unexpected API');
   window.logs.push(body?.action||'get');
   if(body?.action==='enable')data.enabled=true;
   if(body?.action==='start'){
    if(!data.enabled||data.active||!body.consent||body.day!=='2026-12-21'||body.time!=='09:00'||
      !body.sessionId||![24,25].includes(body.minutes))throw Error('Invalid start');
    Object.assign(data,{active:true,picking:8,remaining:body.minutes*60,sessionId:body.sessionId});
    if(window.delay)await new Promise(resolve=>window.release=resolve)
   }
   if(body?.action==='stop'&&body.sessionId===data.sessionId)Object.assign(data,{active:false,picking:0,remaining:0,sessionId:''});
   if(body?.action==='disable')Object.assign(data,{enabled:false,active:false,sessionId:'',records:[]});
   return structuredClone(data)
  };
  const ctx=window.ctx={api,local:()=>true,today:()=>'2026-12-21'};
  const host=document.querySelector('.jrFocus');
  window.mountFocusOptIn(host,{...ctx,local:()=>false})();
  window.opt=()=>window.mountFocusOptIn(host,ctx);
  window.dispose=window.mountFocus(document.querySelector('#timer'),25,()=>{},
   (root,notify)=>window.mountFocusActivity(root,ctx,()=>'09:00',notify));
  window.recommend=()=>window.recommendedFocus(api,ctx.today())
 });
 assert.deepEqual(await logs(),[]);
 await page.evaluate(()=>{window.unmount=window.opt()});
 await click('Enable on this PC');
 assert.deepEqual(await logs(),['get','enable']);
 assert.equal(await page.evaluate(()=>window.recommend()),null);
 await page.evaluate(()=>{
  window.unmount();
  window.data.records=[18,19,20].map(day=>({day:'2026-12-'+day,time:'09:00',minutes:25,active:22,away:3,switches:1,finished:true}));
 });
 assert.equal((await page.evaluate(()=>window.recommend())).window,'Morning');
 const summary=page.locator('summary');
 await summary.click();
 await page.locator('.scActivityInsight').filter({hasText:'Across 3 days'}).waitFor();
 assert(!(await logs()).includes('start'));
 assert(await page.locator('.scActivity').evaluate(el=>el.scrollWidth<=el.clientWidth));
 await click('Start timer + app timing');
 await page.getByText('Switch to your work app now.').waitFor();
 await click('Pause');await click('Resume + app timing');
 await summary.click();
 await page.waitForFunction(()=>!window.data.active);
 await summary.click();await click('Resume + app timing');await click('End');
 assert.deepEqual((await logs()).slice(-6),['start','stop','start','stop','start','stop']);
 await click('Discard');await click('Start timer + app timing');await click('Stop app timing');
 await page.getByRole('button',{name:'Pause'}).waitFor();
 page.once('dialog',d=>d.accept());await click('Turn off & erase');
 assert.equal(await page.evaluate(()=>window.data.records.length),0);
 assert.equal(await page.evaluate(()=>window.recommend()),null);
 await click('End');await click('Discard');await click('Start timer');
 assert(!(await page.evaluate(()=>window.data.active)));
 await click('Pause');await click('Enable on this PC');
 await page.evaluate(()=>{window.delay=true});
 await click('Resume + app timing');
 await page.evaluate(()=>{window.dispose();window.release()});
 assert.deepEqual((await logs()).slice(-3),['enable','start','stop']);
 assert(!(await page.evaluate(()=>window.data.active)));
 assert.deepEqual(errors,[]);
 console.log('PASS local opt-in, consent, recommendations, pause, collapse, finish, erase and close during start')
}finally{await browser.close()}
