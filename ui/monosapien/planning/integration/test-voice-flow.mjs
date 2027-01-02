// Isolated Mac cockpit. Browser capture uses a synthetic audio stream and the
// production worklet. No hardware, audio service, vault or network is used.
// Optional MS_VOICE_SHOTS points to a folder for the rendered checkpoints.
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=new URL(process.env.MS_TEST_DIR||'../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const shots=process.env.MS_VOICE_SHOTS;
if(shots)await mkdir(shots,{recursive:true});

function setup(){
 localStorage.setItem('monosapiens.arrival.v1','seen');
 localStorage.setItem('ms.interaction.quick','off');
 localStorage.setItem('ms.interaction.speak','on');
 const state=window.micTest={tracks:[],plays:0,deadlines:0};
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
  const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination();
  await ctx.resume();
  const [track]=sink.stream.getAudioTracks(),stop=track.stop.bind(track);
  state.softPhrase=()=>{
   // Well below the primary voice threshold, followed by real PCM silence.
   // Feed only the private test stream, never the system audio destination.
   const tone=ctx.createOscillator(),gain=ctx.createGain();
   gain.gain.value=.0055;tone.frequency.value=320;
   tone.connect(gain);gain.connect(sink);
   tone.start();tone.stop(ctx.currentTime+.9)
  };
  state.tracks.push(track);
  track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
  return sink.stream
 }});
 Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{getVoices:()=>[],cancel(){}})});
 const play=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){state.plays++;return play.apply(this,args)};
 // Keep real browser timers. Expose just the long direct-voice deadline so a
 // hung reply and irrelevant heartbeats can be tested without a minute's wait.
 const later=window.setTimeout.bind(window);
 window.setTimeout=(fn,ms,...args)=>{
  const id=later(fn,ms,...args);
  if(ms===65000){state.deadlines++;state.expire=()=>{clearTimeout(id);fn(...args)}}
  return id
 }
}
async function exercise(browser,mobile,chat){
 const name=(mobile?'phone':'mac')+'-'+(chat?'chat':'overview');
 const origin=mobile?'https://mac.test.ts.net:8443':'http://localhost:8765';
 const entry='/hud/cockpit/';
 const page=await browser.newPage({
  viewport:mobile?{width:390,height:844}:{width:1440,height:900},
  isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',
  locale:'en-SG',timezoneId:'Asia/Singapore',reducedMotion:'reduce'
 });
 page.setDefaultTimeout(8000);
 const errors=[],turns=[],messages=[
  {role:'user',content:'Where shall we meet?',via:'hud',ts:'2026-12-21T07:30:00+08:00'},
  {role:'assistant',content:'How about Tiong Bahru?',via:'hud',ts:'2026-12-21T07:30:00+08:00'}
 ];
 const endpoints={
  '/api/voice/options':{listening:'Whisper · small.en',offerStreaming:true,sonioxKey:true,voiceModel:'voice-model',chatModel:'chat-model',eleven:true,hasKey:true},
  '/api/vault/pillars/07-career':{id:'07-career',goals:'',why:'',current_state:'',version:'v1',onboarding_version:'v2',onboarding:[]},
  '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},activity:[],
   pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0}))},
  '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/notes':{notes:[]},
  '/api/entities':{entities:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},
  '/api/chats/main/messages':{messages}
 };
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===origin){
   if(req.method()==='GET'){
    if(url.pathname===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(endpoints[url.pathname])return route.fulfill({
     headers:{'X-Monosapiens-Pairing':mobile?'phone':'desktop'},json:{ok:true,...endpoints[url.pathname]}
    })
   }
   if(mobile&&req.method()==='POST'&&url.pathname==='/api/pairing/status')
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
  }
  errors.push(req.method()+' '+url.pathname);return route.abort()
 });
 await page.routeWebSocket(/.*/,ws=>{
  if(ws.url()!==origin.replace(/^http/,'ws')+'/ws'){errors.push('Unexpected socket');return ws.close()}
  const t={sendCue:()=>{ws.send(Buffer.alloc(1600));ws.send(Buffer.alloc(1600))},silent:()=>ws.send(Buffer.alloc(64000)),send:data=>ws.send(JSON.stringify(data)),bytes:0,commands:[]};
  turns.push(t);
  ws.onMessage(packet=>{
   if(typeof packet==='string'){
    const msg=JSON.parse(packet);
    t.commands.push(msg.type);
    if(msg.type==='stop')t.stop=msg;
    if(msg.type==='start'&&msg.career_planning!==true)errors.push('Missing guided actions');
    if(msg.type==='start'&&!!msg.stream_listening!==(!mobile&&!chat))errors.push('Unexpected transcription choice');
    if(msg.type==='start'&&msg.conversation!=='monosapiens-main')errors.push('Wrong thread')
   }else {
    if(t.stop||t.commands[0]!=='start')errors.push('PCM outside recording');
    t.bytes+=packet.length
   }
  })
 });
 await page.addInitScript(setup);
 const input=page.locator(chat?'.mainComposer textarea':'#dcInput');
 const wave=page.locator(chat?'.mainComposer [data-voice]':'#dcSpeak');
 const finish=page.locator(chat?'.mainComposer [data-stop]:enabled':'#micCue [data-act=finish]');
 const back=page.locator(chat?'.mainComposer [data-cancel]':'#micCue [data-act=cancel]');
 const cue=page.locator(chat?'.chatRecording':'#micCue');
 const words=page.locator(chat?'.wfLog':'#voiceWords');
 const reply=page.locator(chat?'.wfLog':'#sentence');
 const tap=el=>mobile?el.tap():el.click();
 const key=()=>page.keyboard.press('Control+Shift+Space');
 const shot=async phase=>{
  if(shots)await page.screenshot({path:join(shots,name+'-'+phase+'.png')})
 };
 async function until(test,hint){
  const limit=Date.now()+7000;
  while(!test()){
   assert.deepEqual(errors,[]);
   assert(Date.now()<limit,name+' '+hint+' '+JSON.stringify(turns));
   await sleep(25)
  }
 }
 async function begin(n,keyboard=false){
  if(keyboard)await key();else await tap(wave);
  await finish.waitFor();await back.waitFor();
  assert.equal(await back.getAttribute('aria-label'),'Back to chat');
  assert(await page.locator('.chatConsent:visible,.voiceWelcome:visible').count()===0);
  await until(()=>turns[n-1]?.bytes>0,'No microphone stream');
  assert.equal(turns.length,n);
  assert.deepEqual(turns.at(-1).commands,['start']);
  return turns.at(-1)
 }
 async function afterBack(n){
  await cue.waitFor({state:'hidden'});await input.waitFor();
  await page.waitForFunction(n=>window.micTest.tracks.length===n&&window.micTest.tracks.every(t=>t.readyState==='ended'),n);
  assert(await input.evaluate(el=>el===document.activeElement),'Text composer did not regain focus');
 }
 async function send(t){
  await tap(finish);await until(()=>t.stop,'Unsent turn');
  if(!chat){
   assert.equal(t.stop.output,'mac');
   assert.equal(t.stop.follow_chat,true);
   assert.equal(t.stop.local_words,'Tampines, kopi')
  }
  t.send({type:'agent_status',state:'transcribing'});
  await cue.filter({hasText:'Transcribing'}).waitFor();
  assert(!/Let me think/i.test(await page.locator('body').innerText()))
 }
 function commit(t,question,answer){
  const meta={via:'voice',ts:'2026-12-21T07:4'+turns.length+':00+08:00'};
  messages.push({...meta,role:'user',content:question},{...meta,role:'assistant',content:answer});
  t.send({type:'done',timing:{response_text:answer,stt_finalize_seconds:0.25,llm_time_to_first_token_seconds:0.52,time_to_first_tts_audio_byte_seconds:0.15,end_of_speech_to_first_audio_seconds:1.25},spoken_text:answer})
 }
 try{
  await page.goto(origin+entry+(chat?'?open=chat':''));
  await page.locator('#phone[data-source="Vault"]').waitFor({state:'attached'});
  await wave.waitFor();
  if(!chat){
   await tap(page.locator('.dcProfile'));
   const panel=page.locator('.personalSpace details[data-audio-options]');
   await tap(panel.locator(':scope > summary'));
   const output=panel.locator('select[data-output]'),wordsInput=panel.locator('input[data-words]');
   await output.selectOption('mac');
   await panel.locator('input[data-follow-chat]').check();
   await wordsInput.fill('Tampines, kopi');await wordsInput.blur();
   assert.equal(await panel.locator('[data-cloud]').isVisible(),!mobile,'Cloud settings belong on the desktop');
   assert.equal(await panel.locator('[data-stream]').isVisible(),!mobile);
   if(!mobile){
    await tap(panel.locator('[data-stream] > summary'));
    await tap(panel.locator('[data-stream-switch]'));
    await panel.locator('[data-engine]').filter({hasText:'Soniox'}).waitFor();
    await tap(panel.locator('[data-stream] > summary'))
   }
   await shot('voice-options');
   await tap(page.locator('#dialog .sheetTop [data-act=close]'));
   await panel.waitFor({state:'hidden'})
  }
  const first=await begin(1,!mobile);await shot('listening');
  if(chat){
   first.send({type:'partial_transcript',text:'I want to reflect'});
   await page.locator('.chatStatus[data-caption=listening]').filter({hasText:'I want to reflect'}).waitFor();
   assert.equal((await finish.innerText()).trim(),'Send');
   assert((await cue.innerText()).includes('Tap Send'));
   assert(!first.stop);
  }
  if(mobile)await tap(back);else await key();
  await afterBack(1);assert.deepEqual(first.commands,['start'],'Unsent audio submitted on exit');
  if(chat)assert.equal(await page.locator('.chatStatus').textContent(),'','Cancelled speech stayed in Chat');
  await input.fill('Unsent draft');await key();assert.equal(await input.inputValue(),'Unsent draft');
  assert.equal(turns.length,1,'Shortcut interrupted an existing draft');await input.fill('');

  await page.evaluate(()=>localStorage.setItem('ms.interaction.quick','on'));
  const second=await begin(2);
  const q='Can we meet near Tiong Bahru MRT?',a='Yes, the cafe is close to the station.';
  second.send({type:'partial_transcript',text:'Can we meet near Tiong Bahru'});
  await page.locator(chat?'.chatStatus':'#voiceWords').filter({hasText:'Can we meet'}).waitFor();
  if(chat){
   assert((await cue.innerText()).includes('Pause to send'));
   assert((await page.locator('.chatStatus').innerText()).includes('Live draft'));
   assert(!second.stop,'A partial caption alone sent a silent recording');
   await shot('live-caption')
  }
  await send(second);assert.equal(second.stop.speak,true);
  if(chat)await page.locator('.chatStatus[data-caption=sending]').waitFor();
  second.send({type:'transcript',text:q});
  second.send({type:'run_started',run_id:'ours'});
  second.send({type:'agent_status',state:'thinking'});
  await cue.filter({hasText:'Getting your reply'}).waitFor();
  await words.filter({hasText:q}).waitFor();
  if(chat)assert.equal(await page.locator('.chatStatus[data-caption]').count(),0);
  second.send({type:'agent_status',state:'tool_use'});
  await cue.filter({hasText:'Checking details'}).waitFor();await shot('checking');
  second.send({type:'reply_delta',run_id:'other',text:'Another user'});
  second.send({type:'reply_delta',source:'chat',text:'Different chat'});
  second.send({type:'reply_delta',run_id:'ours',text:'Yes, the cafe'});
  second.send({type:'reply_delta',run_id:'ours',text:'is close to the station.'});
  await words.filter({hasText:a}).waitFor();
  assert(!/Another user|Different chat/.test(await words.innerText()));
  await shot('preview');
  await tap(back);await afterBack(2);
  await page.getByText('Finishing your reply in text…',{exact:true}).waitFor();
  await input.fill('Keep this follow-up draft');
  assert.deepEqual(second.commands,['start','stop'],'Returning to text stopped a submitted turn');
  commit(second,q,a);await reply.filter({hasText:a}).waitFor();
  await page.getByText('Finishing your reply in text…',{exact:true}).waitFor({state:'hidden'});
  assert.equal(await input.inputValue(),'Keep this follow-up draft');
  await input.fill('');await wave.waitFor();await shot('back');
  assert.equal(await page.evaluate(()=>window.micTest.plays),0);
  assert.equal(turns.length,2,'Mic reopened after switching to text');

  await page.evaluate(()=>localStorage.setItem('ms.interaction.speak','off'));
  const third=await begin(3);
  await send(third);assert.equal(third.stop.speak,false);
  third.send({type:'transcript',text:'What time?'});
  third.send({type:'reply_delta',text:'Try 11 am.'});
  await cue.filter({hasText:'Writing'}).waitFor();
  await words.filter({hasText:'Try 11 am.'}).waitFor();
  commit(third,'What time?','Try 11 am.');
  await reply.filter({hasText:'Try 11 am.'}).waitFor();await wave.waitFor();
  assert.equal(await page.evaluate(()=>window.micTest.plays),0);
  assert.equal(turns.length,3,'Silent reply reopened microphone');

  await page.evaluate(()=>localStorage.setItem('ms.interaction.speak','on'));
  const fourth=await begin(4);await send(fourth);
  fourth.send({type:'transcript',text:'Any other time?'});
  fourth.send({type:'agent_status',state:'thinking',cue_bytes:3200});
  fourth.sendCue();
  await page.waitForFunction(()=>window.micTest.plays===2);
  fourth.send({type:'reply_delta',text:'Before lunch.'});fourth.silent();
  await page.waitForFunction(()=>window.micTest.plays===3);
  await cue.filter({hasText:'Speaking'}).waitFor();
  await tap(chat?back:page.locator('#micCue [data-act=read-reply]'));
  await afterBack(4);
  assert.deepEqual(fourth.commands,['start','stop'],'Reading a streaming reply must preserve the turn');
  commit(fourth,'Any other time?','Before lunch. I can do noon too.');
  await reply.filter({hasText:'I can do noon too.'}).waitFor();
  await wave.waitFor();
  if(!chat){
   await tap(page.locator('.dcProfile'));
   await tap(page.locator('.replySpeed summary'));
   const speed=await page.locator('.replySpeed').innerText();
   for(const time of ['0.25 s','0.52 s','0.15 s','1.25 s'])assert(speed.includes(time));
   assert(!speed.includes('Before lunch.'));
   assert(speed.includes('Mic stop to scheduled cue')&&speed.includes('Mic stop to scheduled reply'),speed);
   await tap(page.locator('#dialog .sheetTop [data-act=close]'));
  }
  const last=await begin(5);await send(last);
  last.send({type:'transcript',text:'What about Sunday?'});
  await cue.filter({hasText:'Getting your reply'}).waitFor();
  const deadlines=await page.evaluate(()=>window.micTest.deadlines);assert(deadlines>0);
  for(let i=0;i<4;i++)last.send({type:'agent_status',state:'thinking'});
  last.send({type:'agent_status',state:'tool_use'});
  await cue.filter({hasText:'Checking details'}).waitFor();
  assert.equal(await page.evaluate(()=>window.micTest.deadlines),deadlines,'Keepalive delayed the timeout');
  await page.evaluate(()=>window.micTest.expire());
  await page.getByText(/Voice timed out/).first().waitFor();
  await cue.waitFor({state:'hidden'});
  await until(()=>last.commands.includes('stop_run'),'Timed out turn was not cancelled');
  if(!chat)await tap(page.locator("#dialog .sheetTop [data-act=close]"));
  if(chat){
   const soft=await begin(6);
   await page.evaluate(()=>window.micTest.softPhrase());
   const question='Can we meet tomorrow?',response='Tomorrow works.';
   soft.send({type:'partial_transcript',text:question});
   await page.locator('.chatStatus[data-caption=listening]').waitFor();
   await until(()=>soft.stop,'Quiet voice with a live caption was never submitted');
   assert.deepEqual(soft.commands,['start','stop']);
   assert(soft.bytes>=32000*1.8,'Speech was cut short');
   soft.send({type:'transcript',text:question});
   commit(soft,question,response);
   await reply.filter({hasText:response}).waitFor();
   await wave.waitFor()
  }
  // A short status cue does not replace an answer if upstream speech fails.
  const fallback=await begin(chat?7:6);await send(fallback);
  await page.evaluate(()=>{
    window.micTest.local=[];
    window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
    speechSynthesis.getVoices=()=>[{localService:true,default:true,name:'Test',lang:'en-SG',voiceURI:'test'}];
    speechSynthesis.speak=line=>{
      window.micTest.local.push(line.text);
      line.onstart();line.onend();
    }
  });
  fallback.send({type:'transcript',text:'Show my open tasks'});
  fallback.send({type:'agent_status',state:'thinking',cue_bytes:3200});
  fallback.sendCue();
  commit(fallback,'Show my open tasks','You have one task.');
  await page.waitForFunction(()=>window.micTest.local.length);
  assert.deepEqual(await page.evaluate(()=>window.micTest.local),['You have one task.']);
  await page.evaluate(()=>{speechSynthesis.getVoices=()=>[]});
  // After speech finishes the hands-free session should listen again on its own.
  await until(()=>turns[chat?7:6]?.bytes>0,'Hands-free mode did not resume after device speech');
  if(chat){
   const prior=turns.at(-1);await send(prior);
   const prompt='What should I delegate first?',advice='Hand the weekly sales report to your lead.';
   const takeFloor=page.locator('.chatRecording [data-take-floor]');
   const history=Promise.withResolvers(),requested=Promise.withResolvers();
   await page.route('**/api/chats/main/messages',async route=>{
    const snapshot=structuredClone(messages);requested.resolve();
    await history.promise;await route.fulfill({json:{messages:snapshot}})
   },{times:1});
   prior.send({type:'transcript',text:prompt});
   prior.silent();prior.silent();
   await cue.filter({hasText:'Speaking'}).waitFor();
   assert(!await takeFloor.isVisible(),'Pending request could be interrupted by mistake');
   commit(prior,prompt,advice);await takeFloor.waitFor();await requested.promise;
   await shot('my-turn');
   assert(await reply.evaluate(log=>log.scrollHeight-log.scrollTop-log.clientHeight<32),
    'An untouched conversation must follow the latest voice answer');
   await tap(takeFloor);
   await until(()=>turns[8]?.bytes>0,'My turn did not resume listening');
   assert.equal(await page.evaluate(()=>window.micTest.tracks.length),7);
   assert.deepEqual(prior.commands,['start','stop']);
   await send(turns[8]);
   const follow='What should I keep?';
   turns[8].send({type:'transcript',text:follow});
   await reply.filter({hasText:follow}).waitFor();
   history.resolve();await sleep(140);
   assert((await reply.innerText()).includes(advice)&& (await reply.innerText()).includes(follow),
    'Slow history erased the next question or the previous answer');
   turns[8].silent();commit(turns[8],follow,'Keep the pricing decision.');
   await until(()=>turns[9]?.bytes>0,'Follow-up did not resume')
  }
  const plan=turns.at(-1);await send(plan);
  const request='Okay, 2027 I have career plan.';
  plan.send({type:'transcript',text:request});
  plan.send({type:'career_plan',year:2027});
  plan.send({type:'reply_delta',text:'What would you like to achieve?'});
  commit(plan,request,'What would you like to achieve?');
  await page.locator('.cpPlan #sheetTitle').filter({hasText:'Career 2027'}).waitFor();
  assert.equal(await page.locator('.cpMonths button').count(),12);
  assert.equal(turns.length,chat?10:7);
  assert(await page.evaluate(()=>window.micTest.tracks.every(t=>t.readyState==='ended')));
  assert.deepEqual(errors,[]);
  console.log('PASS',name,'voice entry, Back to chat, preview, muted reply, stale timeout, spoken career handoff')
 }catch(e){
  await shot('error');
  console.error(name,errors,turns,await cue.textContent().catch(()=>''));throw e
 }finally{await page.close()}
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio'
]});
try{
 for(const mobile of [true,false])for(const chat of [true,false])await exercise(browser,mobile,chat)
}finally{await browser.close()}
