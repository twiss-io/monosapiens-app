// Render only synthetic responses. No real prompts, accounts or microphone.
import {chooseTool} from './choose-tool.mjs';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const dir=new URL(process.env.MS_TEST_DIR || '../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const base='https://cockpit.invalid/hud/cockpit/';
const short='Yes, we’re live. I’m here and ready.';
const long='Start with **one conversation** before lunch.\n\n### A simple plan\n- Call Maya to confirm the meeting.\n- Send the proposal by Friday.\n\n'+
 '1. Walk to the café.\n2. Compare your notes.\n\n'+
 'Keep this in mind. Give yourself a few minutes between appointments.\n\n'.repeat(10)+
 '<img src=x onerror="throw 1"> '+ 'a'.repeat(110)+' End of reply.';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
for(const [width,height] of [[1338,841],[390,844],[320,620],[1024,680]]){
 const phone=width<500;
 const page=await browser.newPage({viewport:{width,height},hasTouch:phone,isMobile:phone,reducedMotion:'reduce',timezoneId:'Asia/Singapore',serviceWorkers:'block'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(6000);
 const messages=[{role:'user',via:'hud',content:'Are we live?'},{role:'assistant',via:'hud',content:short}];
 const api={'/api/life':{person:{alias:'Jeremy',timezone:'Asia/Singapore'},chatModels:{typing:'gpt-6.3-astra',voice:'gpt-6.3-astra'},pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0})),activity:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},'/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}};
 let sent=0,writes=0,day='',saved='A line I wrote earlier.\n',version='1';
 const news='I finished my first leadership course.';
 const warm='Congratulations! What’s one thing you’d like to try with your team?';
 const live='I got promoted today.';
 await page.addInitScript(()=>{
  localStorage.setItem('ms.interaction.quick','on');
  localStorage.setItem('ms.interaction.speak','off');
  Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
   const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),tone=ctx.createOscillator();
   tone.connect(dest);tone.start();await ctx.resume();
   const track=dest.stream.getAudioTracks()[0],stop=track.stop.bind(track);
   track.stop=()=>{stop();if(ctx.state!=='closed')void ctx.close()};
   return dest.stream
  }})
 });
 let voiceFrames=0;
 await page.routeWebSocket(/.*/,ws=>ws.onMessage(packet=>{
  if(typeof packet!=='string'){voiceFrames++;return}
  if(JSON.parse(packet).type==='stop'){
   ws.send(JSON.stringify({type:'transcript',text:'Add to my journal. '+live}));
   ws.send(JSON.stringify({type:'done',timing:{response_text:'Congratulations on the promotion! How are you celebrating?'}}))
  }
 }));
 await page.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  const ok=data=>r.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...data}});
  if(url.origin==='https://cockpit.invalid'){
   if(path==='/hud/cockpit/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html});
   if(req.method()==='GET'&&api[path])return ok(api[path]);
   if(path==='/api/vault/journal')return ok({days:[day]});
   if(/^\/api\/vault\/journal\/\d{4}-\d\d-\d\d$/.test(path)){
    day=path.split('/').pop();
    if(req.method()==='GET')return ok({body:saved,version,day});
    if(req.method()==='PUT'){
     const body=req.postDataJSON();
     assert.equal(body.version,version);assert(body.body.startsWith(saved));
     saved=body.body;version=String(++writes+1);
     return ok({version})
    }
   }
   if(req.method()==='POST'&&path==='/api/chat'){
    const text=++sent===1?short:sent===2?long:warm;
    if(sent===1)api['/api/vault/people'].people.push({id:'test1',name:'Mei'});
    messages.push({role:'user',via:'hud',content:req.postDataJSON().input},{role:'assistant',via:'hud',content:text});
    return ok({text})
   }
  }
  errors.push(req.method()+' '+path);return r.abort()
 });
 const el=s=>page.locator(s);
 const snap=async name=>page.screenshot({path:fileURLToPath(new URL('reply-'+name+'-'+width+'.png',dir)),animations:'disabled'});
 async function fits(){
  for(const name of ['.answerWrap','#sentence','#dcComposer','.answerFoot','.returnToday']){
   const item=el(name);
   assert(await item.evaluate(n=>{
    const r=n.getBoundingClientRect();
    return r.height>0&&r.top>=-1&&r.bottom<=innerHeight+2&&r.left>=-1&&r.right<=innerWidth+1&&n.scrollWidth<=n.clientWidth+2
   }),name+' overflows at '+width)
  }
 }
 async function send(text){
  await el('#dcInput').fill(text);
  await el('#dcSend').click();
  await el('#checkChanges').waitFor()
 }
 await page.goto(base+'?open=reply');
 await el('.answerReading#sentence').waitFor();
 await page.evaluate(()=>document.fonts.ready);
 const nav=el(phone?'.liveDock':'.dcHeader nav');
 assert.deepEqual(await nav.locator('button').allTextContents(),['Overview','Chat','Pillars']);
 assert(await nav.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
 assert.equal(await el('#sentence').innerText(),short);
 assert(await el('#checkChanges').isHidden());
 await el('.returnToday').click();
 await send('Are you there?');
 await el('#checkChanges.found').waitFor();
 assert.equal(await el('#checkChanges').innerText(),'1 change');
 await snap('short');await fits();
 await el('.answerWrap').screenshot({path:fileURLToPath(new URL('reply-detail-'+width+'.png',dir)),animations:'disabled'});
 const font=await el('#sentence p').evaluate(n=>parseFloat(getComputedStyle(n).fontSize));
 assert(font>=16&&font<=18,'Compact reading size at '+width);
 assert(await el('.answerMore').isHidden());
 const stamp=await el('.answerCrest canvas').evaluate(n=>n.toDataURL());
 await page.emulateMedia({reducedMotion:'no-preference'});
 await page.waitForFunction(token=>document.querySelector('.answerCrest canvas').toDataURL()!==token,stamp);
 const second=await el('.answerCrest canvas').evaluate(n=>n.toDataURL());
 await page.waitForFunction(token=>document.querySelector('.answerCrest canvas').toDataURL()!==token,second);
 await page.emulateMedia({reducedMotion:'reduce'});
 await send('Help me prepare for tomorrow.');
 await el('.answerMore').waitFor();
 await snap('long');await fits();
 assert.equal(await el('#sentence img').count(),0);
 assert.equal(await el('#sentence strong').innerText(),'one conversation');
 assert.equal(await el('#sentence li').count(),4);
 await el('.answerMore').click();
 await snap('full');await fits();
 await el('#dcInput').focus();
 await fits();
 await el('#dcInput').press('Escape');
 await el('#sentence').evaluate(n=>{n.scrollTop=n.scrollHeight});
 assert(await el('#sentence').evaluate(n=>n.scrollTop>0&&n.innerText.endsWith('End of reply.')));
 await el('.answerMore').click();
 await el('.answerChat').click();
 const log=el('.wfLog');await log.waitFor();
 assert(await log.evaluate(n=>Math.abs(n.getBoundingClientRect().top-n.lastElementChild.getBoundingClientRect().top)<12),'Chat should start on the first line');
 await el('#dialog button[data-act="close"]').click();
 await el('.returnToday').click();
 assert(await el('.answerWrap').isHidden());
 // On an empty phone dashboard the invitation returns after a reply.
 // Deferring it leaves one prompt in the composer, with no duplicate button.
 if(phone){
  await el('#setupNudge.firstChoice [data-setup=later]').waitFor();
  assert(await el('.dcLine').isHidden());
  await el('#setupNudge [data-setup=later]').click();
  assert(await el('#setupNudge').isHidden());
  assert(await el('.dcLine').isHidden());
  assert(await el('#dcInput').isEditable());
  assert(await el('#dcInput').getAttribute('placeholder'));
 }else await el('.dcLine[data-act=goal]').waitFor();
 await el(phone?'#date .dateTimeline':'#dcActivity .tmOpen').click();
 await el('#timelinePanel').waitFor();
 await el('#dialog button[data-act="close"]').click();
 await el('.dcHeader [data-act="tools-all"]').click();
 await chooseTool(page,'timeline');
 await el('#timelinePanel').waitFor();
 await el('#dialog button[data-act="close"]').click();
 assert.equal(sent,2);assert.deepEqual(errors,[]);
 assert(await el('#dcSpeak').isVisible());assert(await el('#dcDictate').isHidden());
 await el('#dcComposer .dcAttach').click();
 await el('[data-act=journal-message]').click();
 assert.equal(await el('#dcInput').inputValue(),'Journal: ');
 assert(await el('#dcSpeak').isHidden());assert(await el('#dcDictate').isVisible());
 await send('Journal: '+news);await el('.answerWrap.entrySaved').waitFor();
 assert.equal(saved,'A line I wrote earlier.\n\n'+news+'\n');
 assert.equal(await el('.answerReading').innerText(),warm);
 assert.match(await el('.answerTag').innerText(),/learning/i);
 await fits();await snap('journal');
 const stage=await el('#dcStage').boundingBox(),pane=await el('.answerWrap').boundingBox();
 assert(phone?pane.y+pane.height<=stage.y+2:pane.x>stage.x+stage.width*.8);
 await el('.entryLink').click();await el('#dialog textarea[name=body]').waitFor();
 assert.equal(await el('#dialog textarea[name=body]').inputValue(),saved);
 await el('#dialog button[data-act="close"]').click();
 await send('I just completed my degree.');
 await el('.canJournal .entryLink').waitFor();assert.equal(writes,1);
 await el('.entryLink').click();await el('.entrySaved').waitFor();
 assert.equal(writes,2);
 await el('.returnToday').click();
 await el('#dcSpeak').click();
 if(await el('.voiceWelcome').isVisible())await el('[data-act=start]').click();
 await el('[data-act=finish]').waitFor();
 await page.waitForFunction(()=>document.querySelector('#phone').dataset.voice==='listen');
 for(let attempt=0;attempt<60&&!voiceFrames;attempt++)await new Promise(resolve=>setTimeout(resolve,50));
 assert(voiceFrames>0);assert.equal(writes,2);
 await el('[data-act=finish]').click();
 await el('.answerWrap.entrySaved').waitFor();
 assert.equal(writes,3);assert(saved.endsWith(live+'\n'));
 assert.match(await el('.answerTag').innerText(),/career/i);
 await snap('voice-journal');
 await page.goto(base+'?open=reply');await el('.answerReading#sentence').waitFor();
 assert.equal(writes,3);assert.deepEqual(errors,[]);
 await page.close();console.log('PASS reply, expand, history, chat and dismiss',width)
}
}finally{await browser.close()}
