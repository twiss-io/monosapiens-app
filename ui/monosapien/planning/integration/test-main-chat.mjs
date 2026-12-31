// Exercise the release against an in-memory conversation. Only synthetic audio
// reaches the real PCM worklet. Never use the PC's microphone or saved chats.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=new URL(process.env.MS_TEST_DIR || '../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const base=new URL('https://cockpit.invalid/hud/cockpit/');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream']});
try{
for(const width of [390,1440,320,1024]){
 const phone=width<500,height=width===320?710:phone?844:900;
 const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,reducedMotion:'reduce',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6500);
 const messages=[
  {role:'user',via:'hud',ts:'2026-12-20T19:00:00+08:00',content:'Let’s plan tomorrow morning.'},
  {role:'assistant',via:'hud',ts:'2026-12-20T19:00:04+08:00',content:'What would you like to make time for?'},
  {role:'user',via:'hud',ts:'2026-12-20T19:02:00+08:00',content:'A walk before coffee with Mei, then an hour to write.'},
  {role:'assistant',via:'hud',ts:'2026-12-20T19:02:11+08:00',content:'Start with a short walk. After coffee you can spend an hour drafting the proposal.'},
  {role:'user',via:'hud',ts:'2026-12-20T19:03:00+08:00',content:'What should I ask her?'},
  {role:'assistant',via:'hud',ts:'2026-12-20T19:03:05+08:00',content:'Find out what matters most to her team and when she needs a first draft.'},
  {role:'user',via:'voice',ts:'2026-12-21T08:40:00+08:00',content:'I met Mei for coffee. Remind me to send the proposal on Friday.'},
  {role:'assistant',via:'voice',ts:'2026-12-21T08:40:11+08:00',content:'I’ve saved Mei’s details and added a Friday follow-up to your tasks.',filed:['People · Mei','Tasks · Send proposal']},
  {role:'user',via:'hud',ts:'2026-12-21T08:43:00+08:00',content:'Help me draft a short follow-up.'},
  {role:'assistant',via:'hud',ts:'2026-12-21T08:43:09+08:00',content:'Hi Mei, it was great catching up over coffee. I’ll send the proposal on Friday. Looking forward to your thoughts!'}
 ];
 const endpoints={'/api/life':{person:{alias:'Jeremy',timezone:'Asia/Singapore'},pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0})),activity:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},'/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages}};
 const sent=[],clips=[],transcript='Keep the Friday deadline.';
 const responses=['Hi Mei, I enjoyed our coffee. I’ll send the proposal on Friday.','The deadline is still Friday.'];
 let historyReads=0,releaseTurn;
 const holdFirst=new Promise(resolve=>{releaseTurn=resolve});
 const initialCount=messages.length;
 Object.assign(endpoints,{'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}});
 await page.routeWebSocket('**/*',ws=>{errors.push('Unexpected voice connection');ws.close()});
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  const ok=data=>r.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...data}});
  if(url.origin===base.origin){
   if(req.method()==='GET'){
    if(path===base.pathname)return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(path==='/api/chats/main/messages')historyReads++;
    if(endpoints[path])return ok(endpoints[path]);
   }
   if(req.method()==='POST'&&path==='/api/chat'){
    const turn=sent.length,body=req.postDataJSON();
    sent.push(body);
    if(turn===0)await holdFirst;
    const text=responses[turn];
    messages.push({role:'user',via:'hud',content:body.input},{role:'assistant',via:'hud',content:text});
    return ok({text});
   }
   if(req.method()==='POST'&&path==='/api/trial/transcribe'){
    const data=req.postDataBuffer();
    if(!data||data.length<1024||data.length%2||!data.some(b=>b))errors.push('Empty or invalid PCM');
    if(req.headers()['content-type']!=='application/octet-stream')errors.push('Incorrect audio type');
    clips.push(data?.length);return ok({text:transcript});
   }
  }
  errors.push(req.method()+' '+path);return r.abort()
 });
 await page.addInitScript(()=>{
  localStorage.setItem('monosapiens.arrival.v1','seen');
  window.tracks=[];
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=new AudioContext(),source=ctx.createOscillator(),sink=ctx.createMediaStreamDestination();
   source.connect(sink);source.start();await ctx.resume();
   const [track]=sink.stream.getAudioTracks(),stop=track.stop.bind(track);
   window.tracks.push(track);track.stop=()=>{stop();void ctx.close()};
   return sink.stream
  }});
 });
 const log=page.locator('.wfLog'),form=page.locator('form.mainComposer');
 const input=form.locator('textarea'),send=form.locator('button[type=submit]'),mic=form.locator('[data-mic]');
 const press=el=>phone?el.tap():el.click();
 const keyboard=h=>page.evaluate(value=>{
  Object.defineProperty(visualViewport,'height',{configurable:true,value});
  visualViewport.dispatchEvent(new Event('resize'))
 },h);
 const fits=()=>page.waitForFunction(()=>{
  const form=document.querySelector('.mainComposer')?.getBoundingClientRect();
  const log=document.querySelector('.wfLog')?.getBoundingClientRect(),view=visualViewport;
  return form&&log&&log.height>=48&&log.top>=view.offsetTop-1&&log.bottom<=form.top+1&&
   form.left>=-1&&form.right<=view.width+1&&form.bottom<=view.height+view.offsetTop+1;
 });
 await page.goto(base+'?open=chat');
 await log.waitFor();await input.waitFor();await form.locator('[data-voice]').waitFor();await fits();
 assert(await mic.isHidden(),'Only the conversation control should appear before editing');
 assert.equal(await input.evaluate(n=>document.activeElement===n),!phone,'Desktop starts ready for typing and mobile avoids the keyboard');
 assert.equal(await log.locator('article').count(),initialCount);
 assert.equal(await page.evaluate(()=>window.tracks.length),0);
 await page.evaluate(()=>document.fonts.ready.then(()=>true));
 await page.waitForTimeout(450);
 if(width>=980)assert(await page.evaluate(()=>{
  const edge=document.querySelector('#dialog .wfSheet').getBoundingClientRect().left;
  return ['.dcHeader nav','#dcActivity'].every(s=>document.querySelector(s).getBoundingClientRect().right<=edge);
 }),'Chat must leave the desktop navigation and timeline visible');
 await page.screenshot({path:fileURLToPath(new URL('main-chat-'+width+'.png',dir))});
 // Keep the keyboard and message history on screen together. Enter must
 // not send during composition, or for a normal phone keyboard return.
 await press(input);
 await mic.waitFor();assert(await form.locator('[data-voice]').isVisible(),'Voice remains available at an empty keyboard');
 if(phone){await keyboard(width===320?355:405);await fits()}
 await input.fill('A shorter version, please.');
 assert(await form.locator('[data-voice]').isHidden(),'Protect an unsent draft');
 if(phone){
  assert(await page.locator('.chatPortrait #sculpture').count());
  await page.screenshot({path:fileURLToPath(new URL('chat-keyboard-'+width+'.png',dir)),clip:{x:0,y:0,width,height:width===320?355:405}})
 }
 await input.press(phone?'Enter':'Shift+Enter');
 await page.keyboard.insertText('Keep it warm.');
 const typed='A shorter version, please.\nKeep it warm.';
 assert.equal(await input.inputValue(),typed);
 await input.evaluate(n=>n.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true})));
 assert.equal(sent.length,0);await fits();
 const beforeSend=historyReads;
 await Promise.all([
  page.waitForRequest(req=>req.method()==='POST'&&new URL(req.url()).pathname==='/api/chat'),
  phone?press(send):input.press('Enter')
 ]);
 try{
  // A second submit before the response must not create another turn.
  await form.evaluate(f=>f.requestSubmit());
  assert(await log.isVisible());
  await log.evaluate(n=>{n.scrollTop=0});
  assert(await log.evaluate(n=>n.scrollHeight>n.clientHeight+40),'History should scroll independently');
 }finally{releaseTurn()}
 await log.getByText(responses[0],{exact:true}).waitFor();
 await page.waitForFunction(count=>document.querySelectorAll('.wfLog article').length===count,initialCount+2);
 assert.deepEqual(sent.map(t=>t.input),[typed]);
 assert.equal(sent[0].conversation,'monosapiens-main');
 await page.waitForFunction(()=>!document.querySelector('.mainComposer [data-mic]').disabled);
 assert(historyReads>beforeSend,'Read the persisted turn after sending');
 assert(await log.evaluate(n=>n.scrollTop<5),'An incoming reply must not pull a reader back to the end');
 assert.equal(await input.inputValue(),'');
 if(!phone){
  // Reading history should not require a click to type the next turn.
  await log.focus();
  await log.evaluate(n=>{const s=getSelection();s.selectAllChildren(n.querySelector('article'))});
  await page.keyboard.press('p');assert.equal(await input.inputValue(),'','Protect text selection');
  await page.evaluate(()=>getSelection().removeAllRanges());
  await log.focus();
  await log.evaluate(n=>{
   for(const key of [{key:'p',ctrlKey:true},{key:'r',metaKey:true},{key:'e',altKey:true},{key:'a',isComposing:true},{key:'あ',keyCode:229}]){
    if(!n.dispatchEvent(new KeyboardEvent('keydown',{...key,bubbles:true,cancelable:true})))throw Error('Keyboard shortcut or IME intercepted')
   }
  });
  assert.equal(await input.inputValue(),'');
  await form.locator('[data-voice]').focus();
  await page.keyboard.press('x');assert.equal(await input.inputValue(),'','Leave focused controls alone');
  await log.focus();
  await page.keyboard.type('Here is my next line.');
  assert.equal(await input.inputValue(),'Here is my next line.');
  assert.equal(await page.locator('#dcInput').inputValue(),'Here is my next line.');
  assert.equal(await log.evaluate(n=>n.scrollTop<5),true,'Typing must not lose the current passage');
  await input.fill('');await input.blur();
  await page.keyboard.type('Again');
  assert.equal(await input.inputValue(),'Again','First character was lost or duplicated');
  await input.fill('')
 }
 if(phone){await keyboard(height);await fits()}
 await log.evaluate(n=>{n.scrollTop=n.scrollHeight});
 // Cancelling a recording must leave the draft untouched. Finishing one
 // transcribes to an editable draft and never submits it on the user's behalf.
 await input.fill('Thanks.');
 for(const cancel of [true,false]){
  await press(mic);
  await form.locator('[data-stop]:enabled').waitFor();
  await page.waitForFunction(()=>window.tracks.at(-1)?.readyState==='live');
  assert(await log.isVisible());await fits();
  // Wait for one second of actual PCM. On a busy CI machine the audio
  // worklet can be starting up while a wall-clock delay has already elapsed.
  if(!cancel)await form.locator('.chatRecording span').filter({hasText:/Dictating · 0:0[1-9]/}).waitFor();
  await press(form.locator(cancel?'[data-cancel]':'[data-stop]'));
  await page.waitForFunction(()=>window.tracks.every(t=>t.readyState==='ended'));
  await mic.waitFor();
  assert.equal(clips.length,cancel?0:1);
  assert.equal(sent.length,1);
  assert.equal(await input.inputValue(),cancel?'Thanks.':'Thanks. '+transcript)
 }
 const edited='Thanks! '+transcript;
 await input.fill(edited);await press(send);
 await log.getByText(responses[1],{exact:true}).waitFor();
 await page.waitForFunction(()=>!document.querySelector('.mainComposer [data-mic]').disabled);
 assert.equal(await log.getByText(edited,{exact:true}).count(),1);
 assert.deepEqual(sent.map(t=>t.input),[typed,edited]);
 await input.fill('Save this draft.');
 await page.locator('#dialog .sheetTop button[data-act=close]').click();
 await log.waitFor({state:'hidden'});
 assert.equal(await page.locator('#dcInput').inputValue(),'Save this draft.');
 assert.equal(await page.locator('#dcStage #sculpture').count(),1);
 if(width>=980){
  assert(await page.locator('.dcHeader').evaluate(h=>h.querySelector('nav').getBoundingClientRect().right<=h.querySelector('.dcTools').getBoundingClientRect().left+2));
  await page.locator('nav [data-act="chat-main"]').click()
 }else{
  await page.locator('#dcInput').blur();
  await page.locator('.cmSwitch').click();await page.locator('.personalSpace [data-act="chat-main"]').click()
 }
 await log.waitFor();assert.equal(await input.inputValue(),'Save this draft.');
 await input.fill('');
 await page.goto(base+'#/chat/main');await input.waitFor();
 assert.equal(await log.locator('article').count(),initialCount+4);
 if(width===1440){
  await page.setViewportSize({width:1800,height:1350});
  const jump=page.locator('#dialog nav.workspaceJump');
  await jump.locator('[data-act=chat-main][aria-current=page]').waitFor();
  await page.getByRole('button',{name:'Vault changes'}).click();
  const actions=page.locator('.changeActions');
  await actions.waitFor();
  assert(await actions.evaluate(row=>{
   const [a,b]=[...row.children].map(el=>el.getBoundingClientRect());
   const icon=row.querySelector('svg').getBoundingClientRect();
   const range=document.createRange();range.selectNodeContents(row.firstElementChild.firstChild);
   return icon.left>range.getBoundingClientRect().right&&a.right<b.left
  }),'Refresh icon overlaps the label or adjacent button');
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:process.env.MS_MAC_SHOTS+'/changes-1800.png'});
  await actions.getByText('Check again').click();await actions.waitFor();
  await page.locator('.sheetBack').click();await input.waitFor();
  await jump.locator('[data-act=home]').click();await page.locator('#dialog').waitFor({state:'hidden'});
  await page.locator('.dcHeader nav [data-act=chat-main]').click();await input.waitFor();
  await jump.locator('[data-act=pillars]').click();
  await page.locator('#briefRow .brNow').waitFor({state:'attached'})
 }
 // Re-open a workspace with the Atrium available. The draft stays on this
 // device while a short, uncertain follow-up reaches the ongoing chat.
 endpoints['/api/life'].pillars.forEach((p,i)=>p.folder=p.id+'-'+(i===5?'learning':'pillar'))
 await page.goto(base+'?open=chat')
 await input.waitFor()
 for(const [question,answer] of [
  ['Challenge me.','The London launch assumes the team has spare capacity.'],
  ['What am I missing?','The current team still has a client handover.'],
  ['What if the 90-day plan is too ambitious?','Test the demand before committing to the lease.'],
  ['I learned that sales slowed, help me decide whether to expand','Compare the renewal pipeline with the cost of another location.']
 ]){
  responses.push(answer)
  await input.fill(question)
  await press(send)
  await log.getByText(answer,{exact:true}).waitFor()
  assert.equal(sent.at(-1).input,question)
  assert.equal(sent.at(-1).conversation,'monosapiens-main')
  await page.waitForFunction(()=>!document.querySelector('.mainComposer [data-mic]').disabled)
  await fits()
 }
 const line='I’m not sure.'
 const next='What worries you most about the deadline?'
 responses.push(next)
 await input.fill('I slept 6 hours.')
 await press(send)
 await log.locator('.filingGlass[data-live]').waitFor()
 await page.waitForFunction(()=>!document.querySelector('.mainComposer [data-mic]').disabled)
 await input.fill(line)
 await press(send)
 await log.getByText(next,{exact:true}).waitFor()
 assert.equal(sent.at(-1).input,line)
 assert.equal(sent.at(-1).guidance.draftPillar,'Health')
 assert(!JSON.stringify(sent.at(-1)).includes('6 hours'))
 await fits()
 await page.waitForFunction(()=>!document.querySelector('.mainComposer [data-mic]').disabled)
 await press(form.locator('.resumeNote'))
 await log.locator('.filingGlass[data-live]').waitFor()
 assert.equal(sent.length,7)
 await fits()
 assert.deepEqual(errors,[]);await page.close();console.log('PASS Main chat navigation, typing, reading position, dictation and explicit send',width);
}
}finally{await browser.close()}
