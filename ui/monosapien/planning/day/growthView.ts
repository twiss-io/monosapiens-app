import {age,analyse,collect,dateReader,hasGrowth,list,preferences,skills,stages,type Source} from './growthEvidence';
import {mountGrowthWeb} from './growthWeb';
import {growthTree,stageMeter,treeName} from './growthTree';
import {readMilestones} from './growthMilestones';
import {showGrowthDemo,treeStyle} from './growthDemo';
import {icon,names} from './craft';
import {goalInvitation,type GrowthHint,type Signal} from './strategySignals';
export {currentInvitation,type GrowthHint} from './strategySignals';
import webStyle from './growthWeb.css?inline';
import reviewStyle from './growthView.css?inline';

const element=(name:string,cls:string)=>Object.assign(document.createElement(name),{className:cls});
const escape=(text:string)=>text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const stamp=(date:string)=>date?new Date(date).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'}):'Undated';
const stage=(level:number|null)=>level?stages[level-1]:'—';
const periods=[[1,'Today'],[7,'7 days'],[90,'90 days']] as const;
const thread='/api/chats/main/messages';

// Deliberately narrow. A question about growing a business must still go
// to normal chat. Voice and typed requests enter the same live panel.
export function growthIntent(text:string,current?:number){
 const phrase=text.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^(?:(?:can|could) you )?(?:please )?(?:open|show(?: me)?|view|go to|bring up|review) /,'')
  .replace(/\b(?:my|the|pillar|view|chart|please)\b/g,' ').replace(/\s+/g,' ').trim();
 if(phrase==='growth'&&current!=null&&hasGrowth(current))return current;
 return names.findIndex((name,n)=>hasGrowth(n)&&['growth','growth review','skill web'].some(term=>{
  const p=name.toLowerCase();
  return [p+' '+term,term+' in '+p,term+' for '+p].includes(phrase)
 }))
}

// A single invitation, never a modal. Only send the destination and label
// to the overview. The actual quotes stay inside the selected live pillar.
export async function growthInvitation(life:any,api:any,signals:Signal[]=[]):Promise<GrowthHint|null>{
 const revisit=await goalInvitation(life,signals,api);
 if(revisit)return revisit;
 const {messages}=await api(thread);
 for(const n of [6,3,5,2,9,1]){
  const axes=analyse(n,collect(life,n,messages,[]),life.today,7,preferences(life,n).prefs);
  const axis=axes.find(a=>a.challenge);
  if(axis)return {n,label:axis.label}
 }
 return null
}

async function gather(n:number,ctx:any,life:any,detail:any,data:any,active:()=>boolean){
 const day=dateReader(life),missing=new Set<string>();
 const get=async(path:string,part:string)=>{
  if(!active())return;
  try{return await ctx.api(path)}catch{missing.add(part)}
 };
 const rows:Source[]=[];
 const add=(raw:unknown,date:string,source:string,kind:Source['kind'],action?:string)=>{
  if(typeof raw!=='string'||!raw.trim())return;
  rows.push({text:raw.trim().replace(/\s+/g,' ').slice(0,300),source,day:date,kind,action})
 };
 // Restrict lookups to confirmed records in this pillar, never follow
 // paths from text or auto-generated wiki pages.
 const folder=detail?.id||life.pillars?.find((v:any)=>Number(v.id)===n+1)?.folder;
 const notes=list(detail?.notes).filter(v=>!v?.hidden&&typeof v?.id==='string'&&
  /^\d\d-[a-z0-9-]+\/[a-z0-9-]{1,80}$/.test(v.id)&&v.id.split('/')[0]===folder&&Number(v.id.slice(0,2))===n+1&&!v.unconfirmed);
 if(!detail)missing.add('pillar notes');
 const events=list(data?.entities).filter(v=>v?.type==='event'&&v.name&&v.id&&!v.unconfirmed&&!v.hidden);
 const [chat,index]=await Promise.all([get(thread,'chat'),notes.length>12?get('/api/vault/notes','note dates'):null]);
 if(!active())return;
 if(!Array.isArray(chat?.messages))missing.add('chat');
 rows.push(...collect(life,n,chat?.messages,ctx.growthTasks?.()||life.tasks));
 const updates=new Map(list(index?.notes).map(v=>[v?.id,String(v?.updated||'')]));
 notes.sort((a,b)=>(updates.get(b.id)||b.id).localeCompare(updates.get(a.id)||a.id));
 const jobs=notes.slice(0,12).map(note=>async()=>{
  const x=await get('/api/vault/notes/'+note.id,'notes');
  if(!x||x.id!==note.id||x.folder&&x.folder!==folder||typeof x.body!=='string'){missing.add('notes');return}
  if(x.hidden||x.unconfirmed)return;
  const title=String(x.title||note.title||'');
  const body=x.body.slice(0,2400).split(/(?:monosapiens reply|filing receipts)/i)[0].trim();
  const check=title.match(/^energy check[ -](\d{4})[ -](\d\d)[ -](\d\d)/i);
  const action='rec-note-'+note.id;
  if(n===2&&check){
   const hours=body.match(/^Last night: [\d.]+ hours of sleep/im);
   if(hours)add(hours[0],check.slice(1,4).join('-'),'Sleep check-in','check',action);
   return
  }
  const match=body.match(/^([^\n]+)\r?\n(\d{4}-\d\d-\d\d)(?:\s|$)/);
  if(match&&n===5&&/^Lesson\b/i.test(title)){
   // The second field in a Lesson is a proposed exercise.
   add(match[1],match[2],'Saved lesson','lesson',action);return
  }
  if(match&&n===6&&/^Career milestone\b/i.test(title)){
   add(body.replace(match[2],''),match[2],'Career milestone','event',action);return
  }
  const date=day(x.date||body.match(/^(?:Date: )?(\d{4}-\d\d-\d\d)$/m)?.[1]||'');
  for(const sentence of body.split(/\n+|(?<=[.!?])\s+/).slice(0,8)){
   if(/^I(?:\s|['’]ve )/i.test(sentence)&&sentence.length<=300)add(sentence,date,'Pillar note','note',action)
  }
 });
 for(const v of events.slice(0,8))jobs.push(async()=>{
  const ent=v.fields?v:(await get('/api/entities/'+encodeURIComponent(v.name)+'?type=event','events'))?.entity;
  const f=ent?.fields;
  if(ent?.id===v.id&&ent?.type==='event'&&!ent.unconfirmed&&!ent.hidden&&f?.status==='done')
   add([ent.name,...list(f.skills),f.reflection].filter(x=>typeof x==='string').join(' · '),day(f.date),'Completed event','event')
 });
 for(let j=0;j<jobs.length&&active();j+=4)await Promise.all(jobs.slice(j,j+4).map(read=>read()));
 if(active())return {rows,missing:[...missing],limited:notes.length>12||events.length>8}
}

export function mountGrowth(root:HTMLElement,n:number,ctx:any,data:any,detail:any){
 const group=root.querySelector<HTMLElement>(':scope > .psLayouts');
 if(!hasGrowth(n)||!group||group.querySelector('[data-growth]'))return;
 if(!document.getElementById('growthStyle')){
  const style=document.createElement('style');style.id='growthStyle';style.textContent=webStyle+reviewStyle;document.head.append(style)
 }
 const button=document.createElement('button');
 button.type='button';button.dataset.growth='';button.textContent='Growth';button.setAttribute('aria-pressed','false');
 const pane=element('section','growthReview');
 const rail=root.closest('.psSheet')?.querySelector('.psRail');
 const tree=element('div','gtCanvas gtHero'),signature=element('div','gtSignature');
 treeStyle();
 pane.hidden=true;pane.setAttribute('aria-label',names[n]+' growth');
 group.append(button);root.append(pane);
 let run=0,period=7,selected=-1,more=false,mode='';
 function hide(){
  if(pane.hidden)return;
  tree.remove();signature.remove();
  run++;pane.hidden=true;pane.replaceChildren();root.removeAttribute('data-growth-open');
  button.setAttribute('aria-pressed','false');
  group.querySelectorAll<HTMLButtonElement>('[data-layout-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.layoutMode===mode)))
 }
 group.addEventListener('click',e=>{if((e.target as Element).closest('[data-layout-mode]'))hide()},true);
 group.addEventListener('growth-close',hide);
 button.onclick=()=>{if(!pane.hidden){hide();return}void open()};
 async function open(){
  const ticket=++run,life=ctx.life();
  ctx.readGrowth?.(n);
  const current=()=>ticket===run&&root.isConnected&&!pane.hidden;
  mode=root.dataset.layout||'default';root.setAttribute('data-growth-open','');pane.hidden=false;
  group!.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  pane.innerHTML='<p role="status">Checking recent activity…</p>';
  const result=await gather(n,ctx,life,detail,data,current);
  if(!result||!current())return;
  const {prefs,save}=preferences(life,n);
  const axesFor=()=>analyse(n,result.rows,life.today,period,prefs);
  const longView=()=>analyse(n,result.rows,life.today,90,prefs);
  let axes=axesFor(),season=longView(),sessionOnly=false;
  const pending=readMilestones(life,n,season,-1);
  let lastTree='';
  const revealed=new Set<string>();
  const goal=String(detail?.goals||'').trim();
  if(selected<0){
   const idx=(predicate:(a:typeof axes[number],i:number)=>boolean)=>axes.findIndex(predicate);
   selected=[idx(a=>!!a.challenge),pending.findIndex(m=>m.celebrate),idx((_,i)=>!!prefs.goals[i]),idx((_,i)=>skills[n]![i][1].test(goal)),idx(a=>!!a.rows.length),0].find(i=>i>=0)!;
  }
  const unavailable=result.missing.length?'<div class="grIssue">Some sources are unavailable ('+result.missing.join(', ')+'). <button type="button" data-gr="retry">Retry</button></div>':'';
  pane.innerHTML='<div class="grMap"><div class="grTools"><div class="grTitle">'+icon('rise',16)+' Growth</div><div class="grPeriods" role="group" aria-label="Review period">'+
   periods.map(([days,label])=>'<button type="button" data-period="'+days+'">'+label+'</button>').join('')+'</div></div>'+
   '<button type="button" class="grJump" data-gr="inspect" hidden></button><div class="grChart"></div><div class="grCaption"></div>'+
   '<div class="grMapFoot"><details class="grKey"><summary>How to read this</summary><p>From the centre out, the four rings show learning, practice, use in a real situation and use on two or more days. Start shows your first dated example here. Now shows the strongest evidence in the selected period. Set a goal on any spoke.</p>'+
   '<p>Each skill has a tree. A lesson sprouts, practice adds branches, real use grows a canopy and a second day of use brings flowers. Reach a skill goal to light the tree in gold. The tree always reflects the last 90 days, even when you zoom in on today. Older examples can leave that window.</p>'+
   '<p>This is a reading of your words and activity. It can miss context. A blank means I don’t have a dated example. A booking alone never counts. You decide how well a skill is working for you.</p>'+
   '<p>I check recent main chat and voice messages, pillar activity, completed tasks, up to 12 pillar notes and 8 events. Dates reflect when you reported something or the date in the record. Undated items stay off the web. Targets, exclusions and dismissed questions stay in this browser.</p></details>'+
   '<button type="button" data-gr="demo" aria-haspopup="dialog">'+icon('play',14)+' Growth demo</button></div>'+unavailable+'</div>'+
   '<div class="grDetail" aria-live="polite"></div>';
  const find=(q:string)=>pane.querySelector<HTMLElement>(q)!;
  const command=(id:string,text:string,cls='')=>'<button type="button" class="'+cls+'" data-gr="'+id+'">'+text+'</button>';
  const store=()=>{sessionOnly=!save();season=longView();draw()};
  function draw(){
   axes=axesFor();
   pane.querySelectorAll<HTMLButtonElement>('[data-period]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.period)===period)));
   mountGrowthWeb(find('.grChart'),axes,selected,i=>{selected=i;more=false;detailView()});
   const count=axes.filter(a=>a.now).length;
   find('.grCaption').textContent=count?'Select a skill to see the evidence.':axes.some(a=>a.rows.length)?'I found context, but no dated practice or application yet.':'Pick a skill to explore. Dated examples will appear here as you talk or work.';
   detailView()
  }
  function detailView(){
   const a=axes[selected],challenge=a.challenge;
   const m=readMilestones(life,n,season,selected)[selected];
   const key=selected+'/'+m.level+'/'+m.goal+'/'+m.earned;
   if(m.celebrate)revealed.add(key);
   if(!m.earned)revealed.delete(selected+'/'+m.level+'/'+m.goal+'/true');
   if(key!==lastTree){
    tree.dataset.earned=signature.dataset.earned=String(m.earned);
    tree.dataset.level=String(m.level);
    tree.innerHTML=growthTree(m.level,m.earned,m.celebrate);
    signature.innerHTML=(m.earned?'✦ &nbsp; ':'')+a.label+' · '+treeName(m.level)+'<small>Last 90 days'+(m.days?' · Used on '+m.days+(m.days===1?' day':' days'):'')+'</small>';
    if(!tree.isConnected){rail?.querySelector('.psScene')?.after(tree);rail?.append(signature)}
    lastTree=key;
   }
   const guidance=['Tell me what you learned to see a sprout.','Practice adds branches.','Use it in a real situation to grow the canopy.','Use it on another day to bring the tree into bloom.','You’ve used this on '+m.days+' different days.'];
   const unlock=m.earned?'<details class="gtProof"><summary><span>'+(revealed.has(key)?'You reached your goal':'Goal met')+' · '+stage(m.goal)+
    '<small>'+stamp(m.day)+' · See the evidence from 90 days</small></span></summary>'+
    m.proof.map(r=>'<p><span>'+stamp(r.day)+' · '+r.source+'</span>'+escape(r.text)+'</p>').join('')+'</details>':
    '<div class="gtExplain"><b>'+treeName(m.level)+' · 90 days</b> &nbsp;'+guidance[m.level]+' '+(m.goal?'Gold unlocks at '+stage(m.goal)+'.':'Set a goal to unlock gold.')+'</div>';
   const dated=a.rows.filter(r=>r.day),other=a.rows.filter(r=>!r.day);
   const order=[...new Set([...(challenge?.proof||[]),...dated,...other])];
   const evidence=(more?order:order.slice(0,3)).map(r=>
    '<li class="grSource" data-kind="'+(r.friction?'context':r.level===3?'use':'step')+'"><div><span>'+stamp(r.day)+' · '+r.source+' · '+(r.friction?'Context':stage(r.level))+'</span>'+
    '<button type="button" data-exclude="'+r.id+'" class="grOmit" aria-label="Exclude this example from Growth">Exclude</button></div>'+
    '<p>'+escape(r.text)+'</p>'+(r.action?command('source-'+r.id,'Open note'):'')+'</li>').join('');
   const target='<label class="grGoal">Goal <select aria-label="Goal for '+a.label+'">'+
    ['Set a goal',...stages].map((s,i)=>'<option value="'+i+'"'+((a.goal||0)===i?' selected':'')+'>'+s+'</option>').join('')+'</select></label>';
   const title=challenge?'A question for you':m.earned||m.level===4?'Looking back':period===1?'Try today':'One thing to try';
   const practice=challenge?.prompt||(m.earned||m.level===4?'What changed as a result, and is it worth repeating?':a.practice);
   const chronological=dated.slice().reverse();
   const learning=chronological.find(r=>r.level===1),use=chronological.find(r=>r.level===3&&learning&&r.day>learning.day);
   const why=challenge?.why||(learning&&use?'You mentioned learning on '+stamp(learning.day)+' and using it on '+stamp(use.day)+'. What helped you make that step?':a.now===4?'I found examples on '+new Set(dated.filter(r=>r.level===3).map(r=>r.day)).size+' days.':'');
   const jump=find('.grJump');jump.hidden=!challenge&&!m.earned;
   jump.classList.toggle('gtReached',m.earned);
   jump.textContent=m.earned?'✦ '+a.label+' goal met · See why ↓':challenge?'A question about '+a.label.toLowerCase()+' · See why ↓':'';
   find('.grDetail').innerHTML='<div class="grName"><h3>'+a.label+'</h3>'+target+'</div>'+
    '<div class="gtProgress">'+stageMeter(m.level,m.goal)+unlock+'</div>'+
    (goal?'<div class="grAim">Your '+names[n]+' goal · '+escape(goal.slice(0,200))+'</div>':'')+
    '<div class="grPrompt"><span>'+title+'</span><p>'+escape(practice)+'</p>'+(why?'<div>'+escape(why)+'</div>':'')+
    '<div class="grButtons">'+command('discuss','Talk it through '+icon('next',13),'grTalk')+
     (challenge?command('dismiss','This doesn’t fit'):command('listen','Just listen'))+'</div></div>'+
    (sessionOnly?'<p role="status">Browser storage unavailable. This choice lasts until you leave this view.</p>':'')+
    (a.omitted.length||prefs.quiet.length?'<div class="grUndo">'+(a.omitted.length?command('restore','Undo exclusion'):'')+(prefs.quiet.length?command('unmute','Restore questions'):'')+'</div>':'')+
    '<h4>Evidence'+(dated.length?' · '+dated.length:'')+'</h4>'+
    (evidence?'<ul>'+evidence+'</ul>':'<p class="grNone">'+(result.missing.length?'No dated examples in the available sources.':'I haven’t found an example here yet. You can tell me what you tried in a normal conversation.')+'</p>')+
    (other.length?'<p class="grNone">Undated items are context only.</p>':'')+
    (order.length>3?command('more',more?'Show fewer examples':'All '+order.length+' examples'):'');
   find('select').onchange=e=>{
    const value=Number((e.target as HTMLSelectElement).value);
    if(value)prefs.goals[selected]=value;else delete prefs.goals[selected];
    store();find('select').focus({preventScroll:true})
   }
  }
  pane.onclick=ev=>{
   const b=(ev.target as Element).closest<HTMLButtonElement>('button');
   if(!b||!current())return;
   const action=b.dataset.gr,a=axes[selected];
   if(action==='demo'){showGrowthDemo();return}
   if(b.dataset.period){period=Number(b.dataset.period);more=false;draw();return}
   if(b.dataset.exclude){prefs.omitted.push(b.dataset.exclude);store();return}
   if(action==='restore'){
    const i=prefs.omitted.slice().reverse().find(id=>a.omitted.some(v=>v.id===id));
    prefs.omitted=prefs.omitted.filter(id=>id!==i);store();return
   }
   if(action==='retry'){void open();return}
   if(action==='more'){more=!more;detailView();return}
   if(action==='inspect'){
    const proof=pane.querySelector<HTMLDetailsElement>('.gtProof');
    if(proof)proof.open=true;
    find('.grDetail').scrollIntoView({block:'start'});return
   }
   if(action==='dismiss'&&a.challenge){prefs.quiet.push(a.challenge.id);store();return}
   if(action==='unmute'){prefs.quiet=[];store();return}
   if(!action||!ctx.canDiscussGrowth?.())return;
   if(action.startsWith('source-')){
    const row=a.rows.find(v=>v.id===action.slice(7));if(row?.action)ctx.handle(row.action);return
   }
   if(action==='listen')ctx.compose('Please just listen while I talk about '+a.label.toLowerCase()+'. Ask one gentle question at a time. No action plan or changes.');
   if(action==='discuss'){
    const evidence=(a.challenge?.proof||a.rows.filter(r=>r.day)).slice(0,2);
    ctx.compose('Help me think about '+a.label.toLowerCase()+' in '+names[n]+'. '+(evidence.length?'My Growth review surfaced these examples as context only. '+evidence.map(r=>'“'+r.text+'”').join(' '):'')+
     ' '+(a.challenge?.prompt||a.practice)+' Ask me one question before suggesting a change. Don’t update records or my calendar.')
   }
  };
  draw()
 }
 if(root.closest('.psSheet')?.hasAttribute('data-request-growth'))button.click()
}
