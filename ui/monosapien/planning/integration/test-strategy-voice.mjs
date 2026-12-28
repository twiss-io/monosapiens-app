// Run against a packed dashboard, with no microphone, speaker, server or account.
// The two independent gates prove request/playback ordering, not hardware latency.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||(process.env.MS_TEST_DIR&&fileURLToPath(new URL(process.env.MS_TEST_DIR,import.meta.url)));
const html=await readFile(dir?join(dir,'Monosapiens-Connected.html'):new URL('../../../../server/hud/cockpit/index.html',import.meta.url));
const origin='https://strategy.invalid',entry='/hud/cockpit/';
const request='Build me a 90-day plan to grow my monthly net business cash flow from $6,000 to $20,000.';
const opener='The gap is fourteen thousand dollars per month.';
const plan={pillar:'Finance',metric:'Monthly net cash flow after delivery costs',
 challenge:'Can you collect cash before suppliers must be paid?',question:'How much cash does one deal contribute?',
 phases:['Compare the last three months.','Test one change in payment terms.','Confirm recurring cash over thirty days.'],
 step:'Compare actual payment dates with supplier deadlines',minutes:30};
const pillars=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'].map((title,i)=>{
 const id=String(i+1).padStart(2,'0');
 return {id,title,folder:id+'-'+title.toLowerCase(),answered:3,total:5,pct:60,parts:{card:60}}
});

function setup({muted,mode}){
 const live=mode==='live';
 if(live){
  localStorage.setItem('ms.voice.options.v1',JSON.stringify({output:'device:fixture'}));
  window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
 }
 localStorage.setItem('monosapiens.arrival.v1','seen');
 localStorage.setItem('ms.interaction.speak',muted?'off':'on');
 localStorage.setItem('ms.interaction.quick',live?'on':'off');
 const test=window.voiceFixture={tracks:[],output:0,local:0,lines:[]};
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
  const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination();
  await ctx.resume();
  const [track]=sink.stream.getAudioTracks(),stop=track.stop.bind(track);
  test.tracks.push(track);
  track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
  return sink.stream
 }});
 Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
  getVoices:()=>live?[{voiceURI:'fixture',name:'local',lang:'en-SG',localService:true}]:[],
  cancel(){},speak(line){
   test.local++;test.lines.push(line.text);line.onstart?.();
   if(test.local===1)setTimeout(()=>line.onend?.(),60)
  }
 })});
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  if(this.buffer?.sampleRate===16000)test.output++;
  return start.apply(this,args)
 }
}

async function exercise(browser,phone,chat,muted,mode='normal'){
 const name=[phone?'phone':'desktop',chat?'chat':'overview',muted?'text':'spoken',mode].join(' ');
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1366,height:900},
  timezoneId:'Asia/Singapore',isMobile:phone,hasTouch:phone,serviceWorkers:'block',reducedMotion:'reduce'});
 page.setDefaultTimeout(9000);
 const issues=[],turns=[],messages=[],queries=[];
 let topics=0,release;
 const slowPlan=new Promise(resolve=>{release=resolve});
 const snapshot={
  '/api/life':{person:{id:'sample',alias:'Sam',timezone:'Asia/Singapore'},today:'2026-12-23',pillars,activity:[],voice:{eleven:true}},
  '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
  '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
  '/api/vault/doc/current-season':{body:'Private fixture note',version:'s1'},'/api/vault/doc/north-star':{body:'',version:'n1'},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},'/api/pillars/measures':{}
 };
 page.on('pageerror',e=>issues.push(e.message));
 await page.addInitScript(setup,{muted,mode});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),p=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'){
    if(p===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
    if(p==='/favicon.ico')return route.fulfill({status:204});
    if(snapshot[p])return route.fulfill({headers:{'X-Monosapiens-Pairing':phone?'phone':'desktop'},json:{ok:true,...snapshot[p]}})
   }
   if(phone&&req.method()==='POST'&&p==='/api/pairing/status')return route.fulfill({json:{ok:true,required:true,status:'paired'}});
   if(req.method()==='POST'&&p==='/api/chats'){
    topics++;return route.fulfill({json:{ok:true,id:'strategy-test'}})
   }
   if(req.method()==='POST'&&p==='/api/chats/strategy-test/send'){
    queries.push(req.postDataJSON().input);
    await slowPlan;
    return route.fulfill({json:{ok:true,text:JSON.stringify(plan)}})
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
  turn.send({type:'done',timing:{response_text:reply},spoken_text:reply})
 }
 try{
  await page.clock.setFixedTime(new Date('2026-12-23T08:00:00Z'));
  await page.goto(origin+entry+(chat?'?open=chat':''));
  await page.locator('#phone[data-source="Vault"]').waitFor({state:'attached'});
  if(muted){
   const normal='Why is cash flow different from sales?',answer='A sale can be booked before payment.';
   const t=await say(normal);t.send({type:'reply_delta',text:answer});finish(t,normal,answer);
   await page.locator(chat?'.wfLog':'#sentence').filter({hasText:answer}).waitFor();
   assert.equal(topics,0);assert.equal(queries.length,0)
  }
  const turn=await say(request);
  turn.send({type:'strategy_plan'});
  if(chat)turn.send({type:'strategy_plan'}); // a duplicate signal must not start another model call
  turn.send({type:'reply_delta',text:opener});
  if(mode==='live')assert.equal(turn.stop.output,'device');
  else if(!muted)turn.audio();
  // Keep both the voice turn and deep planner unresolved until work overlaps.
  await until(()=>queries.length>0,'planner did not start before the voice turn finished');
  assert.equal(topics,1);
  assert.ok(queries[0].includes(request));
  assert.doesNotMatch(queries[0],/Private fixture note/);
  await page.locator(chat?'.wfLog':'#voiceWords').filter({hasText:opener}).waitFor();
  if(!muted&&mode!=='live')await page.waitForFunction(()=>window.voiceFixture.output>0);
  assert.equal(await page.locator('[data-sp=save]').count(),0);
  const draft='I need to protect Fridays';
  if(phone&&chat){
   // Also exercise a model response that arrives before the opening voice turn ends.
   const delivered=page.waitForResponse(r=>r.url().endsWith('/api/chats/strategy-test/send'));
   release();await (await delivered).finished();
   finish(turn,request,opener)
  }else{
   finish(turn,request,opener);
   await page.locator('.strategyPanel .spWait').waitFor();
   assert.equal(await page.locator('[data-sp=save]').count(),0,'A placeholder plan could be saved before the real result');
   const input=page.locator('.strategyPanel .spTalk input');
   const detail=mode==='cancel'||mode==='refine';
   if(muted||detail)await input.fill(draft);
   if(detail){
    await input.press('Enter');
    await page.locator('.spMessage').filter({hasText:'first draft'}).waitFor();
    assert.equal(queries.length,1);
    if(mode==='cancel'){
     await page.locator('[data-sp=stop]').click();
     await page.locator('[data-sp=save]').waitFor();
     assert.equal(await input.inputValue(),draft);
     release();
     await sleep(250);
     assert.equal(queries.length,1);
     assert.notEqual(await page.locator('[name=step]').inputValue(),plan.step);
     assert.equal(await input.inputValue(),draft);
     assert.deepEqual(issues,[]);
     console.log('PASS',name,'late results ignored, unsent correction recoverable');return
    }
   }
   release()
  }
  const sheet=page.locator('.strategyPanel');
  await sheet.locator('[data-sp=save]').waitFor();
  assert.equal(await sheet.locator('#spIndex').inputValue(),'9');
  const step=sheet.locator('[name=step]');
  assert.equal(await step.inputValue(),plan.step);
  if(muted)assert.equal(await sheet.locator('.spTalk input').inputValue(),draft,'Unsent text lost during background planning');
  assert.ok(await step.isEditable());
  assert.ok((await sheet.innerText()).includes(plan.challenge));
  assert.equal(await sheet.locator('.spRoad li').count(),3);
  assert.equal(await sheet.locator('[data-sp=retry]').count(),0);
  assert.equal(topics,1);assert.equal(queries.length,mode==='refine'?2:1);
  if(mode==='refine')assert.ok(queries[1].includes(draft));
  assert.equal(turns.length,muted?2:1);
  if(mode==='live'){
   await page.waitForFunction(()=>window.voiceFixture.lines.length===2);
   const [start,result]=await page.evaluate(()=>window.voiceFixture.lines);
   assert.equal(start,opener);
   assert.ok(result.includes(plan.step)&&result.includes(plan.question));
   await sheet.locator('.geStop').click()
  }
  assert.deepEqual(await page.evaluate(()=>({
   closed:window.voiceFixture.tracks.every(t=>t.readyState==='ended'),
   local:window.voiceFixture.local,output:window.voiceFixture.output
  })),{closed:true,local:mode==='live'?2:0,output:muted||mode==='live'?0:1});
  assert.deepEqual(issues,[]);
  console.log('PASS',name,'first reply while a single planner request is pending, editable handoff, no vault/calendar writes')
 }catch(error){
  console.error(name,issues,turns,(await page.locator('body').innerText({timeout:1800}).catch(()=>'')).slice(-700));
  throw error
 }finally{release();await page.close()}
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--mute-audio']});
try{
 for(const phone of [false,true])for(const chat of [false,true])await exercise(browser,phone,chat,phone!==chat);
 for(const mode of ['refine','cancel','live'])await exercise(browser,false,true,false,mode);
 await exercise(browser,false,false,false,'live')
}finally{await browser.close()}
