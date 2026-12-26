// Exercises real gallery -> dashboard -> note writes against an in-memory vault.
// The Time pillar has a separate calendar suite in test-time-planner.mjs.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://pillars.invalid',entry='/hud/cockpit/',today='2026-12-23';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:3,total:5,pct:60,parts:{card:60}}
});
const sessions=[
 null,null,null,null,
 ['Alex Tan','A walk by the river on Saturday morning.'],
 ['Ask better questions','Try one open question in our next review.'],
 ['Led a product launch','Cut setup time from ten minutes to two.'],
 ['The first ten customers','Share the moment a reader became a customer.']
];

function vault(){
 const api={
  '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},today,pillars,activity:[]},
  '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
  '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
  '/api/vault/doc/current-season':{body:'',version:'s1'},'/api/vault/doc/north-star':{body:'',version:'n1'},
  '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
  '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},
  '/api/pillars/measures':{}
 };
 for(const {id,folder} of pillars){
  api['/api/pillars/'+id]={entities:[],links:[],numbers:{}};
  api['/api/vault/pillars/'+folder]={id:folder,version:'v1',notes:[]}
 }
 return api
}

async function edit(n,root,tap){
 const fill=(name,v)=>root.locator('[name="'+name+'"]').fill(v);
 const text=words=>root.locator('textarea').fill(words);
 const choice=i=>tap(root.locator('[data-ia-choice="'+i+'"]'));
 switch(n){
  case 0:
   await choice(1);await text('A quiet walk before the city woke up.');
   return ['Prayer','A quiet walk'];
  case 1:
   await choice(0);await text('Leave my phone aside at dinner.');
   return ['Presence','Leave my phone'];
  case 2:{
   const input=root.locator('.iaSleep input');
   await input.fill('25');assert(await root.locator('.iaSave').isDisabled());
   await input.fill('7.5');await choice(3);assert.match(await root.locator('output').innerText(),/4\s*\/\s*5/);
   return ['7.5','Good']
  }
  case 8:
   await fill('step','Sketch the opening slide');
   return ['Sketch the opening slide','30 min'];
  case 9:
   await fill('target','1800');await fill('saved','600');
   await fill('targetDate','2027-06-23');
   await root.locator('.oaReadout').filter({hasText:/200.00 needed/}).waitFor();
   await fill('targetDate','2027-03-23');
   await root.locator('.oaReadout').filter({hasText:/400.00 needed/}).waitFor();
   await fill('monthly','200');await fill('targetDate','');
   await root.locator('.oaReadout').filter({hasText:/6 months/}).waitFor();
   return ['600','200','6 months'];
  case 10:
   await fill('destination','Kyoto');await fill('departure','2027-03-12');
   return ['Kyoto','14 Mar 2027'];
  case 11:
   await fill('recipient','My future self');
   await fill('readOn','2030-01-01');
   await fill('letter','Remember the Sundays we spent cooking together.');
   return ['My future self','Sundays we spent'];
  default:{
   const [subject,detail]=sessions[n];
   await fill('subject',subject);
   const chip=root.locator('[data-choice="'+[2,0,2,1][n-4]+'"]');
   await tap(chip);assert.equal(await chip.getAttribute('aria-pressed'),'true');
   await fill('detail',detail);
   return [subject,detail]
  }
 }
}

async function check(browser,phone){
 const api=vault(),issues=[],posts=[],writes=[];
 const width=phone?390:1200,height=phone?844:870;
 const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'pillars.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};
 const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
 const page=await browser.newPage({
  viewport:{width,height},isMobile:phone,hasTouch:phone,serviceWorkers:'block',
  reducedMotion:'reduce',timezoneId:'Asia/Singapore',
  storageState:{cookies:phone?[cookie]:[],origins:[{origin,localStorage:Object.entries(prefs).map(([name,value])=>({name,value}))}]}
 });
 page.setDefaultTimeout(9000);
 page.on('pageerror',error=>issues.push(error.stack));
 page.on('dialog',async dialog=>{issues.push(dialog.message());await dialog.dismiss()});
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 let failOnce=true;
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin){
   if(req.method()==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(req.method()==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&!(await req.headerValue('cookie'))?.includes(cookie.name+'='+cookie.value)){
    issues.push('Missing phone session');return route.abort()
   }
   if(phone&&req.method()==='POST'&&path==='/api/pairing/status'&&req.postData()==='{}'){
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
   }
   if(req.method()==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
   if(req.method()==='POST'&&path==='/api/vault/notes'){
    const sent=req.postDataJSON();posts.push(sent);
    if(failOnce&&sent.folder===pillars[5].folder){
     failOnce=false;
     return route.fulfill({status:409,json:{ok:false,message:'Changed in another window'}})
    }
    const {folder,title}=sent;
    const record=api['/api/vault/pillars/'+folder];
    if(!record){issues.push('Unknown note folder '+folder);return route.abort()}
    const id=folder+'/entry-'+(writes.length+1);
    writes.push(sent);record.notes.push({id,title});
    return route.fulfill({json:{ok:true,id}})
   }
  }
  issues.push(req.method()+' '+path);return route.abort()
 });
 const shot=async name=>{
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,width+'-action-'+name+'.png')})
 };
 const tap=el=>phone?el.tap():el.click();
 const gallery=page.locator('#briefRow');
 const focus=async n=>{
  await gallery.locator('.brNow[data-card="'+n+'"]').waitFor({state:'attached'});
  await gallery.locator('#brView').filter({hasText:names[n]}).waitFor()
 };
 let step='start';
 try{
  await page.clock.setFixedTime(new Date(today+'T09:15:00+08:00'));
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  await tap(page.locator('.dcHeader [data-act=pillars],.liveDock [data-act=pillars]').filter({visible:true}).first());
  await focus(2);
  assert.equal(await gallery.locator('.brPlate').count(),12);
  for(const [n,{title,folder}] of pillars.entries()){
   if(n===3)continue;
   step=title;const before=posts.length;
   await tap(gallery.locator('[data-dot="'+n+'"]'));await focus(n);
   await tap(gallery.locator('#brView'));
   const sheet=page.locator('.psSheet[data-pillar="'+n+'"]');
   const root=sheet.locator('.paTool');
   await root.waitFor();
   const fields=await edit(n,root,tap);
   const save=root.locator(n<3?'.iaSave':n<8?'[data-ga=save]':'[data-oa=save]');
   await save.waitFor();
   assert(await save.isEnabled(),'Save disabled in '+title);
   await root.evaluate(el=>{
    document.activeElement?.blur();
    const sheet=el.closest('.psSheet');
    sheet.scrollTop=0;
    const rect=el.getBoundingClientRect();
    sheet.scrollTop=Math.max(0,Math.ceil(rect.bottom-Math.min(innerHeight,sheet.getBoundingClientRect().bottom)+18))
   });
   await page.mouse.move(0,0);
   await page.evaluate(()=>document.fonts.ready.then(()=>true));
   const overflow=await root.evaluate(el=>Array.from(el.querySelectorAll('input,textarea,select,button')).filter(v=>{
    if(!v.offsetWidth)return false;
    const b=v.getBoundingClientRect();return b.left < -1||b.right>innerWidth+1
   }).map(v=>v.name||v.textContent));
   assert.deepEqual(overflow,[],title+' has controls outside the viewport');
   assert.equal(await sheet.evaluate(el=>el.scrollWidth>el.clientWidth+2),false,title+' has horizontal overflow');
   assert.equal(posts.length,before,'Wrote '+title+' before approval');
   await shot(title.toLowerCase());
   await tap(save);
   if(n===5){
    await sheet.locator('.paError').filter({hasText:/draft/i}).waitFor();
    assert.equal(posts.length,before+1,'Unapproved retry');
    assert.equal(await root.locator('[name=detail]').inputValue(),fields[1]);
    assert.equal(await sheet.locator('.paReceipt').count(),0);
    await tap(save)
   }
   await sheet.locator('.paReceipt').waitFor();
   const record=api['/api/vault/pillars/'+folder].notes;
   assert.equal(record.length,1);
   await sheet.locator('.paReceipt [data-act="rec-note-'+record[0].id+'"]').waitFor();
   assert.equal(posts.length,before+(n===5?2:1));
   const result=writes.at(-1);
   assert.equal(result.folder,folder);
   assert(result.title.trim()&&result.body.trim());
   for(const field of fields)assert((result.title+'\n'+result.body).includes(field),title+' lost '+field);
   if(n===8){
    await tap(sheet.locator('.paSchedule'));
    const timeline=page.locator('.timePlanner');
    await timeline.locator('.tpForm:visible').waitFor();
    assert.equal(await timeline.locator('[name=title]').inputValue(),'Sketch the opening slide');
    assert.equal(await timeline.locator('[name=minutes]').inputValue(),'30');
    await tap(timeline.locator('[data-tp=cancel]'));
    await tap(page.locator('.psSheet[data-pillar="3"] [data-act=brief-back]'));await focus(3)
   }else{await tap(sheet.locator('[data-act=brief-back]'));await focus(n)}
   assert.deepEqual(issues,[])
  }
  assert.equal(writes.length,11);
  // Reload from the panel API. The receipt must reflect a real stored entry.
  await tap(gallery.locator('[data-dot="2"]'));await focus(2);
  await tap(gallery.locator('#brView'));
  await page.locator('.psSheet[data-pillar="2"] .iaHead').filter({hasText:'Logged earlier'}).waitFor();
  assert.equal(posts.length,12);
  // Leave the automatic walkthrough, do something real, then resume in place.
  await tap(page.locator('.psSheet [data-act=brief-back]'));await focus(2);
  await tap(gallery.locator('.galleryTour'));await tap(page.locator('#glExplore'));
  await tap(page.locator('#glideNext'));
  await tap(page.locator('#glideOpen').filter({hasText:'Find 45 min'}));
  const proposed=page.locator('.timePlanner .tpForm');
  await proposed.waitFor();
  assert.equal(await proposed.locator('[name=title]').inputValue(),'Focus time');
  assert.equal(await proposed.locator('select').inputValue(),'45');
  assert.match(await page.locator('.psContinue').evaluate(el=>el.parentNode.textContent),/Up next · Growth/);
  await tap(proposed.locator('[data-tp=cancel]'));await tap(page.locator('.psContinue'));
  await page.locator('#phone[data-glide=growth]').waitFor();
  await tap(page.locator('#glideNext'));
  await page.locator('#phone[data-glide=faith]').waitFor();
  for(let i=0;i<3;i++)await tap(page.locator('#glideNext'));
  await tap(page.locator('#glideOpen').filter({hasText:'Time'}));
  await page.locator('.timePlanner').waitFor();await tap(page.locator('.psContinue'));
  await page.locator('#phone[data-glide="people"]').waitFor();
  await tap(page.locator('#glideSkip'));
  assert.equal(posts.length,12);
  assert.deepEqual(issues,[]);
  console.log('PASS',width,'11 gallery tools, preview, correct folders, failed save, explicit retry, receipts and returning Health check-in')
 }catch(err){
  console.error(width,step,err.message,issues,(await page.locator('body').innerText({timeout:2000}).catch(()=>'')).slice(-1100));
  await shot('error').catch(()=>{});throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 if(!process.env.MS_PHONE_ONLY)await check(browser,false);
 await check(browser,true)
}finally{await browser.close()}
