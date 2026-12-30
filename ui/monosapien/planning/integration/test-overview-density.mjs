// Exercise the shipped Overview with a synthetic busy day, never a real calendar.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://busy-day.invalid',entry='/hud/cockpit/';
const today='2026-12-23',zone='Asia/Singapore';
const date=time=>today+'T'+time+':00+08:00';
const pillars='Faith Identity Health Time People Learning Career Brand Work Finance Lifestyle Legacy'.split(' ').map((title,n)=>({
 title,id:String(n+1).padStart(2,'0'),answered:4,total:5,pct:80
}));
const api={
 '/api/life':{person:{alias:'Sam',timezone:zone},today,pillars,activity:[]},
 '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[],version:'v1'},
 '/api/vault/doc/current-season':{body:'Plan the launch.',version:'v1'},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},
 '/api/chats/main/messages':{messages:[]},'/api/entities':{entities:[]},'/api/vault/notes':{notes:[]}
};
const events=[
 ['09:00','Interview with Alex'],['09:00','Finance call'],['09:15','Design review'],
 ['09:45','Founder check-in'],['13:00','Lunch with the team'],
 ...Array.from({length:105},(_,i)=>['17:00','Parallel session '+i])
].map(([time,title],i)=>({id:'event-'+i,title,start:date(time),end:new Date(Date.parse(date(time))+900000).toISOString()}));
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']});
try{
 const issues=[];
 const page=await browser.newPage({viewport:{width:1800,height:940},serviceWorkers:'block',timezoneId:zone,reducedMotion:'reduce'});
 page.setDefaultTimeout(12000);
 page.on('pageerror',err=>issues.push(err.message));
 await page.routeWebSocket(/.*/,socket=>{issues.push('Unexpected socket');return socket.close()});
 await page.route('**/*',route=>{
  const request=route.request(),url=new URL(request.url());
  if(url.origin===origin&&request.method()==='GET'){
   const path=url.pathname;
   if(path===entry)return route.fulfill({body:html,contentType:'text/html;charset=utf-8'});
   if(path==='/favicon.ico')return route.fulfill({status:204});
   if(path==='/api/calendar')return route.fulfill({json:{ok:true,connected:true,events}});
   if(Object.hasOwn(api,path))return route.fulfill({headers:{'X-Monosapiens-Pairing':'desktop'},json:{ok:true,...api[path]}});
  }
  issues.push(request.method()+' '+url.pathname);return route.abort()
 });
 await page.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'));
 await page.clock.setFixedTime(new Date(date('07:00')));
 await page.goto(origin+entry);
 const points=page.locator('.cmPoint');
 const first=points.first();
 await first.waitFor();
 async function check(){
  const marks=await points.evaluateAll(buttons=>buttons.map(b=>{
   const {left,right}=b.getBoundingClientRect();
   return {left,right,name:b.getAttribute('aria-label')}
  }));
  assert.match(marks[0].name,/09:00.*3 events|09:00.*4 events/);
  assert.match(marks.at(-1).name,/105 events/);
  assert.equal(marks.reduce((total,mark)=>total+Number(mark.name.match(/(\d+) events/)?.[1]||1),0),events.length);
  for(let i=1;i<marks.length;i++)assert.ok(marks[i].left>=marks[i-1].right+2,'Overlapping markers '+JSON.stringify(marks));
  return marks.length
 }
 const wide=await check();
 const shot=async()=>{if(process.env.MS_MAC_SHOTS)await page.locator('#dcActivity').screenshot({path:join(process.env.MS_MAC_SHOTS,'overview-timeline-'+page.viewportSize().width+'.png')})};
 await shot();
 await first.focus();
 await page.setViewportSize({width:1000,height:740});
 await page.waitForFunction(n=>document.querySelectorAll('.cmPoint').length<n,wide);
 await check();
 assert.equal(await first.evaluate(b=>b===document.activeElement),true,'Resize lost keyboard focus');
 await shot();
 await page.keyboard.press('Enter');
 for(const event of events.slice(0,4))await page.locator('#timelinePanel').getByText(event.title,{exact:true}).waitFor();
 await page.locator('#dialog .sheetTop [data-act=close]').click();
 await page.setViewportSize({width:1800,height:940});
 await page.waitForFunction(n=>document.querySelectorAll('.cmPoint').length===n,wide);
 await check();
 await page.getByRole('button',{name:/13:00.*Lunch with the team/}).and(points).click();
 await page.locator('#sheetTitle').filter({hasText:'Lunch with the team'}).waitFor();
 assert.deepEqual(issues,[]);
 console.log('PASS Overview '+events.length+' events, grouping, keyboard, resizing and single-event detail')
}finally{await browser.close()}
