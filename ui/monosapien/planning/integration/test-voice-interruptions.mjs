// No hardware, external services or real speech. Exercise the production
// microphone, WebSocket and playback lifecycles with manually ordered events.
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const code=await Promise.all(['cadence','voiceOptions','guideVoice','liveVoice','dictate'].map(async name=>
 stripTypeScriptTypes(await readFile(new URL('../day/'+name+'.ts',import.meta.url),'utf8'))
 .replace(/^import .*;$/gm,'').replace(/^export \{.*\};$/gm,'').replace(/^export /gm,'')));
const noop=()=>{};
function fixture(){
 const timers=new Map(),tracks=[],sockets=[],errors=[],phases=[],replies=[],sources=[];
 let serial=0,unavailable=0,resumes=0,port,permission;
 const set=(fn,ms)=>{timers.set(++serial,{fn,ms});return serial};
 const clear=id=>timers.delete(id);
 const fire=ms=>{
  for(const [id,event] of timers)if(event.ms===ms){clear(id);event.fn();return}
 };
 const store=new Map();
 const sessionStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)};
 const speech={paused:false,getVoices:()=>[{name:'Local (Enhanced)',voiceURI:'local',lang:'en-SG',localService:true}],
  speak(line){this.line=line},cancel:noop,pause(){this.paused=true},resume(){this.paused=false}};
 const document=Object.assign(new EventTarget(),{hidden:false});
 const window=Object.assign(new EventTarget(),{isSecureContext:true,setTimeout:set,setInterval:set,
  speechSynthesis:speech,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
  AudioContext:class extends EventTarget{
   state='running';currentTime=0;audioWorklet={addModule:noop};
   createMediaStreamSource(){return {connect:noop,disconnect:noop}}
   async resume(){}async close(){this.state='closed'}
   createBuffer(_,size){return {getChannelData:()=>new Float32Array(size),duration:1}}
   createAnalyser(){return {connect:noop,disconnect:noop}}
   createBufferSource(){const source={connect:noop,disconnect:noop,playbackRate:{},start:noop,stop(){this.stopped=true}};sources.push(source);return source}
  },
  AudioWorkletNode:class{
   constructor(){this.port=port={close:noop,postMessage(msg){if(msg==='flush')port.onmessage({data:null})}}}
   disconnect(){}
  },
  WebSocket:class{
   static CONNECTING=0;static OPEN=1;readyState=1;bufferedAmount=0;sent=[];
   constructor(){sockets.push(this)}
   send(packet){this.sent.push(typeof packet==='string'?JSON.parse(packet):'pcm')}
   close(){this.readyState=3}
   emit(data){this.onmessage?.({data:typeof data==='object'&&!(data instanceof ArrayBuffer)?JSON.stringify(data):data})}
  }
 });
 const grant=()=>{
  const t={enabled:true,readyState:'live',stop(){this.readyState='ended'}};
  tracks.push(t);
  return {getTracks:()=>[t],getAudioTracks:()=>[t]}
 };
 const mediaDevices={getUserMedia:()=>permission||Promise.resolve(grant())};
 const scope={...window,window,document,sessionStorage,localStorage:{getItem:()=>null},
  location:new URL('https://voice.invalid/'),navigator:{mediaDevices},performance,URL,Blob,
  ArrayBuffer,DOMException,AbortController,queueMicrotask,voiceSpeed:noop,
  requestAnimationFrame:noop,cancelAnimationFrame:noop,clearTimeout:clear,clearInterval:clear};
 const api=runInNewContext(code.join('\n')+'\n;({makeLiveVoice,guideVoice,guideSpeaker,setGuideProvider,streamListening,makeDictation})',scope);
 api.setGuideProvider(false,true);
 const live=api.makeLiveVoice({phase:s=>phases.push(s),level:noop,output:noop,transcript:noop,
  reply:text=>replies.push(text),error:text=>errors.push(text),refresh:noop,unavailable:()=>unavailable++,resume:()=>{resumes++;return true}});
 const packet=()=>port.onmessage?.({data:{level:.4,audio:new ArrayBuffer(1280)}});
 const done=interrupted=>sockets.at(-1).emit({type:'done',timing:{response_text:'Hello',interrupted}});
 return {live,document,speech,api,packet,done,sockets,sources,tracks,errors,phases,replies,fire,sessionStorage,grant,
  wait(value){permission=value},counts:()=>({resumes,unavailable})}
}
const failures=[];
async function check(label,run){
 try{await run(fixture());console.log('PASS',label)}
 catch(e){failures.push(label);console.error(label,e.message)}
}
await check('Basic Mac voice keeps recorded guidance, premium and explicit choices take priority',async f=>{
 const basic={name:'System',voiceURI:'b',default:true,localService:true,lang:'en-US'};
 const voices=[basic,{...basic,name:'Cloud Natural',voiceURI:'online',localService:false}];
 f.speech.getVoices=()=>voices;
 assert.equal(f.api.guideSpeaker('auto'),undefined);
 assert.equal(f.api.guideSpeaker('device:b'),basic);
 assert.equal(f.api.guideSpeaker('mac'),basic);
 voices.push({...basic,name:'Voice (Enhanced)',voiceURI:'e',default:false});
 assert.equal(f.api.guideSpeaker('auto').voiceURI,'e');
 voices.push({...basic,voiceURI:'com.apple.voice.premium.en-US.fixture',default:false});
 assert.equal(f.api.guideSpeaker('auto').voiceURI,voices.at(-1).voiceURI);
 assert.equal(f.api.guideSpeaker('device:b'),basic);
 f.api.setGuideProvider(true,true);
 assert.equal(f.api.guideSpeaker('auto'),undefined);
 assert.equal(f.api.guideSpeaker('device:b'),basic)
});
await check('Denied permission releases session and permits retry',async f=>{
 f.wait(Promise.reject(new DOMException('Denied','NotAllowedError')));await f.live.start(true);
 assert.match(f.errors[0],/access is off/);assert.equal(f.sockets[0].readyState,3);
 f.wait();await f.live.start(true);assert.equal(f.phases.at(-1),'listen');f.live.cancel();
 assert.equal(f.tracks[0].readyState,'ended')
});
await check('Disconnect while asking for permission drops late mic and preserves retry',async f=>{
 const late=Promise.withResolvers();f.wait(late.promise);const opening=f.live.start(true);
 f.sockets[0].onclose();f.wait();await f.live.start(true);late.resolve(f.grant());await opening;
 assert.deepEqual(f.tracks.map(t=>t.readyState),['live','ended']);assert.equal(f.sockets[0].sent.length,0);
 assert.equal(f.live.back(),false);assert.equal(f.sockets[1].sent.length,1)
});
await check('Switching to text never restarts speech or microphone',async f=>{
 await f.live.start(true);f.packet();f.live.finish();assert.equal(f.live.back(),true);
 f.done(false);f.fire(230);assert.deepEqual(f.replies,['Hello']);
 assert.equal(f.speech.line,undefined);assert.equal(f.tracks[0].readyState,'ended');assert.equal(f.counts().resumes,0)
});
await check('A silent speech engine cannot reopen the microphone',async f=>{
 await f.live.start(true);f.packet();f.live.finish();f.done(false);
 f.speech.line.onend();f.fire(230);assert.deepEqual(f.counts(),{resumes:0,unavailable:1});
 assert.equal(f.tracks[0].readyState,'ended')
});
await check('Interrupted server reply stops scheduled playback immediately',async f=>{
 await f.live.start(true);f.packet();f.live.finish();f.sockets[0].emit(new ArrayBuffer(1600));
 f.done(true);assert.equal(f.sources[0].stopped,true);assert.deepEqual(f.replies,[]);
 assert.equal(f.tracks[0].readyState,'ended')
});
await check('Hidden tab does not upload a final mic packet before visibility event',async f=>{
 await f.live.start(true);f.document.hidden=true;f.packet();
 assert.equal(f.sockets[0].sent.length,1);assert.equal(f.tracks[0].readyState,'ended')
});
await check('Discard buffered mic packets when a socket opens in a hidden tab',async f=>{
 const opening=f.live.start(true);f.sockets[0].readyState=0;await opening;f.packet();
 f.document.hidden=true;f.sockets[0].readyState=1;f.sockets[0].onopen();
 assert.equal(f.sockets[0].sent.length,0);assert.equal(f.tracks[0].readyState,'ended')
});
await check('Guide end during pause releases the device speech queue',async f=>{
 const player=f.api.guideVoice('Hello',{failed:()=>assert.fail()});await Promise.resolve();
 f.speech.line.onstart();player.pause();f.speech.line.onend();player.cancel();
 assert.equal(f.speech.paused,false)
});
await check('Sign-out clears the opt-in to third-party live transcription',async f=>{
 f.sessionStorage.setItem('ms.voice.stream.tab','yes');assert.equal(f.api.streamListening(),true);
 f.api.setGuideProvider(undefined,false);f.api.setGuideProvider(false,true);
 assert.equal(f.api.streamListening(),false)
});
await check('An OS-muted mic does not submit a half-finished voice turn',async f=>{
 await f.live.start(true);for(let i=0;i<9;i++)f.packet();
 const t=f.tracks[0];t.muted=true;t.onmute?.();
 assert.equal(t.readyState,'ended');
 assert(!f.sockets[0].sent.some(p=>p.type==='stop'));
 assert.equal(f.phases.at(-1),'idle')
});
await check('An OS-muted dictation cannot continue after the interruption',async f=>{
 const states=[];
 const mic=f.api.makeDictation({state:s=>states.push(s),level:noop,error:noop,result:()=>assert.fail(),api:()=>assert.fail()});
 await mic.start();f.packet();const t=f.tracks[0];t.muted=true;t.onmute?.();
 assert.equal(t.readyState,'ended');assert.equal(states.at(-1),'idle');assert(!mic.active())
});
if(failures.length)throw Error(failures.length+' interruption checks failed');
