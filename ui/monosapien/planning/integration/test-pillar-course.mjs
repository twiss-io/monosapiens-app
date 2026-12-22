// Packaged native UI exercised against an isolated, synthetic vault. No live requests.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';

const dir=process.argv[2]||fileURLToPath(new URL('../release-review/',import.meta.url));
const host='https://course.invalid',day='2026-12-21',timezone='Asia/Singapore';
const pillarsPath='/api/vault/pillars',profilePath='/api/vault/doc/profile';
const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
const titles=['Faith & Inner Compass','Identity & Life Vision','Health & Longevity','Time & Energy',
 'People & Relationships','Learning & Development','Career & Profession','Branding & Authority',
 'Work & Opportunity','Finance & Wealth','Lifestyle & Fulfilment','Legacy & Stewardship'];
const number=n=>String(n+1).padStart(2,'0');
const ordinals=['first','second','third','fourth','fifth'];
function vault(){
 const profile={body:'Preserve my profile notes.',version:'profile-1',meta:{alias:'Jeremy',focus:titles[0],timezone}};
 const pillars=names.map((name,n)=>({
  id:number(n)+'-'+name.toLowerCase(),title:titles[n],version:'card-1',onboarding_version:'answers-1',
  body:'Keep this note intact.',goals:'A little more space each week',why:'I want time to think.',current_state:'I have a busy week.',
  notes:[],onboarding:ordinals.map(label=>({q:'What is your '+label+' priority for '+name.toLowerCase()+'?',a:'',options:[],example:''}))
 }));
 pillars[0].onboarding=[
  {q:'Do you practise a religion or faith? Which one?',options:['Christianity','Islam','Buddhism','Hinduism','Judaism','Sikhism','Taoism','Spiritual, not religious','None','Other'],example:'I meditate on Sunday evenings.'},
  {q:'What do you believe in that guides your hardest decisions?',example:'Family comes first.'},
  {q:'Which practices keep you grounded?',example:'A quiet moment before work.'},
  {q:'What would you never compromise, even for money or success?',example:'Being honest with my friends.'},
  {q:'Who or what holds you accountable to your values?',example:'My weekly reflection.'}
 ].map(q=>({a:'',options:[],...q}));
 const answers=p=>p.onboarding.map(q=>q.a);
 const progress=p=>{
  const answered=answers(p).filter(Boolean).length,total=p.onboarding.length;
  return {answered,total,pct:Math.round(40*answered/total)}
 };
 function read(path){
  if(path==='/api/life')return {person:profile.meta,today:day,activity:[],pillars:pillars.map((p,n)=>({
   id:number(n),folder:p.id,title:p.title,...progress(p)
  }))};
  if(path===profilePath)return profile;
  if(path===pillarsPath)return {pillars:pillars.map(p=>({id:p.id,title:p.title,...progress(p)}))};
  if(path==='/api/onboarding/questions')return {questions:pillars.flatMap(p=>
   p.onboarding.map(({q,a,example,options})=>({pillar:p.id,q,answered:!!a,example,options})))};
  const pillar=pillars.find(p=>pillarsPath+'/'+p.id===path);
  if(pillar)return {...pillar,...progress(pillar)};
  return {
   '/api/calendar':{source:'windows-local',events:[],connected:true},'/api/chat/approvals':{approvals:[]},
   '/api/vault/people':{people:[]},'/api/vault/tasks':{tasks:[],version:'tasks-1'},
   '/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
   '/api/vault/notes':{notes:[]},'/api/entities':{entities:[]}
  }[path]
 }
 return {read,profile,pillars,answers}
}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu','--mute-audio','--enable-unsafe-swiftshader']});
try{
 for(const [width,height] of [[1338,870],[390,844],[320,650],[844,390],[568,320]]){
  const remote=width<500||height<500,entry=remote?'/':'/hud/cockpit/';
  const html=await readFile(join(dir,'Monosapiens-'+(remote?'Remote':'Connected')+'.html'));
  const page=await browser.newPage({viewport:{width,height},isMobile:remote,hasTouch:remote,
   reducedMotion:'reduce',timezoneId:timezone,serviceWorkers:'block'});
  page.setDefaultTimeout(8000);
  const errors=[],writes=[],coaching=[];
  const {read,profile,pillars,answers}=vault(),faith=pillars[0];
  const original=structuredClone(faith);
  page.on('pageerror',e=>errors.push(e.message));
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');return ws.close()});
  await page.clock.setFixedTime(new Date(day+'T09:00:00+08:00'));
  await page.addInitScript(remote=>{
   window.monosapiensNative=true;
   if(remote)window.trialFetch=window.fetch.bind(window);
   localStorage.setItem('monosapiens.arrival.v1','seen');
   localStorage.setItem('ms.interaction.speak','off');
  },remote);
  await page.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),path=url.pathname,method=req.method();
   const headers={'X-Monosapiens-Native':'windows'};
   if(!remote&&path==='/api/life')headers['X-Monosapien-Settings']='local';
   const ok=data=>route.fulfill({headers,json:{ok:true,...data}});
   if(url.origin===host){
    if(method==='GET'&&path===entry)return route.fulfill({contentType:'text/html;charset=utf-8',body:html});
    if(method==='GET'&&path==='/favicon.ico')return route.fulfill({status:204});
    if(method==='GET'){
     const response=read(path);
     if(response)return ok(response)
    }
    if(method==='POST'&&path==='/api/chats')return ok({id:'explore1'});
    if(method==='POST'&&path==='/api/chats/explore1/send'){
     coaching.push(req.postDataJSON().input);
     return ok({text:'That evening sounds important. What makes it special?\nDRAFT=I take a walk with my family.'})
    }
    if(method==='PUT'&&path===pillarsPath+'/'+faith.id){
     const body=req.postDataJSON();
     if(body.version!==faith.version||body.answers&&body.onboarding_version!==faith.onboarding_version){
      errors.push('Stale card or onboarding version');
      return route.fulfill({status:409,headers,json:{ok:false,error:'This entry changed.'}})
     }
     writes.push(body);
     if(body.answers){
      if(body.answers.length!==faith.onboarding.length||body.answers.some(v=>typeof v!=='string')){
       errors.push('Expected the full list of string answers');return route.abort()
      }
      faith.onboarding.forEach((q,i)=>q.a=body.answers[i]);
      faith.onboarding_version='answers-'+(writes.length+1)
     }
     for(const key of ['why','goals','current_state'])if(key in body)faith[key]=body[key];
     faith.version='card-'+(writes.length+1);
     return ok({version:faith.version})
    }
   }
   errors.push('Unexpected '+method+' '+path);return route.abort()
  });
  const room=page.locator('#dialog .journeySheet .jr');
  const turn=id=>page.locator('#dialog .jr[data-turn="'+id+'"]').waitFor();
  const action=id=>room.locator('[data-j="'+id+'"]');
  const answer=room.locator('.jrComposer textarea[name=answer]');
  const question=async n=>{
   await turn('course-question');
   await room.locator('.jrTurn h3').filter({hasText:n===0?"Is there a faith or belief":original.onboarding[n].q}).waitFor();
   await answer.waitFor();
   if(!remote)assert(await answer.evaluate(node=>node===document.activeElement),'Keep desktop typing active after a save');
   assert.equal(await answer.getAttribute('aria-describedby'),'jrQuestion')
  };
  const send=async value=>{
   await answer.fill(value);
   await action('send').click()
  };
  const snapshot=async stage=>{
   assert.deepEqual(errors,[]);
   assert(await room.evaluate(n=>[n,n.querySelector('.jrScroll'),n.querySelector('.jrConversation')].every(v=>{
    const r=v.getBoundingClientRect();
    return r.width>0&&r.left>=-2&&r.right<=innerWidth+2&&v.scrollWidth<=v.clientWidth+2
   })),'Course content clipped at '+stage+' '+width);
   if(await answer.isVisible()){
    const pos=await action('send').boundingBox();
    assert(pos&&pos.y>=0&&pos.y+pos.height<=height+2,'Send answer must remain in view')
   }
   await page.screenshot({path:join(dir,'course-'+stage+'-'+width+'.png'),animations:'disabled'})
  };
  await page.goto(host+entry+'?open=meet');
  await turn('invitation');
  await page.evaluate(()=>document.fonts.ready);
  await snapshot('invitation');
  await action('chapters').click();
  await turn('course');
  await action('start-course').waitFor();
  await page.evaluate(()=>document.fonts.ready);
  const chapters=room.locator('.jrChapters .jrChapter');
  const progress=room.locator('.jrCourseProgress > span').first();
  const bar=room.locator('.jrCourseBar > i');
  assert.equal(await chapters.count(),12);
  assert.equal(await action('chapter-1').getAttribute('data-status'),'next');
  const initial=await progress.innerText();
  const emptyBar=await bar.evaluate(n=>n.style.width);
  await snapshot('start');
  await action('start-course').click();
  await turn('course-question');
  await room.locator('.jrTurn h3').filter({hasText:pillars[1].onboarding[0].q}).waitFor();
  await action('discuss').click();
  await turn('conversation');
  assert.equal(coaching.length,0);
  await send('That family walk in the evening.');
  await action('use').waitFor();
  assert.equal(writes.length,0);
  assert(!coaching[0].includes(original.goals));
  await snapshot('talk');
  const followUp='I have one more thought.';
  await answer.fill(followUp);
  page.once('dialog',async d=>d.dismiss());
  await action('use').click();
  assert.equal(await answer.inputValue(),followUp,'Review cannot throw away a follow-up in progress');
  await answer.fill('');
  await action('use').click();
  assert.equal(await answer.inputValue(),'I take a walk with my family.');
  await answer.fill('');
  await action('chapters').click();
  await action('chapter-0').click();
  await question(0);
  assert.equal(await room.locator('.jrLast').count(),0,'Previous chapter answers must stay out of the new chapter');
  await action('history').click();
  assert((await room.locator('.jrHistory').innerText()).includes('family walk'),'History keeps earlier chapters available on request');
  await action('resume').click();
  assert.equal(await answer.inputValue(),'');
  assert(await action('send').isDisabled());
  await snapshot('question');
  if(remote){
   // Mobile emulation alone does not open a software keyboard. Reproduce
   // the visual viewport shrink while the layout viewport stays unchanged.
   const visibleHeight=Math.round(height*(height<500?0.44:0.56));
   await answer.fill('A few words about my week and how I spend each morning. '.repeat(5));
   await page.evaluate(h=>{
    Object.defineProperty(visualViewport,'height',{configurable:true,value:h});
    visualViewport.dispatchEvent(new Event('resize'))
   },visibleHeight);
   const box=await action('send').boundingBox();
   assert(box&&box.y>=0&&box.y+box.height<=visibleHeight,'Send must stay above the keyboard at '+width);
   assert(await room.locator('.jrScroll').evaluate(n=>n.clientHeight>=40),'Question must remain readable');
   await action('send').click({trial:true});
   await page.evaluate(()=>{
    delete visualViewport.height;
    visualViewport.dispatchEvent(new Event('resize'))
   });
   assert.equal(await room.locator('.jrBottom .jrLinks [data-j=skip]').count(),1);
   assert.equal(writes.length,0)
  }
  const draft='My own answer is still in progress.';
  const privacy=room.locator('[data-j^=option-]').filter({hasText:/^Prefer not to say$/});
  await answer.fill(draft);
  const prompts=[];
  page.once('dialog',async d=>{prompts.push(d.message());await d.dismiss()});
  await privacy.click();
  assert.equal(await answer.inputValue(),draft,'Cancel preserves my draft');
  page.once('dialog',async d=>{prompts.push(d.message());await d.accept()});
  await privacy.click();
  assert.equal(await answer.inputValue(),'Prefer not to say');
  assert.equal(await privacy.getAttribute('aria-pressed'),'true');
  if(remote)assert(await answer.evaluate(node=>node!==document.activeElement),'Choosing an answer must not pop up the keyboard');
  assert.equal(prompts.length,2);
  assert.equal(writes.length,0);
  await room.locator('[data-j^=option-]').filter({hasText:/^None$/}).click();
  assert.equal(await answer.inputValue(),'None');
  assert.equal(await privacy.getAttribute('aria-pressed'),'false');
  await answer.fill('None for now.');
  assert.equal(await room.locator('.jrChip[aria-pressed=true]').count(),0,'Editing a choice clears its highlight');
  await answer.fill('None');
  assert.equal(writes.length,0,'A suggested answer should only fill the draft');
  await action('send').click();
  await question(1);
  assert.deepEqual(answers(faith),['None','','','','']);
  assert.equal(writes.length,1);

  // Resume from the saved vault state, with no copy of the original draft.
  await page.reload();
  await turn('invitation');
  await action('chapters').click();
  await turn('course');
  await action('start-course').waitFor();
  assert.notEqual(await progress.innerText(),initial);
  assert.notEqual(await bar.evaluate(n=>n.style.width),emptyBar);
  await action('start-course').click();
  await question(1);
  await action('skip').click();
  await question(2);
  assert.equal(writes.length,1);
  assert.equal(await answer.inputValue(),'');
  const practice='A quiet walk after dinner.';
  const value='Time with friends & family.';
  const support='A call with my brother on Sundays.';
  await send(practice);
  await question(3);
  await action('skip').click();
  await question(4);
  await send(support);
  await turn('course-recap');
  assert.equal(writes.length,3);
  assert.deepEqual(answers(faith),['None','',practice,'',support]);
  assert(await room.locator('.jrAnswers [data-j^=edit-]').count()>=5);
  assert.equal(await room.locator('.jrAnswer').first().getAttribute('data-j'),'edit-1');
  await action('edit-1').click();
  await question(1);
  assert.equal(await answer.inputValue(),'');
  const belief='I keep my promises.';
  await answer.fill(belief);
  await answer.press('Enter');
  await question(3);
  assert.equal(await answer.inputValue(),'','Only the remaining skipped question needs an answer');
  if(remote)await send(value);
  else{
   await page.keyboard.type(value);
   await page.keyboard.press('Enter')
  }
  await turn('course-recap');
  assert.deepEqual(answers(faith),['None',belief,practice,value,support]);
  assert((await action('edit-1').innerText()).includes(belief));
  await snapshot('done');

  // Changing a previous answer preserves the rest, including the card fields.
  await action('edit-2').click();
  await question(2);
  assert.equal(await answer.inputValue(),practice);
  const updated='A walk with my family after dinner.';
  await send(updated);
  await turn('course-recap');
  assert.deepEqual(answers(faith),['None',belief,updated,value,support]);
  for(const key of ['body','goals','why','current_state'])assert.equal(faith[key],original[key]);
  assert.equal(writes.length,6);
  const directionGroup=room.locator('details:not([open])').filter({has:page.locator('[data-j=edit-goals]')});
  if(await directionGroup.count())await directionGroup.locator('summary').click();
  await action('edit-goals').click();
  await answer.waitFor();
  assert.equal(await answer.inputValue(),original.goals);
  const direction='Make time for reflection on Sundays.';
  await send(direction);
  await turn('course-recap');
  assert.equal(faith.goals,direction);
  assert.equal(faith.why,original.why);
  assert.equal(faith.current_state,original.current_state);
  assert.equal(faith.onboarding_version,'answers-7');
  assert.deepEqual(answers(faith),['None',belief,updated,value,support]);
  assert(!('answers' in writes.at(-1)));
  await action('chapters').click();
  await turn('course');
  assert.equal(await action('chapter-0').getAttribute('data-status'),'done');
  assert.equal(await action('chapter-1').getAttribute('data-status'),'next');
  await snapshot('progress');
  await action('chapter-0').click();
  await turn('course-recap');
  assert((await action('edit-2').innerText()).includes(updated));
  await action('next-chapter').click();
  await turn('course-question');
  await room.locator('.jrTurn h3').filter({hasText:pillars[11].onboarding[0].q}).waitFor();
  assert.equal(writes.length,7);
  assert.equal(profile.body,'Preserve my profile notes.');
  assert.deepEqual(errors,[]);
  await page.close();
  console.log('PASS course, draft, save, resume, skip, recap, edit, progress and next chapter',width)
 }
}finally{await browser.close()}
