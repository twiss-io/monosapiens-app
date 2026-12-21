// Synthetic clock and visibility events only. No account, server or device APIs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {join} from 'node:path';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const read=name=>readFile(new URL('../day/'+name,import.meta.url),'utf8');
const js=stripTypeScriptTypes(await read('coachFocus.ts'));
const css=await read('coach.css')+await read('coachFocus.css');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{
 const events=[];
 for(const width of [260,344,450]){
  const page=await browser.newPage({viewport:{width:width+32,height:400},reducedMotion:'reduce',serviceWorkers:'block'});
  page.on('pageerror',e=>events.push(e.message));
  await page.route('**/*',r=>{events.push(r.request().url());return r.abort()});
  await page.setContent('<style>body{margin:16px;background:#101012;color:white;font:14px system-ui}'+css+
   '</style><main id="dialog"><section class="coachSheet"><div class="sc"><div id="timer"></div></div></section></main>');
  await page.addScriptTag({type:'module',content:js+'\nwindow.mountFocus=mountFocus;'});
  await page.waitForFunction(()=>!!window.mountFocus);
  await page.evaluate(()=>{
   let now=0,serial=0,hidden=false;
   Object.defineProperty(document,'hidden',{get:()=>hidden});
   Object.defineProperty(performance,'now',{value:()=>now});
   const pending=new Map();
   window.setTimeout=(fn,delay)=>{pending.set(++serial,{fn,at:now+delay});return serial};
   window.clearTimeout=id=>pending.delete(id);
   window.simulate=(ms,next)=>{
    now+=ms;
    if(next!=null){hidden=next;document.dispatchEvent(new Event('visibilitychange'))}
    for(const [id,{fn,at}] of pending)if(at<=now){pending.delete(id);fn()}
    return pending.size
   };
   window.reviews=[];
   window.dispose=window.mountFocus(document.querySelector('#timer'),1,note=>window.reviews.push(note))
  });
  const advance=(ms,visible)=>page.evaluate(([ms,next])=>window.simulate(ms,next),[ms,visible===undefined?null:!visible]);
  const clock=()=>page.locator('.sc-focusClock').textContent();
  const stats=()=>page.locator('.sc-focusStats b').allTextContents();
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const dirty=async()=>!!(await page.locator('.sc-focus[data-session]').count());
  assert(!await dirty());
  assert.equal(await advance(6000),0);
  await page.locator('summary').click();
  assert.equal(await advance(1000,false),0);
  assert.equal(await advance(1000,true),0);
  assert.equal(await clock(),'01:00');
  await click('Start timer');
  assert.equal(await advance(6000),1);
  assert.equal(await advance(4000,false),0);
  assert.equal(await advance(8000,true),1);
  assert.deepEqual(await stats(),['00:10','00:08']);
  assert.equal(await clock(),'00:42');
  assert(await dirty());
  assert(await page.locator('.sc-focus').evaluate(n=>n.scrollWidth<=n.clientWidth));
  if(process.argv[2])await page.screenshot({path:join(process.argv[2],'focus-'+width+'.png')});
  await click('Pause');
  assert.equal(await advance(90_000,false),0);
  assert.equal(await advance(120_000,true),0);
  assert.deepEqual(await stats(),['00:10','00:08']);
  await click('Resume');await advance(2000);
  await click('End');
  assert.equal(await clock(),'00:20');
  assert.equal(await advance(60_000),0);
  assert.deepEqual(await page.evaluate(()=>window.reviews),[]);
  await click('Review');
  assert.deepEqual(await page.evaluate(()=>window.reviews),['Focus session of 20 sec. Tab visible for 12 sec, hidden for 8 sec.']);
  await click('Discard');
  assert(!await dirty());
  await click('Start timer');
  assert.equal(await advance(16000,false),0);
  assert.equal(await advance(120_000,true),0);
  assert.deepEqual(await stats(),['00:16','00:44']);
  assert.equal(await clock(),'01:00');
  await click('Discard');await click('Start timer');
  assert.equal(await advance(60000),0);
  assert.deepEqual(await stats(),['01:00','00:00']);
  await click('Discard');await click('Start timer');
  await page.evaluate(()=>{window.dispose();window.dispose()});
  assert.equal(await advance(5000),0);
  assert.equal(await advance(5000,false),0);
  assert.equal(await advance(5000,true),0);
  assert.equal(await page.locator('details').count(),0);
  await page.close();
 }
 assert.deepEqual(events,[]);
 console.log('PASS focus opt-in, tab visibility, pause, end, review, automatic stop, discard and disposal at 260, 344 and 450px')
}finally{await browser.close()}
