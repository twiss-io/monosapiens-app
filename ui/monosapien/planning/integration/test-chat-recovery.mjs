// Offline regressions for losing the chat sheet, voice interruption and an
// approval prompt inside a live turn. No real microphone or agent connection.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const dir=new URL(process.env.MS_TEST_DIR||'../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const origin='https://voice.invalid',url=origin+'/hud/cockpit/';
function fakeMicrophone(){
 localStorage.setItem('monosapiens.arrival.v1','seen');
 Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
  const ctx=new AudioContext(),tone=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
  tone.connect(dest);tone.start();await ctx.resume();
  const [t]=dest.stream.getAudioTracks(),stop=t.stop.bind(t);
  t.stop=()=>{stop();void ctx.close()};window.testTrack=t;
  return dest.stream
 }})
}
async function probe(browser,mode){
 const mobile=mode.includes('allow')||mode==='hidden';
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
   hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce',serviceWorkers:'block'});
 page.setDefaultTimeout(10000);
 const errors=[],decisions=[],posts=[];
 const endpoints={
  '/api/life':{person:{alias:'Taylor',timezone:'Asia/Singapore'},activity:[],pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0}))},
  '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/notes':{notes:[]},
  '/api/entities':{entities:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]}
 };
 let fail,ws;
 const pending=new Promise(r=>fail=r);
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',async r=>{
  const req=r.request(),u=new URL(req.url());
  if(u.origin!==origin)return r.abort();
  if(u.pathname==='/hud/cockpit/')return r.fulfill({body:html,contentType:'text/html;charset=utf-8'});
  if(u.pathname==='/api/chat'&&req.method()==='POST'){
   posts.push(req.postDataJSON().input);await pending;
   return r.fulfill({status:503,json:{ok:false,error:'Service unavailable'}})
  }
  if(req.method()==='GET'&&endpoints[u.pathname])return r.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...endpoints[u.pathname]}});
  errors.push(u.pathname);return r.abort()
 });
 let audio=false;
 const reply=ev=>ws.send(JSON.stringify(ev));
 await page.routeWebSocket(/.*/,s=>{
  ws=s;
  s.onMessage(msg=>{
   if(typeof msg!=='string'){audio=true;return}
   const data=JSON.parse(msg);
   if(data.type==='stop')reply({type:'transcript',text:'What happened?'});
   if(data.type==='approval_decision'){
    decisions.push(data);
    reply({type:'agent_status',state:'stopped'})
   }
  })
 });
 await page.addInitScript(fakeMicrophone);
 const chat=mode.includes('chat');
 const until=async check=>{
  const end=Date.now()+10000;
  while(!check()){assert(Date.now()<end,'Timed out waiting for mocked audio or decision');await page.waitForTimeout(25)}
 };
 try{
  await page.goto(url+(chat?'?open=chat':''));
  await page.locator('#phone[data-source="Windows vault"]').waitFor({state:'attached'});
  if(mode.startsWith('draft')){
   const text='Please save this long note',input=page.locator('.mainComposer textarea');
   await input.fill(text);
   await Promise.all([page.waitForRequest(req=>new URL(req.url()).pathname==='/api/chat'),page.click('.mainComposer button[type=submit]')]);
   if(mode.endsWith('new'))await input.fill('Keep this newer draft.');
   if(mode.startsWith('draft-chat-open')){
    fail();
    await page.locator('.chatStatus').filter({hasText:'No reply confirmed'}).waitFor();
    if(mode.endsWith('new')){
     assert.equal(await input.inputValue(),'Keep this newer draft.');
     await page.locator('.wfLog article').filter({hasText:'Send unconfirmed'}).getByText(text,{exact:true}).waitFor()
    }else{
     assert.equal(await input.inputValue(),text);
     let warned=false;
     page.once('dialog',async d=>{warned=true;await d.dismiss()});
     await page.click('.mainComposer button[type=submit]');
     assert(warned,'A missing reply does not prove the message never arrived');
     assert.equal(await input.inputValue(),text)
    }
   }
   await page.click('#dialog .sheetTop [data-act=close]');
   if(mode.endsWith('reopen'))await page.click('.dcHeader nav [data-act=chat-main]');
   if(mode.endsWith('reopen'))await input.waitFor();
   fail();
   await page.waitForFunction(()=>!document.querySelector('#dcInput').disabled);
   const expected=mode.endsWith('new')?'Keep this newer draft.':text;
   assert.equal(await page.inputValue('#dcInput'),expected);
   if(mode.endsWith('reopen'))assert.equal(await input.inputValue(),expected);
   assert.deepEqual(posts,[text])
  }else{
   await page.click(chat?'.mainComposer [data-voice]':'#dcSpeak');
   await until(()=>audio);
   await page.click(chat?'.mainComposer [data-stop]:enabled':'#micCue [data-act=finish]');
   await page.locator(chat?'.wfLog':'#voiceWords').filter({hasText:'What happened?'}).waitFor();
   if(mode==='hidden'){
    await page.evaluate(()=>{
     for(const value of [true,false]){
      Object.defineProperty(document,'hidden',{value,configurable:true});
      document.dispatchEvent(new Event('visibilitychange'))
     }
    })
   }else if(mode.startsWith('review')){
    const command='<b>Send invoice</b>';
    reply({type:'run_started',run_id:'1'});
    reply({type:'approval_request',run_id:'1',data:{request_id:'A',description:command}});
    const review=page.locator('[data-voice-review]');
    await review.waitFor();
    assert.equal(await review.locator('p').innerText(),command);
    assert.equal(await review.locator('b').count(),0);
    assert.deepEqual(decisions,[]);
    if(mode.endsWith('close')){
     await page.click('#dialog .sheetTop [data-act=close]');
    }else{
     const decision=mode.endsWith('allow')?'allow':'deny';
     await review.locator('[data-'+decision+']').click();
     await until(()=>decisions.length);
     assert.deepEqual(decisions,[{type:'approval_decision',run_id:'1',approval_id:'A',decision}]);
    }
    await review.waitFor({state:'hidden'})
   }else if(mode==='stopped')reply({type:'agent_status',state:'stopped'});
   else reply({type:'done',timing:{response_text:'',interrupted:true}});
   await page.waitForFunction(()=>window.testTrack.readyState==='ended');
   if(mode.endsWith('close'))assert.deepEqual(decisions,[]);
   if(!chat){
    await page.locator('.answerWrap').filter({hasText:/check the conversation/i}).waitFor();
    assert(await page.locator('.returnToday').isVisible());
    assert.equal(await page.locator('.answerWrap.isThinking').count(),0)
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',mode);
 }finally{fail();await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--mute-audio']});
try{
 for(const mode of ['draft-chat','draft-chat-new','draft-chat-reopen','draft-chat-open','draft-chat-open-new','hidden','stopped','interrupted','review-chat-deny','review-chat-allow','review-chat-close'])await probe(browser,mode)
}finally{await browser.close()}
