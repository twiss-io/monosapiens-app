// Exercise the same release page in two isolated browser contexts. Both origins,
// the pairing service and the profile are fixtures. No live Mac or vault is used.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {chromium,devices as presets,webkit} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const desktop='http://localhost:8765',origin='https://test.example.ts.net:8443',entry='/hud/cockpit/';
const address=origin+entry+'?open=pair',secret='A'.repeat(43),url=address+'#pair='+secret;
const now=()=>Math.floor(Date.now()/1000);
const person={alias:'Sam',timezone:'Asia/Singapore'};
const pillars=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy']
 .map((title,index)=>({id:String(index+1).padStart(2,'0'),title,total:3,answered:0,pct:0,parts:{card:0}}));
const snapshot={
 '/api/life':{person,pillars,today:'2026-12-21',activity:[],calendar:{events:[]}},
 '/api/calendar':{source:'none',connected:false,events:[]},
 '/api/vault/tasks':{tasks:[],version:'t1'},'/api/vault/people':{people:[]},
 '/api/chat/approvals':{approvals:[]},'/api/vault/doc/profile':{meta:person,body:'',version:'p1'},
 '/api/vault/doc/current-season':{version:'s1',body:''},'/api/entities':{entities:[]},
 '/api/onboarding/questions':{questions:[]},'/api/vault/pillars':{pillars}
};

// A second of silence, mono PCM at 16 kHz. Use real Web Audio decoding
// and playback, with no speech, microphone or remote audio source.
function silentWav(){
 const samples=16000,bytes=samples*2,wav=Buffer.alloc(44+bytes);
 wav.write('RIFF',0);wav.writeUInt32LE(36+bytes,4);wav.write('WAVEfmt ',8);
 wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
 wav.writeUInt32LE(samples,24);wav.writeUInt32LE(samples*2,28);
 wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);
 wav.write('data',36);wav.writeUInt32LE(bytes,40);
 return wav
}

// Use the installed WebKit engine when available. Otherwise report UA and
// viewport emulation in Chrome explicitly, never claim physical device coverage.
const webkitInstalled=existsSync(webkit.executablePath());
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu','--enable-unsafe-swiftshader','--mute-audio']});
let safari;
try{
 if(webkitInstalled)safari=await webkit.launch();
 const iphoneAudio=await exercise('iPhone 14','iPhone',safari||browser);
 if(!iphoneAudio)await exercise('iPhone 14','iPhone',browser);
 await exercise('Pixel 7','Android phone',browser)
 if(process.argv.includes('--sizes')){
  for(const [width,height] of [[320,568],[375,667],[430,932]])
   await exercise('iPhone 14','iPhone',safari||browser,{width,height})
  for(const [width,height] of [[344,882],[360,740],[540,720],[720,540],[768,1024],[1114,720]])
   await exercise('Pixel 7','Android phone',browser,{width,height})
 }
}finally{await safari?.close();await browser.close()}

async function exercise(model,expectedName,engine,dimensions){
 const {userAgent,deviceScaleFactor}=presets[model];
 const viewport=dimensions||presets[model].viewport,screen=dimensions||presets[model].screen;
 console.log(model,viewport.width+'x'+viewport.height,engine===browser?'Chrome emulation':'WebKit emulation');
 const errors=[],actions=[],claims=[],phoneReads=[];
 let disconnected=false;
 let installed=false,signedIn=false,enabled=false,invite=null,pending=null,devices=[],state='unpaired';
 const label='Sam’s phone <b>test</b>',id='1'.repeat(32),match='001234',digits='00334567';
 const cookie='__Host-ms-phone='+'C'.repeat(43);
 function owner({action,id:requested}){
  if(action!=='list')actions.push(action);
  if(action==='start'){
   assert(enabled&&!pending);
   // The client draws modules supplied by the server. This small test pattern
   // exercises rendering, with the scan destination supplied separately below.
   invite={url,code:digits,expires:now()+300,qr:['100','010','001']}
  }else if(action==='cancel'){
   invite=null
  }else if(action==='approve'||action==='deny'){
   assert.equal(requested,pending.id);
   state=action==='approve'?'paired':'denied';
   if(state==='paired')devices=[{id,label:pending.label,paired:now(),lastSeen:now()}];
   pending=null
  }else if(action==='revoke'){
   assert.equal(requested,devices[0].id);
   devices=[];state='revoked'
  }else assert.equal(action,'list');
  return {mac:true,network:'tailscale',online:enabled,origin:enabled?origin:'',until:0,
   remote:{installed,signed_in:signedIn,ready:enabled},required:true,invite,pending,devices}
 }
 async function serve(route,phone){
  const req=route.request(),u=new URL(req.url()),path=u.pathname,method=req.method();
  assert.equal(u.origin,phone?origin:desktop,'Unexpected external request');
  assert(!req.url().includes(secret),'QR secret reached a request URL');
  if(path===entry&&method==='GET')return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
  if(path==='/favicon.ico')return route.fulfill({status:204});
  const ok=(data,headers={})=>route.fulfill({headers,json:{ok:true,...data}});
  // Playwright can intercept WebKit before the network layer adds Cookie.
  // For that engine only, require the same secure HttpOnly value in its URL-scoped store.
  const header=await req.headerValue('cookie');
  const received=phone&&engine===safari&&header===null
   ?(await req.frame().page().context().cookies(req.url())).filter(c=>c.httpOnly&&c.secure&&c.path==='/').map(c=>c.name+'='+c.value)
   :(header||'').split('; ');
  const cred=received.includes(cookie);
  if(path==='/api/connections/devices'){
   assert(!phone,'The phone tried to manage devices');
   assert(['GET','POST'].includes(method));
   return ok(owner(method==='GET'?{action:'list'}:req.postDataJSON()))
  }
  if(path==='/api/connections/remote'){
   assert(!phone);assert.equal(method,'POST');
   const action=!installed?'get':!signedIn?'signin':'enable';
   assert(!enabled);assert.deepEqual(req.postDataJSON(),{action});
   actions.push(action);
   if(action==='get')installed=true;
   if(action==='signin')signedIn=true;
   if(action==='enable')enabled=true;
   return ok({message:'Starting…'})
  }
  if(path.startsWith('/api/pairing/')){
   assert(phone);assert.equal(method,'POST');
   if(path==='/api/pairing/request'){
    const body=req.postDataJSON();assert.deepEqual(Object.keys(body).sort(),['code','label']);
    assert(invite&&!pending);assert([digits,secret].includes(body.code));claims.push(body.code);
    pending={id,match,label:body.label,expires:now()+120};state='pending';invite=null;
    return ok({required:true,status:state,...pending},{'Set-Cookie':cookie+'; Path=/; Secure; HttpOnly; SameSite=Strict'})
   }
   if(path==='/api/pairing/forget'){
    assert(cred&&state==='paired');disconnected=true;state='unpaired';devices=[];
    return ok({status:'unpaired',required:true},{'Set-Cookie':cookie+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0'})
   }
   assert.equal(path,'/api/pairing/status');
   return ok({required:true,status:cred?state:'unpaired',...(cred&&pending?pending:{})})
  }
  if(phone){
   if(!cred||state!=='paired'){
    if(!disconnected)errors.push('Phone tried a private read before approval: '+path);
    return route.fulfill({status:401,json:{ok:false}})
   }
   phoneReads.push(path);
   if(path==='/api/voice/sample'){
    assert.equal(method,'POST');assert(!req.postData(),'Speaker test must not send any text or audio');
    return route.fulfill({contentType:'audio/wav',body:silentWav()})
   }
  }
  assert.equal(method,'GET');assert(Object.hasOwn(snapshot,path),'Unexpected route '+path);
  return ok(snapshot[path],path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{})
 }
 async function open(phone){
  const options=phone?{userAgent,viewport,screen,deviceScaleFactor,isMobile:true,hasTouch:true}:{viewport:{width:1280,height:720}};
  const page=await (phone?engine:browser).newPage({...options,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(12000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected WebSocket');return ws.close()});
  await page.route('**/*',route=>serve(route,phone).catch(error=>{errors.push(error.message);return route.abort()}));
  return page
 }
 const mac=await open(false),phone=await open(true);
 try{
  const button=action=>mac.locator('[data-device-action="'+action+'"]');
  const click=action=>button(action).click();
  const code=phone.locator('#companionCode'),submit=phone.locator('#companionSend');
  const fit=async locator=>{
   await phone.evaluate(()=>document.fonts.ready);
   const bounds=await locator.boundingBox(),size=phone.viewportSize();
   assert(bounds&&bounds.x>=0&&bounds.x+bounds.width<=size.width+1&&bounds.y>=0&&bounds.y+bounds.height<=size.height+1,
    'Control outside viewport '+JSON.stringify({bounds,size}));
   assert(await phone.locator('#companionGate').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Horizontal scrolling in phone pairing')
  };
  const noSecrets=async()=>{
   const leaked=await phone.evaluate(values=>values.some(s=>[location.href,document.cookie,
     JSON.stringify(localStorage),JSON.stringify(sessionStorage),JSON.stringify(history.state)].some(v=>v.includes(s))),[secret,cookie]);
   assert(!leaked,'A credential was exposed outside the pairing exchange')
  };
  const ready=async()=>{
   await phone.locator('#hello span').filter({hasText:person.alias}).waitFor();
   assert.equal(await phone.locator('#companionGate, #arrivalNext, #sessionCode').count(),0);
   assert.equal(new URL(phone.url()).searchParams.has('open'),false);
   await noSecrets()
  };
  const matchNumbers=async()=>{
   await phone.locator('#companionMatch:visible').waitFor();await fit(phone.locator('#companionMatch'));
   assert.equal((await phone.locator('#companionMatch').innerText()).trim(),match);
   assert.equal((await mac.locator('#deviceMatch:visible').innerText()).trim(),match)
  };
  await mac.goto(desktop+entry+'?open=devices&setup=phone');
  await mac.locator('#continueOnMac').click();
  await mac.waitForURL(desktop+entry);
  assert.deepEqual(actions,[]);
  await mac.goto(desktop+entry+'?open=devices&setup=phone');
  await button('get').waitFor();
  assert.deepEqual(actions,[],'Remote access was turned on automatically');
  assert.match(await mac.locator('#pairedDevices').innerText(),/Tailscale/i);
  await click('get');await click('signin');await click('enable');await click('start');
  await mac.locator('#deviceQR path').waitFor({state:'attached'});
  assert.equal((await mac.locator('#deviceInviteCode').innerText()).replace(/\s/g,''),digits);
  assert((await mac.locator('#pairedDevices').innerText()).includes(address));
  assert(!(await mac.locator('#pairedDevices').innerHTML()).includes(secret));
  assert.doesNotMatch(await mac.locator('#pairedDevices').innerText(),/\bPC\b|Windows|account that owns/);
  await click('cancel');await button('start').waitFor();await click('start');
  await mac.locator('#deviceQR').waitFor();
  console.log('PASS Mac private network opt-in, QR display, cancellation and manual URL');

  await phone.goto(invite.url);await submit.waitFor();await noSecrets();
  assert(!await code.isVisible());
  // WebKit on Windows may report zero hardware touch points. Verify the delivered tap.
  await submit.evaluate(el=>el.addEventListener('touchstart',()=>{window.sawTouch=true},{once:true}));
  assert.equal(await phone.locator('#companionName').inputValue(),expectedName);
  await fit(submit);
  assert.match(await phone.locator('#companionTitle').innerText(),/Mac/);
  await phone.locator('#companionName').fill(label);await submit.tap();
  assert(await phone.evaluate(()=>window.sawTouch),'No touch event delivered to the phone pairing action');
  await matchNumbers();
  assert.deepEqual(phoneReads,[]);assert.deepEqual(claims,[secret]);
  assert.equal((await mac.locator('.dpRequest bdi').innerText()).trim(),label);
  assert.equal(await mac.locator('.dpRequest bdi b').count(),0);
  await click('approve');await ready();assert(phoneReads.includes('/api/life'));
  await mac.locator('#continueOnMac').filter({hasText:'Open Overview'}).waitFor();
  await mac.goto(desktop+entry+'?open=devices&setup=phone');
  await mac.waitForURL(desktop+entry);
  await mac.goto(desktop+entry+'?open=devices');
  await button('revoke').waitFor();
  await phone.reload();await ready();
  await phone.locator('.dcProfile').tap();
  await phone.locator('.personalSpace').waitFor();
  assert.equal(await phone.locator('.personalSpace [data-act=devices]').count(),0);
  const speaker=phone.locator('[data-sound-test]'),hint=speaker.locator('small');
  const idle=await hint.innerText();
  assert(!phoneReads.includes('/api/voice/sample'),'Audio requested without a tap');
  const hasAudio=await phone.evaluate(()=>typeof AudioContext==='function');
  await speaker.tap();
  if(hasAudio){
   await hint.filter({hasText:'Playing'}).waitFor();
   assert.equal(await speaker.getAttribute('aria-pressed'),'true');
   await phone.locator('[data-sound-test][aria-pressed=false]').waitFor();
   assert.equal(await hint.innerText(),idle);
   assert.equal(phoneReads.filter(path=>path==='/api/voice/sample').length,1);
   console.log('PASS Test speaker touch, silent WAV decoding, playback and automatic completion')
  }else{
   // Windows WebKit can omit Web Audio. Verify graceful failure here,
   // then repeat the iPhone touch flow in Chrome for genuine WAV decoding.
   assert.equal(engine,safari,'Chrome lacks Web Audio');
   await hint.filter({hasText:/retry|unsupported|not available/i}).waitFor();
   assert.equal(await speaker.getAttribute('aria-pressed'),'false');
   assert(!phoneReads.includes('/api/voice/sample'));
   console.log('PASS unavailable audio handling. WebKit has no AudioContext, native playback untested.')
  }
  await phone.locator('#dialog button[data-act=close]').tap();
  console.log('PASS phone privacy before approval, matching codes, same profile, reload and restricted controls');

  await click('revoke');await click('confirm');await button('revoke').waitFor({state:'detached'});
  await phone.evaluate(()=>window.dispatchEvent(new Event('pageshow'))).catch(()=>{});
  await code.waitFor();
  assert.equal(await phone.locator('#hello span').filter({hasText:person.alias}).count(),0);
  await click('start');await mac.locator('#deviceInviteCode').waitFor();
  assert.equal(await phone.locator('#companionName').inputValue(),expectedName);
  await fit(submit);
  await code.fill('0033');await submit.tap();
  await phone.locator('#companionError:not(:empty)').waitFor();assert.deepEqual(claims,[secret]);
  await code.fill('0033 4567');await submit.tap();await matchNumbers();
  assert.deepEqual(claims,[secret,digits]);
  await click('deny');await click('confirm');
  await code.waitFor();assert.equal(state,'denied');await noSecrets();
  console.log('PASS Mac revocation, manual input, incomplete code and denial');

  await click('start');await mac.locator('#deviceInviteCode').waitFor();
  await phone.setViewportSize({width:320,height:650});
  await fit(submit);
  await code.fill(digits);await submit.tap();await matchNumbers();
  assert.equal((await mac.locator('.dpRequest bdi').innerText()).trim(),expectedName);
  await click('approve');await ready();
  await phone.locator('.dcProfile').tap();
  for(const act of ['tools-settings','account-session','account-confirm','account-end']){
   await phone.locator('#dialog [data-act="'+act+'"]:visible').first().tap()
  }
  await code.waitFor();
  assert(disconnected);
  assert.equal(await phone.locator('#hello span').filter({hasText:person.alias}).count(),0);
  assert.equal((await phone.context().cookies(origin)).some(c=>c.name==='__Host-ms-phone'),false);
  assert.deepEqual(actions,['get','signin','enable','start','cancel','start','approve','revoke','start','deny','start','approve']);
  assert.deepEqual(errors,[]);
  console.log('PASS manual approval, phone sign-out and removal of the browser cookie');
  return hasAudio
 }catch(error){
  if(errors.length)console.error('Browser issues',errors);
  throw error
 }finally{await mac.close();await phone.close()}
}
