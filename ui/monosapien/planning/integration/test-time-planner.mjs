// Test the shipped dashboard against an isolated Mac calendar and vault.
// A paired phone deliberately travels outside the profile's time zone.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://planner.invalid',entry='/hud/cockpit/';
const today='2026-12-23',tomorrow='2026-12-24',later='2026-12-25';
const now=new Date(today+'T09:15:00+08:00');
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const pillars=names.map((title,n)=>{
 const id=String(n+1).padStart(2,'0');
 return {title,id,folder:id+'-'+title.toLowerCase(),answered:4,total:5,pct:80,parts:{card:80}}
});
const api={
 '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},assistantName:'Mira',today,pillars,activity:[]},
 '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
 '/api/vault/doc/current-season':{body:'Keep evenings free.',version:'s1'},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},
 '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},
 '/api/pillars/04':{entities:[],links:[],numbers:{}},
 '/api/vault/pillars/04-time':{id:'04-time',version:'v1',goals:'Protect an hour each day to write.',notes:[]}
};
const prefs={'monosapiens.arrival.v1':'seen','ms.interaction.speak':'off','ms.interaction.quick':'off'};
const cookie={name:'__Host-ms-phone',value:'C'.repeat(43),domain:'planner.invalid',path:'/',secure:true,httpOnly:true,sameSite:'Strict',expires:-1};
const stamp=(date,time='00:00')=>new Date(date+'T'+time+':00+08:00').toISOString();
const meeting=(id,title,start,end,endDay=today)=>({id,title,start:stamp(today,start),end:stamp(endDay,end),all_day:false});
const meetings=[
 meeting('a','Studio stand-up','09:00','10:00'),
 meeting('b','Product review','09:30','10:30'),
 meeting('c','Lunch with Alex','12:15','13:15'),
 meeting('d','Design workshop','14:00','15:30'),
 meeting('e','Flight to Sydney','23:30','00:30',tomorrow),
 {id:'f',title:'Studio holiday',start:tomorrow,end:later,all_day:true}
];

async function check(browser,phone){
 const mode=phone?'paired phone':'desktop',issues=[],writes=[],reads=[];
 const viewport=phone?{width:390,height:844}:{width:1200,height:780};
 const events=meetings.slice();
 const page=await browser.newPage({
  viewport,isMobile:phone,hasTouch:phone,serviceWorkers:'block',
  reducedMotion:phone||!process.env.MS_MAC_SHOTS?'reduce':'no-preference',
  timezoneId:phone?'America/Los_Angeles':'Asia/Singapore',
  storageState:{cookies:phone?[cookie]:[],origins:[{origin,localStorage:Object.entries(prefs).map(([name,value])=>({name,value}))}]}
 });
 page.setDefaultTimeout(12000);
 page.on('pageerror',error=>issues.push(error.stack));
 page.on('dialog',async dialog=>{issues.push(dialog.message());await dialog.dismiss()});
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  const method=req.method();
  if(url.origin===origin){
   if(method==='GET'&&path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(method==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
   if(phone&&!(await req.headerValue('cookie'))?.includes(cookie.name+'='+cookie.value)){
    issues.push('Phone lost its paired session');return route.abort()
   }
   if(phone&&method==='POST'&&path==='/api/pairing/status'&&req.postData()==='{}'){
    return route.fulfill({json:{ok:true,required:true,status:'paired'}})
   }
   if(path==='/api/calendar'&&method==='GET'){
    const from=Date.parse(url.searchParams.get('start')),to=Date.parse(url.searchParams.get('end'));
    if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from){
     issues.push('Invalid calendar range '+url.search);return route.abort()
    }
    reads.push([from,to]);
    const connected=from!==Date.parse(stamp(later));
    const visible=events.filter(ev=>{
     const instant=value=>Date.parse(ev.all_day?stamp(value):value);
     return instant(ev.start)<to&&instant(ev.end)>from
    });
    return route.fulfill({json:{ok:true,connected,events:connected?visible:[]}})
   }
   if(path==='/api/calendar'&&method==='POST'){
    const event={...req.postDataJSON(),id:'added-'+writes.length};
    writes.push(event);events.push(event);
    return route.fulfill({json:{ok:true,id:event.id}})
   }
   if(method==='GET'&&Object.hasOwn(api,path)){
    const headers=path==='/api/life'?{'X-Monosapiens-Pairing':phone?'phone':'desktop'}:{};
    return route.fulfill({headers,json:{ok:true,...api[path]}})
   }
  }
  issues.push(method+' '+path);return route.abort()
 });
 const shot=async name=>{
  if(process.env.MS_MAC_SHOTS)await page.screenshot({path:join(process.env.MS_MAC_SHOTS,viewport.width+'-time-'+name+'.png')})
 };
 const tap=el=>phone?el.tap():el.click();
 const planner=page.locator('.psSheet[data-pillar="3"] .timePlanner');
 const grid=planner.locator('.tpGrid'),form=planner.locator('.tpForm');
 const event=title=>grid.locator('.tpEvent').filter({hasText:title});
 const pick=key=>tap(planner.locator('.dayPicker [data-pick="'+key+'"]'));
 const action=key=>planner.locator('[data-tp="'+key+'"]');
 const selected=day=>planner.locator('.dayPicker [data-day="'+day+'"][aria-pressed="true"]').waitFor();
 async function fits(el){
  const box=await el.boundingBox();
  assert(box&&box.width>0&&box.x>=-1&&box.x+box.width<=viewport.width+1,'Clipped control '+el+' '+JSON.stringify(box))
 }
 const fill=async(time,title)=>{
  await tap(action('new'));await form.waitFor();
  await form.locator('input[name=title]').fill(title);
  await form.locator('select[name=minutes]').selectOption('30');
  await form.locator('input[name=time]').fill(time);
  await form.locator('input[name=time]').blur();
  await fits(form);await fits(action('save'));await fits(action('cancel'))
 };
 try{
  await page.clock.setFixedTime(now);
  await page.goto(origin+entry);
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor();
  await page.locator('#dcInput').fill('Show my time blocks');
  await tap(page.locator('#dcSend'));
  await selected(today);
  await grid.locator('.tpNow').waitFor({state:'attached'});
  const early=event('Studio stand-up'),late=event('Product review');
  for(const row of [early,late,event('Lunch with Alex'),event('Flight to Sydney')])await row.waitFor();
  assert.doesNotMatch(await planner.innerText(),/Studio holiday/);
  await page.waitForTimeout(1100);
  await fits(planner);await fits(grid);await fits(action('new'));
  await fits(early);await fits(late);
  const a=await early.boundingBox(),b=await late.boundingBox();
  assert(a.y<b.y&&a.y+a.height>b.y,'Overlapping events lost their relative start times');
  assert(a.x+a.width<=b.x+2||b.x+b.width<=a.x+2,'Simultaneous events cover one another');
  assert.equal(await planner.evaluate(el=>el.scrollWidth>el.clientWidth+2),false,'Planner scrolls horizontally');
  await shot('day');
  await pick('next');await selected(tomorrow);
  await planner.getByText('Studio holiday',{exact:false}).first().waitFor();
  await event('Flight to Sydney').waitFor();
  assert.equal(await early.count(),0);
  assert.equal(await grid.locator('.tpNow:visible').count(),0);
  assert(reads.some(([a,b])=>a===Date.parse(stamp(tomorrow))&&b===Date.parse(stamp(later))),'Used device midnight instead of Singapore midnight');
  await pick('previous');await selected(today);await early.waitFor();
  assert.doesNotMatch(await planner.innerText(),/Studio holiday/);
  await fill('09:45','Conflicting review');
  await planner.getByText(/overlaps/i).first().waitFor();
  assert(await action('save').isDisabled(),'Conflict must disable booking');
  assert.deepEqual(writes,[]);
  await tap(action('cancel'));await form.waitFor({state:'hidden'});
  await fill('11:00','Write the launch brief');
  await planner.locator('[data-tp=save]:enabled').waitFor();
  assert.deepEqual(writes,[],'A draft was saved before approval');
  await tap(action('save'));
  await event('Write the launch brief').waitFor();
  assert.equal(writes.length,1);
  assert.equal(writes[0].title,'Write the launch brief');
  assert.equal(Date.parse(writes[0].start),Date.parse(stamp(today,'11:00')));
  assert.equal(Date.parse(writes[0].end),Date.parse(stamp(today,'11:30')));
  assert.equal(writes[0].all_day,false);
  await tap(planner.locator('.dayPicker [data-day="'+later+'"]'));await selected(later);
  await planner.getByText(/connect|unavailable|couldn.t/i).first().waitFor();
  assert.equal(await grid.locator('.tpEvent').count(),0,'Stale or invented events on a disconnected day');
  await fill('11:00','Offline block');
  await action('save').filter({hasText:/download|\.ics/i}).waitFor();
  await tap(action('cancel'));await form.waitFor({state:'hidden'});
  await pick('today');await selected(today);await event('Write the launch brief').waitFor();
  const tell=async line=>{const field=page.locator('.psAsk input');await field.fill(line);await field.press('Enter')};
  await tell('block 45 minutes for writing');await form.waitFor();
  assert.equal(await form.locator('[name=title]').inputValue(),'writing');
  await tell('move it to 3 pm');assert.equal(await form.locator('[name=time]').inputValue(),'15:00');
  await tell('cancel');await form.waitFor({state:'hidden'});
  assert.equal(writes.length,1,'Repeated, cancelled or offline booking');
  assert.deepEqual(issues,[]);
  console.log('PASS',mode,'Time from Overview, overlap lanes, overnight, all-day, date picker, conflicts, approval, refresh, offline fallback')
 }catch(err){
  console.error(mode,err.message,issues,(await page.locator('body').innerText({timeout:2400}).catch(()=>'')).slice(-1200));
  await shot('error').catch(()=>{});throw err
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 if(!process.env.MS_PHONE_ONLY)await check(browser,false);
 await check(browser,true)
}finally{await browser.close()}
