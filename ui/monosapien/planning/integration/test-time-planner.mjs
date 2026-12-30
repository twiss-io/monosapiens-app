// Test the shipped dashboard against an isolated Mac calendar and vault.
// A paired phone deliberately travels outside the profile's time zone.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://planner.invalid',entry='/hud/cockpit/';
const today='2026-12-23',tomorrow='2026-12-24',later='2026-12-25';
const now=new Date(today+'T09:15:00+08:00');
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:4,total:5,pct:80,parts:{card:80}}
});
const api={
 '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},assistantName:'Mira',today,pillars,activity:[]},
 '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
 '/api/vault/doc/current-season':{body:'Keep evenings free.',version:'s1'},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},
 '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},
 '/api/pillars/04':{entities:[],links:[],numbers:{}},
 '/api/vault/pillars/04-time':{id:'04-time',version:'v1',goals:'Protect an hour each day to write.',notes:[]}
};
const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'planner.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};
const stamp=(date,time='00:00')=>new Date(date+'T'+time+':00+08:00').toISOString();
const meeting=(id,title,start,end,endDay=today)=>({id,title,start:stamp(today,start),end:stamp(endDay,end),all_day:false});
const meetings=[
 meeting('a','Studio stand-up','09:00','10:00'),
 meeting('b','Product review','09:30','10:30'),
 meeting('c','Lunch with Alex','12:15','13:15'),
 meeting('d','Design workshop','14:00','15:30'),
 meeting('e','Flight to Sydney','23:30','00:30',tomorrow),
 {id:'f',title:'Studio holiday',start:tomorrow,end:later,all_day:true}
];

async function check(browser,phone,fromOverview=false){
 const mode=phone?'paired phone':'desktop',issues=[],writes=[],reads=[];
 const viewport=phone?{width:390,height:844}:{width:1200,height:780};
 const events=fromOverview?[
  {id:'h',title:'Team catch-up',start:stamp(tomorrow,'08:00'),end:stamp(tomorrow,'09:15')},
  {id:'i',title:'Review designs',start:stamp(later,'08:00'),end:stamp(later,'10:00')}
 ]:meetings.slice();
 let connectedFriday=fromOverview;
 const page=await browser.newPage({
  viewport,isMobile:phone,hasTouch:phone,serviceWorkers:'block',
  reducedMotion:phone||!process.env.MS_MAC_SHOTS?'reduce':'no-preference',
  timezoneId:phone?'America/Los_Angeles':'Asia/Singapore',
  storageState:{cookies:phone?[cookie]:[],origins:[{origin,localStorage:Object.entries(prefs).map(([name,value])=>({name,value}))}]}
 });
 page.setDefaultTimeout(12000);
 page.on('pageerror',error=>issues.push(error.stack));
 page.on('dialog',async dialog=>{issues.push(dialog.message());await dialog.dismiss()});
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  const method=req.method();
  if(url.origin===origin){
   if(method==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(method==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&!(await req.headerValue('cookie'))?.includes(cookie.name+'='+cookie.value)){
    issues.push('Phone lost its paired session');return route.abort()
   }
   if(phone&&method==='POST'&&path==='/api/pairing/status'&&req.postData()==='{}'){
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
   }
   if(path==='/api/calendar'&&method==='GET'){
    const from=Date.parse(url.searchParams.get('start')),to=Date.parse(url.searchParams.get('end'));
    if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from){
     issues.push('Invalid calendar range '+url.search);return route.abort()
    }
    reads.push([from,to]);
    const connected=connectedFriday||from!==Date.parse(stamp(later));
    const truncated=from===Date.parse(stamp('2026-12-26'));
    const visible=events.filter(ev=>{
     const instant=value=>Date.parse(ev.all_day?stamp(value):value);
     return instant(ev.start)<to&&instant(ev.end)>from
    });
    return route.fulfill({json:{ok:true,connected,truncated,events:connected?visible:[]}})
   }
   if(path==='/api/calendar'&&method==='POST'){
    const event={...req.postDataJSON(),id:'added-'+writes.length};
    writes.push(event);events.push(event);
    return route.fulfill({json:{ok:true,id:event.id}})
   }
   if(method==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
  }
  issues.push(method+' '+path);return route.abort()
 });
 const shot=async name=>{
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,viewport.width+'-time-'+name+'.png')})
 };
 const tap=el=>phone?el.tap():el.click();
 const planner=page.locator('.psSheet[data-pillar="3"] .timePlanner');
 const grid=planner.locator('.tpGrid'),form=planner.locator('.tpForm');
 const event=title=>grid.locator('.tpEvent').filter({hasText:title});
 const pick=key=>tap(planner.locator('.dayPicker [data-pick="'+key+'"]'));
 const action=key=>planner.locator('[data-tp="'+key+'"]');
 const selected=day=>planner.locator('.dayPicker [data-day="'+day+'"][aria-pressed="true"]').waitFor();
 async function fits(el){
  const box=await el.boundingBox();
  assert(box&&box.width>0&&box.x>=-1&&box.x+box.width<=viewport.width+1,'Clipped control '+el+' '+JSON.stringify(box))
 }
 const fill=async(time,title)=>{
  await tap(action('new'));await form.waitFor();
  await form.locator('input[name=title]').fill(title);
  await form.locator('select[name=minutes]').selectOption('30');
  await form.locator('input[name=time]').fill(time);
  await form.locator('input[name=time]').blur();
  await fits(form);await fits(action('save'));await fits(action('cancel'))
 };
 try{
  await page.clock.setFixedTime(now);
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  if(fromOverview){
   const task='work on the handover';
   await page.locator('#dcInput').fill('Find me 30 minutes tomorrow morning to '+task+'.');
   await tap(page.locator('#dcSend'));
   await selected(tomorrow);
   const input=page.locator('.psAsk .guideEntry input');
   const ready=planner.locator('[data-tp=save]:enabled');
   const correct=async line=>{await input.fill(line);await input.press('Enter')};
   await ready.waitFor();
   await fits(input);await fits(form);
   assert.equal(await form.locator('[name=title]').inputValue(),task);
   assert.equal(await form.locator('[name=minutes]').inputValue(),'30');
   assert.equal(await form.locator('[name=time]').inputValue(),'09:30');
   assert.deepEqual(writes,[],'The overview request was only a proposal');
   await shot('handoff');
   await correct('Make it 45 minutes.');
   await ready.waitFor();
   assert.equal(await form.locator('[name=minutes]').inputValue(),'45');
   await correct('Move it to Friday instead.');
   await selected(later);
   await ready.waitFor();
   assert.equal(await form.locator('[name=title]').inputValue(),task);
   assert.equal(await form.locator('[name=minutes]').inputValue(),'45');
   assert.equal(await form.locator('[name=time]').inputValue(),'10:15');
   assert.deepEqual(writes,[],'The correction cannot approve a write');
   // Resize an active proposal, with real history on the left. A control
   // can exist and have the right value while another element covers it.
   async function checkLayout({width,height},compact=false){
    if(page.viewportSize().width!==width)await page.setViewportSize({width,height});
    await page.evaluate(async()=>{
     await document.fonts.ready;
     await new Promise(done=>{
      const observer=new ResizeObserver(()=>{observer.disconnect();requestAnimationFrame(done)});
      observer.observe(document.querySelector('.psSheet'))
     });
     await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
     const animations=document.querySelector('.timePlanner').getAnimations({subtree:true});
     await Promise.allSettled(animations.filter(a=>a.playState==='running'&&a.effect.getComputedTiming().endTime<1000).map(a=>a.finished))
    });
    // Short phones need scrolling. Confirm approval is reachable without
    // activating it, then test the same controls as on larger screens.
    if(compact)await ready.click({trial:true})
    const layout=await planner.evaluate(root=>{
     const sheet=root.closest('.psSheet'),get=s=>sheet.querySelector(s);
     const rect=el=>el.getBoundingClientRect().toJSON();
     const exposed=el=>{
      const r=rect(el);
      return [.2,.5,.8].every(f=>el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height*f)))
     };
     const schedule=get('.timePlanner .tpSchedule'),preview=get('.tpPreview');
     const earlier=get('.tpEvent'),clipTop=rect(get('.tpGrid')).top;
     const history=get('.psAsk .wlLines'),latest=history.lastElementChild;
     return {
      header:rect(get('.sheetTop')),calendar:rect(schedule?.getClientRects().length?schedule:root),
      actions:rect(get('.psActions')),draft:rect(get('.tpForm')),
      entry:rect(get('.psAsk .guideEntry input')),composer:rect(get('.psAsk')),
      grid:rect(get('.tpGrid')),preview:rect(preview),
      replyVisible:latest?.textContent.includes('10:15')&&rect(latest).height>0&&
       rect(latest).top>=rect(history).top-1&&rect(latest).bottom<=rect(history).bottom+1,
      earlierClear:!earlier||rect(earlier).bottom<=clipTop+1||rect(earlier.querySelector('strong')).top>=clipTop-1,
      previewFits:[preview,...preview.children].every(node=>node.scrollWidth<=node.clientWidth+1&&node.scrollHeight<=node.clientHeight+1),
      approvalVisible:exposed(get('[data-tp=save]')),entryVisible:exposed(get('.psAsk .guideEntry input'))
     }
    });
    const {header,calendar,actions,draft,entry,composer,grid,preview}=layout;
    const at=width+'×'+height+' ';
    const gap=(a,b)=>Math.max(a.left-b.right,b.left-a.right,a.top-b.bottom,b.top-a.bottom);
    const topGap=(compact?draft.top:Math.min(calendar.top,draft.top,actions.top))-header.bottom;
    assert.ok(topGap>=(width>980?14:10),at+'only '+topGap.toFixed(1)+'px below the planner header');
    assert.ok(gap(composer,draft)>=0,at+'conversation covers the draft');
    if(width>980){
     assert.ok(gap(composer,calendar)>=10,at+'conversation crowds the calendar');
     assert.ok(layout.replyVisible,at+'latest correction scrolled out of the conversation')
    }
    if(width>=1100){
     assert.ok(gap(calendar,draft)>=10,at+'draft crowds the calendar');
     assert.ok(gap(calendar,actions)>=10,at+'sidebar actions crowd the calendar');
     assert.ok(gap(actions,draft)>=10,at+'sidebar actions crowd the draft')
    }
    assert.ok(entry.width>=145&&entry.left>=0&&entry.right<=width+1&&layout.entryVisible,at+'composer collapsed or obstructed');
    assert.ok(preview.bottom<=height+1&&gap(preview,composer)>=0,at+'draft block not fully visible above or beside the conversation');
    assert.ok(layout.approvalVisible,at+'calendar approval button is obscured');
    assert.ok(layout.earlierClear,at+'only the bottom of the previous event is visible');
    assert.ok(preview.top>=grid.top-1&&preview.bottom<=grid.bottom+1&&layout.previewFits,at+'draft block or title is clipped');
    if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-time-corrected.png')})
   }
   await checkLayout(viewport);
   for(const [width,height] of phone?[[768,920],[320,568]]:[[1024,720],[1440,900]])await checkLayout({width,height},width===320);
   await page.setViewportSize(viewport);
   assert.deepEqual(writes,[],'Reflowing the draft cannot commit it');
   await correct('Add it to my calendar.');
   await event(task).waitFor();
   assert.equal(writes.length,1);
   assert.equal(writes[0].title,task);
   assert.equal(writes[0].start,stamp(later,'10:15'));
   assert.equal(writes[0].end,stamp(later,'11:00'));
   assert.deepEqual(issues,[]);
   await shot('confirmed');
   console.log('PASS',mode,'overview proposal, checked day and length changes, one approved calendar block');return
  }
  await page.locator('#dcInput').fill('Show my time blocks');
  await tap(page.locator('#dcSend'));
  await selected(today);
  await grid.locator('.tpNow').waitFor({state:'attached'});
  const early=event('Studio stand-up'),late=event('Product review');
  for(const row of [early,late,event('Lunch with Alex'),event('Flight to Sydney')])await row.waitFor();
  assert.doesNotMatch(await planner.innerText(),/Studio holiday/);
  await page.waitForTimeout(1100);
  await fits(planner);await fits(grid);await fits(action('new'));
  await fits(early);await fits(late);
  const a=await early.boundingBox(),b=await late.boundingBox();
  assert(a.y<b.y&&a.y+a.height>b.y,'Overlapping events lost their relative start times');
  assert(a.x+a.width<=b.x+2||b.x+b.width<=a.x+2,'Simultaneous events cover one another');
  assert.equal(await planner.evaluate(el=>el.scrollWidth>el.clientWidth+2),false,'Planner scrolls horizontally');
  await shot('day');
  await pick('next');await selected(tomorrow);
  await planner.getByText('Studio holiday',{exact:false}).first().waitFor();
  await event('Flight to Sydney').waitFor();
  assert.equal(await early.count(),0);
  assert.equal(await grid.locator('.tpNow:visible').count(),0);
  assert(reads.some(([a,b])=>a===Date.parse(stamp(tomorrow))&&b===Date.parse(stamp(later))),'Used device midnight instead of Singapore midnight');
  await pick('previous');await selected(today);await early.waitFor();
  assert.doesNotMatch(await planner.innerText(),/Studio holiday/);
  await fill('09:45','Conflicting review');
  await planner.getByText(/overlaps/i).first().waitFor();
  assert(await action('save').isDisabled(),'Conflict must disable booking');
  assert.deepEqual(writes,[]);
  await tap(action('cancel'));await form.waitFor({state:'hidden'});
  await fill('11:00','Write the launch brief');
  await planner.locator('[data-tp=save]:enabled').waitFor();
  assert.deepEqual(writes,[],'A draft was saved before approval');
  await tap(action('save'));
  await event('Write the launch brief').waitFor();
  assert.equal(writes.length,1);
  assert.equal(writes[0].title,'Write the launch brief');
  assert.equal(Date.parse(writes[0].start),Date.parse(stamp(today,'11:00')));
  assert.equal(Date.parse(writes[0].end),Date.parse(stamp(today,'11:30')));
  assert.equal(writes[0].all_day,false);
  await tap(planner.locator('.dayPicker [data-day="'+later+'"]'));await selected(later);
  await planner.getByText(/connect|unavailable|couldn.t/i).first().waitFor();
  assert.equal(await grid.locator('.tpEvent').count(),0,'Stale or invented events on a disconnected day');
  await fill('11:00','Offline block');
  await action('save').filter({hasText:/download|\.ics/i}).waitFor();
  await tap(action('cancel'));await form.waitFor({state:'hidden'});
  await pick('today');await selected(today);await event('Write the launch brief').waitFor();
  const tell=async line=>{const field=page.locator('.psAsk input');await field.fill(line);await field.press('Enter')};
  await tell('block 45 minutes for writing');await form.waitFor();
  assert.equal(await form.locator('[name=title]').inputValue(),'writing');
  await tell('move it to 3 pm');assert.equal(await form.locator('[name=time]').inputValue(),'15:00');
  await tell('cancel');await form.waitFor({state:'hidden'});
  assert.equal(writes.length,1,'Repeated, cancelled or offline booking');
  const start=form.locator('[name=time]'),size=form.locator('[name=minutes]'),title=form.locator('[name=title]');
  const check=form.locator('.tpCheck');
  const task='work on the handover';
  await tell('Can you find me half an hour tomorrow morning to '+task+'?');
  await selected(tomorrow);
  await check.filter({hasText:'No matching slot'}).waitFor();
  assert.equal(await title.inputValue(),task);
  assert.equal(await size.inputValue(),'30');
  assert.equal(await start.inputValue(),'','An all-day event has no available morning');
  assert.ok(await action('save').isDisabled());
  await tell('Make it 45 minutes.');
  assert.equal(await size.inputValue(),'45');
  await tell('Move it to Friday instead.');
  await selected(later);
  await check.filter({hasText:/couldn.t check/}).waitFor();
  assert.equal(await start.inputValue(),'','Disconnected day showed a made-up time');
  assert.ok(await action('save').isDisabled());
  await tell('Move it to Saturday.');
  await selected('2026-12-26');
  await planner.locator('.tpNotice').filter({hasText:'Only part'}).waitFor();
  assert.equal(await start.inputValue(),'','Partial calendar showed a made-up time');
  assert.ok(await action('save').isDisabled());
  connectedFriday=true;
  events.push({id:'g',title:'Budget review',start:stamp(later,'07:00'),end:stamp(later,'09:15')});
  await tell('Move it to Friday instead.');
  await selected(later);
  await planner.locator('[data-tp=save]:enabled').waitFor();
  assert.equal(await title.inputValue(),task);
  assert.equal(await size.inputValue(),'45');
  assert.equal(await start.inputValue(),'09:30','Did not allow a break after the previous event');
  await tell('Yes.');
  assert.equal(writes.length,1,'A short yes cannot authorise a calendar write');
  await tell('Move it to 8 am.');
  await check.filter({hasText:/overlap/}).waitFor();
  await tell('Add to calendar.');
  assert.equal(writes.length,1,'A conflict left stale approval active');
  await tell('Move it to 10 am.');
  await planner.locator('[data-tp=save]:enabled').waitFor();
  assert.equal(await start.inputValue(),'10:00');
  assert.equal(writes.length,1,'A correction was booked before approval');
  await tell('Add to calendar.');
  await event(task).waitFor();
  assert.equal(writes.length,2);
  assert.equal(writes[1].title,task);
  assert.equal(writes[1].start,stamp(later,'10:00'));
  assert.equal(writes[1].end,stamp(later,'10:45'));
  assert.deepEqual(issues,[]);
  console.log('PASS',mode,'Time from Overview, overlap lanes, overnight, all-day, date picker, conflicts, approval, refresh, offline fallback')
 }catch(err){
  console.error(mode,err.message,issues,(await page.locator('body').innerText({timeout:2400}).catch(()=>'')).slice(-1200));
  await shot('error').catch(()=>{});throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const phone of process.env.MS_PHONE_ONLY?[true]:[false,true]){
  await check(browser,phone,true);
  await check(browser,phone)
 }
}finally{await browser.close()}
