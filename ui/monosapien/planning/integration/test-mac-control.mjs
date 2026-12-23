// A real cockpit with isolated HTTP, permission panes, microphone and WS.
// LaunchServices is never called. No page can navigate to an external site.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const shots=process.env.MS_MAC_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const root='https://desktop-mac.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
async function exercise(browser,width,role){
 const page=await browser.newPage({viewport:{width,height:width===1440?900:780},locale:'en-SG',timezoneId:'Asia/Singapore',reducedMotion:'reduce',serviceWorkers:'block'});
 page.setDefaultTimeout(8500);
 const el=s=>page.locator(s),tap=s=>el(s).click(),tour=k=>tap('[data-tour='+k+']');
 const shotsFor=async id=>{
  if(!shots)return;
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:join(shots,width+'-'+id+'.png')})
 };
 const errors=[],requests=[],decisions=[],starts=[],panes=[];
 let status={installed:true,accessibility:false,screen_recording:false};
 const person={alias:'',timezone:'Asia/Singapore'};
 const pillars=names.map((title,i)=>({title,id:String(i+1).padStart(2,'0'),folder:(i+1)+'-'+title,answered:0,total:2,parts:{card:0},pct:0}));
 const life={person,pillars,assistantName:'',macControl:true,activity:[],today:'2026-12-21'};
 const endpoints={'/api/life':life,'/api/calendar':{events:[],source:'none',connected:false},
  '/api/vault/doc/profile':{meta:person,version:'p1',body:''},
  '/api/vault/doc/current-season':{version:'s1',body:''},'/api/vault/tasks':{version:'t1',tasks:[]},
  '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},
  '/api/onboarding/questions':{questions:[]},'/api/pillars/measures':{},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}};
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
  const ok=data=>route.fulfill({json:{ok:true,...data},headers:{'X-Monosapiens-Pairing':role}});
  if(url.origin===root){
   if(method==='POST'&&path==='/api/pairing/status')return ok({status:'paired'});
   if(method==='GET'){
    if(path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/favicon.ico')return route.fulfill({status:204});
    if(path==='/api/mac/permissions')return ok(status);
    if(endpoints[path])return ok(endpoints[path])
   }
   if(method==='PUT'&&path==='/api/vault/doc/profile'){
    Object.assign(person,req.postDataJSON().meta);return ok({version:'p2'})
   }
   if(method==='PUT'&&path==='/api/assistant-name'){
    life.assistantName=req.postDataJSON().name;return ok({assistantName:life.assistantName})
   }
   if(method==='POST'&&path==='/api/chat'){
    requests.push(req.postDataJSON().input);
    return ok({macAction:{id:'owned',title:'Open Calculator',detail:'Bring Calculator to the front on this Mac.'}})
   }
   if(method==='POST'&&path==='/api/mac/decision'){
    const body=req.postDataJSON();decisions.push(body);
    return ok({text:body.allow?'I asked your Mac to open Calculator.':'I left your Mac as it was.'})
   }
   if(method==='POST'&&path==='/api/connections/apps'){
    panes.push(req.postDataJSON().which);return ok(status)
   }
  }
  errors.push(method+' '+path);return route.abort()
 });
 let ready;
 await page.addInitScript(()=>{
  localStorage.setItem('ms.interaction.quick','off');
  window.tourMic={starts:0,stops:0};
  navigator.mediaDevices.getUserMedia=async()=>{
   window.tourMic.starts++;
   const ctx=new AudioContext(),sink=ctx.createMediaStreamDestination();
   await ctx.resume();
   const [track]=sink.stream.getAudioTracks(),stop=track.stop.bind(track);
   track.stop=()=>{if(track.readyState!=='ended')window.tourMic.stops++;stop();if(ctx.state!=='closed')void ctx.close()};
   return sink.stream
  }
 });
 await page.routeWebSocket(/.*/,ws=>{
  const send=e=>ws.send(JSON.stringify(e)),id='mac-review';
  ws.onMessage(packet=>{
   if(typeof packet!=='string'){ready?.();return}
   const msg=JSON.parse(packet);
   if(msg.type==='start')starts.push(msg.tour_step);
   if(msg.type==='stop'){
    send({type:'transcript',text:'Open a new Safari tab and search for coffee in Singapore'});
    send({type:'approval_request',run_id:id,approval_id:id,data:{mac:true,description:'Search Google in a new Safari tab\nSend “coffee in Singapore” to Google Search and show the results on this Mac.'}})
   }
   if(msg.type==='approval_decision'){
    decisions.push(msg);
    send({type:'approval_closed',run_id:id,approval_id:id});
    send({type:'agent_status',state:'mac_opening'});
    send({type:'done',timing:{response_text:'I sent your search to Safari.'}})
   }
  })
 });
 const step=async n=>el('#setupNudge.takingTour .tourMeta').filter({hasText:n+' of '+(role==='desktop'?4:3)}).waitFor();
 const text=async s=>{await el('#dcInput').fill(s);await tap('#dcSend')};
 try{
  await page.goto(root+entry);
  if(role==='phone'){
   await el('#phone[data-source=Vault]').waitFor({state:'attached'});
   assert.equal(await el('#arrivalNext').count(),0);
   await text('Show me around');await page.locator('#glideSkip').click();
   await step(1);await tour('pass');await step(2);await tour('keep');await step(3);
   assert.equal(await el('[data-tour=access]').count(),0);assert.deepEqual(panes,[]);assert.deepEqual(errors,[]);
   console.log('PASS paired phone skips Mac setup');return
  }
  await tap('#arrivalNext');await el('#arrivalName').fill('Jeremy');
  if(width!==1000)await tap('label:has(input[value=text])');
  await tap('#arrivalSave');
  if(width===1000){
   // Voice is opt-in. Cancelling the recording releases the actual track
   // before dictation or a chat turn is sent.
   const field='#glide[data-interview=intro] .glInput';
   await el(field+' .geMic').waitFor();
   assert.deepEqual(await page.evaluate(()=>window.tourMic),{starts:0,stops:0});
   await tap(field+' .geMic');
   await el(field+' form[data-phase=recording]').waitFor();
   assert.deepEqual(await page.evaluate(()=>window.tourMic),{starts:1,stops:0});
   await tap(field+' .geStop');
   await el(field+' form[data-phase=idle]').waitFor();
   await page.waitForFunction(()=>window.tourMic.stops===1);
   assert.deepEqual(starts,[]);assert.deepEqual(requests,[]);assert.deepEqual(decisions,[]);
   await tap('#glideSkip')
  }else await page.locator('#glideSkip').click();
  await el('#firstMeeting').waitFor({state:'detached'});
  await step(1);await shotsFor('plan');await tour('pass');await step(2);await shotsFor('name');
  assert.equal(life.assistantName,'');await tour('keep');await step(3);assert.equal(life.assistantName,'');

  await shotsFor('invite');
  await tour('access');await el('#macSetup h3').filter({hasText:'click and type'}).waitFor();
  assert.deepEqual(panes,[]);await shotsFor('access');
  await tap('[data-mac=primary]');await el('#macSetup [role=status]').filter({hasText:'unlock'}).waitFor();
  assert.deepEqual(panes,['accessibility']);
  status.accessibility=true;await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await el('#macSetup h3').filter({hasText:'see the window'}).waitFor();await shotsFor('screen');
  await tap('[data-mac=primary]');await el('#macSetup [role=status]').filter({hasText:'unlock'}).waitFor();
  status.screen_recording=true;await tap('[data-mac=check]');
  await el('#macSetup h3').filter({hasText:'Both permissions'}).waitFor();await shotsFor('ready');
  assert.deepEqual(panes,['accessibility','screen-recording']);
  await tap('[data-mac=primary]');await el('.macConfirm').waitFor();await shotsFor('review');
  assert.deepEqual(decisions,[]);await page.keyboard.press('Escape');
  await el('#setupNudge strong').filter({hasText:'left your Mac'}).waitFor();
  await tour('calculator');await tap('dialog .macYes');
  await el('#setupNudge strong').filter({hasText:'open Calculator'}).waitFor();
  assert.deepEqual(requests,['Open Calculator','Open Calculator']);
  assert.deepEqual(decisions,[{id:'owned',allow:false},{id:'owned',allow:true}]);
  const packet=new Promise(r=>{ready=r});
  await tap('#dcSpeak');await Promise.race([packet,new Promise((_,fail)=>{const t=AbortSignal.timeout(6000);t.onabort=()=>fail(Error('No frame'))})]);
  await tap('#micCue [data-act=finish]');await el('[data-act=permit]').waitFor();
  assert.deepEqual(starts,[4]);assert.equal(decisions.length,2);
  await shotsFor('search');await tap('[data-act=permit]');
  await el('#setupNudge strong').filter({hasText:'sent your search'}).waitFor();await shotsFor('result');
  assert.deepEqual(decisions[2],{type:'approval_decision',run_id:'mac-review',approval_id:'mac-review',decision:'allow'});
  await tour('next');await step(4);await shotsFor('day');await tour('stop');
  assert.deepEqual(errors,[]);console.log('PASS Mac setup',width,'permission refresh, explicit consent, typed and voice review, result, next step')
 }catch(err){
  await shotsFor('error');console.error({errors,panes,starts,requests,decisions},(await el('body').innerText()).slice(-500));throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{await exercise(browser,1440,'desktop');await exercise(browser,1000,'desktop');await exercise(browser,390,'phone')}
finally{await browser.close()}
