// Assemble the actual dashboard and command parser in memory with an
// isolated vault. No live endpoint, packaged release or profile is needed.
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
const file=name=>fileURLToPath(new URL(name,import.meta.url));
const entry=file('../day/virtual-layouts.ts').replaceAll('\\','/');
const bundle=await build({configFile:false,publicDir:false,logLevel:'error',root:file('../day/'),
 resolve:{alias:{three:file('../../cockpit/node_modules/three').replaceAll('\\','/')}},
 plugins:[{name:'layout-test',resolveId(id){if(id.replaceAll('\\','/')===entry)return entry},load(id){if(id===entry)return [
  'export * from "./pillarLayout.ts";','export {names} from "./craft.ts";','export {signatureStudio} from "./signature.ts";'
 ].join('\n')}}],
 build:{write:false,lib:{name:'Pillars',entry,formats:['iife']}}});
const js=[bundle].flat()[0].output.find(o=>o.type==='chunk').code;
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
 const page=await browser.newPage({viewport:{width:390,height:840},reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>r.request().url()==='https://layout.invalid/'?
  r.fulfill({status:200,contentType:'text/html',body:'<body><main id="dialog"></main></body>'}):r.abort());
 await page.goto('https://layout.invalid/');
 await page.addScriptTag({content:js});
 await page.addStyleTag({content:readFileSync(file('../day/signature.css'),'utf8')});
 const parse=(text,index)=>page.evaluate(([text,n])=>Pillars.layoutIntent(text,n),[text,index]);
 for(const [text,index,mode] of [
  ['Put goals first in Career',6,'goals'],['change the Career layout to activity first',6,'activity'],
  ['restore the Health layout',2,'default'],['Could you put my goals at the top in Brand?',7,'goals'],
  ['Switch the layout for People to activity first',4,'activity'],['Reset my Work layout',8,'default'],
  ['In Faith, show goals first',0,'goals']
 ])assert.deepEqual(await parse(text),{index,mode},text);
 assert.deepEqual(await parse('show goals first',0),{index:0,mode:'goals'});
 assert.equal(await parse('show goals first'),null);
 for(const text of ['Show my goals','I put my goals first in Career','What if I put goals first in Health?',
  "Don't show goals first",'Show goals first in Health and Career','Show goals first in Travel','Restore Health',
  'Show goals first thing tomorrow','My career goals come first'])assert.equal(await parse(text,3),null,text);
 await page.evaluate(()=>{
  window.pictures={signatures:Array(12).fill('')};
  const {signatureStudio,configurePillarLayouts}=Pillars;
  const person={id:'first-person',alias:'Pat',timezone:'Asia/Singapore'};
  configurePillarLayouts(person);
  const make=signatureStudio({
   api:async path=>{
    if(path.startsWith('/api/vault/pillars/'))return {goals:'Cross the bridge',notes:[{title:'Morning walk',id:'rec'}]};
    if(path.startsWith('/api/pillars/'))return {entities:[],links:[],numbers:{}};
    return {body:'',projects:[]};
   },life:()=>({person}),pInfo:()=>({pct:0}),escape:String,item:(key,label)=>'<button data-act="'+key+'">'+label+'</button>',key:()=>'key',recLink:()=>'',pRow:()=>'',small:()=>'',hud:()=>'',
   btn:(key,label,cls)=>'<button data-act="'+key+'" class="'+cls+'">'+label+'</button>',
   open:label=>{
    document.getElementById('dialog').innerHTML='<div class="sheet"><div class="sheetTop"><i class="eyebrow"></i><i class="disc"></i></div><h2>'+label+'</h2><a class="link"></a><div class="lsView"></div></div>';
    return document.querySelector('.lsView');
   },
   draw:(root,read,render)=>{window.pending=read().then(value=>{root.innerHTML=render(value)})}
  });
  window.openPillar=make.pillar;
 });
 const first=()=>page.locator('.psLayouts + *').evaluate(el=>el.classList[0]);
 const chosen=()=>page.locator('.psLayouts [aria-pressed="true"]').getAttribute('data-layout-mode');
 const switchTo=mode=>page.locator('.psLayouts [data-layout-mode="'+mode+'"]').click({timeout:2000});
 const open=async n=>{
  await page.evaluate(i=>{window.openPillar(i);return window.pending},n);
  if(errors.length)throw Error(errors.join('\n'));
  await page.waitForSelector('.psView[data-layout]',{timeout:1500});
 };
 for(let n=0;n<12;n++){
  await open(n);
  assert.equal(await chosen(),'default');
  assert.equal(await first(),'psFocus');
  const instrument=await page.locator('.psFocus').elementHandle();
  await switchTo('goals');
  assert.equal(await first(),'psGoal');
  assert.match(await page.locator('.psGoal').innerText(),/Cross the bridge/i);
  await switchTo('activity');
  assert.equal(await first(),'psActivity');
  assert.match(await page.locator('.psActivity').innerText(),/Morning walk/);
  assert.equal(await instrument.evaluate(el=>el.isConnected),true);
  await page.evaluate(i=>Pillars.setPillarLayout(i,i%2?'activity':'goals'),n);
  assert.equal(await chosen(),n%2?'activity':'goals');
 }
 assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes('first-person')),false);
 await page.evaluate(()=>Pillars.configurePillarLayouts({id:'second-person',alias:'Pat'}));
 await open(6);assert.equal(await chosen(),'default');
 await page.evaluate(()=>Pillars.configurePillarLayouts({id:'first-person',alias:'Renamed'}));
 for(let n=0;n<12;n++){
  await open(n);
  assert.equal(await chosen(),n%2?'activity':'goals');
  await switchTo('default');
  assert.equal(await first(),'psFocus');
 }
 assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('ms.pillarLayout.')).length),0);
 assert.deepEqual(errors,[]);
 console.log('PASS all twelve live dashboards · gesture and command layouts · persistence · reset · profile isolation');
}finally{await browser.close()}
