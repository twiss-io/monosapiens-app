// Read-only PC check. This exercises the remote build with the real native
// backend and encrypted packets in memory, without starting or using a Site.
import {chooseTool} from './choose-tool.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const review=process.argv.includes('--release');
const local = String.raw`
import base64, json, secrets, sys
from pathlib import Path
sys.path.insert(0,str(Path.cwd()))
from trial_pc import Connection, client_html, remote_actions, Encoding, PublicFormat
key = remote_actions.native_key()
c = Connection(dict(host="localhost",pc="offline",token="offline"), True, native=key)
public = c.key.public_key().public_bytes(Encoding.X962, PublicFormat.UncompressedPoint)
encode = lambda b: base64.b64encode(b).decode()
print(json.dumps(dict(key=encode(public),expires=c.expiry*1000)))
print(encode(client_html(True,review="--release" in sys.argv)),flush=True)
original = c.dispatch
def read_only(req):
    # Allow only the fixed synthetic read-aloud probe. No chat or writes.
    if req.get("path")=="/api/native/narrate" and req.get("method")=="POST" and json.loads(req["body"])=={"text":"A quiet morning."}:
        return original(req)
    if "pending" in req:
        return original(req)
    if req.get("method") != "GET":
        return {"status":403,"body":"{}"}
    reply=original(req)
    if reply["status"] != 200:
        print("Local check failed",req["path"].split("?")[0].split("/")[2],reply["status"],file=sys.stderr)
    return reply
c.dispatch = read_only
def site(path,body=None):
    if body is None:
        return packet
    print(encode(body),flush=True)
c.site = site
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(max_workers=1) as c.turn_pool:
    for line in sys.stdin:
        packet=base64.b64decode(line)
        c.job(secrets.token_hex(16))
`;
const py=join(process.env.LOCALAPPDATA,'Monosapiens-Cockpit-Trial','venv','Scripts','python.exe');
const relay=spawn(py,['-I','-B','-X','utf8','-c',local,...(review?['--release']:[])],{cwd:fileURLToPath(new URL('.',import.meta.url)),stdio:['pipe','pipe','inherit']});
const lines=createInterface({input:relay.stdout})[Symbol.asyncIterator]();
const next=async()=>{const {done,value}=await lines.next();assert(!done,'Loopback probe ended early');return value};
let browser;
try{
 const info=await next(),client=Buffer.from(await next(),'base64');
 // The installed preview can itself be a release. Match the release-only
 // showcase guard from day/build.mjs independently of the directory we read.
 const release=client.includes("new URLSearchParams(location.search).get('view')==='showcase'");
 if(review)assert.ok(release,'The staged client is missing the release guard');
 const origin='https://private.invalid';
 browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']});
 for(const [width,height] of [[1440,900],[390,844]]){
  const page=await browser.newPage({viewport:{width,height},hasTouch:width<700,reducedMotion:'reduce',serviceWorkers:'block'});
  const errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.name));
  await page.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'));
  await page.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(url.origin!==origin){errors.push('Unexpected network request');return route.abort()}
   if(url.pathname==='/')return route.fulfill({body:client,contentType:'text/html;charset=utf-8'});
   if(url.pathname==='/session')return route.fulfill({body:info,contentType:'application/json'});
   if(url.pathname==='/jobs'&&req.method()==='POST'){
    relay.stdin.write(req.postDataBuffer().toString('base64')+'\n');
    return route.fulfill({body:Buffer.from(await next(),'base64'),contentType:'application/octet-stream'});
   }
   return route.abort();
  });
  await page.goto(origin);
  await page.waitForFunction(()=>document.getElementById('status').textContent==='Windows vault');
  if(process.argv.includes('--voice')){
   const result=await page.evaluate(async()=>{
    const r=await window.trialFetch('/api/native/narrate',{method:'POST',body:JSON.stringify({text:'A quiet morning.'})});
    const data=await r.json();
    return {status:r.status,ok:!!data.ok,rate:data.rate,bytes:data.sound?atob(data.sound).length:0}
   });
   assert.ok(result.status===200&&result.ok&&result.rate===16000&&result.bytes>16000,JSON.stringify(result));
   console.log('Encrypted playback probe passed at',width)
  }
  const click=action=>page.locator('[data-act="'+action+'"]:visible').first().click();
  const close=()=>page.locator('#dialog button[data-act="close"]:visible').click();
  const tool=async action=>{await click('tools-all');await chooseTool(page,action)};
  if(release){
   await page.goto(origin+'/?open=meet');
   await page.locator('.jr[data-turn=invitation] [data-j=chapters]').click({timeout:16000});
   await page.locator('.jr[data-turn=course] [data-j=chapter-1]').click();
   await page.locator('.jr[data-turn=course-question],.jr[data-turn=course-recap]').first().waitFor({timeout:16000});
   await close();
   await page.locator('#visual #silk').waitFor({state:'attached'});
   await page.goto(origin+'/?open=coach');
   await page.locator('.jr[data-turn=goal-intake],.coachSheet .sc [name=goal],.coachSheet .sc [data-sc=next],.coachSheet .sc [data-sc=new]').first().waitFor({timeout:16000});
   await close();
   await page.goto(origin+'/?open=tools');
   await page.locator('.ltCoach').waitFor();
   await chooseTool(page,'tools-chat');
   await page.locator('.chatDirectory').waitFor();
   await close();
   console.log('Read-only season, tools and chat directory opened at',width);
   await page.goto(origin+'/?open=chat');
   await page.locator('#dialog .wfLog').waitFor();
   if(process.argv.includes('--models')){
    const label=page.locator('.mainComposer .chatModel');
    await label.waitFor();
    assert.ok((await label.innerText()).trim().length);
    await label.click();
    const quick=page.locator('#quickModels');
    await quick.locator('[role=menuitemradio]').first().waitFor({timeout:22000});
    assert.ok(await page.locator('#modelPicker').isHidden());
    assert.equal(await label.getAttribute('aria-expanded'),'true');
    await quick.locator('.quickSettings').click();
    await page.locator('#modelPicker #planModel').waitFor({timeout:22000});
    assert.ok(await page.locator('#planModel option').count());
    const plans=page.locator('#modelPicker [data-provider="openai-codex"]');
    if((await plans.innerText()).includes('Connected')){
     await plans.click();
     assert.ok(await page.locator('#planModel option').count());
     assert.ok(await page.locator('#applyPlan').isVisible());
    }
    await page.locator('#cancelPlan').click();
    assert.ok(await page.locator('#dialog .wfLog').isVisible());
    console.log('Connected model dropdown and plan settings verified without applying changes',width);
   }
   await close();
   await click('timeline');
   await page.locator('#timelinePanel [data-pick="previous"]').click();
   await page.waitForSelector('#timelineEntries[aria-busy="false"]');
   await page.locator('#timelinePanel [data-pick="today"]').click();
   await close()
  }
  await click('personal');
  const handsFree=page.locator('[data-option="quick"]');
  assert.equal(await handsFree.getAttribute('aria-checked'),'true');
  await handsFree.click();
  assert.equal(await handsFree.getAttribute('aria-checked'),'false');
  await page.locator('#dialog [data-act="rec-memory"]').click();
  await page.locator('#dialog [data-act="rec-about"]').waitFor();
  await close();
  await click('personal');
  await page.locator('#dialog [data-act="guide-profile"]').click();
  await page.locator('#dialog input[name="alias"]').waitFor();
  await close();
  await page.evaluate(()=>Object.defineProperty(navigator.mediaDevices,'getUserMedia',{configurable:true,value:async()=>{
   window.requestedMic=true;throw new DOMException('Test only','NotAllowedError')
  }}));
  await click('talk');
  await page.waitForFunction(()=>window.requestedMic);
  await page.locator('#dialog button[data-act="compose"]').waitFor();
  assert(await page.locator('.voiceWelcome').isHidden());
  assert(await page.locator('#micCue').isHidden());
  await close();
  await page.locator(width>700?'.dcTab[data-act=pillars]':'.liveTab[data-act=pillars]').click();
  await page.locator('#briefRow').waitFor();
  assert.equal(await page.locator('#brTrack .brPlate').count(),12);
  await page.locator('#brView').click();
  await page.locator('.psSheet').waitFor();
  if(release){
   const pill=page.locator('.psSheet .scPillar');
   await pill.waitFor();
   const index=Number((await pill.getAttribute('data-act')).split('-').at(-1));
   await pill.click();
   await page.locator('.jr[data-turn=goal-intake],.coachSheet .sc [name=goal],.coachSheet .sc [data-sc=next],.coachSheet .sc [data-sc=new]').first().waitFor({timeout:16000});
   const selected=page.locator('.coachSheet .sc [name=pillar]');
   if(await selected.count())assert.equal(await selected.inputValue(),['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'][index]);
   await close();
  }else{await click('brief-back');await page.locator('#brDone').click()}
  await tool('tools-settings');await click('cc-appearance');await page.locator('[name=reading]').waitFor();await close();
  await tool('cc-connections');await page.locator('.ccLine').first().waitFor();await close();
  await tool('calendar');await page.locator('.wfHint').first().waitFor();await close();
  await tool('tools-automations');await page.locator('.wfHint').first().waitFor();await close();
  await tool('tools-chat');await page.locator('.wfRow').first().waitFor();await close();
  await tool('rec-sources');await page.locator('.recServices').waitFor();await close();
  for(const [open,selector] of [['welcome','#arrivalNext'],['voice','.voiceWelcome'],['history','#rrRoot .rrCount'],['capture','.iaBoard'],['widgets',release?'.widgetLead':'.wPlate'],['write','#dcInput']]){
   await page.goto(origin+'/?open='+open);
   await page.locator(selector).first().waitFor();
   assert.equal(await page.locator('#micCue').isHidden(),true);
   if(open==='voice')assert.equal(await page.locator('input[value=speak]').isChecked(),true);
   if(open==='history'){
    await page.locator('.rrTab').nth(1).click();
    await page.locator('#rrRoot .rrCount').waitFor()
   }
   await page.waitForFunction(()=>document.getElementById('status').textContent==='Windows vault')
  }
  await page.goto(origin+'/?gallery=all');await page.locator('#briefRow').waitFor();
  assert.equal(await page.locator('#brTrack .brPlate').count(),12);
  await page.close();
  assert.deepEqual(errors,[]);
  console.log('Native encrypted cockpit, 12 pillars, dashboard and read-only controls passed at',width);
 }
}finally{
 await browser?.close();
 relay.stdin.end();
}
