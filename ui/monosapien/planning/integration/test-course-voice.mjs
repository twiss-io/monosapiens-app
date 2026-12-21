// Real packaged voice controls, synthetic microphone, fake narration and isolated vault.
// No permission requests, WebSocket connections, live accounts or audio files.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const host='https://course-voice.invalid',timezone='Asia/Singapore',day='2026-12-21';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {id,title,folder:id+'-'+title.toLowerCase(),pct:0,answered:0,total:2}
});
const questions=['What helps you feel grounded?','Who helps you stay true to your values?'];
const transcript='I take a quiet walk.';
const reviewed='I take a quiet walk after breakfast.';
const audio=Buffer.alloc(16000*2*4);
for(let i=0;i<audio.length/2;i++)audio.writeInt16LE(Math.round(Math.sin(i*2*Math.PI*240/16000)*12000),2*i);
const sound=audio.toString('base64');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height] of [[1338,870],[390,844],[320,650]]){
  const remote=width<500,entry=remote?'/':'/hud/cockpit/';
  const html=await readFile(new URL('../release-review/Monosapiens-'+(remote?'Remote':'Connected')+'.html',import.meta.url));
  const page=await browser.newPage({viewport:{width,height},isMobile:remote,hasTouch:remote,
   reducedMotion:'reduce',timezoneId:timezone,serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  const errors=[],reads=[],clips=[],writes=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.clock.setFixedTime(new Date(day+'T09:00:00+08:00'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off');
   const qa=window.voiceQA={tracks:[],playback:[]};
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    if(this.buffer)qa.playback.push({rate:this.buffer.sampleRate,duration:this.buffer.duration});
    return start.apply(this,args)
   };
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    const context=new AudioContext(),output=context.createMediaStreamDestination();
    const tone=context.createOscillator();
    tone.frequency.value=320;
    tone.connect(output);tone.start();await context.resume();
    const track=output.stream.getAudioTracks()[0],stop=track.stop.bind(track);
    qa.tracks.push(track);
    track.stop=()=>{stop();if(context.state!=='closed')void context.close()};
    return output.stream
   }});
  },remote);
  const faith={id:'01-faith',version:'card-1',goals:'Keep Sunday mornings free.',why:'Time to reflect.',
   current_state:'Just starting.',onboarding_version:'questions-1',
   onboarding:questions.map(q=>({q,a:'',options:[],example:''}))};
  const profile={alias:'Jeremy',timezone,focus:'Faith'};
  const api={
   '/api/life':{person:profile,today:day,activity:[],pillars:structuredClone(pillars)},
   '/api/calendar':{source:'windows-local',connected:true,events:[]},
   '/api/vault/doc/profile':{meta:profile,body:'',version:'profile-1'},
   '/api/vault/tasks':{tasks:[],version:'tasks-1'},'/api/vault/people':{people:[]},
   '/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},
   '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},
   '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))}
  };
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
   const headers={'X-Monosapiens-Native':'windows'};
   if(!remote&&path==='/api/life')headers['X-Monosapien-Settings']='local';
   const ok=data=>route.fulfill({headers,json:{ok:true,...data}});
   if(url.origin===host){
    if(method==='GET'){
     if(path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
     if(path==='/favicon.ico')return route.fulfill({status:204});
     if(path==='/api/onboarding/questions')return ok({questions:pillars.flatMap(p=>faith.onboarding.map(q=>({
      pillar:p.folder,q:q.q,answered:p.folder===faith.id&&!!q.a,options:[],example:''
     })))});
     const pillar=pillars.find(p=>'/api/vault/pillars/'+p.folder===path);
     if(pillar)return ok({...faith,id:pillar.folder});
     if(api[path])return ok(api[path])
    }
    if(method==='POST'&&path==='/api/native/narrate'){
     reads.push(req.postDataJSON().text);
     return ok({sound,rate:16000})
    }
    if(method==='POST'&&path==='/api/trial/transcribe'){
     clips.push({type:req.headers()['content-type'],bytes:req.postDataBuffer()?.length});
     return ok({text:transcript})
    }
    if(method==='PUT'&&path==='/api/vault/pillars/'+faith.id){
     const body=req.postDataJSON();writes.push(body);
     if(body.version===faith.version&&body.onboarding_version===faith.onboarding_version&&body.answers?.length===2){
      faith.onboarding.forEach((q,i)=>q.a=body.answers[i]);faith.version='card-2';faith.onboarding_version='questions-2';
      api['/api/life'].pillars[0].answered=1;
      return ok({version:faith.version})
     }
    }
   }
   errors.push('Unexpected '+method+' '+path);return route.abort()
  });
  const room=page.locator('#dialog .jr');
  const action=id=>room.locator('[data-j="'+id+'"]');
  const answer=room.locator('textarea[name=answer]');
  const tracks=()=>page.evaluate(()=>window.voiceQA.tracks.map(t=>t.readyState));
  async function record(){
   await action('mic').click();
   await room.locator('.jrState').filter({hasText:'Listening to you'}).waitFor();
   await page.waitForFunction(()=>parseFloat(document.querySelector('.jr').style.getPropertyValue('--volume'))>.55);
   assert(await answer.evaluate(n=>n.readOnly));
   for(const id of ['send','sound','play'])assert(await action(id).isDisabled());
   assert.equal((await tracks()).at(-1),'live')
  }
  await page.goto(host+entry+'?open=meet');
  await action('chapters').click();
  await action('chapter-0').click();
  await room.locator('.jrTurn h3').filter({hasText:questions[0]}).waitFor();
  const portrait=await room.locator('.jrBust #silk').elementHandle();
  assert.deepEqual([reads,clips,writes],[[],[],[]]);
  await action('play').click();
  await page.waitForFunction(()=>window.voiceQA.playback.length>0);
  assert.deepEqual(await page.evaluate(()=>window.voiceQA.playback.at(-1)),{rate:16000,duration:4});
  assert.deepEqual(reads,[questions[0]]);
  assert.deepEqual(await tracks(),[]);
  await room.locator('.jrState').filter({hasText:'Speaking'}).waitFor();
  await record();
  assert.equal(await room.locator('.isReading').count(),0,'The microphone stops narration');
  await action('stop').click();
  assert.deepEqual(await tracks(),['ended']);
  assert.equal(await answer.inputValue(),'');
  assert.deepEqual([clips,writes],[[],[]],'Discard does not upload or save');

  await record();
  await action('mic').click();
  await page.waitForFunction(t=>document.querySelector('.jr textarea').value===t,transcript);
  assert.deepEqual(await tracks(),['ended','ended']);
  assert.equal(clips.length,1);
  assert.equal(clips[0].type,'application/octet-stream');
  assert(clips[0].bytes>0&&clips[0].bytes%2===0&&clips[0].bytes<=60*32000);
  assert.equal(writes.length,0,'Transcription must remain a draft');
  assert.equal(await answer.evaluate(n=>n.readOnly),false);
  assert(await action('send').isEnabled());
  await answer.fill(reviewed);
  assert.equal(writes.length,0);
  await action('send').click();
  await room.locator('.jrTurn h3').filter({hasText:questions[1]}).waitFor();
  assert.deepEqual(writes,[{version:'card-1',onboarding_version:'questions-1',answers:[reviewed,'']}]);
  assert.equal(await answer.inputValue(),'');
  assert.deepEqual(reads,[questions[0]],'Text-only preference suppresses automatic speech');
  await room.locator('[data-act=close]').click();
  await page.locator('#visual #silk').waitFor({state:'attached'});
  assert(await portrait.evaluate(el=>document.querySelector('#visual #silk')===el),'Restore the original portrait');
  assert.equal(await page.locator('#silk').count(),1);
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS course playback, discard, transcribe, editable draft, send, original sculpture restored',width)
 }
}finally{await browser.close()}
