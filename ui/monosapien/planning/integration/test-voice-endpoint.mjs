// Exercise the real turn state machine with a deterministic packet clock.
// The microphone, playback, network and speech recognizer are all stubs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const js=async name=>stripTypeScriptTypes(await readFile(new URL('../day/'+name+'.ts',import.meta.url),'utf8'));
const inline=async name=>(await js(name)).replace(/^import .*;$/gm,'').replace(/^export \{.*\};$/gm,'');
const src=[await js('assistantIdentity'),await js('cadence'),await inline('voiceOptions'),await inline('guideVoice'),await inline('liveVoice'),
 'const voiceSpeed=()=>{};window.makeVoice=makeLiveVoice;window.checkVoice={guideVoice,guideSpeaker,setGuideProvider,stopOptions};'].join('\n');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',r=>{
  if(r.request().url()==='https://voice.invalid/')return r.fulfill({contentType:'text/html',body:'<main></main>'});
  errors.push(r.request().url());return r.abort()
 });
 await page.goto('https://voice.invalid/');
 await page.addScriptTag({type:'module',content:src});
 await page.waitForFunction(()=>!!window.makeVoice);
 const result=await page.evaluate(async()=>{
  let socket,port;
  const noop=()=>{};
  window.WebSocket=class {
   static OPEN=1;readyState=1;bufferedAmount=0;
   constructor(){socket=this}
   send(packet){if(typeof packet==='string'&&JSON.parse(packet).type==='stop')this.sent=true}
   close(){}
  };
  window.AudioContext=class extends EventTarget{
   audioWorklet={addModule:noop};
   createMediaStreamSource(){return {connect:noop,disconnect:noop}}
   async resume(){}
   async close(){}
  };
  window.AudioWorkletNode=class {
   constructor(){this.port=port={close:noop,postMessage:x=>{if(x==='flush')port.onmessage({data:null})}}}
   disconnect(){}
  };
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const track={readyState:'live',enabled:true,stop:noop};
   return {getAudioTracks:()=>[track],getTracks:()=>[track]}
  }});
  const names=[],failures=[];
  const voice=window.makeVoice({phase:noop,level:noop,output:noop,transcript:noop,reply:noop,
   assistantName:name=>names.push(name),error:msg=>failures.push(msg),refresh:noop});
  const push=event=>socket.onmessage({data:JSON.stringify(event)});
  function frames(count,level){
   for(let i=0;i<count&&!socket.sent;i++)port.onmessage({data:{level,audio:new ArrayBuffer(1280)}})
  }
  async function quietAfter(text,options={}){
   await voice.start(!options.manual);
   frames(options.frames??30,options.level??.15);
   push({type:'assistant_name',name:'Before send'});
   if(text)push({type:'partial_transcript',audio_ms:options.at,text});
   if(options.correction)push({type:'partial_transcript',text:options.correction});
   if(options.resumed){frames(8,0);frames(4,.15)}
   let quiet=0;
   while(!socket.sent&&quiet<1600){frames(1,options.noise??0);quiet+=40}
   if(options.manual||options.keep){
    if(socket.sent)throw Error('Recording unexpectedly submitted on pause');
    voice.finish()
   }
   if(!socket.sent)throw Error('No stop');
   if(options.name){
    push({type:'sculpture_light',value:'platinum'});
    push({type:'sculpture_light',value:'gold',conversation:'unrelated'});
    push({type:'sculpture_light',value:'blue'});
    if(document.body.dataset.sculptureLight!=='platinum')throw Error('Invalid lighting change');
    push({type:'sculpture_light',value:'original'});
    if(document.body.dataset.sculptureLight)throw Error('Lighting did not reset');
    push({type:'assistant_name',name:'Wrong conversation',conversation:'unrelated'});
    push({type:'assistant_name',source:'chat',name:'Other source'});
    push({type:'assistant_name',name:'Alfred Pennyworth'});
    push({type:'assistant_name',name:''})
   }
   push({type:'done',timing:{response_text:''}});
   return quiet
  }
  return {
   complete:[await quietAfter('What time is it?',{name:true,at:1200}),await quietAfter('Can hear me or not, ah?'),
    await quietAfter('What’s your name?'),await quietAfter('Today what day lah?')],
   normal:[await quietAfter(''),await quietAfter('Your name is Alfred'),await quietAfter('What time is it in…'),
    await quietAfter('What’s your name?',{at:640}),await quietAfter('What time is it?',{resumed:true}),
    await quietAfter('What time is it?',{correction:'What time is it in'}),
    await quietAfter('What time is it?',{frames:125})],
   soft:[await quietAfter('I want to reflect on today.',{level:.023,noise:.005}),
    await quietAfter('I want to reflect on today.',{level:.22,noise:.06})],
   guarded:[await quietAfter('I want to reflect on today.',{level:.023,manual:true}),
    await quietAfter('An accidental partial',{level:0,keep:true}),
    await quietAfter('Still talking',{level:.025,noise:.022,keep:true}),
    await quietAfter('Old draft',{level:.02,frames:125,at:500,keep:true}),
    await quietAfter('[Silence]',{level:.02,keep:true})],
   manual:await quietAfter('What is your name?',{manual:true}),names,failures
  }
 });
 assert.deepEqual(errors,[]);assert.deepEqual(result.failures,[]);
 assert.deepEqual(result.complete,[520,520,520,520]);
 assert(result.normal.every(ms=>ms===1080),JSON.stringify(result.normal));
 assert.deepEqual(result.soft,[1080,1080]);
 assert(result.guarded.every(ms=>ms===1600),JSON.stringify(result.guarded));
 assert.equal(result.manual,1600);
 assert.deepEqual(result.names,['Alfred Pennyworth','']);
 console.log('PASS 520 ms for short questions, 1080 ms for normal, soft and noisy-room speech, silence guards and manual send');
 const local=await page.evaluate(async()=>{
  const voices=[
   {name:'Web',lang:'en-US',localService:false,voiceURI:'online',default:true},
   {name:'Local',lang:'en-US',localService:true,voiceURI:'a',default:false},
   {name:'System (Premium)',lang:'en-SG',localService:true,voiceURI:'b',default:true}
  ];
  const log=[],speech={getVoices:()=>voices,speak(u){log.push(u);u.onstart?.()},pause(){this.paused=true},resume(){this.paused=false},cancel(){this.stopped=true}};
  window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
  Object.defineProperty(window,'speechSynthesis',{value:speech});
  const {guideVoice,guideSpeaker,setGuideProvider,stopOptions}=window.checkVoice;
  const events=[];
  const callbacks={start(){events.push('start')},end(){events.push('end')},failed(){events.push('fail')}};
  setGuideProvider(false,true);
  const player=guideVoice('Come with me.',callbacks);
  await Promise.resolve();
  player.pause();if(!speech.paused)throw Error('Speech kept going');
  player.resume();if(speech.paused)throw Error('Speech did not resume');
  log[0].onend();
  const skip=guideVoice('Skip',callbacks);skip.cancel();await Promise.resolve();
  const next=guideVoice('Next stop',callbacks);await Promise.resolve();
  next.pause();next.cancel();
  if(!speech.stopped||speech.paused||log.length!==2)throw Error('Leaked guide speech');
  // Exercise the actual WebSocket turn and the device fallback callback.
  let ws,port,packet;
  const noop=()=>{};
  window.WebSocket=class {
   static OPEN=1;readyState=1;bufferedAmount=0;
   constructor(){ws=this}
   send(value){if(typeof value==='string')packet=JSON.parse(value)}
   close(){}
  };
  window.AudioWorkletNode=class {
   constructor(){this.port=port={close:noop,postMessage:x=>{if(x==='flush')port.onmessage({data:null})}}}
   disconnect(){}
  };
  const live=window.makeVoice({phase:noop,level:noop,output:noop,transcript:noop,reply:noop,error:msg=>{throw Error(msg)},refresh:noop});
  await live.start(false);
  port.onmessage({data:{level:.5,audio:new ArrayBuffer(1280)}});live.finish();
  if(packet?.output!=='device')throw Error('Duplicate server speech requested');
  ws.onmessage({data:JSON.stringify({type:'done',timing:{response_text:'Hi.'}})});
  log[2].onend();
  const route=output=>guideSpeaker(output)?.voiceURI||stopOptions({output}).output||'server';
  const routes=[route('auto'),route('mac'),route('device:a')];
  setGuideProvider(true,true);routes.push(route('auto'),route('device:a'),route('mac'));
  setGuideProvider(false,false);routes.push(route('auto'),route('device:a'),route('mac'));
  setGuideProvider(undefined,true);routes.push(route('auto'));
  setGuideProvider(false,true);
  speech.speak=()=>{}; // An installed voice can still stall before onstart.
  const start=performance.now();
  await new Promise((resolve,reject)=>{
   const limit=setTimeout(()=>reject(Error('Stalled speech never released')),3500);
   guideVoice('Waiting',{failed(){clearTimeout(limit);resolve()}})
  });
  return {routes,events,uris:log.map(u=>u.voice.voiceURI),wait:Math.round(performance.now()-start)}
 });
 assert.deepEqual(errors,[]);
 assert.deepEqual(local.routes,['b','b','a','server','a','b','server','a','mac','server']);
 assert.deepEqual(local.events,['start','end','start']);
 assert.deepEqual(local.uris,['b','b','b']);
 assert(local.wait>=1550&&local.wait<3500);
 console.log('PASS shared guide and live voice, explicit preferences, service and paired routing, pause, cancel and '+local.wait+' ms simulated stall fallback');
}finally{await browser.close()}
