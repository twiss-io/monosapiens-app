// Exercise the packed client against synthetic Hermes results, never a real
// calendar or account. The service has separate tests for the raw stream.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||(process.env.MS_TEST_DIR&&fileURLToPath(new URL(process.env.MS_TEST_DIR,import.meta.url)));
const html=await readFile(dir?join(dir,'Monosapiens-Connected.html'):new URL('../../../../server/hud/cockpit/index.html',import.meta.url));
const origin='https://strategy.invalid',entry='/hud/cockpit/';
const plan={pillar:'Career',metric:'Routine approvals handled without escalation',
 challenge:'Can your lead recognise the exceptions?',question:'Which decisions still need your signature?',
 phases:['Agree on a threshold.','Test a sample of approvals.','Review outstanding exceptions.'],
 step:'Identify five recent routine approvals',minutes:30};
const pillars=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'].map((title,i)=>{
 const id=String(i+1).padStart(2,'0');
 return {id,title,folder:id+'-'+title.toLowerCase(),answered:3,total:5,pct:60,parts:{card:60}}
});

function setup({muted,mode}){
 const live=mode==='first-live'||mode==='live'||mode==='decline'||mode==='arrival';
 if(live){
  localStorage.setItem('ms.voice.options.v1',JSON.stringify({output:'device:fixture'}));
  window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
 }
 if(!mode.startsWith('arrival')&&mode!=='first-live')localStorage.setItem('monosapiens.arrival.v1','seen');
 localStorage.setItem('ms.interaction.speak',muted?'off':'on');
 localStorage.setItem('ms.interaction.quick',live?'on':'off');
 const test=window.voiceFixture={tracks:[],output:0,local:0,lines:[],requests:0};
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
  test.requests++;
  if(mode==='arrival-denied')throw new DOMException('Fixture','NotAllowedError');
  const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination();
  await ctx.resume();
  // Feed the real endpoint detector a short PCM burst followed by silence.
  // Neither turn may require tapping Send. No physical mic or speaker is used.
  test.burst=()=>{
   const source=ctx.createOscillator();source.connect(sink);
   source.start();source.stop(ctx.currentTime+.52)
  };
  const [track]=sink.stream.getAudioTracks(),stop=track.stop.bind(track);
  test.tracks.push(track);
  track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
  return sink.stream
 }});
 Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
  getVoices:()=>live?[{voiceURI:'fixture',name:'local',lang:'en-SG',localService:true}]:[],
  cancel(){},speak(line){
   test.local++;test.lines.push(line.text);line.onstart?.();
   setTimeout(()=>line.onend?.(),120)
  }
 })});
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  if(this.buffer?.sampleRate===16000)test.output++;
  return start.apply(this,args)
 }
}

async function exercise(browser,phone,chat,muted=true,mode='normal'){
 const arriving=mode.startsWith('arrival');
 const name=[phone?'phone':'desktop',chat?'chat':'overview',muted?'text':'spoken',mode].join(' ');
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:900},
  timezoneId:'Asia/Singapore',isMobile:phone,hasTouch:phone,serviceWorkers:'block',reducedMotion:arriving&&!phone?'no-preference':'reduce'});
 page.setDefaultTimeout(9000);
 const issues=[],turns=[],messages=[],queries=[];
 const plans=[];
 let packet,blocked,unblock;
 const slot={title:'Sketch the handover tomorrow morning for 35 minutes',action:'time',pillar:'Career',why:'Protect one short session to test the handover.',explicit:true};
 // With Learning available the first session starts directly in Overview.
 // Also cover the guided voice fallback when the folder is unavailable.
 const snapshot={
  '/api/life':{person:{id:'sample',alias:'Sam',timezone:'Asia/Singapore'},today:'2026-12-23',pillars,activity:[],voice:{eleven:true}},
  '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
  '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
  '/api/vault/doc/current-season':{body:'Private fixture note',version:'s1'},'/api/vault/doc/north-star':{body:'',version:'n1'},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},'/api/pillars/measures':{},'/api/pillars/07':{entities:[],links:[],numbers:{}},'/api/pillars/03':{entities:[],links:[],numbers:{}}
 };
 if(arriving||mode==='first-live'){
  snapshot['/api/life'].person.alias='';
  snapshot['/api/life'].pillars=pillars.map(p=>({...p,folder:arriving&&p.id==='06'?'':p.folder,answered:0,pct:0,parts:{card:0}}))
 }
 if(mode==='plan')snapshot['/api/vault/tasks'].tasks.push({id:1,text:'Confidential supplier decision',tags:['career','blocked'],done:false});
 page.on('pageerror',e=>issues.push(e.message));
 await page.addInitScript(setup,{muted,mode});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'){
    if(p===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
    if(p==='/favicon.ico')return route.fulfill({status:204});
    if(snapshot[p])return route.fulfill({headers:{'X-Monosapiens-Pairing':phone&&!arriving?'phone':'desktop'},json:{ok:true,...snapshot[p]}})
   }
   if(phone&&req.method()==='POST'&&p==='/api/pairing/status')return route.fulfill({json:{ok:true,required:true,status:'paired'}});
   if(req.method()==='GET'&&p.startsWith('/api/vault/pillars/'))return route.fulfill({json:{id:p.split('/').pop(),version:'p1',goals:'',why:'',current_state:'',notes:[],onboarding:[],onboarding_version:'o1',answers:{}}});
   if(req.method()==='POST'&&p==='/api/chats')return route.fulfill({json:{ok:true,id:'strategy-test'}});
   if(req.method()==='POST'&&p==='/api/chats/strategy-test/send'){
    plans.push(req.postDataJSON().input);
    return route.fulfill({json:{ok:true,text:JSON.stringify(plan)}})
   }
   if(req.method()==='POST'&&p==='/api/chat'){
    const b=req.postDataJSON();queries.push(b);
    const result=packet;
    if(blocked)await blocked;
    messages.push({role:'user',via:'hud',content:b.input},{role:'assistant',via:'hud',content:result.text});
    if(req.headers().accept==='application/x-ndjson')return route.fulfill({
     contentType:'application/x-ndjson',body:JSON.stringify({type:'done',result})+'\n'
    });
    return route.fulfill({json:result})
   }
  }
  issues.push(req.method()+' '+p);return route.abort()
 });
 await page.routeWebSocket(/.*/,ws=>{
  if(ws.url()!=='wss://strategy.invalid/ws'){issues.push('Unexpected socket');return ws.close()}
  const t={bytes:0,send:event=>ws.send(JSON.stringify(event)),audio:()=>ws.send(Buffer.alloc(32000))};
  turns.push(t);
  ws.onMessage(data=>{
   if(typeof data!=='string'){t.bytes+=data.length;return}
   const packet=JSON.parse(data);
   if(packet.type==='start')t.start=packet;
   else if(packet.type==='stop')t.stop=packet;
   else issues.push(packet.type)
  })
 });
 async function until(test,hint){
  const end=Date.now()+8000;
  while(!test()){
   assert.deepEqual(issues,[]);
   assert(Date.now()<end,name+' '+hint);await sleep(20)
  }
 }
 const tap=selector=>phone?page.locator(selector).tap():page.locator(selector).click();
 async function say(text){
  const index=turns.length;
  await tap(chat?'.mainComposer [data-voice]':'#dcSpeak');
  await until(()=>turns[index]?.bytes>0,'missing simulated input');
  const turn=turns[index];
  assert.equal(turn.start.strategy_planning,true);
  assert.equal(turn.start.conversation,'monosapiens-main');
  await tap(chat?'.mainComposer [data-stop]:enabled':'#micCue [data-act=finish]');
  await until(()=>turn.stop,'missing stop request');
  assert.equal(turn.stop.speak,!muted);
  turn.send({type:'transcript',text});
  return turn
 }
 function finish(turn,text,reply){
  const meta={via:'voice',ts:'2026-12-23T07:30:00+08:00'};
  messages.push({...meta,role:'user',content:text},{...meta,role:'assistant',content:reply});
  turn.send({type:'done',timing:{response_text:reply},spoken_text:reply,guidance:packet.guidance})
 }
 try{
  await page.clock.setFixedTime(new Date('2026-12-23T08:00:00Z'));
  await page.goto(origin+entry+(chat?'?open=chat':''));
  await page.locator('#phone[data-source="Vault"]').waitFor({state:'attached'});
  // Follow Overview's automatic handoff when a reply opens Main chat.
  const input=page.locator('.mainComposer textarea:visible, #dcInput:visible').last();
  const guide=page.locator('.chatGuide:visible,.replyGuide:visible').last();
  const bubble=page.locator('.wfLog:visible,.answerReading:visible').last();
  async function ask(line,text,guidance,wait=true){
   packet={text,guidance};
   const before=queries.length;
   await input.fill(line);
   await tap(await page.locator('.mainComposer').isVisible()?'.mainComposer button[type=submit]':'#dcSend');
   await until(()=>queries.length>before,'No chat request');
   const b=queries.at(-1);
   assert.equal(b.input,line);assert.equal(b.guidance.version,1);
   assert(!JSON.stringify(b.guidance).includes('Private fixture'));
   if(wait)await bubble.getByText(text,{exact:false}).last().waitFor();
   assert.equal(queries.length,before+1)
  }
  if(mode==='workspace'){
   // The first turn opens the real growth view. Later questions keep the
   // same panel mounted, even when the server suggests another destination.
   await input.fill('How am I progressing in Career?');
   await tap(chat?'.mainComposer button[type=submit]':'#dcSend');
   const lane=page.locator('.psSheet[data-pillar="6"] .workLane');
   const field=lane.locator('.guideEntry input');
   await field.waitFor();
   await page.locator('.psSheet .growthReview:visible').waitFor();
   assert.equal(queries.length,0);
   await lane.evaluate(node=>node.dataset.probe='original');
   await field.evaluate(el=>el.blur());
   await page.keyboard.type('Could I delegate more?');
   assert.equal(await field.inputValue(),'Could I delegate more?');
   packet={text:'Try delegating one approval.',guidance:{action:'open',pillar:'Time',explicit:false}};
   await field.press('Enter');
   await until(()=>queries.length===1,'missing question from the lane');
   assert.equal(queries[0].guidance.view,'growth');
   assert.equal(queries[0].guidance.pillar,'Career');
   assert(!JSON.stringify(queries).includes('Private fixture'));
   await page.waitForFunction(()=>document.querySelector('.psAsk .wlLines')?.textContent.includes('Try delegating one approval.'));
   assert.equal(await lane.getAttribute('data-probe'),'original');
   if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,(phone?'phone':'desktop')+'-work-review.png'),animations:'disabled'});
   await field.fill('Show my Health growth');
   await field.press('Enter');
   await page.locator('.psSheet[data-pillar="2"] .growthReview:visible').waitFor();
   const next=page.locator('.psSheet .workLane .guideEntry input');
   blocked=new Promise(resolve=>{unblock=resolve});
   packet={text:'Another suggestion',guidance:{action:'open',pillar:'Finance',explicit:true}};
   await next.fill('Bring up the numbers we talked about');
   await next.press('Enter');
   await until(()=>queries.length===2,'missing second question');
   await page.locator('.psSheet .sheetTop [data-act=close]').click();
   unblock();await sleep(450);
   assert.equal(await page.locator('.psSheet').count(),0);
   assert.deepEqual(issues,[]);
   console.log('PASS',name,'visible growth, in-place question, typing, explicit switch, stale reply ignored');return
  }
  if(arriving){
   const start=page.locator('#arrivalVoice');
   await start.waitFor();
   await start.click({trial:true});
   if(!phone){
    const original=page.viewportSize();
    await page.setViewportSize({width:568,height:320});
    await page.waitForFunction(()=>{
     const box=sel=>document.querySelector(sel)?.getBoundingClientRect();
     const seal=box('#wakeSeal'),heading=box('#arrivalTitle'),button=box('#arrivalVoice');
     return seal?.height>0&&box('#arrivalSkip').bottom<seal.top&&seal.bottom<Math.min(heading.top,button.top)&&
       heading.right<button.left&&button.right<=innerWidth&&box('#arrivalFoot').bottom<=innerHeight
    });
    await page.setViewportSize(original)
   }
   if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,(phone?'phone':'desktop')+'-arrival-voice.png'),animations:'disabled'});
   assert.equal(await page.evaluate(()=>window.voiceFixture.requests),0);
   assert.equal(turns.length,0);
   assert.match(await page.locator('#arrivalFoot').innerText(),/transcript is saved/);
   await tap('#arrivalVoice');
   await page.locator('#firstMeeting').waitFor({state:'detached'});
   assert.equal(await page.evaluate(()=>window.voiceFixture.requests),1);
   if(mode==='arrival-denied'){
    await page.locator('#dialog [data-act=compose]').click();
    await input.waitFor();await input.fill('My first priority');
    assert.equal(await input.inputValue(),'My first priority');
    assert.deepEqual(issues,[]);console.log('PASS microphone denial leaves a usable text composer');return
   }
  }
  if(mode==='first-live'){
   await input.waitFor();
   await page.locator('#dcSpeak').waitFor();
   assert.equal(await page.evaluate(()=>window.voiceFixture.requests),0);
   assert.equal(turns.length,0);
   mode='live';
  }
  if(mode==='live'||mode==='decline'||mode==='arrival'){
   const first='I’m still the one signing every invoice.';
   const topic='Hand routine approvals to one team lead';
   async function speak(index,line,text,guidance){
    await until(()=>turns[index]?.bytes>0,'did not start listening for turn '+index);
    const t=turns[index];
    if(index===1){
     assert.equal(t.start.guidance.offer,'goal');
     assert.equal(t.start.guidance.topic,topic);
     if(chat)await guide.getByText('Review Career goal').waitFor()
    }
    await page.evaluate(()=>window.voiceFixture.burst());
    await until(()=>t.stop,'pause did not submit '+line);
    assert.equal(t.stop.output,'device');
    t.send({type:'transcript',text:line});
    t.send({type:'reply_delta',text});
    packet={guidance};finish(t,line,text)
   }
   if(!arriving)await tap(chat?'.mainComposer [data-voice]':'#dcSpeak');
   await speak(0,first,'Would you like to review a handover goal?',{action:'goal',title:topic,pillar:'Career',explicit:false});
   if(mode==='live'||mode==='arrival'){
    await speak(1,'Yes.','Let’s take a look.');
    const field=page.locator('[name=pillarGoal]');
    await field.waitFor();assert.equal(await field.inputValue(),topic);
    assert.equal(turns.length,2)
   }else{
    await speak(1,'Not now.','We can leave it there.');
    await until(()=>turns[2]?.bytes>0,'declining stopped voice');
    assert(!turns[2].start.guidance.offer);assert(!turns[2].start.guidance.topic);
    assert.equal(await page.locator('[name=pillarGoal]').count(),0);
    await tap(chat?'.mainComposer [data-cancel]':'#micCue [data-act=cancel]')
   }
   assert.equal(queries.length,0);assert.equal(plans.length,0);
   await page.waitForFunction(()=>window.voiceFixture.tracks.every(t=>t.readyState==='ended'));
   assert.deepEqual(issues,[]);console.log('PASS',name,'two automatic submissions, scoped preview, mic released');return
  }
  if(mode==='voice'){
   const line='All these approvals keep landing on me. Help me make space for a handover.';
   const t=await say(line);
   assert.equal(t.start.guidance.version,1);
   packet={guidance:slot};
   t.send({type:'reply_delta',text:'Let’s test one handover.'});
   finish(t,line,'Let’s test one handover.');
   await page.locator('.jr[data-turn=goal-review]').waitFor();
   assert.match(await page.locator('.jrSlot').first().innerText(),/35 min/);
   assert.equal(queries.length,0)
  }else{
   const topic='Delegate weekly sign-off to one lead';
   const proposal={action:'goal',title:topic,why:'Start with one decision that can move without you.',pillar:'Career',explicit:false};
   await ask('I have become the bottleneck and sign every invoice myself.','Which approval could your team own first?',proposal);
   await guide.getByText('Review Career goal').waitFor();
   const btn=guide.locator('button').first();await btn.click({trial:true});
   const bounds=await btn.boundingBox();assert(bounds&&bounds.y>=0&&bounds.y+bounds.height<=page.viewportSize().height);
   if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,(phone?'phone':'desktop')+'-'+(chat?'chat':'overview')+'-suggestion.png'),animations:'disabled'});
   await ask('What would I risk by doing that?','You might miss an exception. What needs your approval?',{action:'clarify'});
   assert.equal(queries.at(-1).guidance.topic,topic);
   assert.equal(queries.at(-1).guidance.pillar,'Career');
   if(mode==='plan'){
    assert.deepEqual(queries[0].guidance.signals,['Career · A task is marked blocked.']);
    assert(!JSON.stringify(queries).includes('Confidential supplier decision'));
    await input.fill('Turn that into a 90-day plan');
    await tap(chat?'.mainComposer button[type=submit]':'#dcSend');
    await until(()=>plans.length===1,'missing planner request');
    assert(plans[0].includes(topic));assert.equal(queries.length,2);
    assert(plans[0].includes('sign every invoice myself'));
    assert(!plans[0].includes('Confidential supplier decision'));
    const sheet=page.locator('.strategyPanel');
    await sheet.locator('[data-sp=save]').waitFor();
    assert.equal(await sheet.locator('#spIndex').inputValue(),'6');
    assert.equal(await sheet.locator('[name=step]').inputValue(),plan.step);
    assert.equal(await sheet.locator('.spRoad li').count(),3);
    assert((await sheet.innerText()).includes(plan.challenge));
    assert.deepEqual(issues,[]);console.log('PASS indirect follow-up into editable Career plan, no save');return
   }
   if(mode==='correct'){
    const title='Delegate supplier approvals only';
    await ask('Actually, hand off supplier approvals only.','I’ll narrow the draft.',{...proposal,title,explicit:true},false);
    const field=page.locator('[name=pillarGoal]');
    await field.waitFor();assert.equal(await field.inputValue(),title);
    assert.deepEqual(issues,[]);console.log('PASS correction replaces earlier proposal');return
   }
   await ask('Actually just listen for a bit.','I’m listening.',{...proposal,explicit:true});
   assert.equal(queries.at(-1).guidance.topic,undefined);
   assert.equal(await guide.locator('button').count(),0);
   assert.equal(await page.locator('.pillarDraft').count(),0);
   await ask('I have something else on my mind.','Tell me more.',{...slot,action:'delete'});
   assert.equal(await page.locator('.jr').count(),0);
   assert.equal(await guide.locator('button').count(),0);
   if(!chat&&!phone){
    if(await page.locator('.mainComposer').isVisible()){
     await tap('#dialog .sheetTop button[data-act=close]');
     await page.locator('.mainComposer').waitFor({state:'hidden'});
    }
    blocked=new Promise(resolve=>{unblock=resolve});
    await ask('Give the handover a moment in my week.','Here’s an idea.',slot,false);
    // The automatic chat handoff is already on Chat. Leave the pending
    // conversation and reopen it so this really tests a new view.
    if(await page.locator('.mainComposer').isVisible()){
     await tap('#dialog .sheetTop button[data-act=close]');
     await page.locator('.mainComposer').waitFor({state:'hidden'});
    }
    await page.locator('[data-act=chat-main]:visible').first().click();
    await page.locator('.mainComposer').waitFor();
    unblock();await page.waitForTimeout(550);
    assert.equal(await page.locator('.jr').count(),0);
    assert(await page.locator('.mainComposer').isVisible());
    assert.deepEqual(issues,[]);console.log('PASS late reply leaves new view alone');return
   }
   await ask('The board only needs me on exceptions.','Could your lead own routine approvals?',proposal);
   await btn.waitFor();await btn.click();
   await page.locator('[name=pillarGoal]').waitFor();
   assert.equal(await page.locator('[name=pillarGoal]').inputValue(),topic);
   assert.equal(await page.locator('.guideRationale').textContent(),proposal.why)
  }
  assert.deepEqual(issues,[]);
  console.log('PASS',name,'single model turn, shared context, reviewed destination, no writes')
 }catch(e){
  console.error(name,issues,JSON.stringify(queries.at(-1)),(await page.locator('body').innerText()).slice(-420));throw e
 }finally{unblock?.();await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{
 for(const phone of [false,true])await exercise(browser,phone,phone,true,'workspace');
 if(!process.env.MS_WORKSPACE_ONLY){
 await exercise(browser,false,false,false,'first-live');
 await exercise(browser,false,false,false,'arrival');
 await exercise(browser,true,false,true,'arrival-denied');
 for(const chat of [false,true])for(const mode of ['live','decline'])await exercise(browser,chat,chat,false,mode);
 await exercise(browser,false,true,true,'plan');
 await exercise(browser,true,true,true,'correct');
 for(const mode of ['normal','voice'])for(const phone of [false,true])for(const chat of [false,true])await exercise(browser,phone,chat,true,mode)
 }
}finally{await browser.close()}
