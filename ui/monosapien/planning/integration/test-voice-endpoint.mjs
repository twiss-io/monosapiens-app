// Exercise the real turn state machine with a deterministic packet clock.
// The microphone, playback, network and speech recognizer are all stubs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const js=async name=>stripTypeScriptTypes(await readFile(new URL('../day/'+name+'.ts',import.meta.url),'utf8'));
const src=[await js('assistantIdentity'),await js('cadence'),await js('voiceOptions'),(await js('liveVoice')).replace(/^import .*;$/gm,''),
 'window.makeVoice=makeLiveVoice;'].join('\n');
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
   frames(options.frames??30,.15);
   push({type:'assistant_name',name:'Before send'});
   if(text)push({type:'partial_transcript',audio_ms:options.at,text});
   if(options.correction)push({type:'partial_transcript',text:options.correction});
   if(options.resumed){frames(8,0);frames(4,.15)}
   let quiet=0;
   while(!socket.sent&&quiet<1600){frames(1,0);quiet+=40}
   if(options.manual){
    if(socket.sent)throw Error('Manual recording submitted on pause');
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
   manual:await quietAfter('What is your name?',{manual:true}),names,failures
  }
 });
 assert.deepEqual(errors,[]);assert.deepEqual(result.failures,[]);
 assert.deepEqual(result.complete,[520,520,520,520]);
 assert(result.normal.every(ms=>ms===1080),JSON.stringify(result.normal));
 assert.equal(result.manual,1600);
 assert.deepEqual(result.names,['Alfred Pennyworth','']);
 console.log('PASS 520 ms for complete questions, 1080 ms for uncertain endings, manual send and assistant identity');
}finally{await browser.close()}
