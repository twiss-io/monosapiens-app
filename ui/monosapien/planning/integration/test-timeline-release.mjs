// Run from the repo root after building the isolated connected release candidate.
// node planning/integration/test-timeline-release.mjs [--screenshots]
import {chooseTool} from './choose-tool.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=new URL('../release-review/',import.meta.url);
const build=await readFile(new URL('Monosapiens-Connected.html',dir));
const origin='https://timeline.invalid',home=origin+'/hud/cockpit/';
const previous='2026-12-31',today='2027-01-01',next='2027-01-02',february='2027-02-14';
const instant='2026-12-31T22:15:00.000Z'; // Friday, January 1 at 06:15 in Singapore.
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>({title,id:String(n+1).padStart(2,'0'),answered:0,total:5,pct:0}));
const tasks=[
 {id:11,text:'Choose a theme for January',tags:['on-'+today]},
 {id:12,text:'Review the year in photos',tags:['on-'+previous]},
 {id:13,text:'Plan the weekend hike',due:next,tags:[]},
 {id:14,text:'Pick up flowers',tags:['on-'+february]}
];
const activity=[
 {kind:'checkin',ts:'2026-12-31T21:50:00Z',note:'A quiet start to the year',pillars:['01']},
 {kind:'note',ts:'2026-12-31T15:45:00Z',note:'Three things I am grateful for',pillars:['01']}
];
function event(id,title,start){
 return {id,title,start,end:new Date(Date.parse(start)+3600000).toISOString(),all_day:false};
}
const events=[
 event('walk','Sunrise walk by the bay','2026-12-31T23:00:00Z'),
 event('lunch','Lunch with family','2027-01-01T04:30:00Z'),
 event('sketch','Sketch the studio plans','2026-12-31T02:00:00Z'),
 event('dinner','Dinner at the gardens','2027-02-14T11:00:00Z'),
 event('late','Prepare the dinner menu','2027-02-13T11:00:00Z')
];
const records={
 '/api/life':{today:previous,person:{alias:'Jeremy',timezone:'Asia/Singapore'},activity,pillars},
 '/api/vault/tasks':{tasks},
 '/api/vault/people':{people:[]},
 '/api/chat/approvals':{approvals:[]}
};

const browser=await chromium.launch({channel:'chrome',headless:true,
 args:['--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio','--force-color-profile=srgb']});
try{
 for(const [width,height] of [[1440,900],[390,844],[320,710]]){
  const mobile=width<980,errors=[],requests=[];
  const delayed=Promise.withResolvers();
  const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,
   colorScheme:'dark',timezoneId:'UTC',locale:'en-GB',serviceWorkers:'block',reducedMotion:'no-preference'});
  try{
   const page=await context.newPage();
   page.setDefaultTimeout(9000);
   page.on('pageerror',err=>errors.push(err.message));
   await context.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
   await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url());
    const respond=data=>route.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...data}});
    if(url.origin===origin&&request.method()==='GET'){
     if(url.pathname==='/hud/cockpit/')return route.fulfill({contentType:'text/html;charset=utf-8',body:build});
     if(url.pathname==='/favicon.ico')return route.fulfill({status:204});
     if(Object.hasOwn(records,url.pathname))return respond(records[url.pathname]);
     if(url.pathname==='/api/calendar'){
      const start=Date.parse(url.searchParams.get('start')),end=Date.parse(url.searchParams.get('end'));
      if(!Number.isFinite(start)||start%86400000!==16*3600000||end-start!==86400000){
       errors.push('Expected two Singapore midnights in '+url.search);
       return route.fulfill({status:400,json:{ok:false}});
      }
      const selected=new Date(start+8*3600000).toISOString().slice(0,10);
      requests.push(selected);
      if(selected==='2027-02-13')await delayed.promise;
      // Make navigation wait for a distinct server reply instead of rendering today's list twice.
      await delay(selected===previous?180:65);
      if(selected===next)return respond({connected:false,events:[]});
      return respond({connected:true,events:events.filter(e=>Date.parse(e.start)>=start&&Date.parse(e.start)<end)});
     }
    }
    errors.push('Unexpected request '+request.method()+' '+url.pathname);
    return route.abort();
   });
   await page.addInitScript(()=>{window.monosapiensNative=true;localStorage.setItem('monosapiens.arrival.v1','seen')});
   await page.clock.setFixedTime(new Date(instant));
   await page.goto(home);
   const footer=page.locator('#dcActivity');
   const open=()=>page.locator((mobile?'#date':'#dcActivity')+' [data-act="timeline"]').click();
   const panel=page.locator('#timelinePanel'),entries=panel.locator('#timelineEntries');
   const pick=label=>panel.locator('.dayPicker [aria-label="'+label+'"]').click();
   const close=async()=>{
    await page.locator('#dialog .sheetTop [data-act="close"]').click();
    await panel.waitFor({state:'hidden'});
   };
   async function expectDay(day){
    await panel.locator('.dayPicker [data-day="'+day+'"][aria-pressed="true"]').waitFor();
    if(day===today)await panel.locator('[data-day="'+today+'"][aria-current="date"]').waitFor();
    const rows=day===today?[events[0].title,events[1].title,tasks[0].text,activity[0].note]:
     day===previous?[events[2].title,tasks[1].text,activity[1].note]:
     day===february?[events[3].title,tasks[3].text]:[tasks[2].text];
    for(const row of rows)await entries.getByText(row,{exact:false}).first().waitFor();
    if(day===next)await panel.getByText(/disconnected|not connected|offline|calendar unavailable/i).first().waitFor();
    const text=await entries.innerText();
    for(const row of [...events.map(e=>e.title),...tasks.map(t=>t.text),...activity.map(a=>a.note)]){
     assert.equal(text.includes(row),rows.includes(row),day+' included the wrong items or missed '+row+'\n'+text);
    }
    if(day===today){
     assert.match(text,/07:00|7:00\s*am/i);
     assert.match(text,/05:50|5:50\s*am/i);
    }
    assert(requests.includes(day),'Missing calendar request for '+day);
    assert.deepEqual(errors,[]);
   }
   async function greeting(){
    const text=await page.locator('#hello').textContent();
    assert.match(text,/Good morning,\s*Jeremy/);
    assert.match(await page.locator('#date').textContent(),/Friday\s+1\s+January/i);
    assert.equal(await page.locator('#clock').textContent(),'06:15');
   }
   await page.locator('#events').getByText(events[0].title).first().waitFor({state:'attached'});
   await greeting();
   assert.equal(requests[0],today);
   if(!mobile){
    await footer.locator('[data-act="timeline-prev"]').click();
    await open();await expectDay(previous);await close();
    await footer.locator('[data-act="timeline-next"]').click();
    await open();await expectDay(today);await close();
    await footer.locator('[data-act="timeline-prev"]').click();
    await footer.locator('[data-act="timeline-today"]').click();
    await greeting();
   }
   await open();await expectDay(today);
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   await panel.evaluate(el=>Promise.all(el.closest('.sheet').getAnimations().map(a=>a.finished.catch(()=>{}))));
   if(process.argv.includes('--screenshots')){
    await page.screenshot({path:fileURLToPath(new URL('timeline-'+width+'.png',dir)),animations:'disabled'});
   }
   const bounds=await panel.evaluate(el=>{const box=el.getBoundingClientRect();
    return {left:box.left,right:box.right,viewport:innerWidth,scroll:el.scrollWidth,client:el.clientWidth}});
   assert(bounds.left>=-.5&&bounds.right<=bounds.viewport+.5&&bounds.scroll<=bounds.client+1,
    'Timeline extends outside the viewport '+JSON.stringify(bounds));
   await pick('Previous day');await expectDay(previous);
   await pick('Next day');await expectDay(today);
   await pick('Next day');await expectDay(next);
   await pick('Today');await expectDay(today);
   await pick('Choose month');
   if(process.argv.includes('--screenshots')){
    await page.screenshot({path:fileURLToPath(new URL('month-'+width+'.png',dir)),animations:'disabled'});
   }
   await pick('Previous month');
   await panel.locator('[data-day="2026-12-15"]').waitFor();
   await pick('Next month');await pick('Next month');
   await panel.locator('[data-day="'+february+'"]').click();
   await expectDay(february);
   await entries.getByText(events[3].title).click();
   await page.locator('#sheetTitle',{hasText:events[3].title}).waitFor();
   await page.locator('#dialog [data-act="timeline"]').click();
   await expectDay(february);
   // Release the older response only after returning to Today. It must
   // never replace today's entries or change the current selection.
   const late=url=>url.pathname==='/api/calendar'&&Date.parse(url.searchParams.get('start'))===Date.parse('2027-02-12T16:00:00Z');
   const pending=page.waitForRequest(req=>late(new URL(req.url())));
   await pick('Previous day');await pending;
   const finished=page.waitForResponse(res=>late(new URL(res.url())));
   await pick('Today');
   delayed.resolve();
   await (await finished).finished();
   await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
   await expectDay(today);
   await close();await greeting();
   if(mobile){
    await page.locator('#desktop [data-act="tools-all"]').click();
    await chooseTool(page,'tools-chronicle')
   }else await footer.locator('[data-act="activity"]').click();
   const chron=page.locator('#dialog .chronPicker');
   await chron.locator('[data-pick="previous"]').click();
   assert.match(await page.locator('#dialog .lsTimeline').textContent(),/grateful/);
   assert.equal(await page.locator('#dialog .chronJournal button').getAttribute('data-act'),'rec-day-'+previous);
   await chron.locator('[data-pick="today"]').click();
   assert.match(await page.locator('#dialog .lsTimeline').textContent(),/quiet start/);
   assert.deepEqual(errors,[]);
   console.log(width+'x'+height,'Singapore day, footer or dock, month navigation, calendar, tasks, activity, disconnected calendar and greeting passed');
  }finally{delayed.resolve();await context.close()}
 }
}finally{await browser.close()}
