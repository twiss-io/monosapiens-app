// Offline release renderers. Playwright supplies a paired device, a synthetic
// microphone and both ends of the voice transport. Run the real PCM worklet.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=new URL(process.env.MS_TEST_DIR||'../release-review/',import.meta.url);
const origin='https://voice.invalid';
const sound=Buffer.alloc(16000); // Two half-second packets per reply.
for(let n=0;n<sound.length/2;n++)sound.writeInt16LE(Math.round(1600*Math.sin(n*.12)),n*2);

function installAudio(remote){
 localStorage.setItem('monosapiens.arrival.v1','seen');
 if(remote){
  window.monosapiensNative=true;
  window.monoPair=async()=>({required:true,status:'paired'});
  window.trialFetch=window.fetch.bind(window)
 }
 const mic=window.testMic={events:[],tracks:[]};
 // A network voice comes first to catch unsafe selection by list order.
 // Neither voice uses the machine's speech service.
 const synth=Object.assign(new EventTarget(),{
  calls:[],cancels:0,speaking:false,pending:false,local:true,
  getVoices(){
   const voices=[{name:'Network',lang:'en-US',localService:false}];
   if(this.local)voices.push({name:'Installed',lang:'en-GB',localService:true});
   return voices
  },
  speak(line){
   this.calls.push({text:line.text,voice:line.voice?.name});
   this.speaking=true;
   // Save the callback to simulate an end event already queued at cancel.
   const ended=line.onend;
   this.finish=()=>{this.speaking=false;ended?.()};
   line.onstart?.()
  },
  cancel(){this.cancels++;this.speaking=false}
 });
 Object.defineProperties(window,{
  speechSynthesis:{value:synth},
  SpeechSynthesisUtterance:{value:class{constructor(text){this.text=text}}}
 });
 const start=AudioBufferSourceNode.prototype.start;
 AudioBufferSourceNode.prototype.start=function(...args){
  mic.events.push('play');
  this.addEventListener('ended',()=>mic.events.push('ended'),{once:true,capture:true});
  return start.apply(this,args)
 };
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
  mic.events.push('request');
  if(!mic.allowed)await new Promise(resolve=>{mic.grant=()=>{mic.allowed=true;resolve()}});
  const ctx=new AudioContext(),tone=ctx.createOscillator(),gain=ctx.createGain();
  const dest=ctx.createMediaStreamDestination();
  gain.gain.value=0;tone.connect(gain).connect(dest);tone.start();await ctx.resume();
  // Use the audio clock so OS scheduling cannot lengthen the utterance.
  mic.speak=seconds=>{
   const at=ctx.currentTime+.02;
   gain.gain.cancelScheduledValues(at);
   gain.gain.setValueAtTime(.12,at);
   gain.gain.setValueAtTime(0,at+seconds)
  };
  const [track]=dest.stream.getAudioTracks(),stop=track.stop.bind(track);
  const enabled=Object.getOwnPropertyDescriptor(MediaStreamTrack.prototype,'enabled');
  Object.defineProperty(track,'enabled',{
   get:()=>enabled.get.call(track),
   set:value=>{
    if(value!==track.enabled)mic.events.push(value?'resume':'mute');
    enabled.set.call(track,value)
   }
  });
  mic.tracks.push(track);
  track.stop=()=>{
   if(track.readyState==='ended')return;
   mic.events.push('release');stop();void ctx.close()
  };
  return dest.stream
 }})
}

async function exercise(browser,html,remote,chat,fallback){
 const label=(remote?'paired mobile':'native desktop')+' '+(chat?'Main chat':'overview')+
  (fallback?' local speech fallback':' streamed audio');
 const entry=remote?'/':'/hud/cockpit/';
 const page=await browser.newPage({viewport:remote?{width:390,height:844}:{width:1440,height:900},
  hasTouch:remote,isMobile:remote,reducedMotion:'reduce',serviceWorkers:'block',timezoneId:'Asia/Singapore'});
 page.setDefaultTimeout(9000);
 const errors=[],turns=[],messages=[];
 const endpoints={
  '/api/life':{person:{alias:'Taylor',timezone:'Asia/Singapore'},activity:[],
   pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0}))},
  '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/notes':{notes:[]},
  '/api/entities':{entities:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},
  '/api/chats/main/messages':{messages}
 };
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===origin&&req.method()==='GET'){
   if(url.pathname===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(endpoints[url.pathname])return route.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...endpoints[url.pathname]}})
  }
  errors.push(req.method()+' '+url.pathname);return route.abort()
 });
 await page.routeWebSocket(/.*/,ws=>{
  if(ws.url()!=='wss://voice.invalid/ws'){errors.push('Unexpected socket');return ws.close()}
  const turn={starts:0,stops:0,spoken:0,quiet:0};
  turns.push(turn);
  const number=turns.length;
  turn.reply=()=>{
   const question='What color is card '+number+'?',answer='Card '+number+' is blue.';
   const meta={via:'voice',ts:'2026-12-21T07:42:0'+number+'+08:00'};
   messages.push({...meta,role:'user',content:question},{...meta,role:'assistant',content:answer});
   ws.send(JSON.stringify({type:'transcript',text:question}));
   if(!fallback){ws.send(sound);ws.send(sound)}
   ws.send(JSON.stringify({type:'done',timing:{response_text:answer}}));
   return answer
  };
  ws.onMessage(packet=>{
   if(typeof packet!=='string'){
    if(turn.starts!==1||turn.stops||packet.length%2)errors.push('PCM outside active turn');
    const ms=packet.length/32; // 16 kHz signed mono PCM
    if(packet.some(b=>b!==0)){turn.spoken+=ms;turn.quiet=0}
    else turn.quiet+=ms;
    return
   }
   const cmd=JSON.parse(packet);
   if(cmd.type==='start'){
    if(cmd.conversation!=='monosapiens-main'||cmd.sample_rate!==16000||cmd.channels!==1||cmd.format!=='pcm_s16le')errors.push('Invalid voice format');
    turn.starts++
   }else if(cmd.type==='stop')turn.stops++;
   else errors.push('Unexpected voice packet '+cmd.type)
  })
 });
 await page.addInitScript(installAudio,remote);
 const tap=el=>remote?el.tap():el.click();
 const wave=page.locator(chat?'.mainComposer [data-voice]':'#dcSpeak');
 const send=page.locator(chat?'.mainComposer [data-stop]:enabled':'#micCue [data-act=finish]');
 const end=page.locator(chat?'.mainComposer [data-cancel]':'#micCue [data-act=cancel]');
 const speak=seconds=>page.evaluate(s=>window.testMic.speak(s),seconds);
 const trace=()=>page.evaluate(()=>window.testMic.events);
 async function until(test,description){
  const deadline=Date.now()+9000;
  while(!test()){
   assert.deepEqual(errors,[]);
   assert(Date.now()<deadline,label+' '+description+' '+JSON.stringify(turns));
   await sleep(25)
  }
 }
 async function listening(n){
  await send.waitFor();
  await until(()=>turns[n-1]?.starts===1,'Expected turn '+n);
  assert.equal(turns.length,n);
  assert(await page.evaluate(()=>window.testMic.tracks.at(-1).enabled));
  return turns[n-1]
 }
 async function idle(n){
  await page.waitForFunction(n=>window.testMic.tracks.length===n&&
   window.testMic.tracks.every(t=>t.readyState==='ended'),n);
  await send.waitFor({state:'hidden'});
  await wave.waitFor()
 }
 async function autoSend(turn){
  await speak(.52);
  await until(()=>turn.stops,'Speech followed by a pause never submitted');
  assert.equal(turn.stops,1);
  assert(turn.spoken>=400&&turn.spoken<=720,'Expected half a second of speech');
  assert(turn.quiet>=1100&&turn.quiet<=1700,'Unexpected end-of-speech pause '+turn.quiet+' ms')
 }
 async function checkLocalSpeech(first){
  const speaking=page.locator(chat?'.chatRecording':'#micCue').filter({hasText:'Speaking'});
  const calls=()=>page.evaluate(()=>speechSynthesis.calls);
  async function localReply(turn){
   await autoSend(turn);
   const text=turn.reply();
   await speaking.waitFor();
   assert.deepEqual((await calls()).at(-1),{text,voice:'Installed'});
   assert(await page.evaluate(()=>speechSynthesis.speaking&&!window.testMic.tracks[0].enabled))
  }
  await localReply(first);
  await page.evaluate(()=>speechSynthesis.finish());
  const second=await listening(2);
  assert.deepEqual(await trace(),['request','mute','resume']);
  await localReply(second);
  await tap(end);
  await idle(1);
  assert.equal(await page.evaluate(()=>speechSynthesis.cancels),1);
  await page.evaluate(()=>speechSynthesis.finish());
  await sleep(600);
  assert.deepEqual(await trace(),['request','mute','resume','mute','release'],'Reopened after End');
  assert.equal(turns.length,2);

  // With no installed voice the client must leave the reply available as text.
  await page.evaluate(()=>{speechSynthesis.local=false});
  await tap(wave);
  const third=await listening(3);
  await autoSend(third);
  const text=third.reply();
  await idle(2);
  if(chat)await page.locator('.wfLog').filter({hasText:text}).waitFor();
  assert.equal((await calls()).length,2,'Selected a network voice without an installed voice');
  assert.deepEqual(turns.map(t=>[t.starts,t.stops]),[[1,1],[1,1],[1,1]])
 }
 const cycle=['mute','play','play','ended','ended','resume'];
 try{
  await page.goto(origin+entry+(chat?'?open=chat':''));
  await page.locator('#phone[data-source="Windows vault"]').waitFor({state:'attached'});
  assert.deepEqual(await trace(),[]);
  await tap(wave);
  assert(await page.locator(chat?'.chatConsent':'#dialog').isHidden(),'Unexpected second start step');
  await page.waitForFunction(()=>!!window.testMic.grant);
  assert.deepEqual(await trace(),['request']);
  assert(!turns.some(t=>t.starts),'Capture before permission');
  await page.evaluate(()=>window.testMic.grant());
  const first=await listening(1);
  if(fallback){
   await checkLocalSpeech(first);
   assert.deepEqual(errors,[]);
   console.log('PASS hands-free',label);
   return
  }
  await until(()=>first.quiet>=1700,'Expected uninterrupted silence');
  assert.equal(first.stops,0,'Silence alone submitted a turn');
  await autoSend(first);
  assert.deepEqual(await trace(),['request','mute'],'Microphone active while awaiting the reply');
  first.reply();
  const second=await listening(2);
  assert.deepEqual(await trace(),['request',...cycle],'Microphone must resume only after playback ends');

  // The visible send button still finishes a turn in the middle of speech.
  await speak(1.2);
  await until(()=>second.spoken>=320,'No follow-up audio');
  await tap(send);
  await until(()=>second.stops,'Manual Send ignored');
  assert(second.quiet<200,'Manual Send waited for a pause');
  second.reply();
  const third=await listening(3);
  assert.deepEqual(await trace(),['request',...cycle,...cycle]);
  await speak(.52);
  await until(()=>third.spoken>=320,'No audio to discard');
  await tap(end);
  await idle(1);
  await sleep(1600);
  assert.deepEqual(turns.map(t=>t.stops),[1,1,0],'End submitted or reopened the microphone');
  if(chat)assert.equal(await page.locator('.wfLog article').count(),4,'Unexpected voice history');

  // Text-only replies must ignore even valid incoming audio and finish idle.
  await page.evaluate(()=>localStorage.setItem('ms.interaction.speak','off'));
  await tap(wave);
  const quiet=await listening(4);
  await autoSend(quiet);
  const text=quiet.reply();
  await idle(2);
  await page.locator(chat?'.wfLog':'#sentence').filter({hasText:text}).waitFor();
  assert.deepEqual(turns.map(t=>[t.starts,t.stops]),[[1,1],[1,1],[1,0],[1,1]]);
  assert.equal((await trace()).filter(e=>e==='play').length,4,'Text-only reply played audio');
  assert.deepEqual(await page.evaluate(()=>speechSynthesis.calls),[],'Unexpected speech fallback');
  assert.deepEqual(errors,[]);
  console.log('PASS hands-free',label)
 }catch(err){
  console.error(label,errors,turns,await trace());throw err
 }finally{await page.close()}
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio','--use-fake-device-for-media-stream'
]});
try{
 for(const remote of [false,true]){
  const name=remote?'Remote':'Connected';
  const html=await readFile(new URL('Monosapiens-'+name+'.html',dir));
  for(const chat of [false,true])for(const fallback of [true,false])await exercise(browser,html,remote,chat,fallback)
 }
}finally{await browser.close()}
