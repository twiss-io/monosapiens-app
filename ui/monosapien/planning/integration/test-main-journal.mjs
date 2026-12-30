// A synthetic, isolated vault. Never connect to a real account, mic or agent.
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const dir=new URL(process.env.MS_TEST_DIR||'../release-review/',import.meta.url);
const html=await readFile(new URL('Monosapiens-Connected.html',dir));
const origin='https://journal.invalid',url=origin+'/hud/cockpit/?open=chat';
const day='2026-12-22',entry='I passed my exam.',spoken='I got promoted at work.';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--enable-unsafe-swiftshader','--mute-audio']});
try{
 for(const [width,height] of [[1440,900],[320,568]]){
  const mobile=width<500;
  const page=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile,
    serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'America/Los_Angeles'});
  page.setDefaultTimeout(7500);
  await page.clock.setFixedTime(new Date('2026-12-21T17:00:00Z'));
  const messages=[{role:'user',via:'hud',content:'Journal: Old entry.'}];
  const endpoints={
   '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},activity:[],
    pillars:Array.from({length:12},(_,i)=>({id:String(i+1).padStart(2,'0'),title:'Pillar',pct:0}))},
   '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
   '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/notes':{notes:[]},
   '/api/entities':{entities:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},
   '/api/chats/main/messages':{messages},'/api/vault/journal':{days:[day]}
  };
  const errors=[],writes=[],clips=[];
  let releaseReply,voiceReflect=false;
  const firstReply=new Promise(resolve=>releaseReply=resolve);
  let body='\nEarlier thoughts.\n',version='1',conflict=false,uncertain=false,voiceFrames=0;
  page.on('pageerror',e=>errors.push(e.message));
  const record=(content,via='hud')=>{
   const text='Thanks for telling me.';
   messages.push({role:'user',via,content},{role:'assistant',via,content:text});
   return text
  };
  await page.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),path=u.pathname;
   const ok=data=>route.fulfill({headers:{'X-Monosapiens-Native':'windows'},json:{ok:true,...data}});
   if(u.origin!==origin)return route.abort();
   if(path==='/hud/cockpit/')return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(req.method()==='GET'&&endpoints[path])return ok(endpoints[path]);
   if(path==='/api/trial/transcribe'&&req.method()==='POST'){
    clips.push(req.postDataBuffer()?.length||0);
    return ok({text:'Dinner was easy.'})
   }
   if(path==='/api/chat'&&req.method()==='POST'){
    await firstReply;
    return ok({text:record(req.postDataJSON().input)})
   }
   if(path==='/api/vault/journal/'+day){
    if(req.method()==='GET')return ok({day,body,version});
    if(req.method()==='PUT'){
     const data=req.postDataJSON();writes.push(data);
     if(data.version!==version)errors.push('Wrong version');
     if(conflict)return route.fulfill({status:409,json:{ok:false}});
     if(uncertain)return route.abort();
     body=data.body;version=String(+version+1);
     return ok({version})
    }
   }
   errors.push(path);return route.abort()
  });
  await page.addInitScript(()=>{
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.quick','on');
   localStorage.setItem('ms.interaction.speak','off');
   Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
    const ctx=new AudioContext(),tone=ctx.createOscillator(),dest=ctx.createMediaStreamDestination();
    tone.connect(dest);tone.start();await ctx.resume();
    window.pauseTone=()=>tone.stop(ctx.currentTime+.65);
    const [t]=dest.stream.getAudioTracks(),stop=t.stop.bind(t);
    t.stop=()=>{stop();void ctx.close()};return dest.stream
   }})
  });
  await page.routeWebSocket(/.*/,ws=>ws.onMessage(msg=>{
   if(typeof msg!=='string'){
    if(!voiceFrames++)ws.send(JSON.stringify({type:'partial_transcript',text:'Journal: Partial text.'}));
   }else if(JSON.parse(msg).type==='stop'){
    if(voiceReflect){
     ws.send(JSON.stringify({type:'transcript',text:"Let's reflect on today."}));
     ws.send(JSON.stringify({type:'daily_reflection'}));
     ws.send(JSON.stringify({type:'done',timing:{response_text:'What stood out today?'}}));
     return
    }
    const text='Add to my journal. '+spoken;
    ws.send(JSON.stringify({type:'transcript',text}));
    ws.send(JSON.stringify({type:'transcript',text}));
    ws.send(JSON.stringify({type:'done',timing:{response_text:record(text,'voice')}}))
   }
  }));
  const chat=page.locator('.mainComposer'),input=chat.locator('textarea'),receipt=chat.locator('.chatJournal button');
  const send=async text=>{
   await input.fill(text);
   await Promise.all([page.waitForRequest(r=>r.url()===origin+'/api/chat'),chat.locator('[type=submit]').click()]);
   await page.waitForFunction(()=>!document.querySelector('.mainComposer .chatModel')?.disabled)
  };
  const check=async text=>{
   await receipt.filter({hasText:text}).waitFor();
   const r=await receipt.boundingBox();
   assert(r.x>=0&&r.x+r.width<=width&&r.y+r.height<=await page.evaluate(()=>visualViewport.height)+1,'Journal receipt must fit');
   assert((await page.locator('.wfLog').boundingBox()).height>=48)
  };
  await page.goto(url);await input.waitFor();
  if(mobile)await page.evaluate(()=>{
   Object.defineProperty(visualViewport,'height',{configurable:true,value:355});
   visualViewport.dispatchEvent(new Event('resize'))
  });
  assert(await receipt.isHidden());assert.equal(writes.length,0);
  // Confirm filing independently, even if the agent is slow to respond.
  const firstSend=send('Journal: '+entry);
  try{await check('Saved to your journal')}finally{releaseReply()}
  await firstSend;
  assert.equal(body,'\nEarlier thoughts.\n\n'+entry+'\n');
  await send('Journal: '+entry);await check('Already in your journal');
  assert.equal(writes.length,1);
  await send('I finished my MBA. Please do not save this.');
  assert(await receipt.isHidden());assert.equal(writes.length,1);
  await send('I finished my first course.');await check('Save to journal');
  assert.equal(writes.length,1);
  await receipt.click();await check('Saved to your journal');
  assert.equal(writes.length,2);
  conflict=true;
  await send('Journal: An edit.');await check('Entry changed');assert.equal(writes.length,3);
  conflict=false;uncertain=true;
  await send('Journal: A different edit.');await check('Save unconfirmed');assert.equal(writes.length,4);
  uncertain=false;
  if(!mobile){
   await input.blur();
   await chat.locator('[data-voice]').click();
   await chat.locator('.chatStatus').filter({hasText:'Partial text.'}).waitFor();
   assert.equal(writes.length,4);
   await chat.locator('[data-stop]:enabled').click();await check('Saved to your journal');
   assert.equal(writes.length,5);assert(body.endsWith(spoken+'\n'))
  }else{
   await send('Add to my journal. '+spoken);await check('Saved to your journal')
  }
  const showDaily=async()=>{
   const editor=page.locator('#dialog textarea[name=body]');
   await editor.waitFor();
   assert.equal(await editor.inputValue(),body);
   assert(await page.locator('#dialog [data-act=rec-save]').isDisabled());
   assert.equal(writes.length,5);
   if(!mobile)await page.waitForFunction(()=>document.activeElement?.matches('.isReflection .reflectionTalk.workLane .guideEntry input'));
   await page.locator('#dialog .sheetBack').click();await input.waitFor()
  };
  await input.fill('Can you open my reflection dashboard?');
  await chat.locator('[type=submit]').click();
  await showDaily();
  if(!mobile){
   voiceReflect=true;voiceFrames=0;
   await input.blur();await chat.locator('[data-voice]').click();
   await chat.locator('.chatStatus').filter({hasText:'Partial text.'}).waitFor();
   await chat.locator('[data-stop]:enabled').click();
   await showDaily()
  }
  await send('What does reflection mean in photography?');
  assert(await page.locator('#dialog .mainComposer').isVisible());
  assert.equal(writes.length,5);
  // Guided reflection uses the real versioned journal. Neither an answer
  // nor a correction may become a chat message or an automatic write.
  if(mobile)await page.evaluate(()=>{
   delete visualViewport.height;
   visualViewport.dispatchEvent(new Event('resize'))
  });
  await input.fill('Open my reflection.');
  await chat.locator('[type=submit]').click();
  const sheet=page.locator('#dialog .isReflection');
  const lane=sheet.locator('.reflectionTalk.workLane'),answer=lane.locator('.guideEntry input');
  const editor=sheet.locator('textarea[name=body]'),manual=sheet.locator('[data-act=rec-save]');
  await answer.waitFor();
  const before=messages.length,previous=body,revision=version;
  const focused=()=>page.waitForFunction(()=>document.activeElement?.matches('.isReflection .reflectionTalk.workLane .guideEntry input'));
  const submit=async text=>{
   await answer.fill(text);
   await answer.press('Enter')
  };
  const showing=text=>page.waitForFunction(value=>document.querySelector('.isReflection textarea[name=body]')?.value===value,text);
  const thought='I made time for a walk.',correction='I protected an hour for my family.';
  if(!mobile){
   await focused();
   await page.keyboard.type(thought);
   await page.keyboard.press('Enter')
  }else await submit(thought);
  await showing(previous+'\n'+thought);
  assert(await manual.isEnabled());
  if(!mobile)await focused();
  await submit('Change that to '+correction);
  await showing(previous+'\n'+correction);
  if(process.env.MS_TEST_SHOTS)await page.screenshot({path:fileURLToPath(new URL('reflection-'+width+'.png',dir))});
  const a=await answer.boundingBox(),b=await editor.boundingBox();
  assert(a.x>=0&&a.x+a.width<=width+1&&a.y>=0&&a.y+a.height<=height+1,'Reflection input fits');
  if(!mobile)assert(a.x+a.width<b.x,'Left conversation and right journal do not overlap');
  const visibleDraft=await editor.evaluate(node=>{
   const rect=node.getBoundingClientRect();
   // The user's newest line is at the foot of the editor. A sticky input
   // can hide that line while the browser still reports a visible textarea.
   return [rect.top+rect.height/2,rect.bottom-20].every(y=>
    document.elementFromPoint(rect.left+rect.width/2,y)===node)
  });
  assert(visibleDraft,'The draft and latest edit must be visible above the reflection input');
  // A small viewport may scroll to Save. It must still receive a tap.
  await manual.click({trial:true});
  await submit('Open Time.');
  await lane.locator('.wlReply').last().filter({hasText:/still a draft/i}).waitFor();
  assert.equal(await editor.inputValue(),previous+'\n'+correction);
  await submit('Stay here.');
  await lane.locator('.wlReply').last().filter({hasText:/stay here/i}).waitFor();
  let prompt='';
  page.once('dialog',async d=>{prompt=d.message();await d.dismiss()});
  await sheet.locator('.sheetBack').click();
  assert.match(prompt,/unsaved/i);
  assert.equal(await editor.inputValue(),previous+'\n'+correction);
  // Editing the journal itself takes priority over global type-to-answer.
  const manualDraft=previous+'\n'+correction+' I left work early.';
  await editor.fill(manualDraft);
  await editor.press('End');
  await page.keyboard.type(' Twice.');
  assert.equal(await answer.inputValue(),'');
  const revised=manualDraft+' Twice.';
  await showing(revised);
  // A paused synthetic tone reaches transcription only. No second click
  // or voice-chat submission is needed to update the draft.
  await lane.locator('.geMic').click();
  await lane.locator('.guideEntry[data-phase=recording]').waitFor();
  await page.evaluate(()=>window.pauseTone());
  await showing(revised+'\n\nDinner was easy.');
  assert.equal(clips.length,1);
  assert(clips[0]>0);
  await submit('Undo that.');
  await showing(revised);
  assert.equal(writes.length,5);
  await submit('Save this reflection.');
  await manual.filter({hasText:'Saved'}).waitFor();
  assert(await manual.isDisabled());
  await lane.locator('.wlReply').last().filter({hasText:/saved to your journal/i}).waitFor();
  assert.equal(writes.length,6);
  assert.deepEqual(writes.at(-1),{body:revised,version:revision});
  assert.equal(messages.length,before);
  assert.equal(await editor.inputValue(),revised);
  if(!mobile)await focused();
  await sheet.locator('.sheetBack').click();
  await input.waitFor();
  await send('Journal: '+spoken);await check('Already in your journal');
  await input.fill('A new draft.');
  await receipt.click();
  const saved=page.locator('#dialog textarea[name=body]');await saved.waitFor();
  assert.equal(await saved.inputValue(),body);
  const keep=page.locator('#dialog [data-act=rec-save]'),back=page.getByRole('button',{name:'Back to chat',exact:true});
  assert(await keep.isDisabled());assert.equal((await keep.innerText()).trim(),'Saved');
  assert(await keep.evaluate(button=>['::before','::after'].every(side=>getComputedStyle(button,side).content==='none')),
   'The saved status must not have a bright button behind the gold text');
  await saved.fill(body+'One more thought.');
  assert(await keep.isEnabled());assert.equal((await keep.innerText()).trim(),'Save changes');
  page.once('dialog',d=>d.dismiss());await back.click();
  assert.equal(await saved.inputValue(),body+'One more thought.');
  await saved.fill(body);assert(await keep.isDisabled());
  await back.click();await input.waitFor();
  assert.equal(await input.inputValue(),'A new draft.');
  await page.click('#dialog button[data-act=close]');
  assert.equal(await page.locator('#dcInput').inputValue(),'A new draft.');
  await page.locator('.answerWrap.entrySaved').waitFor();
  assert.equal(writes.length,6);assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS journal privacy, reflection focus and visibility, dictation, save, conflict and recovery',width)
 }
}finally{await browser.close()}
