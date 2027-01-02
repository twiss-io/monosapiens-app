import {engraving as cover} from './pillarMotion';
import {preview, sample, panelFor, now as sceneTime} from './showcase';
import {icon,names} from './craft';
import {makePillarNotes,noteLabels} from './pillarNotes';
import {pulse} from './feedback';
import {release} from './release';
import {mountPillarLayout} from './pillarLayout';
import {mountGrowth} from './growthView';
import {pillarSpace} from './pillarSpace';
import {mountTimePlanner} from './timePlanner';
import {vignette} from './pillarVignettes';
import {attachRoom} from './worldPortal';
import {mountPeopleTree} from './peopleTree';
import {mountStudy} from './learningStudy';
import {mountTool} from './pillarTools';
import {goalText,mountPillarHistory} from './pillarHistory';

// The generated wiki page is still editable in the vault. It is not a
// personal note, a milestone or a check-in, even when it is the only file.
export function visiblePillarItems(rows:any):any[]{
 return Array.isArray(rows)?rows.filter(row=>row&&![row.id,row.name,row.title].some(field=>
  /(?:^|\/)\s*_overview(?:\.md)?$/i.test(String(field||'').trim()))):[]
}

const id=(n:number)=>String(n+1).padStart(2,'0');
const amount=(v:number)=>Number(v||0).toLocaleString('en-GB',{maximumFractionDigits:2});
const howMany=(count:number,unit:string)=>amount(count)+' '+unit+(count===1?'':'s');
const degrees=(n:number)=>Math.max(0,Math.min(100,Number(n)||0))*3.6;
// A new vault contains a Markdown heading before the owner writes anything.
export const northStarText=(body:unknown)=>String(body??'').replace(/^\s*#[ \t]+north star[ \t]*(?:\r?\n|$)/i,'').trim();
const captions=['Inner compass','Life vision','Wellbeing & longevity','Energy & focus','Relationships','Skills & knowledge','Professional growth','Voice & visibility','Projects & opportunities','Wealth & cash flow','Rest & adventure','Stewardship'];
function dial(zone?:string){
 const opts:Intl.DateTimeFormatOptions={timeZone:zone||undefined,hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'};
 let time:string;
 try{time=new Intl.DateTimeFormat('en-GB',opts).format(sceneTime())}catch{time=new Date().toTimeString().slice(0,8)}
 const [hr,min,sec]=time.split(':').map(Number);
 const hand=(deg:number,length:number,w:number,color:string,period:number)=>
  '<g transform="rotate('+deg+' 300 143)"><path class="psHand" style="--period:'+period+'s" d="M300 154V'+(143-length)+'" stroke="'+color+'" stroke-linecap="round" stroke-width="'+w+'"/></g>';
 return hand((hr%12)*30+min/2,62,4.8,'#e7ebee',43200)+hand(6*min+sec/10,92,3,'#e7e9eb',3600)+hand(6*sec,107,1.4,'#bac1c8',60)+'<circle cx="300" cy="143" r="5" fill="#e6ecf2"/><circle cx="300" cy="143" r="2.4" fill="#63696f"/>'
}
function scene(n:number,zone?:string,compact=false){
 // The mechanical dial has real hands over the animated gear train.
 return '<div class="psScene psScene'+n+(compact?' psCompact':'')+'" aria-hidden="true">'+cover(n)+
  '<svg viewBox="0 0 600 280" focusable="false">'+(n===3?dial(zone):
  '<path stroke="#eef4fa" opacity=".13" stroke-width=".8" d="M0 279.5H600"/>')+'</svg></div>'
}

// Moving to an adjacent dashboard should feel like turning the collection
// in place. Keep the toolbar anchored and carry the old painting, never the
// user's previous records, across the seam.
function beforePillar(n:number){
 const dialog=document.getElementById('dialog')!;
 const previous=dialog.querySelector<HTMLElement>('.psSheet:not(.psEdit)');
 const controls=Array.from(previous?.querySelectorAll<HTMLButtonElement>('.psNav')||[]);
 const focused=controls.findIndex(b=>b===document.activeElement);
 const forward=focused>=0?focused===1:controls[0]?.dataset.act!=='pillar-'+n;
 const old=previous?.querySelector<HTMLElement>('.psScene ms-art');
 const bitmap=old?.querySelector('canvas')||old?.querySelector('img');
 const fromHome=dialog.hidden&&document.getElementById('briefRow')?.hidden;
 const stage=document.getElementById('dcStage')!;
 const start=fromHome?stage.getBoundingClientRect():null;
 return (sheet:HTMLElement)=>{
  const hero=sheet.querySelector<HTMLElement>('.psScene')!;
  const switching=!!previous&&previous.dataset.pillar!==String(n);
  if(switching){
   if(focused>=0)sheet.querySelectorAll<HTMLButtonElement>('.psNav')[focused]?.focus({preventScroll:true});
   pulse('step')
  }
  if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
  const easing='cubic-bezier(.18,.72,.18,1)';
  if(switching){
   sheet.style.animation='none';
   const scrim=dialog.querySelector<HTMLElement>('.scrim')!;
   scrim.style.animation='none';
   if(bitmap){
    bitmap.classList.add('psCarry');
    hero.append(bitmap);
    const out=bitmap.animate([{opacity:.92,translate:'0'},{opacity:0,translate:(forward?'-':'')+'32% 0'}],{duration:280,easing,fill:'both'});
    out.onfinish=()=>bitmap.remove()
   }
   for(const layer of hero.querySelectorAll('ms-art,svg')){
    layer.animate([{opacity:0,translate:(forward?'':'-')+'28% 0'},{opacity:1,translate:'0'}],{duration:460,easing})
   }
   sheet.classList.add('psTurn');
  }else if(start){
   const target=stage.getBoundingClientRect(),dx=start.x+start.width/2-target.x-target.width/2;
   if(Math.abs(dx)>1)stage.animate([{transform:'translateX('+dx+'px)'},{transform:'none'}],{duration:525,easing});
   sheet.classList.add('psDirect')
  }
 }
}

export function signatureStudio(ctx){
 const {api,btn,small,item,escape:e,life,key,pInfo,open,draw,recLink,pRow,hud,handle,record}=ctx;
 const addNote=makePillarNotes(ctx);
 const head=(t:string)=>'<h3>'+t+'</h3>';
 const caption=(t:string)=>'<span class="psCaption">'+t+'</span>';
 const link=(k:string,label:string,ic='next')=>btn(k,'<span>'+label+'</span>'+icon(ic,16),'psLink');
 const pair=(left:string,right:string)=>'<div class="psPair">'+left+right+'</div>';
 const metric=(val:string,unit:string)=>'<span class="psValue">'+val+'<small>'+unit+'</small></span>';
 const track=(ratio:number)=>'<span class="psBar"><i style="width:'+degrees(ratio*100)/3.6+'%"></i></span>';
 const line=(t:string)=>'<div class="psLine">'+e(t)+'</div>';
 const titleOf=(v:any)=>String(v?.title||v?.name||'');
 const numbered=(n:number)=>'<span class="psNumber">'+id(n)+'</span>';
 const coverClock=()=>'<svg class="psMiniDial" viewBox="0 0 600 280">'+dial(life()?.person?.timezone)+'</svg>';
 function directory(){
  const root=open('Twelve pillars','Life OS','tools-all','All tools');
  const sheet=root.closest('.sheet');
  sheet.classList.add('psDirectory');
  const bar=sheet.querySelector('.sheetTop');
  bar.querySelector('.eyebrow').innerHTML=small('tools-all','All tools','left');
  root.parentElement.querySelector(':scope > .link').remove();
  root.innerHTML=link('brief-gallery','Explore the gallery','next')+'<div class="psDuo">'+(preview?link('home','Sample day · Overview'):link('guide-resume','Continue setup'))+link('guide-measures','Measures','time')+'</div>'+
   '<div class="psGrid">'+names.map((name,n)=>{
    const p=pInfo(n),desc=amount(p.pct)+'% known';
    return btn('pillar-'+n,'<div class="psCover">'+cover(n)+(n===3?coverClock():'')+numbered(n)+'</div>'+
     '<div class="psName"><span>'+name+'</span><small>'+(p.pct?amount(p.pct)+'% known':icon('open',14))+'</small></div>'+track(p.pct/100),'psTile',name+' · '+desc)
   }).join('')+'</div>'+(preview?small('tour-intro','About this sample day','note'):small('guide-profile','Edit my profile','edit'))
 }
 function artwork(root:HTMLElement,n:number,compact=false,expanded=false){
  const sheet=root.closest<HTMLElement>('.sheet')!;
  sheet.classList.add('psSheet');if(preview)sheet.classList.add('psPreview');sheet.dataset.pillar=String(n);
  const bar=sheet.querySelector<HTMLElement>('.sheetTop')!;
  const old=root.parentElement!.querySelector<HTMLElement>(':scope > .link')!;
  bar.querySelector<HTMLElement>('.eyebrow')!.replaceChildren(old);
  if(!compact){
   const nav=ctx.brief?.nav(n),prev=nav?.prev??(n+11)%12,next=nav?.next??(n+1)%12;
   if(!nav||nav.many)bar.querySelector('.disc')!.insertAdjacentHTML('beforebegin','<div class="psFlip">'+
    btn('pillar-'+prev,icon('left',17),'psNav','Previous pillar · '+names[prev])+
    '<span>'+id(nav?.at??n)+' <em>/ '+(nav?.total??12)+'</em></span>'+btn('pillar-'+next,icon('chev',17),'psNav','Next pillar · '+names[next])+'</div>');
   const heading=sheet.querySelector<HTMLElement>('h2')!;
   heading.insertAdjacentHTML('beforebegin',scene(n,life()?.person?.timezone)+'<div class="psHeading"><div>'+caption((preview?'Sample · ':'')+captions[n])+'</div>'+
    '<button type="button" data-act="guide-'+id(n)+'" class="psRing" aria-label="Pillar profile '+amount(pInfo(n).pct)+'% known. '+(preview?'View goal':'Edit goals and answers')+'" style="--known:'+degrees(pInfo(n).pct)+'deg"><span>'+amount(pInfo(n).pct)+'<em>%</em><small>Profile</small></span></button></div>');
   sheet.querySelector('.psHeading>div')!.append(heading);
   if(nav){
    sheet.classList.add('brDetailSheet');
    sheet.querySelector('.psHeading')!.insertAdjacentHTML('afterend','<div class="psAnswer">'+e(nav.point.line)+'</div>')
   }
   if(!preview){
    const rail=document.createElement('div');
    rail.className='psRail';
    const art=sheet.querySelector('.psScene')!;
    art.before(rail);
    rail.append(art,sheet.querySelector('.psHeading')!);
    const prompt=sheet.querySelector('.psAnswer');
    if(prompt)rail.append(prompt)
    pillarSpace(sheet,n,expanded)
   }
   if(nav&&!nav.many)return;
   // Swipe the artwork itself. Scrolling the reading area never changes pillars.
   const hero=sheet.querySelector<HTMLElement>('.psScene')!;
   let start:Touch|null=null;
   hero.ontouchstart=ev=>{start=ev.touches.length===1?ev.touches[0]:null};
   hero.ontouchcancel=()=>{start=null};
   hero.ontouchend=ev=>{
    if(!start||ev.touches.length)return;
    const dx=ev.changedTouches[0].clientX-start.clientX,dy=ev.changedTouches[0].clientY-start.clientY;
    if(Math.abs(dx)>52&&Math.abs(dx)>Math.abs(dy)*1.6)handle('pillar-'+(dx<0?next:prev));
    start=null
   };
   sheet.onkeydown=ev=>{
    if((ev.target as Element).closest('[data-instrument],input,textarea,select,.growthReview,.stWalk,.stOverlay'))return;
    if(!['ArrowLeft','ArrowRight'].includes(ev.key)||ev.shiftKey||ev.altKey||ev.ctrlKey||ev.metaKey)return;
    ev.preventDefault();handle('pillar-'+(ev.key==='ArrowRight'?next:prev))
   }
  }else{
   sheet.classList.add('psEdit');
   sheet.querySelector('h2')!.insertAdjacentHTML('beforebegin',scene(n,life()?.person?.timezone,true))
  }
 }
 function focus(n:number,data:any,details:any,extra:any){
  const entries=data.entities||[],nums=data.numbers||{},goal=details?.goals||'',notes=details?.notes||[];
  const by=(...types:string[])=>entries.filter(entry=>types.includes(entry.type)&&!entry.unconfirmed);
  const lead=(s:string)=>'<div class="psMeta">'+caption(s)+'</div>';
  const short=(text:string)=>text.length>158?text.slice(0,157)+'…':text;
  const display=(s:string)=>'<div class="psHeadline">'+e(short(s))+'</div>';
  const pass=(v:any)=>v.id&&v.title?'rec-note-'+e(v.id):key(()=>record(v));
  const choice=(v:any)=>v?btn(pass(v),e(titleOf(v))+icon('chev',15),'psChoice'):'';
  const hours=Number(nums.hours_this_week||0);
  const last=notes.at(-1);
  function earn(k:string,label:string){
   return link(k,label,'chev')
  }
  switch(n){
   case 0:{
    const values=by('value');
    const qs=['What helped you stay grounded today?','What did you choose to protect today?','Where did you find a moment of stillness?','Which decision felt true to your values?'];
    const q=qs[(new Date(life().today+'T12:00').getDay()||0)%qs.length];
    return '<div class="psReflection">'+lead(values.length?'A guiding value':goal?'Your intention':'For reflection')+
     '<div class="psQuote">“</div>'+display(values[0]?.name||goal||q)+earn('rec-journal','Open journal')+'</div>'
   }
   case 1:{
    const person=life().person?.alias||'You',vision=northStarText(extra?.body).replace(/^[#\s]+/,'');
    const roles=by('role').slice(0,3);
    return '<div class="psVision"><div class="psMonogram">'+e(person.slice(0,1).toUpperCase())+'</div><div>'+lead('My North Star')+
     display(vision||goal||'Who are you becoming?')+(roles.length?line(roles.map(v=>v.name).join(' · ')):'')+earn('guide-north-star',vision?'Edit North Star':'Set your North Star')+'</div></div>'
   }
   case 2:{
    const habits=by('habit'),metrics=by('metric');
    if(!hours&&!habits.length&&!metrics.length)return lead('Health activity')+line('Your habits and readings will appear here as you record them.');
    return lead('Health activity')+'<div class="psVitals">'+metric(amount(hours)+'h','Last 7 days')+metric(habits.length,'Habits')+metric(metrics.length,'Measures')+'</div>'+
     (habits.length?choice(habits[0]):line('How did your sleep or movement affect your energy today?'))
   }
   case 3:{
    const plan=nums.budget?.hours||{},used=nums.hours_by_category||{};
    const labels=[...new Set([...Object.keys(plan),...Object.keys(used)])];
    const allocated=Number(nums.budget?.total||0);
    return lead('Weekly time budget')+pair(metric(amount(allocated)+' <em>/ 168 h</em>','Allocated'),earn('calendar','Calendar'))+
     '<div class="psScale">'+Array.from({length:56},(_,j)=>'<i class="'+(j*3<allocated?'psFilled':'')+'"></i>').join('')+'</div>'+
     (labels.length?labels.slice(0,4).map(k=>'<div class="psLedger"><span>'+e(k)+'</span><b>'+amount(used[k])+'h'+(plan[k]!=null?' / '+amount(plan[k])+'h':'')+'</b></div>').join(''):line('No time budget recorded. What would you like to make room for this week?'))
   }
   case 4:{
    const due=nums.people_overdue||[],people=by('person');
    const shown=(due.length?due:people).slice(0,4);
    return lead(due.length?'Catch-ups due':'Your circle')+pair('<div class="psFaces">'+shown.map(v=>btn('rec-person-'+e(v.id),e(String(v.name).trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()),'psAvatar','Open '+v.name)).join('')+
     (shown.length?'':btn('rec-addPerson',icon('plus',20),'psAvatar','Add a person'))+'</div>',earn('rec-people','All contacts'))+
     (due.length?line(howMany(due.length,'person').replace('persons','people')+' due for a catch-up'):line(people.length?'Who would you like to see again?':'Scan a name card to remember someone you met.'))+
     (due.length?earn('rec-follow-'+e(due[0].id),'Follow up with '+e(due[0].name)):link('rec-scan','Scan a card','camera'))
   }
   case 5:{
    const shelf=[...by('resource','skill','credential'),...notes].slice(0,3);
    return '<div class="psLibrary"><div class="psBooks"><i></i><i></i><i></i><i></i><i></i></div><div>'+lead('Learning shelf')+
     (shelf.length?shelf.map(choice).join(''):display('What would you like to learn next?'))+'</div></div>'
   }
   case 6:{
    const milestones=[...by('credential','role','chapter'),...notes];
    return lead('Career milestones')+'<div class="psTimeline"><div>'+caption('Experience')+(milestones.length?choice(milestones[0]):line('A result you’re proud of'))+'</div>'+
      '<div>'+caption('Next step')+(goal?line('What would show you’re making progress?'):earn('guide-07','Set a career goal'))+'</div></div>'
   }
   case 7:{
    const stories=[...by('content'),...notes];
    return '<div class="psStory">'+pair(caption('Story studio'),'<span class="psWave">'+Array.from({length:39},(_,i)=>'<i style="height:'+(3+Math.round((Math.cos(i*.55)+1.5)*Math.sin(i*.27)**2*12))+'px"></i>').join('')+'</span>')+
     (stories.length?choice(stories[0])+line(howMany(stories.length,'story').replace('storys','stories')+' and notes'):display('What do you want people to remember?'))+'</div>'
   }
   case 8:{
    const projects=extra?.projects||[],active=projects.filter(p=>p.status!=='done'),project=active.find(p=>p.status==='doing')||active[0];
    const tasks=project?.tasks||[],done=tasks.filter(t=>t.done).length;
    return pair(caption('Project desk'),earn('tools-projects','Projects'))+
     (project?display(project.name)+track(done/tasks.length||0)+line(tasks.length?done+' of '+tasks.length+' tasks complete':'No tasks linked yet'):
      display(extra?'No open projects':'Open your project list'))+earn('tools-business','Business')
   }
   case 9:{
    const units=Object.keys(nums.money_by_currency||{});
    if(units.length>1)return lead('Monthly cash flow')+line('Amounts in '+units.length+' currencies are shown separately.')+earn('guide-measures','See breakdown');
    const flow=nums.money_per_month||{},income=Number(flow.income||0),spend=Object.entries(flow).filter(([key])=>key!=='income').reduce((s,[,v])=>s+Number(v),0);
    const any=Object.keys(flow).length>0;
    return lead('Monthly cash flow'+(units.length?' · '+(/^[A-Z]{3}$/.test(units[0])?units[0]:'Unspecified'):''))+'<div class="psCash">'+[income,spend].map((v,i)=>'<div>'+metric(any?amount(v):'—',i?'Outflow':'Income')+track(Math.abs(v)/Math.max(1,Math.abs(income),Math.abs(spend)))+'</div>').join('')+'</div>'+
     (any?earn('guide-measures','See breakdown'):line('Recurring amounts will appear here when recorded.'))
   }
   case 10:{
    const next=by('goal')[0]||last;
    return '<div class="psTicket">'+pair(caption('Next adventure'),icon('send',22))+'<div class="psPerforated"></div>'+
     (next?choice(next):display(goal||'Where would you go with a free weekend?'))+earn('calendar','Plan a date')+'</div>'
   }
   case 11:{
    return '<div class="psLetter"><div>'+lead('For the future')+
     (last?choice(last):display('What would you like to pass on?'))+'</div><span class="psStamp">'+icon('mail',24)+'</span></div>'
   }
  }
 }
 function actions(n:number,note:string,live=false){
  return '<div class="psActions">'+btn(note,icon('pen',16)+'<span>'+e(live?'Write a note':noteLabels[n])+'</span>',live?'psSecondary':'psPrimary')+
      btn('guide-'+id(n),icon('edit',16)+'<span>Goals & answers</span>','psSecondary')+'</div>'
 }
 function pillar(n:number){
  const expanded=!!document.querySelector('#dialog .psSpace[data-art-open]');
  const entered=beforePillar(n);
  const nav=ctx.brief?.nav(n),next=nav?.next??(n+1)%12;
  const number=id(n),p=pInfo(n),root=open(names[n],'Pillar '+number,nav?'brief-back':'pillars',nav?(nav.total===12?'Gallery':'Highlights'):'Twelve pillars');
  const select=()=>{
   if(!nav?.point.select||!root.isConnected)return;
   const term=nav.point.select.toLowerCase();
   const buttons=Array.from(root.querySelectorAll('[data-instrument] button[aria-pressed]')) as HTMLButtonElement[];
   const hit=buttons.find(b=>[b.getAttribute('aria-label'),b.textContent].some(t=>t?.toLowerCase()===term||t?.toLowerCase().startsWith(term+' · ')));
   if(hit?.getAttribute('aria-pressed')==='false')hit.click()
  };
  artwork(root,n,false,expanded);
  entered(root.closest('.psSheet') as HTMLElement);
  if(document.getElementById('glide'))return;
  const topic=n===1?'/api/vault/doc/north-star':n===8?'/api/vault/projects':'';
  root.classList.add('psView');
  const panel=(data,detail,extra)=>panelFor(n)(n,{...ctx,data,detail,extra,preview,icon});
  const folder=p.folder||number+'-'+names[n].toLowerCase();
  if(!preview)root.innerHTML='<div class="psPending" role="status">Opening '+e(names[n])+'…<i></i><i></i></div>';
  void draw(root,async()=>{
   if(preview){const {data,detail,extra}=sample(n);return [data,detail,extra]}
   return Promise.all([api('/api/pillars/'+number),api('/api/vault/pillars/'+encodeURIComponent(folder)).catch(()=>null),
   topic?api(topic).catch(()=>null):null]).catch(err=>[null,null,null,err])},([data,detail,extra,failure])=>{
   if(!data)return '<p class="psLine" role="alert">'+e(failure?.message||'This pillar couldn’t load.')+'</p>'+small('pillar-'+n,'Try again','reset');
   // Some vault summaries omit empty collections. Give every dashboard
   // the same shape, including Lifestyle and Legacy on an empty account.
   const entries=visiblePillarItems(data.entities),notes=visiblePillarItems(detail?.notes),links=data.links||[];
   data={...data,entities:entries};
   if(detail)detail={...detail,notes};
   const instrument=panel(data,detail,extra);
   if(!preview&&n<8&&n!==3){
    // Brief index entries do not include measurement fields. Load a bounded set only while this view is active.
    const types=[['event','habit'],['assessment','role'],['metric'],[],['person'],['resource','skill'],['credential','role','chapter'],['content']][n];
    const rows=entries.filter(v=>!v.fields&&types.includes(v.type)&&v.name&&!v.unconfirmed).slice(0,8);
    if(rows.length)void (async()=>{
     const full=new Map();
     for(let i=0;i<rows.length&&root.isConnected;i+=4){
      await Promise.all(rows.slice(i,i+4).map(async v=>{
       try{
        const {entity}=await api('/api/entities/'+encodeURIComponent(v.name)+'?type='+encodeURIComponent(v.type));
        if(entity?.id===v.id&&v.type===entity.type)full.set(v,entity)
       }catch{/* The list and starter actions remain available. */}
      }))
     }
     const slot=root.querySelector('.paRecords') as HTMLElement|null;
     if(!root.isConnected||!slot||!full.size||slot.contains(document.activeElement))return;
     const html=panel({...data,entities:entries.map(v=>full.get(v)||v)},detail,extra);
     if(html){slot.hidden=false;slot.classList.add('psInteractive');slot.innerHTML=html;select()}
    })()
   }
   if(!preview)queueMicrotask(()=>{
    if(!root.isConnected)return;
    const addSaved=mountPillarHistory(root,entries,notes,recLink,
     v=>item('rec-note-'+e(v.id),e(v.title),'','chev',icon('note',18)));
    mountPillarLayout(root,n);
    if(n!==5&&ctx.roomSnapshot)attachRoom(root.closest('.psSheet') as HTMLElement,n,ctx,{entries,notes,goal:detail?.goals,projects:extra?.projects});
    mountGrowth(root,n,ctx,data,detail);
    const planner=root.querySelector('.timePlanner') as HTMLElement|null;
    if(planner)mountTimePlanner(planner,ctx);
    const tool=root.querySelector('.paTool') as HTMLElement|null;
    const salon=root.querySelector('.peopleRoom') as HTMLElement|null;
    if(salon)mountPeopleTree(salon,ctx);
    const room=root.querySelector('.stRoom') as HTMLElement|null;
    const study=room&&mountStudy(room,ctx,folder,entries,notes,addSaved,!!nav?.many);
    if(tool)mountTool(tool,n,ctx,folder,data,detail,extra,note=>{addSaved(note);study?.added(note)})
   });
   if(nav)queueMicrotask(select);
   const explore=preview?'<div class="psActions psBrowse">'+btn('guide-'+number,icon('star',16)+'<span>View goal</span>','psSecondary')+(nav&&!nav.many?btn('brief-all','All pillars','psPrimary'):btn('pillar-'+next,'<span>Next · '+names[next]+'</span>'+icon('next',16),'psPrimary'))+'</div>':'';
   const records=preview?entries.map(v=>item(key(()=>ctx.tour.detail(n,v)),e(v.name),e(String(v.type).replaceAll('_',' ')))).join(''):'';
   const body=instrument||(n===5&&!preview?'':focus(n,data,!preview&&[0,1,10].includes(n)?{...detail,goals:''}:detail,extra));
   const prompts=['What helps you feel grounded?','Who are you becoming?','What would give you more energy?','What deserves protected time?','Who would you like to see more often?','Which skill will you use next?','What’s your next career move?','What do you want to be known for?','Which project matters most?','What would financial freedom make possible?','What would you love to experience?','What do you want to leave behind?'];
   const goalCover=preview?'':'<div class="psGoal">'+vignette(n)+caption(detail?.goals?'My goal':detail?'Set a direction':'My goal')+
    '<div class="psLine">'+goalText(detail?.goals||(detail?prompts[n]:'Goals unavailable. Reopen this pillar to retry.'),e)+'</div></div>';
   const panelBody=n===3&&!preview?'<div class="psFocus psDay"><section class="timePlanner" aria-label="Day planner" data-instrument="time"></section><div class="psFocus3 tpBudget paRecords'+(instrument?' psInteractive':'')+'">'+body+'</div></div>':
    preview?'<div class="psFocus psFocus'+n+(instrument?' psInteractive':'')+'">'+body+'</div>':
    '<div class="psFocus paStack">'+(n===4?'<section class="peopleRoom" aria-label="Relationship map"></section>':'')+(n===5?'<section class="stRoom" aria-label="Learning study"></section>':'')+'<section class="paTool" data-instrument="action" aria-label="'+names[n]+' activity"></section>'+
    '<div class="paRecords psFocus'+n+(instrument?' psInteractive':'')+'"'+(instrument||n!==5&&(entries.length||notes.length||detail?.goals||[0,1,4,8].includes(n))?'':' hidden')+'>'+body+'</div></div>';
   const strategy=preview?null:ctx.strategyFor?.(n);
   const link=strategy?btn('strategy-'+n,icon('rise',18)+'<span><small>Review 90-day plan</small>'+e(strategy.metric)+'</span>'+icon('next',16),'spSaved'):'';
   return link+panelBody+(preview?'':'<div class="psAside">'+goalCover)+
    (preview?explore:actions(n,key(()=>{addNote(n);artwork(document.querySelector('#dialog form.lsView')!,n,true)}),true))+
    (release&&!preview&&ctx.isNative?.()&&!ctx.isTrial?.()?btn('coach-'+n,icon('rise',17)+'<span>Plan my '+e(names[n].toLowerCase())+' goal</span>'+icon('next',16),'scPillar'):'')+
    (nav?btn('brief-ask',icon('mic',16)+'Ask another question','brAnother'):'')+
    (!preview?'<div class="psActivity">':'')+
    (preview&&entries.length?head('Filed here · '+entries.length)+records:'')+
    (!entries.length&&!notes.length?'<div class="psEmpty">'+line(detail?'Your '+names[n].toLowerCase()+' notes and records will appear here.':'Pillar notes unavailable. Reopen this pillar to retry.')+'</div>':'')+
    (!preview?'</div>':'')+
    (links.length?head('Shared with')+links.filter(a=>names[+a.pillar-1]).map(a=>pRow(+a.pillar-1,howMany(a.via.length,'shared record'))).join(''):'')+
    (preview?'':'<details class="psAbout"><summary>About '+names[n]+icon('down',16)+'</summary>'+
     line(data.purpose||p.title||names[n])+'<div class="psTags">'+(data.domains||[]).map(a=>'<span>'+e(a.name)+'</span>').join('')+'</div>'+
     line(amount(data.numbers?.hours_this_week)+'h in the past 7 days · '+amount(p.answered)+' of '+amount(p.total)+' questions answered')+'</details>')+
    small('guide-measures','See all measures','time')+hud('lifeos/'+number,'Original dashboard')+(preview?'':'</div>')
  })
 }
 return {directory,pillar,artwork,focus,actions}
}

// Autoplay uses the live dashboard renderer without access to the signed-in
// user's services. The tour's pointer can only point at inert elements.
export function guidedDashboard(n:number){
 const escape=(text:unknown)=>String(text).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
 const btn=(action:string,html:string,cls:string)=>'<span class="glControl '+cls+'" data-point="'+action+'">'+html+'</span>';
 const studio=signatureStudio({escape,btn,life:()=>({today:new Date().toISOString().slice(0,10),person:{}})});
 const numbers=n===9?{money_per_month:{income:4500,living:3050}}:{};
 return '<div class="glHead"><div><span class="psCaption">'+captions[n]+'</span><h2>'+names[n]+'</h2></div>'+
  scene(n)+'</div><div class="glLive"><div class="psFocus psFocus'+n+'">'+
  studio.focus(n,{numbers,entities:[]},{notes:[]},n===8?{projects:[]}:null)+'</div>'+studio.actions(n,'note')+'</div>'
}
