// Packaged native UI exercised against an isolated, synthetic vault. No live requests.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const host='https://goal.invalid',day='2026-12-21',timezone='Asia/Singapore';
const docPath='/api/vault/doc/current-season',taskPath='/api/vault/tasks',calendarPath='/api/calendar';
const pillarPath='/api/vault/pillars/06-learning';
const goal='Give a five-minute talk in Japanese';
const note='Keep my existing plan notes.',previous='Read a new book each month.';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {id,folder:id+'-'+title.toLowerCase(),title,pct:0,total:5,answered:0}
});
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height] of [[1338,870],[390,844],[320,650]]){
  const remote=width<500,entry=remote?'/':'/hud/cockpit/';
  const html=await readFile(join(dir,'Monosapiens-'+(remote?'Remote':'Connected')+'.html'));
  const page=await browser.newPage({viewport:{width,height},isMobile:remote,hasTouch:remote,
   reducedMotion:'reduce',timezoneId:timezone,serviceWorkers:'block'});
  page.setDefaultTimeout(18000);
  const errors=[],writes=[];
  const doc={version:'doc-1',body:note};
  const card={id:'06-learning',version:'card-1',onboarding_version:'a-1',goals:previous,why:'Professional growth',
   current_state:'I read at weekends.',onboarding:[{q:'What have you learned recently?',a:'Photography.'}]};
  const original=structuredClone(card);
  const unrelated={id:1,text:'Water the plants',tags:[],done:false};
  const book={version:'book-1',tasks:[{...unrelated}]};
  const events=[{id:'review',title:'Team review',all_day:false,source:'windows-local',
   start:day+'T09:00:00+08:00',end:day+'T10:00:00+08:00'}];
  const data={
   '/api/native/focus-activity':{enabled:false,records:[],active:false},
   '/api/onboarding/questions':{questions:pillars.map(p=>({pillar:p.folder,answered:false}))},
   '/api/life':{person:{alias:'Jeremy',timezone},today:day,activity:[],pillars},
   '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
   '/api/vault/doc/profile':{body:'',meta:{alias:'Jeremy',timezone},version:'profile-1'},
   '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},
   '/api/vault/notes':{notes:[]},'/api/entities':{entities:[]},
   '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
   [docPath]:doc,[taskPath]:book,[pillarPath]:card
  };
  let allowSave=false,allowBooking=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.clock.setFixedTime(new Date(day+'T09:00:00+08:00'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off');
  },remote);
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
   const headers={'X-Monosapiens-Native':'windows'};
   if(!remote&&path==='/api/life')headers['X-Monosapien-Settings']='local';
   const ok=data=>route.fulfill({headers,json:{ok:true,...data}});
   if(url.origin===host){
    if(method==='GET'&&path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(method==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
    if(method==='GET'){
     if(path===calendarPath){
      const start=Date.parse(url.searchParams.get('start')),end=Date.parse(url.searchParams.get('end'));
      return ok({connected:true,editable:!remote,source:'windows-local',
       events:events.filter(e=>!Number.isFinite(start)||Date.parse(e.start)<end&&Date.parse(e.end)>start)})
     }
     if(data[path])return ok(data[path]);
     if(pillars.some(p=>path==='/api/vault/pillars/'+p.folder))return ok({
      id:path.split('/').pop(),version:'v1',onboarding_version:'a1',onboarding:[],goals:'',why:'',current_state:''
     })
    }
    if(allowSave&&['PUT','POST'].includes(method)){
     const body=req.postDataJSON();
     writes.push({path,method,body});
     if(path===docPath&&method==='PUT'&&body.version===doc.version){
      doc.body=body.body;doc.version='doc-'+(writes.length+1);return ok({version:doc.version})
     }
     if(path===taskPath&&method==='POST'&&body.version===book.version){
      const id=book.tasks.length+1;
      book.tasks.push({id,text:body.title,star:body.star,done:false,tags:body.tags});
      book.version='book-'+id;return ok({version:book.version,id})
     }
     if(path===pillarPath&&method==='PUT'&&body.version===card.version&&typeof body.goals==='string'){
      card.goals=body.goals;card.version='card-'+(writes.length+1);return ok({version:card.version})
     }
     if(allowBooking&&!remote&&path===calendarPath&&method==='POST'){
      events.push({id:body.request_id,title:body.title,start:body.start+':00+08:00',
       end:body.end+':00+08:00',source:body.source,all_day:body.all_day});
      return ok({id:body.request_id})
     }
    }
   }
   errors.push('Unexpected or unapproved request '+method+' '+path);return route.abort()
  });
  const room=page.locator('#dialog .journeySheet .jr');
  const turn=id=>page.locator('#dialog .jr[data-turn="'+id+'"]').waitFor();
  const action=id=>room.locator('[data-j="'+id+'"]');
  const answer=room.locator('.jrComposer textarea[name=answer]');
  const send=async value=>{
   await answer.fill(value);
   await action('send').click()
  };
  const snapshot=async stage=>{
   assert.deepEqual(errors,[]);
   assert(await room.evaluate(n=>[n,n.querySelector('.jrScroll'),n.querySelector('.jrConversation')].every(v=>{
    const r=v.getBoundingClientRect();
    return r.width>0&&r.left>=-2&&r.right<=innerWidth+2&&v.scrollWidth<=v.clientWidth+2
   })),'Horizontal overflow on '+stage+' at '+width);
   await page.screenshot({path:join(dir,'goal-'+stage+'-'+width+'.png'),animations:'disabled'})
  };
  const changes=path=>writes.filter(w=>w.path===path);
  await page.goto(host+entry+'?open=meet');
  await turn('invitation');
  await action('focus').click();
  await turn('goal-review');
  assert.equal(await room.locator('.jrSlot').count(),1);
  assert((await room.innerText()).includes('25 min'));
  await snapshot('first-win');
  assert.equal(writes.length,0);
  await action('slot-0').click();
  await action('edit-time').click();
  await turn('goal-time');
  await action('back').click();
  await turn('goal-review');
  assert.equal(await action('slot-0').getAttribute('aria-pressed'),'false');
  assert.equal(await action('save-plan').innerText(),'Save goal only');
  await action('edit-time').click();
  await turn('goal-time');
  await snapshot('edit');
  await room.locator('[name=planDay]').fill(day);
  await room.locator('[name=planTime]').fill('09:30');
  await room.locator('[name=planLength]').fill('30');
  await action('check-time').click();
  await room.locator('.jrNote').filter({hasText:'busy'}).waitFor();
  assert.equal(writes.length,0);
  await room.locator('[name=planTime]').fill('10:00');
  await action('check-time').click();
  await turn('goal-review');
  assert.match(await room.locator('.jrSlot').innerText(),/10:00[\s\S]*30 min/);
  assert.equal(await action('slot-0').getAttribute('aria-pressed'),'false','Keep the choice after a failed and successful time check');
  assert.equal(await action('save-plan').innerText(),'Save goal only');
  assert.equal(writes.length,0);
  await page.goto(host+entry+'?open=meet');
  await turn('invitation');
  await send('Walk for 30 minutes every Tuesday at 7 am');
  await turn('goal-review');
  assert.match(await room.locator('.jrSlot').innerText(),/Tue,? 22 Dec[\s\S]*07:00[\s\S]*30 min/);
  await page.goto(host+entry+'?open=meet');
  await turn('invitation');
  await send('I want to learn Spanish on Sundays after 6 pm for 30 minutes');
  await turn('goal-review');
  assert.match(await room.locator('.jrSlot').innerText(),/Sun,? 27 Dec[\s\S]*18:15[\s\S]*Learn Spanish[\s\S]*30 min/);
  assert.equal(writes.length,0);
  await snapshot('spanish');
  if(!remote){
   data['/api/native/focus-activity']={enabled:true,active:false,records:[18,19,20].map(i=>({day:'2026-12-'+i,time:'14:00',minutes:45,active:43,away:2,switches:2,finished:true}))};
   await page.goto(host+entry+'?open=meet');
   await turn('invitation');
   await send('Get more deep work done');
   await turn('goal-review');
   assert((await room.innerText()).includes('45 min'));
   assert((await room.innerText()).includes('afternoon'));
   assert.equal(writes.length,0);
   await snapshot('personalised');
   data['/api/native/focus-activity']={enabled:false,records:[],active:false}
  }
  await page.goto(host+entry+'?open=goal');
  await page.evaluate(()=>document.fonts.ready);
  await turn('goal-intake');
  await send(goal);
  await turn('goal-pillar');
  assert((await room.innerText()).includes('Learning'));
  await action('confirm-pillar').click();
  await turn('goal-start');
  await send('I can introduce myself but need notes for my project.');
  await turn('goal-step');
  await send('Practise my opening sentences with a friend');
  await turn('goal-rhythm');
  await send('Twice a week for 25 minutes in the mornings for eight weeks.');
  await turn('goal-review');
  assert((await room.innerText()).includes(goal));
  assert((await room.innerText()).includes('10:15'),'Offer a slot after the team review');
  assert.equal(writes.length,0,'No writes during the conversation');
  assert.equal(await action('slot-0').getAttribute('aria-pressed'),'true');
  assert.equal(await action('slot-1').getAttribute('aria-pressed'),'true');
  await snapshot('review');
  if(remote){
   const cue=room.getByRole('button',{name:'Review tasks',exact:true});
   const visible=locator=>locator.evaluate(el=>{
    const r=el.getBoundingClientRect(),view=el.closest('.jrScroll')?.getBoundingClientRect();
    return r.height>0&&r.top>=(view?.top??0)-1&&r.bottom<=(view?.bottom??innerHeight)+1
   });
   await cue.waitFor();
   assert(await visible(cue),'Task review must be reachable without scrolling');
   assert(!await visible(action('save-plan')),'Test phone needs a scroll to reach Save');
   await cue.click();
   assert.equal(writes.length,0,'Reviewing must not save the plan or add a task');
   assert(await room.locator('.jrSlots').evaluate(n=>document.activeElement===n));
   assert(await visible(action('slot-0'))&&await visible(action('slot-1')));
   assert(await visible(action('save-plan')));
   assert.equal(await action('slot-1').getAttribute('aria-pressed'),'true');
   await snapshot('tasks')
  }else assert(await action('review-tasks').isHidden());
  await action('slot-1').click();
  await action('edit-time').click();
  await turn('goal-time');
  await action('back').click();
  await turn('goal-review');
  assert.equal(await action('slot-1').getAttribute('aria-pressed'),'false');
  assert.equal(await action('slot-0').getAttribute('aria-pressed'),'true');
  assert.equal(writes.length,0,'Adjusting the proposal only changes the draft');
  allowSave=true;
  await action('save-plan').click();
  await turn('goal-saved');
  assert.equal(changes(docPath).length,1);
  assert.equal(changes(pillarPath).length,1);
  assert(doc.body.startsWith(note));
  for(const value of ['Goal: '+goal,'Pillar: Learning','Focus minutes: 25','Weeks: 8','Preferred time: Morning','Start: '+day])assert(doc.body.includes(value),value);
  assert(card.goals.startsWith(previous)&&card.goals.includes(goal));
  assert.deepEqual(Object.keys(changes(pillarPath)[0].body).sort(),['goals','version']);
  assert.deepEqual(card.onboarding,original.onboarding);
  assert.equal(card.why,original.why);
  assert.equal(card.current_state,original.current_state);
  const tag=doc.body.match(/- Task tag: (season-[a-z0-9-]+)/)?.[1];
  assert(tag);
  assert.deepEqual(book.tasks[0],unrelated);
  assert.equal(changes(taskPath).length,1);
  const task=book.tasks[1];
  assert(task.tags.includes('on-'+day)&&task.tags.includes('focus')&&task.tags.includes(tag));
  assert.match(task.text,/^10:15 · .+ · 25 min$/);
  assert.equal(changes(calendarPath).length,0,'Saving a task alone must not reserve calendar time');
  await snapshot('saved');
  if(remote){
   assert(await action('book').isHidden());
   const [file]=await Promise.all([page.waitForEvent('download'),action('export').click()]);
   await turn('goal-done');
   assert.match(file.suggestedFilename(),/\.ics$/i);
   const chunks=[];
   for await(const chunk of await file.createReadStream())chunks.push(chunk);
   const content=Buffer.concat(chunks).toString('utf8').replace(/\r\n /g,'');
   assert.match(content,/BEGIN:VCALENDAR/);
   assert.equal(content.match(/BEGIN:VEVENT/g)?.length,1);
   assert.match(content,/DTSTART:20261221T021500Z/);
   assert.match(content,/DTEND:20261221T024000Z/);
   assert.match(content,/CLASS:PRIVATE/);
   assert.doesNotMatch(content,/ATTENDEE|VALARM|DESCRIPTION/);
   assert(!content.includes(note)&&!content.includes(previous));
   assert.equal(changes(calendarPath).length,0);
  }else{
   await action('book').click();
   await turn('goal-book');
   assert.equal(changes(calendarPath).length,0,'Previewing a reservation must not create an event');
   assert((await room.innerText()).includes('10:15'));
   await snapshot('approval');
   allowBooking=true;
   await action('confirm-book').click();
   await turn('goal-done');
   assert.equal(changes(calendarPath).length,1);
   const entry=changes(calendarPath)[0].body;
   assert.equal(entry.source,'windows-local');
   assert.equal(entry.tz,timezone);
   assert.equal(entry.start,day+'T10:15');
   assert.equal(entry.end,day+'T10:40');
   assert(entry.request_id&&entry.title);
   await snapshot('booked')
  }
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS goal conversation, review, task, pillar, season, '+(remote?'calendar file':'approved local booking'),width)
 }
}finally{await browser.close()}
