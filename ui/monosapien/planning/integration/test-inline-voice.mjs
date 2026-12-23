// Isolated, synthetic Main chat. Exercise the actual microphone worklet and
// playback code without using a physical microphone, server or saved chats.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const html=await readFile(new URL('../release-review/Monosapiens-Connected.html',import.meta.url));
const base='https://cockpit.invalid/hud/cockpit/';
const history='/api/chats/main/messages';
const question='Which day is the gallery walk?',answer='The walk is on Friday.';
const sound=Buffer.alloc(6400);
for(let n=0;n<sound.length/2;n++)sound.writeInt16LE(Math.round(1600*Math.sin(n*.12)),n*2);

async function until(test,description){
 const end=Date.now()+8000;
 while(!test()){
  assert(Date.now()<end,description);
  await sleep(25);
 }
}

async function exercise(browser,width){
 const mobile=width===390;
 const page=await browser.newPage({viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,
  serviceWorkers:'block',reducedMotion:'no-preference',timezoneId:'Asia/Singapore'});
 page.setDefaultTimeout(8000);
 const errors=[],turns=[];
 const messages=[
  {role:'user',content:'Where should we meet?',via:'hud',ts:'2026-12-21T07:30:00+08:00'},
  {role:'assistant',content:'At the museum entrance.',via:'hud',ts:'2026-12-21T07:30:00+08:00'}
 ];
 const endpoints={
  '/api/life':{person:{alias:'Morgan',timezone:'Asia/Singapore'},activity:[],
   pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0}))},
  '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/notes':{notes:[]},
  '/api/entities':{entities:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},[history]:{messages}
 };
 let confirmedReads=0;
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.origin===new URL(base).origin&&req.method()==='GET'){
   if(url.pathname==='/hud/cockpit/')return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
   if(url.pathname===history&&messages.length>2)confirmedReads++;
   if(endpoints[url.pathname])return route.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...endpoints[url.pathname]}});
  }
  // No typed POST, standalone transcription, relay or unrelated request.
  errors.push(req.method()+' '+url.pathname);return route.abort()
 });
 await page.routeWebSocket(/.*/,ws=>{
  if(ws.url()!=='wss://cockpit.invalid/ws'){errors.push('Unexpected socket');return ws.close()}
  const turn={started:false,heard:false,sent:false};
  turns.push(turn);
  const emit=packet=>ws.send(JSON.stringify(packet));
  ws.onMessage(packet=>{
   if(typeof packet!=='string'){
    if(!turn.started||turn.sent||packet.length%2)errors.push('PCM outside active stream');
    turn.heard ||= packet.some(byte=>byte!==0);
    return
   }
   const cmd=JSON.parse(packet);
   if(cmd.type==='start'&&!turn.started){
    if(cmd.conversation!=='monosapiens-main'||cmd.sample_rate!==16000||cmd.channels!==1||cmd.format!=='pcm_s16le')errors.push('Invalid voice contract');
    turn.started=true;return
   }
   if(cmd.type==='stop'&&turn.heard&&!turn.sent){
    turn.sent=true;
    const meta={ts:'2026-12-21T07:42:00+08:00',via:'voice'};
    messages.push({...meta,role:'user',content:question},{...meta,role:'assistant',content:answer});
    emit({type:'transcript',text:question});
    ws.send(sound);
    emit({type:'done',timing:{response_text:answer}});
    return
   }
   errors.push('Unexpected voice packet '+cmd.type)
  })
 });
 await page.addInitScript(speak=>{
  localStorage.setItem('monosapiens.arrival.v1','seen');
  localStorage.setItem('ms.interaction.quick','off');
  localStorage.setItem('ms.interaction.speak',speak?'on':'off');
  window.micTracks=[];
  window.played=0;
  const original=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){window.played++;return original.apply(this,args)};
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=new AudioContext(),tone=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
   tone.connect(dest);tone.start();await ctx.resume();
   const [track]=dest.stream.getAudioTracks(),stop=track.stop.bind(track);
   window.micTracks.push(track);
   track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
   return dest.stream
  }});
 },!mobile);
 await page.goto(base+'?open=chat');
 const form=page.locator('.mainComposer'),log=page.locator('.wfLog');
 const tap=locator=>mobile?locator.tap():locator.click();
 const old=log.getByText(messages[1].content,{exact:true});
 const stop=form.locator('[data-stop]:enabled');
 const released=expected=>page.waitForFunction(n=>window.micTracks.length===n&&
  window.micTracks.every(t=>t.readyState==='ended'),expected);
 async function start(n){
  assert.equal(await form.locator('textarea').inputValue(),'');
  await tap(form.locator('[data-voice]'));
  await stop.waitFor();
  assert.equal(await page.evaluate(()=>window.micTracks.length),n,'Manual voice needs only one tap');
  assert(await form.getByRole('button',{name:'Back to chat'}).isVisible());
  await until(()=>turns[n-1]?.heard,'Expected a non-silent synthetic mic stream');
  assert.equal(turns.length,n);assert(!turns[n-1].sent);
  assert(await old.isVisible()&&await log.isVisible(),'History disappeared while listening');
 }
 await old.waitFor();
 await page.locator((mobile?'.chatPortrait':'#dcStage')+' #sculpture[data-ready]').waitFor({state:'attached'});
 assert.equal(await page.locator('#sculpture').count(),1);
 await start(1);await tap(stop);
 await released(1);
 await until(()=>confirmedReads>0,'Voice did not refresh Main chat history');
 await log.getByText(question,{exact:true}).waitFor();
 await log.getByText(answer,{exact:true}).waitFor();
 await form.locator('[data-voice]:enabled').waitFor();
 assert(await old.isVisible(),'Previous messages lost after receiving the reply');
 assert.equal(await log.locator('article').count(),4,'Unexpected duplicate voice exchange');
 assert.equal((await page.evaluate(()=>window.played))>0,!mobile,'Spoken reply preference was ignored');

 await start(2);await tap(form.locator('[data-cancel]'));
 await released(2);await form.locator('[data-voice]:enabled').waitFor();
 await start(3);
 if(mobile)await tap(page.locator('#dialog .sheetTop [data-act=close]'));
 else await page.keyboard.press('Escape');
 await released(3);
 assert.deepEqual(turns.map(t=>t.sent),[true,false,false],'Cancelling must not send another turn');
 assert.deepEqual(errors,[]);
 await page.close();
 console.log('PASS manual inline voice, playback preference, history refresh and microphone cleanup',width)
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio','--use-fake-device-for-media-stream'
]});
try{for(const width of [390,1440])await exercise(browser,width)}
finally{await browser.close()}
