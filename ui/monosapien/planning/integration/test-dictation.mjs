// Offline test. Synthetic 40 ms packets replace the microphone and the PC.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {fileURLToPath} from 'node:url';
import {setImmediate as tick} from 'node:timers/promises';
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';

const file=name=>fileURLToPath(new URL(name,import.meta.url));
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',root:file('../day/'),
 build:{write:false,lib:{name:'Recorder',entry:file('../day/dictate.ts'),formats:['iife']}}});
const js=[bundle].flat()[0].output.find(o=>o.type==='chunk').code;

let port;
const device=()=>{
 const track={enabled:true,readyState:'live',stop(){this.readyState='ended'}};
 return {track,getTracks:()=>[track],getAudioTracks:()=>[track]}
};
const window=Object.assign(new EventTarget(),{isSecureContext:true,setTimeout,setInterval,
 AudioContext:class {
  audioWorklet={async addModule(){}};
  async resume(){}
  async close(){this.state='closed'}
  createMediaStreamSource(){return {connect(){},disconnect(){}}}
 },
 AudioWorkletNode:class {
  port=port={close(){},postMessage(message){assert.equal(message,'flush');this.onmessage({data:null})}};
  disconnect(){}
 }
});
const document=Object.assign(new EventTarget(),{hidden:false});
const mediaDevices={};
const {makeDictation,dictationStatus,DICTATION_SECONDS}=runInNewContext(js+'\n;Recorder',{
 window,document,navigator:{mediaDevices},location:{protocol:'https:'},performance,
 ...window,AbortController,Blob,URL,DOMException,clearTimeout,clearInterval
});
assert.equal(DICTATION_SECONDS,300);
assert.match(dictationStatus('listening',124),/2:04.*5:00/);
assert.match(dictationStatus('processing',124,2,3),/2 of 3/);

const rate=32000;
function session(respond=async n=>({text:'Part '+n}),limit){
 const states=[],results=[],errors=[],clips=[],source=device();
 mediaDevices.getUserMedia=async()=>source;
 const mic=makeDictation({
  level(){},state:(...args)=>states.push(args),result:t=>results.push(t),error:t=>errors.push(t),
  api(path,method,body,signal){
   assert.equal(path,'/api/trial/transcribe');assert.equal(method,'POST');
   assert.equal(body.type,'application/octet-stream');assert.equal(body.size%2,0);
   assert(body.size>0&&body.size<=60*rate);assert.equal(signal.aborted,false);
   clips.push(body);
   return respond(clips.length,signal)
  }
 },limit);
 return {mic,states,results,errors,clips,track:source.track}
}
function speak(seconds,level=.5){
 for(let n=0;n<25*seconds;n++){
  const audio=new Uint8Array(1280).fill(n%251).buffer;
  port.onmessage?.({data:{level,audio}})
 }
}
{
 const s=session();
 await s.mic.start();speak(301);
 assert.equal(s.track.readyState,'ended');assert.equal(s.clips.length,0);assert.equal(s.results.length,0);
 assert.deepEqual(s.states.at(-1),['listening',300]);
 s.mic.finish();s.mic.finish();await tick();
 assert.deepEqual(s.results,['Part 1 Part 2 Part 3 Part 4 Part 5']);assert.deepEqual(s.errors,[]);
 assert.deepEqual(s.clips.map(c=>c.size),Array(5).fill(60*rate));
 assert.deepEqual(s.states.filter(a=>a[3]===5).map(a=>a[2]),[1,2,3,4,5]);
 const data=new Uint8Array(await new Blob(s.clips).arrayBuffer());
 for(let n=0;n<7500;n++)assert.equal(data[1280*n],n%251);
 assert.equal(s.mic.active(),false)
}
{
 const s=session();
 await s.mic.start();speak(40);speak(.4,0);speak(40);
 assert.equal(s.clips.length,0);s.mic.finish();await tick();
 assert.equal(s.clips.length,2);assert.equal(s.clips[0].size,40.2*rate);
 assert.equal(s.clips[0].size+s.clips[1].size,80.4*rate);
 assert.deepEqual(s.results,['Part 1 Part 2'])
}
{
 const s=session(async n=>{if(n===2)throw Error('offline');return {text:'Keep this.'}});
 await s.mic.start();speak(150);s.mic.finish();await tick();
 assert.deepEqual(s.results,['Keep this.']);assert.equal(s.clips.length,2);
 assert.match(s.errors[0],/0:50 of 2:30/);assert.equal(s.mic.active(),false)
}
{
 const pending=Promise.withResolvers();
 let request;
 const s=session((n,signal)=>{request=signal;return pending.promise});
 await s.mic.start();speak(125);s.mic.finish();s.mic.cancel();
 assert.equal(request.aborted,true);pending.resolve({text:'Ignore this.'});await tick();
 assert.equal(s.clips.length,1);assert.deepEqual(s.results,[]);assert.deepEqual(s.errors,[])
}
{
 const s=session(),old=device(),pending=Promise.withResolvers();
 const grant=mediaDevices.getUserMedia;
 mediaDevices.getUserMedia=()=>pending.promise;
 const first=s.mic.start();s.mic.cancel();mediaDevices.getUserMedia=grant;
 await s.mic.start();pending.resolve(old);await first;
 assert.equal(old.track.readyState,'ended');assert.equal(s.track.readyState,'live');
 speak(5);document.hidden=true;document.dispatchEvent(new Event('visibilitychange'));document.hidden=false;
 assert.equal(s.track.readyState,'ended');assert.equal(s.clips.length,0);assert.equal(s.mic.active(),false)
}
{
 const s=session(undefined,60);
 await s.mic.start();speak(61,0);assert.equal(s.track.readyState,'ended');
 s.mic.finish();await tick();assert.equal(s.clips.length,0);assert.equal(s.errors.length,1)
}
console.log('PASS five-minute dictation, clip boundaries, progress, cancellation, late permission and partial failure');
