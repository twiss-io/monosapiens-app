// A real release page, fabricated empty workspace and no microphone permission.
// An AudioContext decodes the bundled welcome through muted browser output.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://welcome.invalid',entry='/hud/cockpit/';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const device=[1250,780,'device'],conversation=[1180,800,'conversation'];
 for(const [width,height,mode] of (process.env.MS_WELCOME_CHAT_ONLY?[conversation]:process.env.MS_WELCOME_DEVICE_ONLY?[device]:[device,conversation,[1360,860,'spoken'],[390,844,'spoken'],[320,640,'text'],[1024,700,'muted'],[390,844,'blocked'],[1280,800,'interrupted']])){
  if(process.env.MS_WELCOME_RECOVERY_ONLY&&!['muted','text'].includes(mode))continue;
  const page=await browser.newPage({viewport:{width,height},isMobile:width<600,hasTouch:width<600,reducedMotion:mode==='device'?'no-preference':'reduce',serviceWorkers:'block'});
  const issues=[],reads=[];
  page.setDefaultTimeout(11000);
  page.setDefaultNavigationTimeout(40000);
  page.on('pageerror',err=>{console.error(err.stack);issues.push(err.message)});
  await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected voice connection');return ws.close()});
  await page.addInitScript((mode)=>{
   if(mode==='device'){
    const local={name:'Fixture voice (Premium)',voiceURI:'fixture',lang:'en-SG',localService:true,default:true};
    const other={...local,default:false,voiceURI:'other',name:'Second voice'};
    window.lines=[];
    Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {constructor(text){this.text=text}}});
    Object.defineProperty(window,'speechSynthesis',{value:{
     addEventListener(){},removeEventListener(){},getVoices:()=>[local,other],speak:u=>{
      window.lines.push([u.text,u.voice===local]);u.onstart?.();
      setTimeout(()=>u.onend?.(),350)
     },cancel(){},pause(){},resume(){}
    }})
   }
   if(mode==='muted')localStorage.setItem('ms.introduction.sound','off');
   window.welcomeTest={started:0,stopped:0,mic:0};
   navigator.mediaDevices.getUserMedia=async()=>{window.welcomeTest.mic++;throw Error('No microphone allowed')};
   if(mode==='blocked')AudioContext.prototype.resume=async()=>{throw Error('Playback blocked')};
   const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop;
   AudioBufferSourceNode.prototype.start=function(...args){window.welcomeTest.started++;return start.apply(this,args)};
   AudioBufferSourceNode.prototype.stop=function(...args){window.welcomeTest.stopped++;return stop.apply(this,args)};
  },mode);
  const person={alias:'',timezone:'Asia/Singapore'};
  const pillars=names.map((title,i)=>{const id=String(i+1).padStart(2,'0');return {title,id,folder:id+'-'+title.toLowerCase(),answered:0,total:2,parts:{card:0},pct:0}});
  const api={
   '/api/life':{person,pillars,today:'2026-12-21',activity:[]},
   '/api/calendar':{events:[],source:'none',connected:false},
   '/api/vault/doc/profile':{meta:person,version:'p1',body:''},
   '/api/vault/doc/current-season':{version:'s1',body:''},'/api/vault/tasks':{version:'t1',tasks:[]},
   '/api/vault/people':{people:[]},'/api/chat/approvals':{approvals:[]},
   '/api/vault/pillars':{pillars:pillars.map(p=>({...p,id:p.folder}))},'/api/onboarding/questions':{questions:[]},
   '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
   '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
  };
  const goal='I feel torn between hiring a manager and taking a break. Can you help me think it through?';
  const prompt='What would you want a manager to take off your plate?';
  const turns=[];
  let offline=mode==='muted',lostReply=mode==='text',updates=0;
  let signIn=width===1360||mode==='text';
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname;
   const ok=data=>r.fulfill({json:{ok:true,...data,...(mode==='device'&&path==='/api/life'?{voice:{eleven:false}}:{})},
    headers:mode==='device'&&path==='/api/life'?{'X-Monosapiens-Pairing':'desktop'}:{}});
   if(url.origin===origin){
    if(path===entry)return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/api/life'&&offline){offline=false;return r.abort()}
    if(path==='/api/life'&&signIn){signIn=false;return r.fulfill({status:401,json:{ok:false}})}
    if(path==='/favicon.ico')return r.fulfill({status:204});
    if(path==='/api/vault/doc/profile'&&req.method()==='PUT'){
     updates++;Object.assign(person,req.postDataJSON().meta);
     if(lostReply){lostReply=false;return r.abort()}
     return ok({version:'p2'})
    }
    if(mode==='conversation'&&path==='/api/chat'&&req.method()==='POST'){
     turns.push(req.postDataJSON());return ok({text:prompt})
    }
    if(api[path]&&req.method()==='GET'){reads.push(path);return ok(api[path])}
   }
   issues.push(req.method()+' '+path);return r.abort()
  });
  const welcome=page.locator('#firstDayVoice');
  const stats=()=>page.evaluate(()=>window.welcomeTest);
  // Normal Atrium launches go directly to the composer. Test the optional welcome explicitly.
  await page.goto(origin+entry+'?open=welcome');
  if(mode==='muted')await page.getByText('Vault unavailable. Retry',{exact:true}).click();
  if(width===1360||mode==='text'){
   await page.locator('#sessionCode').fill('isolated-access');
   await page.locator('#sessionForm button[type=submit]').click()
  }
  assert.deepEqual(issues,[]);await page.locator('#arrivalNext').click();
  if(mode==='device'){
   await page.waitForFunction(()=>window.lines.length===1,null,{timeout:4000});
   assert.deepEqual(await page.evaluate(()=>window.lines[0]),['It’s good to finally meet you.',true]);
   await page.locator('#arrivalName:focus').waitFor({timeout:6500});
  }
  await page.locator('#arrivalName').fill('Sam');
  if(mode==='text')await page.locator('label:has(input[value=text])').click();
  assert.equal((await stats()).started,0);
  if(width===1360)await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#arrivalSave').click();
  await page.locator('#firstMeeting').waitFor({state:'detached'});
  assert.equal(updates,1,'A lost confirmation must not cause a duplicate profile write');
  const glide=page.locator('#glide');
  await glide.waitFor();
  const intro=page.locator('#glide[data-interview=intro]');
  await intro.locator('#glExplore').waitFor();
  assert.equal(await intro.locator('.glInput input').isVisible(),true);
  assert.equal(await intro.locator('#glidePause').isVisible(),false);
  assert.match(await intro.locator('#glQuestion').innerText(),/make room for this week/);
  if(width>600)assert(await intro.locator('.glInput input').evaluate(el=>el===document.activeElement));
  assert.equal(await intro.locator('.glStarters button').count(),3);
  const capture=async name=>{
   if(!process.env.MS_MAC_SHOTS)return;
   await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-glide-'+name+'.png'),timeout:18000})
  };
  const scene=async name=>{
   try{
    await page.locator('#phone[data-glide='+name+']').waitFor({timeout:14800});
    await page.waitForTimeout(1760);await capture(name);
    assert.equal((await stats()).mic,0)
   }catch(e){
    console.log('Tour failed',name,issues,await stats(),(await page.locator('body').innerText()).slice(-350));throw e
   }
  };
  if(mode==='conversation'){
   // An open-ended first answer must reach the same conversation as Chat.
   await page.keyboard.insertText(goal);
   await page.keyboard.press('Enter');
   await glide.waitFor({state:'detached'});
   await page.getByText(prompt,{exact:false}).filter({visible:true}).first().waitFor();
   assert.deepEqual(turns.map(({input,conversation})=>[input,conversation]),[[goal,'monosapiens-main']]);
   assert.equal(updates,1);assert.deepEqual(issues,[]);
   assert.equal(await page.locator('#setupNudge').isVisible(),false);
   await page.locator('#dcInput:focus').waitFor();
   await page.keyboard.type('I need time to think.');
   assert.equal(await page.locator('#dcInput').inputValue(),'I need time to think.');
   await capture('conversation');await page.close();
   console.log('PASS unscripted first answer, sent once, reply visible, no extra saves');continue
  }
  if(mode==='spoken'){
   await scene('hello');
   await page.waitForFunction(()=>window.welcomeTest.started===1);
   await page.locator('#glExplore').click();
   // Nothing to press after finishing the profile. Watch the guide move.
   await page.locator('#phone[data-glide=memory]').waitFor();
   await page.locator('#glidePause').click();
   await page.getByRole('button',{name:'Resume tour'}).click();
   const spatial=await glide.getAttribute('data-space')==='on';
   if(width===1360&&await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl2'))){
    assert(spatial,'The full-motion introduction must stay in its 3D space');
    await scene('memory')
   }
   await scene('day');
   await page.locator('.fsOpen b').evaluate(el=>new Promise(resolve=>{
    const poll=()=>Number(el.style.opacity)>.96?resolve():requestAnimationFrame(poll);poll()
   }));await capture('proposal');
   await intro.waitFor({timeout:10000});
   if(process.env.MS_FULL_TOUR){
   await page.goto(origin+entry+'?tour=all');
   await page.locator('#glExplore').click();
   await page.locator('#glideNext').click();
   await page.locator('#glideNext').click();
   await scene('growth');
   await glide.locator('.gsStory[data-earned=true]').waitFor({timeout:22000});
   await capture('bloom');
   await glide.locator('.glAisle').waitFor({timeout:15500});
   const before=reads.length;
   for(const [index,name] of names.entries()){
    const stop='#phone[data-glide="'+name.toLowerCase()+'"]';
    const visit=stop+' #glide .glVisit[data-pillar="'+index+'"]';
    await page.locator(stop+' #briefRow.brCeremony .brNow[data-card="'+index+'"]').waitFor({state:'attached',timeout:20000});
    await page.locator(visit+'[data-phase="show"] .glTarget').waitFor({state:'visible',timeout:12000});
    assert.equal(await page.locator('.psSheet').count(),0,name+' opened a live dashboard');
    await page.locator(visit+'[data-phase="example"] .glExample').waitFor({state:'visible',timeout:12000});
    if(process.env.MS_MAC_SHOTS){
     await page.waitForTimeout(600);
     await capture(name.toLowerCase())
    }
    assert.equal((await stats()).mic,0);
    assert.equal(await page.locator('.psSheet').count(),0,name+' opened a live dashboard')
   }
   assert.deepEqual(reads.slice(before).filter(p=>/^\/api\/(pillars\/|entities\/|vault\/)/.test(p)),[],'Guided interiors fetched private records');
   await scene('return');await glide.waitFor({state:'detached'});
   assert.deepEqual(issues,[]);await page.close();console.log('PASS full replay all pillars',width);continue;
   }else{
    const composer=page.locator('#glide .glInput input');
    const top=(await composer.boundingBox()).y;
    if(width>600)await page.keyboard.type('I need 45 minutes for deep work tomorrow morning');
    else await intro.locator('.glInput input').fill('Deep work');
    assert(Math.abs((await composer.boundingBox()).y-top)<2,'The input jumped while typing');
    await intro.locator('button[type=submit]').click();
    await page.locator('.journeySheet').filter({hasText:/Deep work/i}).waitFor();
    if(width>600){
     const sheet=page.locator('.journeySheet .jr[data-turn=goal-review]');
     await sheet.waitFor();
     assert.match(await sheet.innerText(),/tomorrow/i);
     assert.match(await sheet.locator('.jrSlot').first().innerText(),/45 min/i)
    }
    assert.deepEqual(issues,[]);assert.equal((await stats()).mic,0);
    await page.waitForTimeout(550);await capture('first-task');await page.close();
    console.log('PASS',width,'personal prompt, optional example, first plan from typing, no real writes');continue
   }
  }else if(mode==='device'){
   await page.waitForFunction(()=>window.lines.some(([line])=>line.includes('make room for this week')));
   await capture('hello');
   await page.locator('#glExplore').click();
   await page.waitForFunction(()=>window.lines.some(([line])=>line.includes('Maya')));
   await page.locator('#glideSkip').click();
   await intro.waitFor();
   await intro.locator('[data-first="Deep work"]').click();
   await page.locator('.journeySheet').filter({hasText:/Deep work/i}).waitFor();
   assert(await page.evaluate(()=>window.lines.every(([,same])=>same)));
   assert.equal((await stats()).started,0);
   assert.deepEqual(issues,[]);await page.close();
   console.log('PASS preferred device, example, single-tap plan');continue
  }else if(mode==='interrupted'){
   await page.waitForFunction(()=>window.welcomeTest.started===1);
   await page.keyboard.press('Escape');
   await page.waitForFunction(()=>window.welcomeTest.stopped===1)
  }else if(mode==='blocked'){
   await page.getByRole('button',{name:'Hear tour'}).waitFor();
   await page.locator('#glideSkip').click()
  }else{
   await intro.locator('.glInput input').fill('I’m thinking about my week');
   await intro.locator('.glInput button[type=submit]').waitFor();
   if(mode==='text'){
    await page.waitForTimeout(7280);
    assert.equal(await intro.locator('.glInput input').inputValue(),'I’m thinking about my week');
    await intro.locator('.glInput input').fill('')
   }
   await intro.locator('.glInput input').fill('');
   await page.locator('#glideSkip').click()
  }
  const card=page.locator('#setupNudge.firstChoice');
  await glide.waitFor({state:'detached',timeout:12500});await card.waitFor();
  assert.match(await card.innerText(),/Tell me one thing you’d like to do/);
  assert.equal(await page.locator('.jr').count(),0,'No forced setup form');
  assert.equal(await page.locator('#briefRow:visible,.psSheet:visible').count(),0);
  assert.equal((await stats()).started,mode==='interrupted'?1:0);
  if(mode!=='spoken')await capture('answer');
  assert.equal(await card.locator('.snChoices').isVisible(),false);
  await card.locator('[data-ideas]').click();
  for(const target of [card.locator('[data-act=first-help]'),card.locator('[data-setup=later]'),page.locator('#dcInput')]){
   const b=await target.boundingBox();
   assert(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,JSON.stringify(b));
   await target.click({trial:true})
  }
  assert.equal((await stats()).mic,0);assert.deepEqual(issues,[]);
  await page.evaluate(()=>history.replaceState(null,'',location.pathname));
  await page.reload();await page.locator('#dcInput:visible').waitFor();
  assert.equal(await welcome.count(),0);
  assert.equal(await page.locator('#firstMeeting').count(),0);
  assert.deepEqual(await stats(),{started:0,stopped:0,mic:0});assert.deepEqual(issues,[]);
  await page.close();
  console.log('PASS welcome',width,mode)
 }
}finally{await browser.close()}
