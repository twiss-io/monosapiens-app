// Exercise the release cockpit with an isolated Windows profile. The remote
// case intentionally receives the local header to verify the separate guard.
// Pass a compiled HTML path to test an isolated build instead of release-review.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const file=readFileSync(process.argv[2]||new URL('../release-review/Monosapiens-Connected.html',import.meta.url));
const origin='https://cockpit.invalid';
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--enable-unsafe-swiftshader','--disable-gpu','--mute-audio']});
const pillars=Array.from({length:12},(_,i)=>({title:'Area '+(i+1),id:String(i+1).padStart(2,'0'),answered:0,total:5,pct:0}));
try{
for(const [width,native,local,remote] of [[1280,true,true,false],[360,true,true,false],[390,true,true,true],[900,true,false,false],[920,false,false,false]]){
 const page=await browser.newPage({viewport:{width,height:870},isMobile:width<620,hasTouch:width<620,reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[],writes=[],reads=[];
 const localQ={provider:'local',model:'qwen3.5-4b-instruct'},cloud={provider:'openai',model:'cloud-name'};
 const models={typing:localQ,voice:{provider:'',model:''},extract:localQ,subscriptions:[{provider:'local',label:'This PC',models:['qwen3.5-4b-instruct','qwen2.5-1.5b-instruct']},{provider:'openai',label:'OpenAI',models:['cloud-name']}]};
 const providers={providers:[{id:'local',local:true,name:'Local'},{id:'openai',name:'OpenAI',key_env:'OPENAI_API_KEY'}],accounts:{openai:[{id:'a',active:true,label:'My account'}]},fallbacks:[]};
 const responses={
   '/api/life':{person:{alias:'Alex',timezone:'Asia/Singapore'},pillars,activity:[]},
   '/api/calendar':{connected:false,events:[]},'/api/chat/approvals':{approvals:[]},
   '/api/vault/tasks':{tasks:[]},'/api/vault/people':{people:[]},
   '/api/sources':{hermes:true,voice:false,vault:true,calendar:false},
   '/api/connections':{models,connections:[]},'/api/providers':providers,
   '/api/settings/app':{settings:[
    {key:'stt.model',type:'enum',options:['tiny.en','small.en'],value:'tiny.en',label:'Recognition model',restart:true},
    {key:'backup.push',type:'bool',label:'Copy backups',value:false},
    {key:'security.extra_origin_hosts',type:'list',label:'Restricted access',readonly:true},
    {key:'hud.accent',type:'enum',label:'Accent colour',options:['gold','teal'],value:'gold'}
   ]},'/api/settings/keys':{keys:[{name:'OPENAI_API_KEY',set:true},{name:'ANOTHER_KEY',set:false}]},
   '/api/settings/approvals':{mode:'manual',modes:['manual','smart','off']},
   '/api/plugins':{skills:[{id:'a',name:'A',enabled:true}],plugins:[{id:'abc',name:'Common',enabled:true}]},
   '/api/system':{windows:true,message:'Useful status',hermes:{running:true},vault:{ok:true}},'/api/machines':{machines:[]},
   '/api/backup':{},'/api/usage':{},'/api/update':{},'/api/connectors':{},'/api/mcp':{}
 };
 page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname;
   if(url.origin!==origin){errors.push('unexpected network');return route.abort()}
   if(path==='/hud/cockpit/')return route.fulfill({body:file,contentType:'text/html;charset=utf-8'});
   if(path==='/favicon.ico')return route.fulfill({status:204});
   const headers=native?{'X-Monosapiens-Native':'windows',...local&&path==='/api/life'?{'X-Monosapien-Settings':'local','X-Monosapien-Session':'local'}:{}}:{};
   if(req.method()==='GET'&&responses[path]){reads.push(path);return route.fulfill({headers,json:{ok:true,...responses[path]}})}
   if(req.method()!=='GET'){const post=req.postDataJSON();writes.push({path,method:req.method(),data:post});
    if(path==='/api/connections/models')Object.assign(models,post);
    if(path==='/api/providers/fallbacks')providers.fallbacks=post.chain;
    if(path==='/api/providers/openai/key'&&post.key==='bad-key')return route.fulfill({status:422,headers,json:{ok:false,message:'Invalid bad-key'}});
    return route.fulfill({headers,json:{ok:true}})
   }
   errors.push(req.method()+' '+path);return route.abort()
 });
 await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
 await page.addInitScript(remote=>{if(remote)window.trialFetch=window.fetch.bind(window);localStorage.setItem('monosapiens.arrival.v1','seen')},remote);
 const open=async section=>{await page.goto(origin+'/hud/cockpit/?open='+section);await page.locator('.ccBody:not([aria-busy])').waitFor()};
 const sheet=page.locator('.controlCenter');
 const click=async id=>{await sheet.locator('[data-act="'+id+'"]').first().click();await page.locator('.ccBody:not([aria-busy])').waitFor()};
 const press=name=>sheet.getByRole('button',{name,exact:true}).first().click();
 const back=async()=>{await sheet.locator('.ccBar button').first().click();await page.locator('.ccBody:not([aria-busy])').waitFor()};
 const fits=async()=>assert.ok(await sheet.evaluate(e=>e.scrollWidth<=e.clientWidth+2),'Too wide');
 const field=name=>sheet.locator('[name="'+name+'"]');
 try{
 await open('settings');await fits();
 if(native&&local&&!remote){
   // Check provider controls without opening Hermes or interacting with an account.
   assert.equal(await sheet.locator('a[href="/_hermes"]').count(),1);
   await click('cc-connections');await fits();
   const cta=sheet.getByRole('button',{name:'Sign in with ChatGPT'});
   assert.equal(await cta.getAttribute('data-plan'),'subscription');
   assert.match(await field('typing').textContent(),/CPU, slower first load/);
   const claude=sheet.locator('.ccPlan').filter({hasText:'Claude via Hermes'});
   assert.equal(await claude.locator('input,a').count(),0);
   await press('Manage in Hermes');
   assert.match(await sheet.locator('.ccConfirm').textContent(),/separate Hermes terminal/);
   await press('Cancel');assert.equal(writes.length,0);
   await open('providers');await fits();await cta.waitFor();
   await press('Manage in Hermes');await press('Confirm');
   await sheet.getByText(/Finish in the Hermes terminal/).waitFor();
   assert.deepEqual(writes,[{path:'/api/connections/open-setup',method:'POST',data:{screen:'hermes-anthropic'}}]);
   assert.match(await claude.textContent(),/Optional/);
   models.subscriptions.push({provider:'openai-codex',label:'ChatGPT',models:['codex-example']});
   models.subscriptions.push({provider:'hermes-anthropic',label:'Claude via Hermes',models:['claude-example']});
   models.subscriptions.push({provider:'anthropic',label:'Claude API',models:['claude-api-example']});
   providers.chatgpt_connected=true;
   providers.hermes_anthropic_connected=true;
   providers.providers.push({id:'openai-codex',name:'ChatGPT',oauth:'ChatGPT'});
   providers.providers.push({id:'hermes-anthropic',name:'Claude via Hermes'},{id:'anthropic',name:'Anthropic API',key_env:'ANTHROPIC_API_KEY'});
   providers.accounts['hermes-anthropic']=[{id:'hidden',label:'Externally managed account'}];
   await press('Refresh providers');await sheet.getByRole('button',{name:'Choose a ChatGPT model'}).waitFor();
   assert.match(await claude.textContent(),/Connected/);
   assert.doesNotMatch(await sheet.textContent(),/Externally managed account/);
   assert.equal(await sheet.locator('input[type=password]').count(),2);
   assert.doesNotMatch(await field('backupModel').textContent(),/codex-example|claude-example/);
   assert.match(await field('backupModel').textContent(),/Anthropic API · claude-api-example/);
   await click('cc-connections');await fits();
   assert.doesNotMatch(await field('extract').textContent(),/codex-example|claude-example/);
   assert.match(await field('extract').textContent(),/Anthropic API · claude-api-example/);
   for(const role of ['typing','voice'])assert.match(await field(role).textContent(),/Claude via Hermes · claude-example/);
   assert.ok((await field('typing').textContent()).includes('codex-example'));
   assert.ok((await field('voice').textContent()).includes('codex-example'));
   await field('voice').selectOption('3');await press('Save models');
   assert.match(await sheet.locator('.ccConfirm').textContent(),/plan limits/);
   assert.doesNotMatch(await sheet.locator('.ccConfirm').textContent(),/fallback models/);
   await press('Cancel');await field('voice').selectOption('follow');
   assert.equal(await field('voice').inputValue(),'follow');
   assert.equal(await field('typing').inputValue(),'0');
   // A cancelled change must make no request. Save two roles in one confirmed update.
   await field('typing').selectOption('2');await field('extract').selectOption('1');await press('Save models');
   assert.match(await sheet.locator('.ccConfirm').textContent(),/relevant context/);await press('Cancel');assert.equal(writes.length,1);
   await press('Save models');await press('Confirm');await sheet.getByText('Models saved for both dashboards.').waitFor();
   assert.deepEqual(writes.at(-1).data,{typing:cloud,extract:{provider:'local',model:'qwen2.5-1.5b-instruct'}});
   assert.equal(await field('typing').inputValue(),'2');
   await open('models');assert.equal(await field('typing').inputValue(),'2');
   await field('voice').selectOption('4');await press('Save models');
   const warning=await sheet.locator('.ccConfirm').textContent();
   assert.match(warning,/prompts and relevant context/);
   assert.match(warning,/Anthropic may charge/);
   assert.doesNotMatch(warning,/fallback models/);
   await press('Confirm');await sheet.getByText('Models saved for both dashboards.').waitFor();
   assert.deepEqual(writes.at(-1).data,{voice:{provider:'hermes-anthropic',model:'claude-example'}});
   assert.ok(!writes.some(w=>w.path.includes('/api/providers/hermes-anthropic/')));
   await field('voice').selectOption('0');await press('Save models');await press('Confirm');await sheet.getByText('Models saved for both dashboards.').waitFor();
   assert.deepEqual(writes.at(-1).data,{voice:localQ});
   await click('cc-providers');await fits();await press('Add fallback');await press('Confirm');
   await sheet.getByText('Fallback order saved.').waitFor();assert.deepEqual(writes.at(-1).data,{chain:[localQ]});
   const details=sheet.locator('details').filter({has:page.locator('[name=providerKey0]')});await details.locator('summary').click();
   // A failed request must not echo any portion of the credential or keep it in the input.
   await field('providerKey0').fill('bad-key');await press('Update key');await press('Confirm');
   await sheet.locator('.ccError').waitFor();assert.ok(!(await sheet.textContent()).includes('bad-key'));
   assert.equal(await field('providerKey0').inputValue(),'');
   await field('providerKey0').fill('example-test-only');await press('Update key');await press('Confirm');
   await sheet.getByText(/Provider saved/).waitFor();assert.equal(writes.at(-1).path,'/api/providers/openai/key');
   await sheet.locator('details').first().locator('summary').click();await press('Remove account');await press('Confirm');
   await sheet.getByText('Account removed.').waitFor();assert.equal(writes.at(-1).path,'/api/providers/openai/accounts/a');
   await click('cc-keys');await fits();await sheet.locator('details').first().locator('summary').click();await press('Remove');await press('Confirm');await sheet.getByText('Key removed.').waitFor();
   assert.deepEqual(writes.at(-1).data,{name:'OPENAI_API_KEY',value:''});
   const other=sheet.locator('details').last();
   await other.locator('summary').click();await field('serviceKey1').fill('discard-me');
   const detached=await field('serviceKey1').elementHandle();
   await back();assert.equal(await detached.evaluate(el=>el.value),'');
   await open('settings');
   for(const key of ['preferences','appearance','access','plugins','usage','health','update','backups','admin']){
     await click('cc-'+key);await fits();assert.equal(await sheet.locator('.ccError').count(),0);
     assert.doesNotMatch(await sheet.textContent(),/on the Mac|on your Mac|Mac server/);
     if(key==='preferences'){assert.equal(await sheet.locator('details').last().locator('input').count(),0);await sheet.locator('summary').first().click();await field('pref0').selectOption('small.en');await press('Save');await sheet.getByText(/Restart Monosapien/).waitFor()}
     if(key==='access'){await click('cc-approvals');await press('Choose Smart');await press('Cancel');await back()}
     if(key==='plugins'){for(const tool of ['skills','tools','addons','schedules','hub','connectors','mcp','guild']){await click('cc-'+tool);await fits();await back()}}
     await back();
   }
   assert.equal(await page.evaluate(()=>/example-test-only|bad-key|discard-me/.test(JSON.stringify([localStorage,sessionStorage]))),false);
 }else if(native){
   assert.equal(await sheet.locator('a').count(),0);
   for(const pageName of ['models','providers']){
     await open(pageName);
     assert.equal(await sheet.locator('a,input[type=password],.ccPlan').count(),0);
   }
   await click('cc-connections');assert.equal(await sheet.locator('select').count(),0);
   assert.equal(reads.some(x=>/^\/api\/(settings|providers|connections|system)/.test(x)),false);assert.equal(writes.length,0);
 }else{await click('cc-admin');assert.equal(await sheet.locator('a').count(),8)}
 assert.deepEqual(errors,[]);console.log(JSON.stringify({width,native,local,remote,writes:writes.length,ok:true}));
 }catch(e){console.error((await sheet.innerText().catch(()=>''))?.slice(0,500),errors);throw e}
 await page.close();
}
}finally{await browser.close()}
