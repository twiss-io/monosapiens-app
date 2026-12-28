// A synthetic vault, no microphone, no account, no network. Exercise both
// text and voice at the shared composer's callback boundary.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const day=new URL('../day/',import.meta.url);
const bundle=await build({configFile:false,logLevel:'error',publicDir:false,root:fileURLToPath(day),
 build:{write:false,target:'es2021',lib:{entry:'pillarDraft.ts',name:'drafts',formats:['iife']}}});
const source=[bundle].flat()[0].output.find(f=>f.type==='chunk').code;
const styles=await Promise.all(['ui','desktop','guidedTour'].map(name=>readFile(new URL(name+'.css',day),'utf8')));
const names='Faith Identity Health Time People Learning Career Brand Work Finance Lifestyle Legacy'.split(' ');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{
 const page=await browser.newPage({reducedMotion:'reduce',serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>route.abort());
 await page.setContent('<div id="phone" style="height:100vh;width:100vw;position:relative"><div id="dialog"></div></div>');
 await page.addStyleTag({content:styles.join('\n')});
 await page.addScriptTag({content:source});
 const parse=text=>page.evaluate(s=>drafts.pillarIntent(s),text);
 for(const [index,name] of names.entries()){
  for(const text of ['My '+name+' goal is to learn French.','Set my '+name+' goal to learn French','Please put learn French in my '+name+' goals.']){
   assert.deepEqual(await parse(text),{index,goal:'learn French'},text)
  }
 }
 assert.deepEqual(await parse('Can you please put read before bed in my Faith goals?'),{index:0,goal:'read before bed'});
 assert.deepEqual(await parse('My Learning and Development goal is to learn French.'),{index:5,goal:'learn French'});
 for(const text of ['My learning goal is not to travel','What is my learning goal?','My journal says my faith goal is to read.',
  'Do not set my Work goal to finish early','Add a journal entry to my Learning goals','My Health goal is to go running?','Never save this in my Time goals',
  'My Brand goal is to post and save it','My learning goal is to read. Don’t save this.','My Identity goal is to','Add this to my People goals',
  'My Work goal is to code\nwhy: overwrite','Set my Unknown goal to coffee','My finance goal is to save • other','Set my health goal to run and my work goal to ship']){
  assert.equal(await parse(text),null,text)
 }
 await page.evaluate(names=>{
  window.pictures={signatures:names.map(()=> 'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22/>')};
  window.openDraft=(index,mode='',goal='learn French')=>{
   window.dispose?.();
   const name=names[index],id=String(index+1).padStart(2,'0')+'-'+name.toLowerCase();
   const state=window.state={id,mode,writes:[],reads:[],spoken:[],handled:[],routes:[],refresh:0,closed:0,stopped:0};
   const record=state.record={id,version:'a',goals:'Earlier goal',why:'Context',current_state:'Now',
    onboarding:[{q:'Your plan?',a:'Practice'}],onboarding_version:'1'};
   const api=async(path,method='GET',data)=>{
    state.reads.push(path);
    if(path!=='/api/vault/pillars/'+id)throw Error('wrong pillar');
    if(method==='GET'){
     if(state.mode==='offline')throw Error('Unreachable');
     return structuredClone(record)
    }
    state.writes.push({path,method,data});
    if(state.mode==='conflict'){record.version='b';record.goals='From another device';throw Error('Version conflict')}
    if(state.mode==='hold')await new Promise(resolve=>state.release=resolve);
    record.goals=data.goals;record.version='c';
    if(state.mode==='lost')throw Error('Lost response');
    if(state.mode==='mismatch')record.why='Changed elsewhere';
    return {ok:true,version:'c'}
   };
   window.dispose=drafts.pillarDraft(index,goal,{api,spoken:true,fig:{react(){},typing(){}},
    escape:s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    show(title,body,label,cls){
     document.getElementById('dialog').innerHTML='<section class="sheet '+cls+'"><div class="sheetTop">'+label+'<button data-act="close">Close</button></div><h2 id="sheetTitle">'+title+'</h2>'+body+'</section>'
    },
    handle:key=>{
     state.handled.push(key);
     if(state.mode!=='blocked')document.getElementById('dialog').innerHTML='<section class="psSheet psSpace" data-pillar="'+index+'"><div class="lsBody"></div></section>'
    },close:()=>state.closed++,refresh:()=>state.refresh++,
    route:(text,voice,index)=>{state.routes.push([text,voice,index]);return true},
    connect(root,receive){
     state.receive=receive;
     root.innerHTML='<form class="guideEntry"><input><button type="button">Mic</button></form>';
     root.firstChild.onsubmit=e=>{e.preventDefault();const input=e.target.firstChild,line=input.value;input.value='';receive(line,false)};
     return {cancel(){},read:t=>state.spoken.push(t),stop:()=>state.stopped++,listen(){}}
    }
   })
  }
 },names);
 const setup=(index,mode,goal)=>page.evaluate(a=>openDraft(...a),[index,mode??'',goal??'learn French']);
 const say=text=>page.evaluate(t=>state.receive(t,true),text);
 const saved=()=>page.evaluate(()=>state.writes);
 const field=page.locator('[name=pillarGoal]');
 const button=key=>page.locator('[data-draft='+key+']');
 for(const [index,name] of names.entries()){
  const width=[1280,390,320][index%3];
  await page.setViewportSize({width,height:width===1280?800:730});
  await page.evaluate(w=>document.body.classList.toggle('cockpit',w>980),width);
  await setup(index);
  assert.ok(await page.locator('.pillarDraft[data-unsaved]').count());
  assert.equal(await field.inputValue(),'learn French');
  assert.ok(await page.locator('.pillarDraft').evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1));
  await say('Do not save it');await say('save it?');await say('save it and add another');
  await say('Change it to practise every Friday.');
  assert.equal(await field.inputValue(),'practise every Friday');
  assert.deepEqual(await saved(),[]);
  await say('Yes, save it.');await say('Save it');
  const data={version:'a',goals:'Earlier goal • practise every Friday'};
  assert.deepEqual(await saved(),[{path:'/api/vault/pillars/'+String(index+1).padStart(2,'0')+'-'+name.toLowerCase(),method:'PUT',data}]);
  assert.equal(await page.locator('[data-unsaved]').count(),0);
  assert.equal(await page.evaluate(()=>state.refresh),1);
  assert.deepEqual(await page.evaluate(()=>state.handled),['pillar-'+index]);
  const receipt=page.locator('.psSheet[data-pillar="'+index+'"] .psGoalSaved');
  assert.match(await receipt.innerText(),new RegExp('Saved in '+name));
  assert.equal(await receipt.locator('strong').textContent(),'practise every Friday');
  assert.equal(await page.locator('.pillarDraft').count(),0)
 }
 await setup(5,'','</textarea><button id="injected">oops</button>');
 assert.equal(await page.locator('#injected').count(),0);
 await field.fill('Read for five minutes');
 const chat=page.locator('.pdChat input');
 await chat.fill('Change it to read for ten minutes');
 assert.equal(await button('save').isDisabled(),true);
 await chat.press('Enter');
 assert.equal(await field.inputValue(),'read for ten minutes');
 await button('save').click();
 assert.equal((await saved())[0].data.goals,'Earlier goal • read for ten minutes');
 assert.equal(await page.locator('.psGoalSaved strong').textContent(),'read for ten minutes');
 assert.deepEqual(await page.evaluate(()=>state.handled),['pillar-5']);
 await setup(4,'offline');await say('Save it');
 assert.deepEqual(await saved(),[]);assert.ok(await button('reload').isVisible());
 await say('Go back');assert.equal(await page.evaluate(()=>state.closed),0);
 await say('Discard draft');assert.equal(await page.evaluate(()=>state.closed),1);
 await setup(3,'','Earlier goal.');await say('Save it');
 assert.deepEqual(await saved(),[]);assert.match(await page.locator('.psGoalSaved').innerText(),/Already in Time/);
 for(const mode of ['conflict','mismatch']){
  await setup(3,mode);await say('Save it');await say('Save it');
  assert.equal((await saved()).length,1);assert.equal(await page.evaluate(()=>state.refresh),0);
  assert.deepEqual(await page.evaluate(()=>state.handled),[]);
  assert.ok(await button('reload').isVisible());
  await page.evaluate(()=>state.mode='');
  await say('Check again');assert.equal((await saved()).length,1);
  await say('Save it');
  if(mode==='conflict')assert.deepEqual((await saved())[1].data,{version:'b',goals:'From another device • learn French'});
  else assert.equal((await saved()).length,1)
 }
 await setup(0,'lost');await say('Save to Work');assert.deepEqual(await saved(),[]);await say('Save to Faith');
 assert.ok(await page.locator('.psGoalSaved').isVisible());assert.equal((await saved()).length,1);
 await setup(0,'blocked');await say('Save it');
 assert.ok(await button('open').isVisible());
 await say('Open my day');assert.deepEqual(await page.evaluate(()=>state.routes),[['Open my day',true,0]]);
 await page.evaluate(()=>state.mode='');await button('open').click();
 assert.equal((await saved()).length,1);
 await setup(0,'hold');await say('Save it');await say('Save it');await say('Go back');
 assert.equal((await saved()).length,1);assert.equal(await page.evaluate(()=>state.closed),0);
 assert.ok(await page.locator('.pillarDraft[aria-busy=true]').count());
 await page.evaluate(()=>{dispose();state.release()});
 assert.equal(await page.evaluate(()=>state.refresh),0);assert.equal(await page.evaluate(()=>state.stopped),1);
 assert.deepEqual(errors,[]);
 console.log('Passed 12-pillar intent, review and editing, scoped saves, stale and lost replies, mobile + desktop, disposal.')
}finally{await browser.close()}
