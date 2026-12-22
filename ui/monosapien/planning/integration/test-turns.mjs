// Standalone renderer tests. Every URL and both voice streams are simulated.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const pageHTML=await readFile(new URL('../release-review/Monosapiens-Connected.html',import.meta.url));
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
try{
 const page=await browser.newPage({viewport:{width:1350,height:840}});
 // This suite exercises manual send and explicit approvals. Hands-free
 // conversation has separate coverage in test-handsfree.
 await page.addInitScript(()=>{
  localStorage.setItem('monosapiens.arrival.v1','seen');
  localStorage.setItem('ms.interaction.quick','off');
 });
 page.setDefaultTimeout(6000);
 let pending=false,accepted=false,denied=false,bytes=0,login=false;
 let health=false;
 let filed=false,unavailable=false,report=false;
 const entity={type:'person',id:'sam',name:'Sam',pillars:['05'],unconfirmed:true};
 const unexpected=[],errors=[];
 page.on('pageerror',err=>errors.push(String(err)));
 page.on('console',m=>{if(m.text().includes('Content Security Policy'))errors.push(m.text())});
 const requests=[];
 await page.route('**/*',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  if(path==='/hud/cockpit/')return route.fulfill({contentType:'text/html',body:pageHTML});
  if(login)return route.fulfill({status:401,body:'Sign in'});
  if(req.method()==='POST')requests.push(path);
  const json=data=>route.fulfill({json:{ok:true,...data}});
  switch(path){
   case '/api/pillars/03':return json({entities:[],numbers:{}});
   case '/api/vault/pillars/03-health':return json({notes:[],id:'03-health',version:'1',onboarding_version:'1',goals:'',why:'',current_state:'',onboarding:[]});
   case '/api/life':return json({person:{alias:'Test'},pillars:[],activity:[]});
   case '/api/vault/tasks':return json({tasks:accepted?[{id:2,text:'Follow up'},{id:3,text:'Old task'}]:[{id:2,text:'Old task'}]});
   case '/api/vault/people':return json({people:[{id:'max',name:'Max',version:accepted?'2':'1'}]});
   case '/api/entities':return unavailable?route.fulfill({status:503,json:{ok:false}}):json({entities:filed?[entity]:[]});
   case '/api/entities/Sam':return json({entity:{...entity,fields:{role:'Founder'},pillars:[{id:'05',name:'People',why:['New relationship']}]}});
   case '/api/vault/notes':return json({notes:filed?[{id:'inbox/new-note',folder:'inbox',title:'<b>Meeting</b>'}]:[]});
   case '/api/calendar':return json({connected:true,events:[]});
   case '/api/chat/approvals':return json({approvals:pending?[{id:'turn-a',text:'A proposed action',detail:'<em>Plain text</em>'}]:[]});
   case '/api/chat/approvals/turn-a':
    accepted=req.postDataJSON().decision==='once';pending=false;return json({});
   case '/api/chat':
    assert.deepEqual(req.postDataJSON(),{input:'A test turn',conversation:'monosapiens-main'});
    pending=true;
    for(let j=0;pending&&j<220;j++)await new Promise(resolve=>setTimeout(resolve,50));
    return json({text:accepted?'Test reply':'Timed out'});
   default:unexpected.push(path);return route.abort();
  }
 });
 await page.routeWebSocket('**/ws',ws=>{
  const send=data=>ws.send(JSON.stringify(data));
  ws.onMessage(message=>{
   if(typeof message!=='string'){bytes+=message.length;return}
   const msg=JSON.parse(message);
   if(msg.type==='start'){assert.equal(msg.sample_rate,16000);assert.equal(msg.conversation,'monosapiens-main')}
   if(msg.type==='stop'){
    if(health){
     send({type:'transcript',text:'I want to be in 70kg in 3 months.'});
     ws.send(Buffer.alloc(32000));send({type:'done',timing:{response_text:'Let’s check that goal together.'}});
     return
    }
    if(report){
     send({type:'transcript',text:'Show me that chart'});
     send({type:'open_view',view:'pillar',id:'guide-profile'});
     send({type:'open_view',view:'pillar',id:'08',source:'chat'});
     send({type:'open_view',view:'pillar',id:'03'});
     ws.send(Buffer.alloc(32000));send({type:'done',timing:{response_text:'Here is your health.'}});return
    }
    send({type:'transcript',text:'Sample question'});
    send({type:'approval_request',run_id:'voice',data:{approval_id:'request',description:'Use a tool?'}});
   }
   if(msg.type==='approval_decision'){
    denied=msg.decision==='deny'&&msg.approval_id==='request';
    const audio=Buffer.alloc(48000);
    for(let j=0;j<audio.length/2;j++)audio.writeInt16LE(Math.round(1400*Math.sin(j*.1)),2*j);
    ws.send(audio);send({type:'done',timing:{response_text:'Voice reply'}})
   }
  })
 });
 const click=async k=>page.locator('button:visible[data-act="'+k+'"]').first().click();
 await page.goto('http://127.0.0.1:5197/hud/cockpit/');
 await page.getByText('Good afternoon',{exact:false}).or(page.locator('#hello span')).first().waitFor();
 await page.fill('#dcInput','A test turn');await page.press('#dcInput','Enter');
 await page.locator('#sentence button[data-act=queue]').click();
 await click('review-0');assert.equal((await page.innerText('.liveDetail')),'<em>Plain text</em>');assert.equal(accepted,false);
 await click('allow-0');
 await page.locator('#sentence').filter({hasText:'Test reply'}).waitFor();
 assert.ok(accepted);
 await click('changes');await page.locator('#changeList').getByText('Follow up').waitFor();
 assert.ok((await page.innerText('#changeList')).includes('Updated · People'));
 assert.ok(!(await page.innerText('#changeList')).includes('Old task'));
 await click('close');
 await page.setViewportSize({width:390,height:844});
 await click('return-today');
 assert.ok(await page.locator('#checkChanges').isHidden());
 assert.ok(!/Test reply/.test(await page.innerText('#sentence')));
 await click('talk');await click('start');
 await page.locator('#micCue').filter({hasText:'Listening'}).waitFor();await page.waitForTimeout(850);
 await click('finish');await click('refuse');await page.locator('#micCue').filter({hasText:'Speaking'}).waitFor();
 await page.locator('#micCue').waitFor({state:'hidden'});
 assert.ok(bytes>1200&&denied);
 assert.equal(await page.innerText('#sentence'),'Voice reply');
 await click('changes');await page.getByText('No changes visible yet.',{exact:false}).waitFor();
 filed=true;
 await page.getByRole('button',{name:'Check again'}).click();await page.locator('#changeList').getByText('Sam').waitFor();
 assert.ok((await page.innerText('#changeList')).includes('People · Needs review'));
 assert.ok((await page.innerText('#changeList')).includes('<b>Meeting</b>'));
 await click('entity-0');await page.getByText('Founder').waitFor();
 await page.getByText('New relationship').waitFor();
 await click('close');
 unavailable=true;await click('changes');
 await page.getByText('Couldn’t compare Pillars.').waitFor();
 assert.equal(await page.locator('#changeList').getByText('Sam').count(),0);
 await click('close');
 assert.deepEqual(requests,['/api/chat','/api/chat/approvals/turn-a']);
 health=true;unavailable=false;
 await click('talk');await click('start');
 await page.locator('#micCue').filter({hasText:'Listening'}).waitFor();await page.waitForTimeout(350);
 await click('finish');await page.locator('#micCue').filter({hasText:'Speaking'}).waitFor();
 assert.equal(await page.locator('.healthPanel').count(),0);
 await page.locator('.healthPanel [data-health=save]').waitFor();
 assert.equal(await page.locator('[data-hc=amount]').textContent(),'70 kg');
 assert.equal(await page.locator('[data-hc=horizon]').textContent(),'3 months');
 await page.locator('[data-health=cancel]').click();
 assert.deepEqual(requests,['/api/chat','/api/chat/approvals/turn-a']);
 await page.locator('#dialog').waitFor({state:'hidden'});
 assert.equal(await page.locator('#phone.voiceReveal').count(),0);
 health=false;report=true;unavailable=false;
 await click('talk');await click('start');
 await page.locator('#micCue').filter({hasText:'Listening'}).waitFor();await page.waitForTimeout(350);
 await click('finish');await page.locator('#micCue').filter({hasText:'Speaking'}).waitFor();
 assert.equal(await page.locator('#briefRow').isVisible(),false);
 await page.locator('#briefRow').waitFor();
 await page.locator('.psSheet[data-pillar="2"] .psFocus').waitFor();
 await click('close');
 assert.match(await page.locator('#dcActions').textContent(),/Old task/);
 login=true;
 if(!await page.locator('.dcTools [data-act=refresh]').count())await click('personal');
 await click('refresh');await page.locator('#phone[data-source="Sign in"] .sessionSheet').waitFor();
 for(const region of ['events','dcFollow','dcActions','dcActivity','cmPeek','cmLabel'])assert.equal(await page.locator('#'+region).textContent(),'');
 assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[]);
 console.log('Passed simulated desktop chat, mobile voice, Health after playback, approvals, playback, delayed vault updates, missing indexes and sign-in expiry.');
}finally{await browser.close()}
