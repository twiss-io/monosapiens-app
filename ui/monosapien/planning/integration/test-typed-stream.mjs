// Mac release with an in-memory vault. A controllable ReadableStream exposes
// browser-visible chunks before completion without calling a real agent.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const html=await readFile(join(dir,'Monosapiens-Connected.html'));
const origin='https://typed.invalid',entry='/hud/cockpit/';
const api={
 '/api/life':{person:{alias:'Sam',timezone:'Asia/Singapore'},assistantName:'Mira',today:'2026-12-21',activity:[],
  pillars:Array.from({length:12},(_,n)=>({id:String(n+1).padStart(2,'0'),title:'Pillar',answered:3,total:3,pct:100}))},
 '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[]},
 '/api/chat/approvals':{approvals:[]},'/api/chats':{chats:[],main:{id:'main',title:'Main'}},
 '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/doc/current-season':{version:'s1',body:''}
};
const first='The first words',final=first+' are here.',legacy='This is an older server.',unfinished='These words were interrupted';
function fixture({first,final,legacy,unfinished}){
 localStorage.setItem('monosapiens.arrival.v1','seen');
 localStorage.setItem('ms.interaction.speak','off');
 const original=window.fetch.bind(window),messages=[];
 const state=window.probe={posts:[],polls:0,history:0};
 const json=body=>Response.json({ok:true,...body});
 document.addEventListener('click',e=>{
  if(e.target.closest('#dcSend,.mainComposer [type=submit]'))state.sent=performance.now()
 },true);
 window.fetch=async(url,opts)=>{
  const req=new Request(url,opts),{origin,pathname}=new URL(req.url);
  if(origin!==location.origin)return original(url,opts);
  if(pathname==='/api/vault/notes'&&state.sent&&!state.notes){
   state.notes=performance.now();
   await new Promise(resolve=>setTimeout(resolve,2200));
   state.waited=performance.now()-state.notes
  }
  if(pathname==='/api/chat/approvals'&&state.posts.length===1){
   const response=await original(url,opts);state.polls++;return response
  }
  if(pathname==='/api/chats/main/messages'&&req.method==='GET'){
   state.history++;return json({messages})
  }
  if(pathname!=='/api/chat'||req.method!=='POST')return original(url,opts);
  const latency=performance.now()-state.sent,body=await req.json();
  const n=state.posts.push({latency,body,accept:req.headers.get('accept')});
  const save=text=>messages.push({role:'user',content:body.input,via:'hud'},{role:'assistant',content:text,via:'hud'});
  if(n===2){save(legacy);return json({text:legacy})}
  if(n>3)throw Error('Unexpected retry');
  const stream=new ReadableStream({start(controller){
   const emit=item=>controller.enqueue(new TextEncoder().encode(JSON.stringify(item)+'\n'));
   emit({type:'delta',text:n===1?first+' ':unfinished});
   state.finish=()=>{
    if(n===1){save(final);emit({type:'done',result:{text:final}})}
    // On the third turn the server disconnects before the terminal record.
    controller.close()
   }
  }});
  return new Response(stream,{headers:{'Content-Type':'application/x-ndjson; charset=utf-8'}})
 }
}

async function exercise(browser,inline){
 const page=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce',serviceWorkers:'block'});
 const issues=[],mode=inline?'Chat':'Overview';
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>issues.push(e.message));
 await page.addInitScript(fixture,{first,final,legacy,unfinished});
 await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected socket');return ws.close()});
 await page.route('**/*',route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin&&req.method()==='GET'){
   if(path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
   if(path==='/favicon.ico')return route.fulfill({status:204});
   if(api[path])return route.fulfill({headers:{'X-Monosapiens-Pairing':'desktop'},json:{ok:true,...api[path]}})
  }
  issues.push(req.method()+' '+path);return route.abort()
 });
 const output=page.locator(inline?'.wfLog':'#sentence');
 const input=page.locator(inline?'.mainComposer textarea':'#dcInput');
 const send=async text=>{
  await input.fill(text);
  await page.locator(inline?'.mainComposer [type=submit]':'#dcSend').click()
 };
 const textOnce=async text=>{
  await output.filter({hasText:text}).waitFor();
  assert.equal((await output.innerText()).split(text).length-1,1,mode+' duplicate or missing '+text)
 };
 const ready=turn=>page.waitForFunction(({inline,turn})=>!document.querySelector('#dcInput').disabled&&
  (!inline||window.probe.history>turn),{inline,turn});
 const questions=['Could you suggest a book about astronomy?','Give me a shorter answer.','What else would you suggest?'];
 try{
  await page.goto(origin+entry+(inline?'?open=chat':''));
  await page.locator('#hello').filter({hasText:'Sam'}).waitFor({state:'attached'});
  await send(questions[0]);await textOnce(first);
  const latency=await page.evaluate(()=>window.probe.posts[0].latency);
  assert(latency<900,mode+' POST delayed by '+Math.round(latency)+' ms');
  await page.waitForFunction(()=>window.probe.waited>=2000&&window.probe.polls>0);
  await textOnce(first);
  assert(!(await output.innerText()).includes(final));
  await page.evaluate(()=>window.probe.finish());
  await ready(1);await textOnce(final);await textOnce(first);
  await send(questions[1]);await textOnce(legacy);await ready(2);await textOnce(legacy);
  await send(questions[2]);await textOnce(unfinished);
  await page.evaluate(()=>window.probe.finish());
  await ready(3);
  await page.waitForFunction(({selector,prompt})=>document.querySelector(selector).value===prompt,
   {selector:inline?'.mainComposer textarea':'#dcInput',prompt:questions[2]});
  assert(!(await output.innerText()).includes(unfinished),mode+' retained an unconfirmed reply');
  const posts=await page.evaluate(()=>window.probe.posts);
  assert.deepEqual(posts.map(p=>p.body),questions.map(input=>({input,conversation:'monosapiens-main',guidance:{version:1}})));
  assert(posts.every(p=>p.accept==='application/x-ndjson'));
  if(!inline){
   await page.locator('.dcProfile').click();
   await page.locator('.replySpeed summary').click();
   const speed=await page.locator('.replySpeed').innerText();
   assert.match(speed,/First words/);assert.match(speed,/Complete reply/);
   assert(!questions.some(text=>speed.includes(text)));
  }
  assert.deepEqual(issues,[]);
  console.log('PASS Mac',mode,Math.round(latency)+' ms to POST during slow notes scan, early preview survives approval poll, one final, JSON fallback, no retry')
 }catch(error){
  console.error(mode,issues,await page.evaluate(()=>JSON.stringify(window.probe)),(await page.locator('body').innerText()).slice(-390));throw error
 }finally{await page.close()}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--disable-gpu','--enable-unsafe-swiftshader']});
try{await exercise(browser,false);await exercise(browser,true)}finally{await browser.close()}
