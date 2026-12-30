// Isolated real journal form with an in-memory vault. No account, voice or AI.
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
const root=fileURLToPath(new URL('../day/',import.meta.url));
const bundle=await build({configFile:false,root,publicDir:false,logLevel:'error',
 build:{write:false,target:'es2022',lib:{entry:'liveRecords.ts',name:'recordsLib',formats:['iife']}}});
const source=[bundle].flat()[0].output.find(f=>f.type==='chunk').code;
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio']});
try{
 const page=await browser.newPage({serviceWorkers:'block'});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{errors.push(r.request().url());return r.abort()});
 await page.setContent('<div id="dialog"></div>');
 await page.addScriptTag({content:source});
 await page.evaluate(()=>{
  const root=document.querySelector('#dialog'),day='2026-12-22',path='/api/vault/journal/'+day;
  const state=window.state={writes:[],unexpected:[],filed:[],ready:0,mode:'',body:'\nEarlier thought.\n',version:'a'};
  const button=(key,label)=>'<button data-act="'+key+'"><span>'+label+'</span></button>';
  window.confirm=()=>false;
  window.records=recordsLib.makeRecords({
   api:async(url,method='GET',payload)=>{
    if(method==='GET'){
     if(url==='/api/life')return {today:day};
     if(url==='/api/vault/journal')return {days:[day]};
     if(url===path)return {day,body:state.body,version:state.version}
    }
    if(url!==path||method!=='PUT'){state.unexpected.push(url);throw Error('Unexpected call')}
    state.writes.push(payload);
    if(state.mode==='hold')await new Promise(resolve=>state.resume=resolve);
    if(state.mode==='offline')throw Error('Offline');
    if(state.mode==='conflict'||payload.version!==state.version)throw Object.assign(Error('Conflict'),{status:409});
    state.body=payload.body;
    state.version+='1';
    return {ok:true,version:state.version}
   },
   show(title,html,tag,cls){root.innerHTML='<section class="sheet '+cls+'"><h2>'+title+'</h2>'+html+'</section>'},
   small:button,main:button,escape:s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;'),tone:s=>s,
   filed(label){state.filed.push(label);root.replaceChildren()},refresh(){},
   onReflectionReady(editor){
    state.ready++;
    window.editor=editor;
    editor.mount.innerHTML='<input name="reply" aria-label="Reflection reply">'
   }
  });
  window.openJournal=live=>{
   records.handle('rec-journal',live);
   return !!root.querySelector('.sheet.liveRecords.isReflection .reflectionTalk')
  }
 });
 const body=page.locator('.recHost textarea[name=body]'),save=page.locator('[data-act=rec-save]');
 const submit=async(input,status)=>{
  const result=await page.evaluate(line=>editor.submit(line),input);
  assert.equal(result.status,status,input+' → '+result.reply);
  assert(!result.reply.includes('private'),'No journal text in spoken status');
  return result.reply
 };
 const writes=()=>page.evaluate(()=>state.writes),dirty=()=>page.evaluate(()=>records.unsaved());
 assert.equal(await page.evaluate(()=>openJournal(false)),false);
 await body.waitFor();
 assert(await page.evaluate(()=>!records.reflection()&&!state.ready));
 assert(await page.evaluate(()=>openJournal(true)),'Mount is present before requests complete');
 await page.locator('.reflectionTalk input').waitFor();
 assert(await page.evaluate(()=>editor===records.reflection()&&editor.active()&&editor.prompt&&state.ready===1));
 const original=await body.inputValue();
 assert.equal(original,'\nEarlier thought.\n');
 await submit('Undo that.','blocked');
 await submit('Save this reflection.','blocked');
 assert(!await dirty()&&await save.isDisabled());
 await submit('A private win.','draft');
 assert.equal(await body.inputValue(),original+'\nA private win.');
 assert(await dirty()&&await save.isEnabled());
 await submit('That felt easy.','draft');
 await submit('Change that to: That felt hard.','draft');
 assert.equal(await body.inputValue(),original+'\nA private win.\n\nThat felt hard.');
 await submit('Undo the last spoken addition.','draft');
 assert.equal(await body.inputValue(),original+'\nA private win.');
 await submit('Scratch that.','draft');
 assert(!await dirty()&&await save.isDisabled());
 await submit('My private thought.','draft');
 const edited=original+'\nMy private revision.';
 await body.fill(edited);
 for(const text of ['Change that to lost','Undo','Do not save this reflection.','Save this reflection only if I approve.','Yes.'])
  await submit(text,'blocked');
 assert.equal(await body.inputValue(),edited);
 await submit('<private> is literal.','draft');
 const draft=edited+'\n\n<private> is literal.';
 assert.equal(await body.inputValue(),draft);
 assert.deepEqual(await writes(),[]);
 assert.equal(await page.evaluate(()=>records.canLeave()),false);
 await page.evaluate(()=>{state.mode='hold';window.pending=editor.submit('Please save this reflection.')});
 assert(await dirty()&&await save.isDisabled()&&await body.isDisabled());
 await submit('Save this reflection','blocked');
 await submit('Add something else.','blocked');
 assert.equal(await page.evaluate(()=>records.canLeave()),false);
 assert.equal(await page.evaluate(async()=>{state.resume();return (await pending).status}),'saved');
 assert.deepEqual(await writes(),[{body:draft,version:'a'}]);
 assert(!await dirty()&&await save.isDisabled()&&await body.isEnabled());
 assert.equal(await page.locator('.recMsg').innerText(),'');
 assert(await page.evaluate(()=>editor===records.reflection()&&editor.active()&&state.ready===1&&!state.filed.length));
 await submit('Undo','blocked');
 await submit('Save my reflection.','blocked');
 await submit('Another thought.','draft');
 await page.evaluate(()=>state.mode='offline');
 await submit('Save this reflection','blocked');
 assert(await dirty()&&await save.isEnabled());
 assert.equal((await writes())[1].version,'a1');
 await page.evaluate(()=>state.mode='conflict');
 assert.match(await submit('Save this reflection','blocked'),/elsewhere/);
 assert(await dirty()&&await save.isDisabled());
 await submit('Save this reflection','blocked');
 assert.equal((await writes()).length,3);
 assert.equal(await body.inputValue(),draft+'\n\nAnother thought.');
 assert.match(await page.locator('.recMsg').innerText(),/changed elsewhere/);
 await page.evaluate(()=>{window.resumeDraft=records.holdJournal();document.querySelector('#dialog').replaceChildren()});
 await submit('Save this reflection','closed');
 await page.evaluate(()=>resumeDraft());
 await body.waitFor();
 assert.equal(await body.inputValue(),draft+'\n\nAnother thought.');
 assert(await dirty()&&await page.evaluate(()=>!records.reflection()&&!editor.active()));
 await submit('An old transcript','closed');
 await page.evaluate(()=>{state.mode='';records.handle('rec-save')});
 await body.waitFor({state:'detached'});
 assert.deepEqual((await writes())[3],{body:draft+'\n\nAnother thought.',version:'a1'});
 assert(await page.evaluate(()=>state.filed.length===1&&!state.unexpected.length));
 assert.deepEqual(errors,[]);
 console.log('PASS reflection editor, manual revisions, undo, private draft, explicit save, conflicts, recovery and stale turns')
}finally{await browser.close()}
