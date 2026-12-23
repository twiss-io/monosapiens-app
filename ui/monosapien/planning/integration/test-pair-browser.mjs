// Exercise both packaged clients with an isolated PC registry, real QR scanner
// and the actual encrypted browser transport. No network or user profile.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const py=join(process.env.LOCALAPPDATA,'Monosapiens-Full','venv','Scripts','python.exe');
const dir=new URL('../release-review/',import.meta.url);
const script=String.raw`
import base64, json, secrets, sys, io
from pathlib import Path
sys.path[:0]=[str(Path.cwd()),str(Path('../release-review/qr-test-deps').resolve())]
from trial_pc import Connection,client_html,Encoding,PublicFormat,remote_actions,device_pairing
from PIL import Image
import zxingcpp
c=Connection(dict(host="localhost",pc="offline",token="offline"),True,native="isolated")
origin="https://companion-testing.private-browser-preview.invalid"
device_pairing.publish(origin,c.expiry,c.registry)
encode=lambda b:base64.b64encode(b).decode()
def out(value): print(json.dumps(value),flush=True)
out(dict(origin=origin,key=encode(c.key.public_key().public_bytes(Encoding.X962,PublicFormat.UncompressedPoint)),expires=c.expiry*1000))
out(encode(client_html(True,review=True)))
reads=[]
snapshot={"/api/life":dict(person=dict(alias="Alex",timezone="Asia/Singapore"),activity=[],
    pillars=[dict(id=f"{n:02d}",title="Pillar",pct=0) for n in range(1,13)],chatModels=dict(typing="local",voice="local")),
    "/api/calendar":dict(connected=False,events=[]),"/api/chat/approvals":dict(approvals=[]),
    "/api/vault/tasks":dict(tasks=[]),"/api/vault/people":dict(people=[])}
def fake(req,*args,**kwargs):
    assert "device" not in req and req["method"]=="GET"
    path=req["path"].split("?")[0]
    reads.append(path)
    return dict(status=200,body=json.dumps(dict(ok=True,**snapshot.get(path,{}))))
remote_actions.handle=fake
def site(path,body=None):
    if body is None:return packet
    out(encode(body))
c.site=site
for line in sys.stdin:
    item=json.loads(line)
    if "job" in item:
        packet=base64.b64decode(item["job"])
        c.job(secrets.token_hex(16))
    elif "scan" in item:
        code=zxingcpp.read_barcode(Image.open(io.BytesIO(base64.b64decode(item["scan"]))))
        assert code and code.text==device_pairing.desktop("list",{},c.registry)["invite"]["url"]
        out(code.text)
    elif "action" in item:
        out(device_pairing.desktop(item.pop("action"),item,c.registry))
    elif "check" in item:
        for path,method in [("/api/life","GET"),("/api/chat","POST"),("/voice","POST"),("/api/connections/devices","POST")]:
            assert c.dispatch(dict(path=path,method=method,body="",native=True))["pairingRequired"]
        assert c.dispatch(dict(pending="0"*48,native=True))["pairingRequired"]
        out(len(reads))
    else:
        out(snapshot.get(item["path"],{}))
`;
const pc=spawn(py,['-I','-B','-X','utf8','-c',script],{cwd:fileURLToPath(new URL('.',import.meta.url)),stdio:['pipe','pipe','inherit']});
const lines=createInterface({input:pc.stdout})[Symbol.asyncIterator]();
const next=async()=>{const r=await lines.next();assert(!r.done,'PC test process closed');return JSON.parse(r.value)};
let tail=Promise.resolve();
function ask(obj){return tail=tail.then(()=>{pc.stdin.write(JSON.stringify(obj)+'\n');return next()})}
let browser;
try{
 const info=await next(),remote=Buffer.from(await next(),'base64');
 const local=await readFile(new URL('Monosapiens-Connected.html',dir));
 const desktop='https://pc.invalid',errors=[];
 browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']});
 async function open(phone){
  const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1280,height:720},
   isMobile:phone,hasTouch:phone,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(11000);
  page.on('pageerror',e=>errors.push(e.name));
  await page.route('**/*',async route=>{
   const r=route.request(),u=new URL(r.url()),path=u.pathname;
   if(u.origin!==(phone?info.origin:desktop)){errors.push('unexpected destination');return route.abort()}
   if(path==='/'||path==='/hud/cockpit/')return route.fulfill({body:phone?remote:local,contentType:'text/html;charset=utf-8'});
   if(!phone){
    const headers={'X-Monosapiens-Native':'windows','X-Monosapien-Settings':'local','X-Monosapien-Session':'local'};
    if(path==='/api/connections/devices')return route.fulfill({headers,json:await ask(r.method()==='GET'?{action:'list'}:r.postDataJSON())});
    assert.equal(r.method(),'GET');
    return route.fulfill({headers,json:{ok:true,...await ask({path})}})
   }
   if(path==='/session')return route.fulfill({json:info});
   if(path==='/jobs')return route.fulfill({body:Buffer.from(await ask({job:r.postDataBuffer().toString('base64')}),'base64'),contentType:'application/octet-stream'});
   return route.abort();
  });
  return page
 }
 const pcPage=await open(false),phone=await open(true);
 const click=action=>pcPage.locator('[data-device-action="'+action+'"]').click();
 await pcPage.goto(desktop+'/hud/cockpit/');
 await pcPage.locator('#arrivalNext').click();
 await pcPage.locator('#arrivalPlan').waitFor();
 await pcPage.locator('#arrivalSave').click();
 await pcPage.locator('#glideSkip').click();
 await pcPage.locator('.dcProfile.cmSwitch').click();
 await pcPage.locator('.personalSpace [data-act=devices]').click();
 await click('start');
 const qr=pcPage.locator('#deviceQR');
 const url=await ask({scan:(await qr.screenshot()).toString('base64')});
 assert.ok(url.startsWith(info.origin+'/?open=pair#pair='));
 console.log('Desktop onboarding and screenshot QR decode passed.');
 await phone.goto(url);
 await phone.locator('#companionSend').waitFor();
 assert.equal(new URL(phone.url()).hash,'');
 assert.equal(await phone.locator('#companionCode').isVisible(),false);
 await phone.locator('#companionName').fill('Test phone');
 await phone.locator('#companionSend').click();
 const match=(await phone.locator('#companionMatch:visible').textContent()).trim();
 assert.ok(/^\d{6}$/.test(match)&&match===(await pcPage.locator('#deviceMatch:visible').textContent()).trim());
 assert.equal(await ask({check:true}),0,'private access before approval');
 console.log('Matching numbers, no private reads, old clients, voice and pending requests blocked.');
 await click('approve');
 const ready=()=>phone.waitForFunction(()=>document.getElementById('status').textContent==='Windows vault');
 await ready();
 assert.ok((await ask({check:true}))>0);
 assert.equal(await phone.locator('#arrivalNext').count(),0);
 await phone.reload();await ready();
 await click('revoke');await click('confirm');
 await pcPage.locator('#deviceNotice').filter({hasText:'Access revoked'}).waitFor();
 await phone.evaluate(()=>window.trialFetch('/api/life').catch(()=>{})).catch(()=>{});
 await phone.locator('#companionCode:visible').waitFor();
 await click('start');
 const code=(await pcPage.locator('#deviceInviteCode').textContent()).trim();
 await phone.locator('#companionCode').fill(code);
 await phone.locator('#companionSend').click();
 await pcPage.locator('#deviceMatch:visible').waitFor();
 await click('deny');await click('confirm');
 await phone.locator('#companionCode:visible').waitFor();
 assert.deepEqual(errors,[]);
 console.log('Encrypted sync, reload without repeat setup, revocation, manual pairing and denial passed.');
}finally{await browser?.close();pc.stdin.end();lines.return()}
