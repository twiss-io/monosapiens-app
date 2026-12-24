// Load only session.ts in an isolated page. All network requests are intercepted.
// Browser memory is the only place these throwaway messages should live.
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
import assert from 'node:assert/strict';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const js=stripTypeScriptTypes(await readFile(new URL('../day/session.ts',import.meta.url),'utf8'))
 .replace(/^import .*;$/gm,'');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--mute-audio']});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const url='http://127.0.0.1:55527/',errors=[];
 page.on('pageerror',err=>errors.push(err.message));
 await page.route('**/*',route=>{
  if(route.request().url()===url)return route.fulfill({contentType:'text/html',body:'<main></main>'});
  errors.push(route.request().url());return route.abort()
 });
 await page.goto(url);
 await page.addScriptTag({type:'module',content:'const hudUrl=()=>"/hud/";\n'+js+'\nwindow.sessions=sessions;'});
 await page.waitForFunction(()=>!!window.sessions);
 const results=await page.evaluate(()=>{
  const a='mac-v1-'+'a'.repeat(64),b='mac-v1-'+'b'.repeat(64);
  const marker=(id,role='desktop')=>new Headers({'X-Monosapien-Workspace':id,'X-Monosapiens-Pairing':role});
  const localPC=new Headers({'X-Monosapien-Workspace':'pc-test','X-Monosapien-Session':'local'});
  const now=Date.now();let elapsed=0;
  Date.now=()=>now+elapsed;
  function probe({native=false,phone=false,remote=false,first=marker(a),next=marker(a),signOut=false,delay=0}={}){
   elapsed=0;let journal=0;
   const session=window.sessions({show:(_,html)=>document.body.innerHTML=html,escape:x=>x,tone:x=>x,small:()=>'',main:()=>'',
    native:()=>native,macPhone:()=>phone,remote:()=>remote});
   session.connected(first);
   session.pause(false,'Unsent message',()=>journal++);
   if(signOut)session.pause(true,'');
   session.gate();
   if(document.body.textContent.includes('Unsent message'))throw Error('Draft visible before sign-in');
   const hint=!!document.getElementById('recoveryHint');
   elapsed=delay;
   session.connected(next);
   const draft=session.restore();
   draft?.journal?.();
   if(session.restore())throw Error('Recovery must be single use');
   return [hint,draft?.message||'',journal]
  }
  return [probe(),probe({native:true,first:localPC,next:localPC}),
   probe({next:marker(b)}),probe({next:marker(a,'phone')}),probe({delay:600001}),
   probe({signOut:true}),probe({phone:true}),probe({remote:true}),probe({first:marker('invalid')}),
   probe({first:marker(a,'phone')}),probe({first:marker('')}),probe({first:localPC}),
   [localStorage.length,sessionStorage.length,document.cookie]]
 });
 const ok=[true,'Unsent message',1],missing=[false,'',0],lost=[true,'',0];
 assert.deepEqual(results,[ok,ok,lost,lost,lost,missing,missing,missing,missing,missing,missing,missing,[0,0,'']]);
 assert.deepEqual(errors,[]);
 console.log('PASS local owner recovery, expiry, changed workspace, sign-out, phone and remote exclusion, no stored drafts')

 // Run the same account switch through the packaged dashboard. Typing in
 // Main Chat mirrors to Overview. Neither view should retain text at sign-in.
 const html=await readFile(new URL('../release-review/Monosapiens-Connected.html',import.meta.url));
 const endpoints={
  '/api/life':{person:{alias:'Taylor',timezone:'Asia/Singapore'},pillars:[],activity:[]},
  '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
  '/api/vault/doc/current-season':{body:'',version:'0'},'/api/entities':{entities:[]},
  '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},'/api/vault/notes':{notes:[]},
  '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]}
 };
 for(const same of [true,false]){
  const client=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
  let expired=false,marker='a';
  client.setDefaultTimeout(10000);
  client.on('pageerror',e=>errors.push(e.message));
  await client.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'));
  await client.route('**/*',route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin===new URL(url).origin&&req.method()==='GET'){
    if(u.pathname==='/hud/cockpit/')return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(expired)return route.fulfill({status:401,json:{ok:false}});
    if(endpoints[u.pathname])return route.fulfill({headers:u.pathname==='/api/life'?
     {'X-Monosapiens-Pairing':'desktop','X-Monosapien-Workspace':'mac-v1-'+marker.repeat(64)}:{},
     json:{ok:true,...endpoints[u.pathname]}})
   }
   errors.push(req.method()+' '+u.pathname);return route.abort()
  });
  await client.goto(url+'hud/cockpit/?open=chat');
  const secret='Unsent chat in an expired session';
  await client.locator('.mainComposer textarea').fill(secret);
  expired=true;
  await client.locator('#dialog').getByRole('button',{name:'Vault changes'}).click();
  await client.locator('#sessionCode').waitFor();
  assert.equal(await client.locator('#dcInput').inputValue(),'');
  assert.equal(await client.locator('.sheetBack').count(),0);
  assert.equal(await client.locator('#recoveryHint').count(),1);
  if(!same)marker='b';
  expired=false;
  await client.locator('#sessionCode').fill('isolated-fixture');
  await client.locator('#sessionForm [type=submit]').click();
  await client.locator('#phone[data-source="Vault"]').waitFor();
  if(same)await client.waitForFunction(value=>document.getElementById('dcInput').value===value,secret);
  else await client.locator('.mainComposer textarea').waitFor();
  assert.equal(await client.locator('#dcInput').inputValue(),same?secret:'');
  assert.deepEqual(errors,[]);
  await client.close()
 }
 console.log('PASS packaged Main Chat, session expiry and same-owner recovery only');
}finally{await browser.close()}
