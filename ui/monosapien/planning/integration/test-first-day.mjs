// Walk the release UI from a brand new profile to a verified return visit.
// Network is intercepted before navigation. All names and writes are fictional.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {chooseTool} from './choose-tool.mjs';
const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const out=join(dir,'first-day');
await mkdir(out,{recursive:true});
const day='2026-12-21',timezone='Asia/Singapore',origin='https://first-day.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const client=await readFile(join(dir,'Monosapiens-Connected.html'));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--enable-unsafe-swiftshader','--mute-audio']});
try{
const standard=[[true,1380,888],[true,390,844],[false,1280,820],[true,1210,780,true]];
// A new Mac desktop profile, a narrow touch viewport and keyboard-only confirmation.
const deepWork=[[false,1440,900,false,'mouse'],[false,390,844,false,'touch'],[false,1240,760,false,'keyboard']];
for(const [native,width,height,combined,interaction] of process.env.MS_DEEP_WORK_ONLY?deepWork:[...standard,...deepWork]){
 const page=await browser.newPage({viewport:{width,height},timezoneId:timezone,reducedMotion:'reduce',serviceWorkers:'block',isMobile:width<500,hasTouch:width<500});
 page.setDefaultTimeout(9000);
 await page.clock.setFixedTime(new Date(day+'T09:00:00+08:00'));
 const meta={alias:'',timezone},pillars=names.map((title,i)=>{
  const id=String(i+1).padStart(2,'0');
  return {title,id,folder:id+'-'+title.toLowerCase(),answered:0,pct:0,total:2,parts:{card:0}}
 });
 const profile={version:'name-1',meta,body:''},tasks={version:'tasks-1',tasks:[]},doc={version:'goal-1',body:''};
 const cal={source:native?'windows-local':'none',events:[],connected:native,editable:native};
 let rejectCalendarMove=false;
 const data={'/api/life':{today:day,person:meta,pillars,activity:[],assistantName:''},'/api/calendar':cal,'/api/vault/doc/profile':profile,
 '/api/chat/approvals':{approvals:[]},'/api/vault/people':{people:[]},'/api/vault/tasks':tasks,'/api/vault/doc/current-season':doc,
 '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/native/focus-activity':{enabled:false,records:[],active:false},
 '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
 '/api/vault/journal':{days:[]},['/api/vault/journal/'+day]:{version:'j1',body:''}};
 const index=[];
 for(const p of pillars){
  const onboarding=['What would you like to make more room for?','What gets in the way?'].map(q=>({q,a:'',options:[],example:''}));
  data['/api/pillars/'+p.id]={entities:[],links:[],numbers:{}};
  data['/api/vault/pillars/'+p.folder]={id:p.folder,version:'doc-1',goals:'',why:'',current_state:'',onboarding_version:'q1',onboarding};
  index.push(...onboarding.map(q=>({pillar:p.folder,q:q.q,answered:false})))
 }
 data['/api/onboarding/questions']={questions:index};
 const calls=[],issues=[],shots={};
 page.on('pageerror',e=>issues.push(e.message));
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
  const headers=native?{'X-Monosapiens-Native':'windows','X-Monosapien-Settings':'local'}:
   interaction?{'X-Monosapiens-Pairing':'desktop'}:{};
  const ok=x=>r.fulfill({headers,json:{ok:true,...x}});
  if(url.origin===origin){
   if(method==='GET'&&path===entry)return r.fulfill({contentType:'text/html;charset=utf-8',body:client});
   if(method==='GET'&&path==='/favicon.ico')return r.fulfill({status:204});
   if(method==='GET'&&data[path])return ok(data[path]);
   if(['PUT','POST','PATCH'].includes(method)){
    const body=req.postDataJSON();calls.push(method+' '+path);
    if(method==='PUT'&&path==='/api/vault/doc/profile'){profile.version='name-2';Object.assign(meta,body.meta);return ok({version:profile.version})}
    if(method==='PUT'&&path==='/api/vault/doc/current-season'){doc.version='goal-2';doc.body=body.body;return ok({version:doc.version})}
    if(method==='PUT'&&path.startsWith('/api/vault/pillars/')&&data[path]){
     const p=data[path],summary=pillars.find(t=>t.folder===p.id);
     if(body.goals){p.goals=body.goals;summary.parts.card=8;summary.pct=8}
     if(body.answers){p.onboarding.forEach((q,i)=>q.a=body.answers[i]);p.onboarding_version='q2';summary.answered++}
     p.version='doc-'+calls.length;return ok({version:p.version})
    }
    if(method==='POST'&&path==='/api/vault/tasks'){const id=tasks.tasks.length+1;tasks.version='tasks-'+(id+1);tasks.tasks.push({id,text:body.title,star:body.star,tags:body.tags,done:false});return ok({version:tasks.version,id})}
    if(method==='PATCH'&&path==='/api/vault/tasks/1'&&body.expect===tasks.tasks[0].text&&body.version===tasks.version){
     const t=tasks.tasks[0];if(body.title){t.text=body.title;t.tags=body.tags}if(body.done)t.done=true;
     tasks.version='t-'+calls.length;return ok({version:tasks.version})
    }
    if(method==='POST'&&path==='/api/calendar'&&native){
     cal.events.push({id:body.request_id,title:body.title,tz:body.tz,version:'event-1',location:'',description:'',all_day:false,start:body.start+':00+08:00',end:body.end+':00+08:00'});
     return ok({id:body.request_id})
    }
    if(method==='PUT'&&native&&path==='/api/calendar/'+cal.events[0]?.id&&body.version===cal.events[0]?.version){
     if(rejectCalendarMove)return r.fulfill({status:409,json:{ok:false}});
     Object.assign(cal.events[0],{title:body.title,version:'event-3',start:body.start+':00+08:00',end:body.end+':00+08:00'});
     return r.abort() // A successful write followed by a lost reply.
    }
    if(method==='POST'&&path==='/api/chat'){
     if(body.input.includes('Maya')){
      data['/api/vault/people'].people.push({id:'maya',name:'Maya Lee'});
      data['/api/vault/people/maya']={id:'maya',name:'Maya Lee',orgs:['Fern Studio'],last_met:day};
      const text='I’ve made a note of Maya Lee.';
      data['/api/chats/main/messages'].messages.push({role:'user',content:body.input,via:'hud'},{role:'assistant',content:text,via:'hud'});
      return ok({text})
     }
     const text='Start with ten minutes. Leave your phone in your bag and take the quiet route home. What would you like to notice along the way?';
     data['/api/chats/main/messages'].messages.push({role:'user',content:body.input,via:'hud'},{role:'assistant',content:text,via:'hud'});
     return ok({text})
    }
    if(method==='PUT'&&path==='/api/vault/journal/'+day){data[path].body=body.body;data[path].version='j2';data['/api/vault/journal'].days=[day];return ok({version:'j2'})}
   }
  }
  issues.push(method+' '+path);return r.abort()
 });
 const el=s=>page.locator(s).first();
 let last='start';
 const shot=async (name,selector)=>{
  last=name;await page.evaluate(()=>document.fonts.ready);
  if(selector){
   const target=el(selector);await target.waitFor();await target.scrollIntoViewIfNeeded();
   const box=await target.boundingBox();if(box)shots[name]=[box.x/width,box.y/height,box.width/width,box.height/height];
  }
  await page.mouse.move(1,1);
  await page.screenshot({path:join(out,name+'-'+width+'.jpg'),quality:93,animations:'disabled'});
  assert.deepEqual(issues,[],name+' '+JSON.stringify(issues))
 };
 const turn=id=>el('.jr[data-turn="'+id+'"]').waitFor();
 const action=id=>el('.jr [data-j="'+id+'"]').click();
 const close=()=>el('#dialog .disc[data-act=close]').click();
 const tools=async()=>{await el('.dcHeader [data-act=tools-all]').click();await el('.ltCatalog').waitFor()};
 try{
 await page.goto(origin+entry);
 // Atrium installations start in Overview. Verify that entry before
 // exercising the separate guided profile route on the same device.
 if(!await el('#arrivalNext').isVisible()){
  await page.getByText('What’s one thing you’d like off your mind this week?',{exact:true}).first().waitFor();
  assert.deepEqual(calls,[]);
  await page.goto(origin+entry+'?open=welcome');
 }
 await el('#arrivalNext').waitFor();
 await page.evaluate(()=>history.replaceState(null,'',location.pathname));
 if(interaction){
  const room=page.locator('.journeySheet .jr');
  const button=id=>room.locator('[data-j="'+id+'"]');
  const activate=async target=>{
   await target.waitFor();
   if(interaction==='touch')await target.tap();
   else if(interaction==='keyboard'){
    await target.focus();
    assert(await target.evaluate(b=>document.activeElement===b),'A control could not take keyboard focus');
    await page.keyboard.press('Enter')
   }else await target.click()
  };
  const press=async id=>{last=interaction+' '+id;await activate(button(id))};
  const onlyProfile=()=>assert.deepEqual(calls,['PUT /api/vault/doc/profile'],'A preview or confirmation saved data');
  const checkControl=async id=>{
   const target=button(id);
   await target.waitFor();
   // Do not let automated scrolling conceal a collapsed or clipped turn.
   assert(await target.evaluate(b=>{
    const box=b.closest('.jrScroll');
    if(!box||b.closest('[inert]')||box.clientHeight<44||box.scrollWidth>box.clientWidth+2)return false;
    return box.scrollHeight<=box.clientHeight+1||['auto','scroll'].includes(getComputedStyle(box).overflowY)
   }),id+' is in a collapsed or non-scrollable panel');
   await target.scrollIntoViewIfNeeded();
   assert(await target.evaluate(b=>{
    const r=b.getBoundingClientRect();
    const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
    return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1&&b.contains(hit)
   }),id+' is outside the viewport or covered by another element')
  };
  const resize=async (w,h)=>{
   await page.setViewportSize({width:w,height:h});
   await page.waitForFunction(()=>Math.abs(document.querySelector('.journeySheet').getBoundingClientRect().height-innerHeight)<2)
  };
  const follow=async()=>{
   await turn('goal-start');
   await press('skip');await turn('goal-step');
   await checkControl('use-step');await press('use-step');await turn('goal-rhythm');
   await checkControl('review');await press('review');await turn('goal-review');
   await checkControl('save-plan');
   assert.equal(await button('slot-0').getAttribute('aria-pressed'),'true');
   onlyProfile()
  };
  await activate(el('#arrivalNext'));await el('#arrivalName').fill('Sam');
  await el('label:has(input[value=text])').click();
  await activate(el('#arrivalSave'));await activate(el('#glideSkip'));
  await activate(el('#setupNudge [data-ideas]'));
  await activate(el('#setupNudge [data-act=first-3]'));await turn('goal-review');
  const firstSlot=await button('slot-0').innerText();
  await shot('deep-work');
  assert.match(firstSlot,/Deep work/i);
  await press('rethink');await turn('goal-areas');
  await press('back');await turn('goal-review');
  await press('rethink');await turn('goal-areas');
  await press('area-6');await turn('goal-review');
  assert.match(await room.innerText(),/Career/);
  await press('rethink');await turn('goal-areas');
  await press('area-3');await turn('goal-review');
  assert.match(await room.innerText(),/Time/);
  assert.equal(await button('slot-0').innerText(),firstSlot);
  await press('customise');await turn('goal-start');
  await press('back');await turn('goal-review');
  assert.equal(await button('slot-0').innerText(),firstSlot);
  await press('customise');
  await follow();
  // Re-enter via the full planner. No goal was yet committed in this profile.
  await page.goto(origin+entry+'?open=goal');await turn('goal-intake');
  const answer=room.locator('textarea[name=answer]');
  await answer.fill('Deep work');
  if(interaction==='keyboard')await page.keyboard.press('Enter');else await press('send');
  await turn('goal-pillar');
  assert.match(await room.locator('#jrQuestion').innerText(),/Plan this in Time\?/i);
  assert.match(await button('confirm-pillar').innerText(),/Continue with Time/i);
  await resize(width,interaction==='touch'?628:550);
  await checkControl('confirm-pillar');onlyProfile();
  await shot('continue-time');
  if(interaction==='mouse'){
   // A missing reply from the vault used to leave this screen locked.
   let release;
   const wait=new Promise(resolve=>{release=resolve});
   await page.route('**/api/vault/doc/current-season',async r=>{await wait;await r.fallback()},{times:1});
   await press('confirm-pillar');
   await page.locator('.jr[data-turn=goal-error]').waitFor({timeout:13000});
   await checkControl('retry');onlyProfile();
   await press('retry');await turn('goal-start');
   release();
   await page.waitForTimeout(300);
   assert.equal(await room.getAttribute('data-turn'),'goal-start');
   console.log('PASS delayed vault, retry and ignored late reply')
  }else if(interaction==='keyboard'){
   assert(await button('confirm-pillar').evaluate(b=>document.activeElement===b),'Time confirmation is missing from the tab order');
   await page.keyboard.press('Enter')
  }else await press('confirm-pillar');
  await turn('goal-start');
  await resize(width,height);
  await follow();
  await press('save-plan');await turn('goal-saved');
  assert.equal(tasks.tasks.length,1);
  assert.match(data['/api/vault/pillars/04-time'].goals,/Deep work/i);
  assert.equal(cal.events.length,0);
  assert.deepEqual(issues,[]);
  console.log('PASS',interaction,'post-tour Deep work, both Back paths, Time approval, use step, review and single approved save');
  continue
 }
 await shot('welcome','#arrivalNext');
 await el('#arrivalNext').click();await el('#arrivalName').fill('Sam');
 await shot('name','#arrivalSave');
 await el('#arrivalSave').click();await page.locator('#glideSkip').click();
 await el('#firstMeeting').waitFor({state:'detached'});assert.equal(await el('.jr').count(),0);
 assert.equal(meta.alias,'Sam');
 await shot('invite','[data-ideas]');
 await el('#setupNudge [data-ideas]').click();
 assert.equal(await el('.dayAsk').isVisible(),false,'Keep the competing shortcut out of the guided question');
 await el('#dcInput').fill('Start onboarding');await el('#dcSend').click();await turn('course');
 assert.equal(await page.locator('.jrChapter').count(),12);
 await shot('chapters','[data-j=start-course]');
 await el('.jr [data-act=close]').click();
 await el('#dcInput').fill('Continue onboarding');
 await el('#dcSend').click();
 await turn('course-question');await el('.jr [data-act=close]').click();
 assert.deepEqual(calls,['PUT /api/vault/doc/profile']);
 if(width===1380||width===390){
  const prompts=[];
  const dismiss=async d=>{prompts.push(d.message());await d.dismiss()};
  page.on('dialog',dismiss);
  for(const [id,title] of [[2,'Take a walk'],[3,'Deep work'],[4,'Family time']]){
   await el('[data-act=first-'+id+']').click();await turn('goal-review');
   assert((await el('.jrSlot').innerText()).includes(title));
   await el('.jr [data-act=close]').click();
   assert.deepEqual(prompts,[],'Inspecting an unedited suggestion must not trigger a discard warning');
  }
  await el('#dcInput').fill('I’d like to spend more time with my kids');await el('#dcSend').click();
  await turn('goal-review');assert.match(await el('.jrSlot').innerText(),/Family time/);
  await el('.jr [data-act=close]').click();
  assert.deepEqual(calls,['PUT /api/vault/doc/profile'],'A spoken or typed intention never approves a write');
  await el('[data-act=first-2]').click();await turn('goal-review');await action('edit-time');
  await el('[name=planTitle]').fill('Walk with my neighbour');await el('.jr [data-act=close]').click();
  assert.equal(prompts.length,1);assert.equal(await el('[name=planTitle]').inputValue(),'Walk with my neighbour');
  page.off('dialog',dismiss);page.once('dialog',d=>d.accept());await el('.jr [data-act=close]').click();
  assert.deepEqual(calls,['PUT /api/vault/doc/profile'],'Previewing the quick choices must be read-only');
 }
 await el('[data-act=first-help]').click();await turn('help-choose');
 await shot('decide','[data-j=clear]');
 await action('clear');await turn('goal-review');
 assert.deepEqual(calls,['PUT /api/vault/doc/profile']);
 assert.match(await el('.jrTurn').innerText(),/10 min/i);
 await shot('review','[data-j=save-plan]');
 assert.equal(await el('[data-j=save-book]').isVisible(),native);
 if(combined){
  await action('slot-0');assert(await el('[data-j=save-book]').isHidden());
  await action('slot-0');assert(!cal.events.length);assert(!tasks.tasks.length);
  await action('save-book');await turn('goal-done');
  assert.equal(cal.events.length,1);assert.equal(tasks.tasks.length,1);
  assert.match(await el('.jrTurn').innerText(),/Goal and 1 task saved/);
  await action('finish');await el('#setupNudge.takingTour [data-tour=keep]').click();await el('#setupNudge [data-tour=stop]').click();await el('[data-act=my-step]').click();
  const original=structuredClone({tasks,cal});
  cal.events.push({all_day:true,start:day,end:'2026-12-22',title:'Unavailable'});
  await el('[data-check=move]').click();await el('[data-check=both]:enabled').waitFor();
  assert.equal(await el('.nsMove [type=date]').inputValue(),'2026-12-22','A fully booked day should advance to the next opening');
  await el('.nsMove [type=date]').fill(day);await el('[data-check=both]:enabled').waitFor();
  assert.equal(await el('.nsMove [type=date]').inputValue(),day,'An explicitly picked date should stay put');
  assert.equal(await el('.nsMove [type=time]').inputValue(),'');
  await el('[data-check=cancel]').click();cal.events.pop();
  const startMove=async()=>{
   await el('[data-check=move]').click();
   await el('[data-check=both]:enabled').waitFor();
   assert.match(await el('.nsMove small').innerText(),/PC calendar/);
   await el('.nsMove [type=time]').fill('11:30')
  };
  await startMove();await shot('linked','[data-check=both]');
  assert.deepEqual({tasks,cal},original,'Preview does not change the task or calendar');
  cal.events[0].version='event-2';
  await el('[data-check=both]').click();
  await el('.nextStep [role=status]').filter({hasText:'Nothing moved'}).waitFor();
  assert.deepEqual(tasks,original.tasks);
  assert(!calls.some(c=>c.startsWith('PUT /api/calendar/')));
  await el('[data-check=cancel]').click();await startMove();
  await el('[data-check=both]').click();
  await el('.nextStep section').filter({hasText:'moved together'}).waitFor();
  assert.equal(cal.events.length,1);assert.equal(cal.events[0].id,original.cal.events[0].id);
  assert.equal(cal.events[0].start,day+'T11:30:00+08:00');
  assert(tasks.tasks[0].text.startsWith('11:30'));
  await el('[data-check=close]').click();await page.reload();await el('[data-act=my-step]').click();
  await startMove();await el('.nsMove [type=date]').fill('2026-12-22');
  await el('[data-check=both]:enabled').waitFor();
  assert.equal(await el('.nsMove [type=time]').inputValue(),'11:30','Keep the preferred time if it fits the new date');
  await el('.nsMove [type=time]').fill('12:15');
  rejectCalendarMove=true;
  await el('[data-check=both]').click();
  await el('.nextStep section').filter({hasText:'I couldn’t confirm the calendar change'}).waitFor();
  assert.equal(cal.events[0].start,day+'T11:30:00+08:00');
  assert(tasks.tasks[0].text.startsWith('12:15'));assert(tasks.tasks[0].tags.includes('on-2026-12-22'));
  assert.equal(calls.filter(c=>c.startsWith('PUT /api/calendar/')).length,2);
  await el('[data-check=calendar]').click();
  await el('.wfDates').waitFor();
  assert.deepEqual(issues,[]);console.log('PASS one-click plan and calendar, stale event, move both, lost response and partial save recovery');continue
 }
 await action('save-plan');await turn('goal-saved');
 assert(!cal.events.length);assert(doc.body.includes('Weeks: 1'));assert.equal(tasks.tasks.length,1);
 await shot('saved','[data-j=book]'+(native?'':', [data-j=finish]'));
 if(!native){
  assert(!await el('[data-j=mic]').isVisible());
  await action('finish');await el('#setupNudge.takingTour [data-tour=keep]').click();await el('#setupNudge [data-tour=stop]').click();await el('[data-act=my-step]').click();await el('[data-check=move]').click();
  await el('[data-check=apply]:enabled').waitFor();
  assert.match(await el('.nsMove small').innerText(),/Tasks only/);
  assert(await el('[data-check=both]').isHidden());
  await el('.nsMove [type=time]').fill('11:30');await el('[data-check=apply]').click();
  await el('.nextStep strong').filter({hasText:'Moved to'}).waitFor();
  assert(tasks.tasks[0].text.startsWith('11:30'));assert(!cal.events.length);
  await el('[data-check=close]').click();await el('#setupNudge [data-setup=continue]').click();
  await turn('course-question');await action('chapters');
  await turn('course');await action('chapter-5');await turn('course-question');
  await el('.jrComposer textarea').fill('Reading before breakfast');await action('send');
  await turn('course-check-in');await action('continue');
  await el('.jrTurn h3').filter({hasText:'What gets in the way'}).waitFor();await el('.jr [data-act=close]').click();
  await el('#desktop:not([inert])').waitFor({state:'attached'});
  await el('#setupNudge [data-setup=continue]').waitFor();
  assert.match(await el('#setupNudge').innerText(),/Learning/);assert.deepEqual(issues,[]);
  console.log('PASS Standard desktop welcome, disconnected calendar, first save and optional pillars');continue
 }
 await action('book');await turn('goal-book');assert(!cal.events.length);
 await shot('book','[data-j=confirm-book]');
 await action('confirm-book');await turn('goal-done');assert.equal(cal.events.length,1);
 const originalCal=JSON.stringify(cal);
 await action('finish');await el('#setupNudge.takingTour [data-tour=keep]').click();await el('#setupNudge [data-tour=stop]').click();await el('[data-act=my-step]').waitFor();
 await el('#setupNudge [data-setup=continue]').waitFor();
 assert(!await el('#setupNudge [data-act=first-help]').isVisible());
 await shot('home','[data-act=chat-main]:visible');
 await el('[data-act=chat-main]:visible').click();
 const question='How can I make this break feel like my own?';
 await el('.mainComposer textarea').fill(question);await el('.mainComposer [type=submit]').click();
 await page.locator('.wfLog article').filter({hasText:'Start with ten minutes'}).waitFor();
 await shot('chat');await close();
 await el('#dcInput').fill('Remember Maya Lee from Fern Studio.');await el('#dcSend').click();
 const savedPerson='.wfLog [data-vault-change="rec-person-maya"],.answerRecent[data-act=rec-person-maya]';
 await el(savedPerson).waitFor();
 await shot('filed',savedPerson);
 await el(savedPerson).click();
 await el('.recIdentity').waitFor();assert.match(await el('#sheetTitle').innerText(),/Maya Lee/);
 await close();
 await el('#dcInput').fill('Show me my calendar.');await el('#dcSend').click();
 await el('#dialog:not([hidden])').waitFor();
 await page.locator('#dialog .timePlanner .tpGrid').waitFor();
 assert(!issues.length,issues.join(', '));
 await close();
 if(await el('.returnToday').isVisible())await el('.returnToday').click();
 await tools();await shot('tools','.ltTile[data-act=rec-journal]');
 await chooseTool(page,'rec-journal');
 const journal='The morning got busy and I kept putting my break off. Tomorrow I want to give myself those ten minutes.';
 await el('textarea[name=body]').fill(journal);await shot('journal','[data-act=rec-save]');
 await el('[data-act=rec-save]').click();await el('#dialog').waitFor({state:'hidden'});
 assert.equal(data['/api/vault/journal/'+day].body,journal);
 await tools();await chooseTool(page,'guide-resume');await turn('course');await shot('pillars','[data-j=chapter-5]');
 await action('chapter-5');await turn('course-question');await el('.jrComposer textarea').fill('Learning a few words of Spanish before breakfast.');
 await shot('learning','[data-j=send]');await action('send');
 await el('.jrTurn h3').filter({hasText:'What gets in the way'}).waitFor();
 await el('.jr [data-act=close]').click();
 await page.clock.setFixedTime(new Date('2026-12-22T09:00:00+08:00'));data['/api/life'].today='2026-12-22';
 await page.reload();await el('[data-act=my-step]').waitFor();await el('#setupNudge [data-setup=continue]').waitFor();
 assert.match(await el('#setupNudge').innerText(),/Learning/);
 if(width<500)assert(await el('#cmPeek').isHidden(),'The same task should not also appear as overdue');
 await shot('return','.dayAsk');await el('.dayAsk').click();
 await shot('check','[data-check=move]');await el('[data-check=move]').click();
 await el('[data-check=apply]:enabled').waitFor();
 await el('.nsMove [type=time]').fill('11:30');await shot('move','[data-check=apply]');await el('[data-check=apply]').click();
 await el('.nextStep strong').filter({hasText:'Moved to'}).waitFor();
 assert.equal(tasks.tasks.length,1);assert(tasks.tasks[0].text.startsWith('11:30'));assert(tasks.tasks[0].tags.includes('on-2026-12-22'));
 assert.equal(JSON.stringify(cal),originalCal);
 await el('[data-check=close]').click();
 await page.clock.setFixedTime(new Date('2026-12-22T11:45:00+08:00'));
 await page.reload();await el('[data-act=my-step]').click();await shot('later','[data-check=done]');await el('[data-check=done]').click();
 await el('.nextStep strong').filter({hasText:'one step taken'}).waitFor();assert(tasks.tasks[0].done);
 await shot('done','[data-check=plan]');await el('[data-check=plan]').click();
 await el('.scReview').waitFor();await shot('progress');
 await writeFile(join(out,'hotspots-'+width+'.json'),JSON.stringify(shots));
 assert.deepEqual(issues,[]);console.log('PASS',width,'welcome, uncertain, save, separate event, chat, journal, pillars, return, move, complete, progress')
 }catch(err){
 console.log('Failed after',last,width,issues,(await el('body').innerText()).slice(-700));
 await page.screenshot({path:join(out,'error-'+width+'.jpg')});throw err
 }finally{await page.close()}
}
}finally{await browser.close()}
