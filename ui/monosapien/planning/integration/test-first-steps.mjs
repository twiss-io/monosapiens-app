// Isolated first visit on a full-size and a narrow browser. The simulated
// voice turn uses the actual worklet and an empty stream, never a real mic.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const shots=process.env.MS_FIRST_STEPS_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const origin='https://first-steps.invalid',entry='/hud/cockpit/';
const chosen='Alfred Pennyworth',product='Monosapiens',shortTurn='Alfred, what is your name?';
const appearance='Can you change your appearance to gold?';

async function exercise(browser,mobile){
 const name=mobile?'phone':'desktop',viewport=mobile?{width:390,height:844}:{width:1440,height:900};
 const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,serviceWorkers:'block',locale:'en-SG',timezoneId:'Asia/Singapore',reducedMotion:'reduce'});
 page.setDefaultTimeout(8000);
 const errors=[],writes=[],turns=[],messages=[],scans=[],starts=[];
 let packetReady;
 async function sendVoice(){
  // Let the browser deliver its first audio frame before pressing Send.
  const packet=new Promise(resolve=>{packetReady=resolve});
  await tap('#dcSpeak');
  const timer=AbortSignal.timeout(8000);
  await Promise.race([packet,new Promise((_,reject)=>timer.onabort=()=>reject(Error('No microphone frame')))]);
  await tap('#micCue [data-act=finish]')
 }
 let accepted=false;
 const person={alias:'',timezone:'Asia/Singapore'};
 const pillars=names.map((title,i)=>{
  const id=String(i+1).padStart(2,'0');
  return {title,id,folder:id+'-'+title.toLowerCase(),answered:0,total:2,parts:{card:0},pct:0}
 });
 const life={person,pillars,assistantName:'',activity:[],today:'2026-12-21'};
 const endpoints={
  '/api/life':life,'/api/calendar':{events:[],source:'none',connected:false},
  '/api/vault/doc/profile':{meta:person,version:'p1',body:''},
  '/api/vault/doc/current-season':{version:'s1',body:''},'/api/vault/tasks':{version:'t1',tasks:[]},
  '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},
  '/api/onboarding/questions':{questions:[]},'/api/pillars/measures':{},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
 };
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
  const ok=data=>route.fulfill({json:{ok:true,...data}});
  if(url.origin===origin){
   if(method==='GET'){
    if(path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/favicon.ico')return route.fulfill({status:204});
    if(path==='/api/entities'||path==='/api/vault/notes')scans.push(path);
    if(endpoints[path])return ok(endpoints[path])
   }
   if(method==='PUT'&&path==='/api/vault/doc/profile'){
    Object.assign(person,req.postDataJSON().meta);return ok({version:'p2'})
   }
   if(method==='PUT'&&path==='/api/assistant-name'){
    const body=req.postDataJSON();writes.push(body);
    if(body.name==='Mira'&&!accepted)errors.push('A voice proposal was saved without confirmation');
    life.assistantName=body.name;
    return ok({assistantName:life.assistantName})
   }
   if(method==='POST'&&path==='/api/chat'){
    const body=req.postDataJSON();turns.push(body);
    const gold=body.input===appearance;
    const text=gold?'I’ve changed to gold.':'You can call me Alfred.';
    messages.push({role:'user',content:body.input,via:'hud'},{role:'assistant',content:text,via:'hud'});
    return ok(gold?{text,sculptureLight:'gold'}:{text})
   }
  }
  errors.push(method+' '+path);return route.abort()
 });
 await page.addInitScript(()=>{
  localStorage.setItem('ms.introduction.sound','off');
  localStorage.setItem('ms.interaction.quick','off');
  window.tracks=[];
  navigator.mediaDevices.getUserMedia=async()=>{
   const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination();
   await ctx.resume();
   const [track]=sink.stream.getAudioTracks(),stop=track.stop.bind(track);
   window.tracks.push(track);
   track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
   return sink.stream
  }
 });
 let recording=false,stops=0;
 await page.routeWebSocket(/.*/,ws=>{
  if(!recording||ws.url()!==origin.replace('https:','wss:')+'/ws'){errors.push('Unexpected socket');return ws.close()}
  const send=event=>ws.send(JSON.stringify(event));
  ws.onMessage(packet=>{
   if(typeof packet!=='string'){packetReady?.();return}
   const msg=JSON.parse(packet);
   if(msg.type==='start')starts.push(msg.tour_step);
   if(msg.type!=='stop')return;
   stops++;
   if(msg.speak!==false)errors.push('Expected text-only reply');
   if(stops===2){
    send({type:'transcript',text:'Mira'});
    send({type:'proposed_name',name:'Mira'});
    const prompt='Would you like to call me Mira?';
    send({type:'done',timing:{response_text:prompt},spoken_text:prompt});
    return
   }
   send({type:'transcript',text:'I’ll call you Ada'});
   send({type:'run_started',run_id:'naming'});
   life.assistantName='Ada';
   send({type:'assistant_name',run_id:'naming',conversation:'monosapiens-main',name:'Ada'});
   send({type:'assistant_name',run_id:'unrelated',name:'Unexpected'});
   send({type:'assistant_name',run_id:'naming',conversation:'elsewhere',name:'Unexpected'});
   send({type:'done',timing:{response_text:'Ada it is.'},spoken_text:'Ada it is.'})
  })
 });
 const el=s=>page.locator(s);
 const tap=s=>mobile?el(s).tap():el(s).click();
 const step=n=>el('#setupNudge.takingTour .tourMeta').filter({hasText:n+' of 3'}).waitFor();
 const skipFilm=async()=>{await page.locator('#glideSkip').click();await step(1)};
 const tour=k=>tap('[data-tour='+k+']');
 const closed=()=>el('#setupNudge.takingTour').waitFor({state:'hidden'});
 const ask=async text=>{await el('#dcInput').fill(text);await tap('#dcSend')};
 const profile=async action=>{await tap('.dcProfile');await tap('.personalSpace [data-act='+action+']')};
 async function identity(label){
  await page.waitForFunction(label=>document.querySelector('#dcSpeak')?.getAttribute('aria-label')==='Talk to '+label,label);
  assert.equal(await el('#dcInput').getAttribute('aria-label'),'Message '+label);
  assert.equal((await el('.dcHeader .dcBrand span').textContent()).trim(),product);
  assert.equal(person.alias,'Sam')
 }
 async function capture(phase){
  if(shots){await page.evaluate(()=>document.fonts.ready);await page.screenshot({path:join(shots,name+'-'+phase+'.png')})}
 }
 async function replay(action,viaProfile=false){
  if(viaProfile)await profile('tour-start');else await ask('Show me around');
  await skipFilm();await tour('pass');await step(3);
  await tour(action);await closed()
 }
 try{
  await page.goto(origin+entry);
  await tap('#arrivalNext');await el('#arrivalName').fill('Sam');
  await tap('label:has(input[value=text])');await tap('#arrivalSave');
  await el('#firstMeeting').waitFor({state:'detached'});
  await skipFilm();await identity(product);await capture('plan');
  await tour('pass');await step(2);await capture('name');
  assert.equal(await page.evaluate(()=>window.tracks.length),0);
  await ask(chosen);
  await step(3);await identity(chosen);
  assert.deepEqual(writes,[{name:chosen}]);await capture('destinations');
  await page.reload();await step(3);await identity(chosen);
  await tour('stop');await closed();
  await ask('Alfred, open my chat');
  const main=el('.mainComposer textarea');await main.waitFor();
  assert.deepEqual(turns,[],'A navigation command went to the model');
  assert.equal(await main.getAttribute('aria-label'),'Message '+chosen);
  scans.length=0;
  await main.fill(shortTurn);await tap('.mainComposer button[type=submit]');
  await el('.wfLog').filter({hasText:'You can call me Alfred.'}).waitFor();
  assert.deepEqual(turns.map(t=>[t.input,t.conversation]),[[shortTurn,'monosapiens-main']]);
  assert.deepEqual(scans,[],'Short conversational turn read the vault indexes');
  await capture('chat');
  await main.fill('Alfred, show me around');await tap('.mainComposer button[type=submit]');
  await skipFilm();await tour('pass');await step(3);await tour('stop');await closed();
  await replay('show',true);
  await el('#dialog').filter({hasText:'A quiet day'}).waitFor();
  await tap('#dialog .sheetTop [data-act=close]');
  await replay('history');await main.waitFor();await tap('#dialog .sheetTop [data-act=close]');
  await replay('pillars');await el('#briefRow .brPlate').first().waitFor();
  await tap('#brDone');await el('#briefRow').waitFor({state:'hidden'});
  assert.equal(turns.length,1,'Tour navigation must stay local');
  await profile('assistant-name');
  assert.equal(await el('.nameEditor input').inputValue(),chosen);
  await tap('.nameEditor [data-default]');await identity(product);
  await page.reload();await el('#phone[data-source=Vault]').waitFor({state:'attached'});
  await identity(product);await closed();
  assert.deepEqual(writes,[{name:chosen},{name:''}]);
  await profile('tour-start');await skipFilm();await tour('pass');await step(2);
  recording=true;await sendVoice();
  await identity('Ada');
  await el('#micCue').waitFor({state:'hidden'});
  await step(3);await capture('voice-named');
  assert.deepEqual(starts,[2],'Voice request did not include the naming step');
  assert.equal(stops,1);assert.equal(writes.length,2,'Voice naming repeated a server write');
  assert.equal(await page.evaluate(()=>window.tracks.length===1&&window.tracks[0].readyState==='ended'),true);
  await page.reload();await identity('Ada');await step(3);await tour('stop');await closed();

  // A bare name is a suggestion. Leave the tour on step 2 until the user confirms.
  await profile('assistant-name');await tap('.nameEditor [data-default]');await identity(product);
  await profile('tour-start');await skipFilm();await tour('pass');await step(2);
  await sendVoice();
  await el('#micCue').waitFor({state:'hidden'});
  await el('#setupNudge [data-tour=accept]').waitFor();
  await step(2);await identity(product);await capture('voice-proposed');
  assert.equal(stops,2);assert.deepEqual(starts,[2,2]);
  assert.equal(life.assistantName,'');
  const resets=[{name:chosen},{name:''},{name:''}];
  assert.deepEqual(writes,resets,'A bare voice name must wait for approval');
  accepted=true;await tour('accept');
  await step(3);await identity('Mira');
  assert.deepEqual(writes,[...resets,{name:'Mira'}]);
  await tour('stop');await closed();

  assert.notEqual(await page.evaluate(()=>document.body.dataset.sculptureLight),'gold');
  await ask(appearance);
  await page.waitForFunction(()=>document.body.dataset.sculptureLight==='gold');
  assert.deepEqual(turns.map(t=>t.input),[shortTurn,appearance]);
  await identity('Mira');await capture('gold');
  assert.deepEqual(errors,[]);
  console.log('PASS',name,'first visit, assistant name, short chat, destinations, reset, voice naming, confirmed suggestion, gold lighting')
 }catch(err){
  await capture('error');
  console.error(name,{errors,turns,writes,scans},(await el('body').innerText()).slice(-950));throw err
 }finally{await page.close()}
}

const browser=await chromium.launch({channel:'chrome',headless:true,args:[
 '--disable-background-networking','--disable-gpu','--enable-unsafe-swiftshader','--mute-audio'
]});
try{for(const mobile of [false,true])await exercise(browser,mobile)}finally{await browser.close()}
