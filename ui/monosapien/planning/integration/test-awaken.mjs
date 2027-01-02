// One local release, mocked profile and speaker hardware, actual browser audio decoder.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
const html=await readFile(process.argv[2]?join(process.argv[2],'Monosapiens-Connected.html'):new URL('../../../../server/hud/cockpit/index.html',import.meta.url));
const origin='https://first-impression.invalid',entry='/hud/cockpit/';
const pillars=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'].map((title,i)=>{
 const id=String(i+1).padStart(2,'0');
 return {id,title,folder:id+'-'+title.toLowerCase(),answered:0,total:2,parts:{card:0},pct:0}
});
const model={
 '/api/life':{person:{alias:'',timezone:'Asia/Singapore'},today:'2026-12-21',pillars,activity:[],voice:{eleven:false}},
 '/api/calendar':{events:[],connected:false},'/api/vault/people':{people:[]},
 '/api/chat/approvals':{approvals:[]},'/api/vault/tasks':{tasks:[],version:'t1'},
 '/api/vault/doc/current-season':{body:'',version:'s1'},'/api/vault/doc/north-star':{body:'',version:'n1'},
 '/api/chats':{chats:[],main:{id:'main',title:'Main'}},'/api/chats/main/messages':{messages:[]},
 '/api/entities':{entities:[]},'/api/vault/notes':{notes:[]},'/api/vault/projects':{projects:[]},'/api/pillars/measures':{}
};
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-background-networking','--mute-audio','--disable-webgl']});
try{
 for(const mode of ['basic','enhanced','silent','advance','type']){
  const small=mode==='silent'||mode==='advance';
  const page=await browser.newPage({viewport:small?{width:390,height:844}:{width:1280,height:800},
   reducedMotion:'no-preference',isMobile:small,hasTouch:small,serviceWorkers:'block'});
  const issues=[];
  page.on('pageerror',err=>issues.push(err.message));
  await page.routeWebSocket(/.*/,ws=>{issues.push('Unexpected voice socket');return ws.close()});
  await page.route('**/*',r=>{
   const req=r.request(),url=new URL(req.url()),path=url.pathname;
   if(req.method()==='GET'&&url.origin===origin){
    if(path===entry)return r.fulfill({body:html,contentType:'text/html;charset=utf-8'});
    if(path==='/favicon.ico')return r.fulfill({status:204});
    if(model[path])return r.fulfill({json:{ok:true,...model[path]},headers:{'X-Monosapiens-Pairing':'desktop'}})
   }
   issues.push(req.method()+' '+path);return r.abort()
  });
  await page.addInitScript(mode=>{
   if(mode==='silent')localStorage.setItem('ms.introduction.sound','off');
   const t=window.awakeTest={mic:0,starts:[],lines:[],frames:0};
   navigator.mediaDevices.getUserMedia=async()=>{t.mic++;throw Error('Unexpected microphone')};
   const system={name:'Basic',voiceURI:'basic',lang:'en-SG',localService:true,default:true};
   const voices=[system];
   if(mode==='enhanced')voices.push({...system,name:'Demo (Enhanced)',voiceURI:'better',default:false});
   window.SpeechSynthesisUtterance=class{constructor(text){this.text=text}};
   Object.defineProperty(window,'speechSynthesis',{value:Object.assign(new EventTarget(),{
    getVoices:()=>voices,cancel(){},speak(u){
     t.lines.push([u.text,u.voice.voiceURI]);u.onstart?.();setTimeout(()=>u.onend?.(),350)
    }
   })});
   const play=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){
    t.starts.push({offset:args[1],length:args[2],at:Math.round(performance.now()-t.tap)});
    return play.apply(this,args)
   };
   window.addEventListener('click',e=>{
    if(!e.target.closest?.('#arrivalNext'))return;
    t.tap=performance.now();
    requestAnimationFrame(function measure(){
     if(document.querySelector('#arrivalName')){t.ms=Math.round(performance.now()-t.tap);return}
     t.frames++;requestAnimationFrame(measure)
    })
   },true)
  },mode);
  // Atrium-ready vaults use Overview by default. Exercise the welcome explicitly.
  await page.goto(origin+entry+'?open=welcome');
  if(mode==='type'){
   await page.locator('#arrivalNext').waitFor();
   await page.keyboard.type('Should I hire a COO?');
   assert.equal(await page.locator('#dcInput').inputValue(),'Should I hire a COO?');
   assert.equal(await page.locator('#firstMeeting').count(),0);
   assert.equal(await page.evaluate(()=>window.awakeTest.mic),0);
   assert.deepEqual(issues,[]);
   console.log('PASS first key goes directly to the composer, no mic');
   await page.close();continue
  }
  await page.locator('#arrivalNext').click();
  if(mode==='advance')await page.locator('#arrivalForward').click();
  await page.locator('#arrivalName:focus').waitFor({timeout:7000});
  await page.waitForFunction(()=>window.awakeTest.ms!==undefined);
  await page.keyboard.type('Sam');
  assert.equal(await page.locator('#arrivalName').inputValue(),'Sam');
  if(!small)assert(await page.locator('#dcStage').evaluate(el=>el.clientWidth>innerWidth*.4),'The invitation squeezed the portrait');
  const t=await page.evaluate(()=>window.awakeTest);
  assert.equal(t.mic,0);
  assert(t.ms<6500);
  if(mode==='basic'){
   assert.equal(t.starts.length,1);
   assert.equal(t.starts[0].offset,13.32);
   assert.equal(t.starts[0].length,2.95);
   assert(t.starts[0].at<t.ms-1400,'Opening line started too late')
  }
  if(mode==='enhanced'||mode==='silent')assert.equal(t.starts.length,0);
  assert.deepEqual(t.lines,mode==='enhanced'?[['It’s good to finally meet you.','better']]:[]);
  assert.equal(await page.locator('#wakeFilm,.wakeContour,#wakeThread').count(),0);
  assert.deepEqual(issues,[]);
  console.log('PASS',mode,t.ms+' ms to profile, first keys preserved, no mic',t.starts);
  await page.close()
 }
}finally{await browser.close()}
