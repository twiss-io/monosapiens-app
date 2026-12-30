// Return through ?tour=all with an existing profile and device preferences.
// Intercept every request, including the already-paired phone's status poll.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://tour.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>({title,id:String(n+1).padStart(2,'0'),answered:5,total:5,pct:100,parts:{card:100}}));
const api={
 '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},assistantName:'Mira',today:'2026-12-21',pillars,activity:[]},
 '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
 '/api/vault/tasks':{tasks:[{id:42,text:'Review the garden plan',done:false,tags:['today']}],version:'t1'},
 '/api/vault/doc/current-season':{body:'Keep evenings free.',version:'s3'},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},
 '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
};
for(const p of pillars)api['/api/pillars/'+p.id]={entities:[],links:[],numbers:{}};
const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'tour.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};

async function exercise(browser,phone,dictate=false){
 const mode=phone?'paired phone':'desktop',issues=[];
 const writes=[],events=[];
 const records=names.map((name,n)=>({id:String(n+1).padStart(2,'0')+'-'+name.toLowerCase(),goals:'Prior goal',why:'Because',current_state:'',version:'v1',onboarding_version:'v2',onboarding:[]}));
 const page=await browser.newPage({
  viewport:phone?{width:390,height:844}:{width:1200,height:780},isMobile:phone,hasTouch:phone,
  reducedMotion:phone||!process.env.MS_MAC_SHOTS?'reduce':'no-preference',serviceWorkers:'block',timezoneId:'Asia/Singapore',
  storageState:{cookies:phone?[cookie]:[],origins:[{origin,localStorage:Object.entries(prefs).map(([name,value])=>({name,value}))}]}
 });
 page.setDefaultTimeout(8500);page.setDefaultNavigationTimeout(30000);
 page.on('pageerror',error=>issues.push(error.stack));
 const turns=dictate==='growth'?['I delegated a review to Mei.']:['Okay, 2027 I have career plan','Lead a team','Stop listening'];
 let clips=0;
 await page.routeWebSocket(/.*/,ws=>{
  if(!dictate||ws.url()!=='wss://tour.invalid/ws'){issues.push('Unexpected socket');return ws.close()}
  let consent=false,audio=false;
  const send=event=>ws.send(JSON.stringify(event));
  ws.onMessage(packet=>{
   if(typeof packet!=='string'){
    if(!consent||audio||!packet.length)issues.push('Unexpected dictation audio');
    audio=true;return
   }
   const event=JSON.parse(packet);
   if(event.type==='start'&&event.dictation===true&&!event.conversation){
    consent=true;send({type:'status',dictation:true})
   }else if(event.type==='stop'&&audio&&event.speak===false&&clips<turns.length){
    send({type:'transcript',text:turns[clips++]});send({type:'done',dictation:true})
   }else issues.push('Unexpected dictation command '+event.type+' (audio='+audio+')')
  })
 });
 await page.addInitScript(()=>{
  window.micRequests=0;
  navigator.mediaDevices.getUserMedia=async()=>{window.micRequests++;throw Error('Unexpected microphone request')}
 });
 if(dictate){
  if(dictate==='growth')await page.addInitScript(()=>localStorage.setItem('ms.voice.options.v1',JSON.stringify({output:'device:fixture'})));
  // Reuse the packaged speech solely as an input to the audio worklet.
  // The server transcripts and the device voice callbacks are simulated.
  await page.addInitScript(clip=>{
   localStorage.setItem('ms.interaction.speak','on');
   window.guideLines=[];window.tracks=[];
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
   Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
    getVoices:()=>[{lang:'en-SG',name:'Local',voiceURI:'fixture',localService:true}],cancel(){},
    speak(line){window.guideLines.push(line.text);line.onstart?.();setTimeout(()=>line.onend?.(),70)}
   })});
   navigator.mediaDevices.getUserMedia=async()=>{
    if(++window.micRequests>3)throw Error('Mic reopened after stop');
    const ctx=new AudioContext();await ctx.resume();
    const sink=ctx.createMediaStreamDestination(),src=ctx.createBufferSource();
    src.buffer=await ctx.decodeAudioData(Uint8Array.from(atob(clip),c=>c.charCodeAt(0)).buffer);
    src.connect(sink);src.start(ctx.currentTime+.24,0,1.24);
    const track=sink.stream.getAudioTracks()[0],stop=track.stop.bind(track);
    window.tracks.push(track);track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
    return sink.stream
   }
  },(await readFile(new URL('../day/glideInvite.mp3',import.meta.url))).toString('base64'))
 }
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(req.method()==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&!(await req.headerValue('cookie'))?.includes(cookie.name+'='+cookie.value)){
    issues.push('Phone lost its paired session');return route.abort()
   }
   if(phone&&req.method()==='POST'&&path==='/api/pairing/status'&&req.postData()==='{}'){
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
   }
   if(path==='/api/calendar'){
    if(req.method()==='POST'){const event={...req.postDataJSON(),id:'added'};events.push(event);writes.push(path);return route.fulfill({json:{ok:true,id:event.id}})}
    return route.fulfill({json:{ok:true,connected:true,events}})
   }
   const record=records.find(data=>path==='/api/vault/pillars/'+data.id);
   if(record){
    if(req.method()==='PUT'){
     const patch=req.postDataJSON();assert.equal(patch.version,record.version);
     writes.push(path);record.goals=patch.goals;record.version+='x'
    }
    return route.fulfill({json:{ok:true,...record}})
   }
   if(req.method()==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
  }
  // No LLM, screen access, person, profile or other side effects.
  issues.push(req.method()+' '+path);return route.abort()
 });
 const tap=el=>phone?el.tap():el.click();
 const tour=page.locator('#glide');

 const el=s=>page.locator(s);
 const shot=async name=>{
  console.log(mode,name);
  if(process.env.MS_MAC_SHOTS&&['intro','open','time','pillar','layout','error'].includes(name))await page.screenshot({path:join(process.env.MS_MAC_SHOTS,(phone?'390':'1200')+'-guide-'+name+'.png')});
 };
 const type=async(s,v)=>{await el(s).fill(v);await el(s).press('Enter')};
 const say=v=>type('.cpInput input',v);
 const home=async v=>{await el('#dcInput').fill(v);await tap(el('#dcSend'))};
 page.on('dialog',async dialog=>{issues.push(dialog.message());await dialog.dismiss()});
 try{
  await page.clock.setFixedTime(new Date('2026-12-23T08:00:00Z'));
  await page.goto(origin+entry+'?tour=all');
  await tour.waitFor();
  if(dictate==='growth'){
   // The example advances as soon as the guide finishes. Our synthetic
   // utterance ends after 70 ms, so verify autoplay instead of racing it.
   await el('#glide.growing .gsStory').waitFor({timeout:25000});
   await tap(el('.glInput .geMic'));
   await el('.glInput form[data-phase=recording]').waitFor();
   await tap(el('#glideSound'));
   assert.equal(await el('#tourVoice').count(),0,'Voice preview opened over an active microphone');
   await el('.gsStory[data-phase=reply] .gsFoot').filter({hasText:'Applied'}).waitFor();
   assert.match(await el('.gsRecord small').textContent(),/Career \/ Delegation/);
   await page.waitForFunction(()=>window.guideLines.some(line=>line.includes('one day of delegation')));
   assert.equal(await page.evaluate(()=>window.micRequests),1);
   assert(await page.evaluate(()=>window.tracks.every(track=>track.readyState==='ended')));
   assert.equal(clips,1);
   await tap(el('#glideNext'));await el('#phone[data-glide=faith]').waitFor();
   await tap(el('#glideSkip'));
   assert.deepEqual(writes,[]);assert.deepEqual(issues,[]);
   console.log('PASS simulated Growth voice, mic isolation, spoken feedback, continue to Faith and no writes');
   return
  }
  if(!dictate){
   // Engage the composer before capturing the animated intro. On a software
   // GPU, screenshot capture can outlast the entire autoplay interval.
   await el('.glInput input').fill('Okay,');
   await page.waitForTimeout(1400)
  }
  const portrait=await el('#silk').boundingBox();
  assert(portrait&&portrait.y>0&&portrait.y+portrait.height<=page.viewportSize().height,'Sculpture clipped at welcome');
  if(dictate){
   assert.equal(await page.evaluate(()=>window.micRequests),0);
   await tap(el('.glInput .geMic'));
   await el('.cpPlan').waitFor({timeout:15000});
   await el('.cpGoal').filter({hasText:'Lead a team'}).waitFor();
   await page.waitForFunction(()=>window.tracks.length===3&&window.tracks.every(t=>t.readyState==='ended'));
   await page.waitForTimeout(1000);
   assert.equal(clips,3);
   assert.equal(await page.evaluate(()=>window.guideLines.length),2);
   assert.equal(await page.evaluate(()=>window.micRequests),3);
   assert.deepEqual(writes,[]);assert.deepEqual(issues,[]);
   console.log('PASS one mic tap, guided tour, Career follow-up, pause detection, stop, no writes');
   return
  }
  await shot('intro');
  await type('.glInput input','Okay, 2027 I have career plan.');
  await el('.cpPlan').waitFor();await page.waitForTimeout(650);
  assert.equal(await el('#silk').count(),1);
  if(phone)assert(await el('.cpPortrait #silk').isVisible());
  assert.match(await el('.cpPlan #sheetTitle').innerText(),/Career 2027/);
  assert.equal(await el('.cpMonths button').count(),12);
  assert.match(await el('.cpInput .wlLines').textContent(),/win by December/);
  await shot('open');
  await say('Lead a team');
  await say('Change my goal to Lead the regional team');
  assert.equal(await el('.cpGoal p').innerText(),'Lead the regional team');
  await el('.cpGoal').waitFor();await shot('goal');
  await say('Plan a project with the new team');
  await el('[data-cp=add]').waitFor();
  await say('Move it to March 12 at 2 pm');
  await el('[data-cp=add]').waitFor();
  assert.equal(await el('#cpTime').inputValue(),'14:00');
  await page.waitForTimeout(500);await shot('time');
  assert.deepEqual(writes,[]);
  await say('Save goal');
  await el('.cpSaved').filter({hasText:'Saved in Career'}).waitFor();
  assert.equal(records[6].goals,'Prior goal • 2027 · Lead the regional team');
  assert.deepEqual(writes,['/api/vault/pillars/07-career']);
  await say('add to calendar');
  await el('.cpCheck').filter({hasText:'Added to Google Calendar'}).waitFor();
  assert.equal(events.length,1);assert.equal(events[0].start,'2027-03-12T06:00:00.000Z');
  assert.equal(events[0].title,'Plan a project with the new team');
  await say('add to calendar');assert.equal(events.length,1);await shot('saved');
  await say('go back');await el('#dialog').waitFor({state:'hidden'});
  await home('My learning goal is to learn French');
  await el('[name=pillarGoal]').waitFor();await el('[data-draft=save]:enabled').waitFor();await page.waitForTimeout(550);await shot('pillar');
  assert.equal(await el('.pdChat .wlLabel').textContent(),'Goal draft');
  await type('.pdChat input','Save goal');
  await el('.psSheet[data-pillar="5"] .psGoalSaved').filter({hasText:'learn French'}).waitFor();
  assert.match(records[5].goals,/learn French/);
  await type('.psAsk input','Put goals first in Learning');
  await el('.psSheet[data-pillar="5"] .psLayouts').waitFor();await page.waitForTimeout(1100);await shot('layout');
  await el('.psLayouts button[data-layout-mode=goals][aria-pressed=true]').waitFor();
  await type('.psAsk input','Show activity first');
  await el('.psLayouts button[data-layout-mode=activity][aria-pressed=true]').waitFor();
  await type('.psAsk input','Go back');
  await el('#dialog').waitFor({state:'hidden'});
  await home('I want to plan my career for 2027 and lead a team');
  await el('.cpGoal').filter({hasText:/lead a team/i}).waitFor();
  await say('discard draft');
  await tap(el('[data-act=chat-main]:visible').first());
  const chat=el('.mainComposer textarea');
  await chat.fill('Plan my career in 2027');await tap(el('.mainComposer [type=submit]'));
  await el('.cpPlan').waitFor();
  await tap(el('.careerPanel .sheetBack'));await chat.waitFor();
  await chat.fill('why isnt u opening the career plan pillar for me or?');await tap(el('.mainComposer [type=submit]'));
  await el('.cpPlan').waitFor();
  assert.equal(await el('#silk').count(),1);
  if(phone)assert(await el('.cpPortrait #silk').isVisible());
  assert.equal(await page.evaluate(()=>window.micRequests),0);
  assert.deepEqual(issues,[]);
  console.log('PASS',mode,'tour, Career, edit, independent approvals, goals, layout, Overview and Chat')
 }catch(e){
  console.error(mode,issues,e.message,(await page.locator('body').innerText({timeout:2500}).catch(()=>'' )).slice(-450));
  await shot('error').catch(()=>{});throw e
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 if(!process.env.MS_VOICE_ONLY){
  if(!process.env.MS_PHONE_ONLY)await exercise(browser,false);
  await exercise(browser,true)
 }
 if(!process.env.MS_PHONE_ONLY){
  await exercise(browser,false,true);
  await exercise(browser,false,'growth')
 }
}finally{await browser.close()}
