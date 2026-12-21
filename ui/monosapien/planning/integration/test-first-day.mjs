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
for(const [native,width,height] of [[true,1380,888],[true,390,844],[false,1280,820]]){
 const page=await browser.newPage({viewport:{width,height},timezoneId:timezone,reducedMotion:'reduce',serviceWorkers:'block',isMobile:width<500,hasTouch:width<500});
 page.setDefaultTimeout(9000);
 await page.clock.setFixedTime(new Date(day+'T09:00:00+08:00'));
 const meta={alias:'',timezone},pillars=names.map((title,i)=>{
  const id=String(i+1).padStart(2,'0');
  return {title,id,folder:id+'-'+title.toLowerCase(),answered:0,pct:0,total:2,parts:{card:0}}
 });
 const profile={version:'name-1',meta,body:''},tasks={version:'tasks-1',tasks:[]},doc={version:'goal-1',body:''};
 const cal={source:native?'windows-local':'none',events:[],connected:native,editable:native};
 const data={'/api/life':{today:day,person:meta,pillars,activity:[]},'/api/calendar':cal,'/api/vault/doc/profile':profile,
 '/api/chat/approvals':{approvals:[]},'/api/vault/people':{people:[]},'/api/vault/tasks':tasks,'/api/vault/doc/current-season':doc,
 '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/native/focus-activity':{enabled:false,records:[],active:false},
 '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
 '/api/vault/journal':{days:[]},['/api/vault/journal/'+day]:{version:'j1',body:''}};
 const index=[];
 for(const p of pillars){
  const onboarding=['What would you like to make more room for?','What gets in the way?'].map(q=>({q,a:'',options:[],example:''}));
  data['/api/vault/pillars/'+p.folder]={id:p.folder,version:'doc-1',goals:'',why:'',current_state:'',onboarding_version:'q1',onboarding};
  index.push(...onboarding.map(q=>({pillar:p.folder,q:q.q,answered:false})))
 }
 data['/api/onboarding/questions']={questions:index};
 const calls=[],issues=[],shots={};
 page.on('pageerror',e=>issues.push(e.message));
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
  const headers=native?{'X-Monosapiens-Native':'windows','X-Monosapien-Settings':'local'}:{};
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
     cal.events.push({id:body.request_id,title:body.title,source:body.source,all_day:false,start:body.start+':00+08:00',end:body.end+':00+08:00'});
     return ok({id:body.request_id})
    }
    if(method==='POST'&&path==='/api/chat'){
     if(body.input.includes('Maya')){
      data['/api/vault/people'].people.push({id:'maya',name:'Maya Lee'});
      data['/api/vault/people/maya']={id:'maya',name:'Maya Lee',orgs:['Fern Studio'],last_met:day};
      return ok({text:'I’ve made a note of Maya Lee.'})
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
 await el('#arrivalNext').waitFor();
 await shot('welcome','#arrivalNext');
 await el('#arrivalNext').click();await el('#arrivalName').fill('Sam');
 await shot('name','#arrivalSave');
 await el('#arrivalSave').click();await el('#firstMeeting').waitFor({state:'detached'});assert.equal(await el('.jr').count(),0);
 assert.equal(meta.alias,'Sam');
 await shot('invite','[data-act=first-help]');
 await el('[data-act=first-help]').click();await turn('help-choose');
 await shot('decide','[data-j=clear]');
 await action('clear');await turn('goal-review');
 assert.deepEqual(calls,['PUT /api/vault/doc/profile']);
 assert.match(await el('.jrTurn').innerText(),/10 min/i);
 await shot('review','[data-j=save-plan]');
 await action('save-plan');await turn('goal-saved');
 assert(!cal.events.length);assert(doc.body.includes('Weeks: 1'));assert.equal(tasks.tasks.length,1);
 await shot('saved','[data-j=book]'+(native?'':', [data-j=finish]'));
 if(!native){
  assert(!await el('[data-j=mic]').isVisible());
  await action('course');await turn('course');await action('chapter-5');await turn('course-question');
  await el('.jrComposer textarea').fill('Reading before breakfast');await action('send');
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
 await action('finish');await el('[data-act=my-step]').waitFor();
 await el('#setupNudge [data-setup=continue]').waitFor();
 assert(!await el('#setupNudge [data-act=first-help]').isVisible());
 await shot('home','[data-act=chat-main]:visible');
 await el('[data-act=chat-main]:visible').click();
 const question='How can I make this break feel like my own?';
 await el('.mainComposer textarea').fill(question);await el('.mainComposer [type=submit]').click();
 await page.locator('.wfLog article').filter({hasText:'Start with ten minutes'}).waitFor();
 await shot('chat');await close();
 await el('#dcInput').fill('Remember Maya Lee from Fern Studio.');await el('#dcSend').click();
 await el('.answerRecent[data-act=rec-person-maya]').waitFor();
 await shot('filed','.answerRecent');
 await el('.answerRecent').click();
 await el('.recIdentity').waitFor();assert.match(await el('#sheetTitle').innerText(),/Maya Lee/);
 await close();
 await el('#dcInput').fill('Show me my calendar.');await el('#dcSend').click();
 await el('#dialog:not([hidden])').waitFor();
 assert.match(await el('#dialog').innerText(),/calendar/i);
 await close();
 await el('.returnToday').click();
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
