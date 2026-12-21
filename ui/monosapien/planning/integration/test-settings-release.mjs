// After building the isolated release candidate. No real account, requests or writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const host='https://settings.invalid';
const pillars=Array.from({length:12},(_,i)=>({title:'Area '+(i+1),id:String(i+1).padStart(2,'0'),answered:0,total:5,pct:0}));
const responses={
 '/api/life':{person:{alias:'Alex',timezone:'Asia/Singapore'},pillars,activity:[]},
 '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
 '/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},
 '/api/sources':{hermes:false,voice:false,vault:true,calendar:false},
 '/api/connections':{models:{subscriptions:[]},connections:[]},
 '/api/settings/app':{settings:[
  {key:'stt.model',type:'enum',options:['tiny.en','small.en'],value:'tiny.en',label:'Local recognition model',restart:true},
  {key:'backup.push',type:'bool',label:'Copy backups',value:false},
  {key:'security.extra_origin_hosts',type:'list',label:'Restricted access'},
  {key:'hud.accent',type:'enum',label:'Accent colour',options:['gold','teal'],value:'gold'}
 ]}
};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--disable-gpu','--mute-audio']});
try{
 for(const [platform,width,path,admin] of [
  ['Mac',1440,'/hud/cockpit/','/hud/'],
  ['Mac',390,'/hud/','/hud/classic/'],
  ['Windows',1280,'/hud/cockpit/'],
  ['Remote',320,'/hud/cockpit/']
 ]){
  const remote=platform==='Remote',native=platform!=='Mac',errors=[],changes=[],reads=[];
  const file='../release-review/Monosapiens-'+(remote?'Remote':'Connected')+'.html';
  const body=readFileSync(new URL(file,import.meta.url));
  const page=await browser.newPage({viewport:{width,height:844},isMobile:width<700,hasTouch:width<700,reducedMotion:'reduce',serviceWorkers:'block'});
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  let offline='';
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),key=url.pathname;
   if(url.origin===host){
    if(key===path)return route.fulfill({body,contentType:'text/html;charset=utf-8'});
    if(key==='/hud/classic/')return route.fulfill({contentType:'text/html',body:'<h1>Classic dashboard</h1>'});
    if(key==='/favicon.ico')return route.fulfill({status:204});
    if(key.startsWith('/api/')&&req.method()==='GET'){
     reads.push(key);
     if(offline===key)return route.fulfill({status:503,json:{ok:false}});
     return route.fulfill({headers:native?{'X-Monosapiens-Native':'windows',...(!remote?{'X-Monosapien-Session':'local'}:{})}:{},json:{ok:true,...responses[key]}});
    }
    if(!native&&req.method()==='PUT'&&key==='/api/settings/app'){
     changes.push(req.postDataJSON());
     return route.fulfill({json:{ok:true,restart:'voice'}});
    }
   }
   errors.push(req.method()+' '+key);
   return route.abort();
  });
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.addInitScript(({remote,native})=>{
   window.monosapiensNative=native;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
  },{remote,native});
  await page.goto(host+path+(path==='/hud/cockpit/'?'#/settings/providers':''));
  const sheet=page.locator('#dialog .sheet');
  const click=action=>sheet.locator('[data-act="'+action+'"]').first().click();
  const back=()=>sheet.locator('.ccBar button').first().click();
  const fits=async()=>assert.ok(await sheet.evaluate(el=>el.scrollWidth-el.clientWidth<=2),'Horizontal overflow at '+width);
  const settings=async()=>{
   await page.locator('[data-act="tools-all"]:visible').first().click();
   // Classic management links now live in advanced settings. Only offer
   // the shortcut in search when this client has admin access.
   assert.equal(await sheet.locator('.ltCatalog a').count(),0);
   const search=sheet.getByRole('searchbox');
   await search.fill('classic dashboard');
   assert.equal(await sheet.locator('[data-act="cc-admin"]').count(),native?0:1);
   await search.fill('');
   if(remote)assert.equal(await sheet.locator('[data-act=queue]').count(),0);
   await click('tools-settings');
   await sheet.locator('[data-act=account-session]').waitFor();
   await fits();
  };
  await settings();
  await click('account-session');
  await sheet.getByText('Your session',{exact:true}).waitFor();
  assert.equal(await sheet.locator('[data-act=account-confirm]').count(),remote?0:1);
  await click('tools-settings');
  if(!native){
   await click('cc-admin');
   await sheet.locator('a').first().waitFor();
   await fits();
   const links=await sheet.locator('a').evaluateAll(nodes=>nodes.map(a=>[a.href,a.target,a.rel]));
   assert.equal(links.length,8);
   for(const [href,target,rel] of links){
    assert.ok(href.startsWith(host+admin+'#/'));
    assert.equal(target,'_blank');assert.ok(rel.includes('noopener')&&rel.includes('noreferrer'));
   }
   const meta=content=>page.evaluate(value=>{
    const name='monosapiens-admin-path';
    document.head.querySelector('meta[name="'+name+'"]')?.remove();
    if(value){const tag=document.createElement('meta');tag.name=name;tag.content=value;document.head.append(tag)}
   },content);
   for(const configured of ['//external.invalid/','/hud/../','/hud/cockpit/','/hud/previous/']){
    await meta(configured);await back();await click('cc-admin');
    assert.equal(await sheet.locator('a').first().getAttribute('href'),
     (configured==='/hud/previous/'?configured:admin)+'#/settings/providers');
   }
   await meta('');
   await back();await click('cc-connections');
   offline='/api/providers';await click('cc-providers');
   assert.equal(await sheet.locator('a').getAttribute('href'),admin+'#/settings/providers');
   offline='';await sheet.getByText('Refresh',{exact:true}).click();
   await sheet.getByText('Manage provider accounts',{exact:true}).waitFor();
   await back();await back();await click('cc-preferences');
   await sheet.locator('details').first().waitFor();
   assert.doesNotMatch(await sheet.textContent(),/Restricted access|Accent colour/);
   const pref=sheet.locator('details').first();await pref.locator('summary').click();
   await pref.locator('select').selectOption('small.en');
   await pref.getByText('Save',{exact:true}).click();
   assert.equal(await sheet.locator('.ccStatus a').getAttribute('href'),admin+'#/settings/system');
   const backup=sheet.locator('details').nth(1);await backup.locator('summary').click();
   await backup.locator('select').selectOption('true');await backup.getByText('Save',{exact:true}).click();
   await sheet.getByText('Cancel',{exact:true}).click();
   assert.deepEqual(changes,[{key:'stt.model',value:'small.en'}]);
   await back();offline='/api/settings/app';
  }else{
   await click('cc-admin');await sheet.getByText('Account setup and API keys',{exact:true}).waitFor();
   assert.equal(await sheet.locator('a').count(),0);await back();
   await click('cc-access');await sheet.getByText('Agent access',{exact:true}).waitFor();
   assert.equal(await sheet.locator('[data-act=queue]').count(),remote?0:1);
   await back();await click('cc-connections');
   await sheet.getByText('Windows vault',{exact:true}).waitFor();await fits();
   assert.ok(!reads.some(x=>/^\/api\/(settings|providers|connections|system|plugins)/.test(x)));
   await back();
  }
  await click('cc-appearance');
  await sheet.locator('[name=reading]').selectOption('large');await sheet.getByText('Apply size',{exact:true}).click();
  assert.equal(await page.evaluate(()=>localStorage.getItem('ms.cockpit.reading')),'large');
  await fits();await back();await fits();
  if(path==='/hud/'){
   await page.goto(host+'/hud/?from=old#/settings/providers');
   await page.waitForURL(host+'/hud/classic/#/settings/providers');
   await page.goto(host+'/hud/?from=old#/knowledge/note/notes/Meeting%20notes.md');
   await page.waitForURL(host+'/hud/classic/#/knowledge/note/notes/Meeting%20notes.md');
   await page.goto(host+'/hud/?from=old#/settings/%2E%2E');
   await page.locator('[data-act="tools-all"]:visible').first().waitFor();
   assert.equal(new URL(page.url()).pathname,'/hud/');
  }
  assert.deepEqual(errors,[]);
  console.log(platform,width,'settings passed');
  await page.close();
 }
}finally{await browser.close()}
