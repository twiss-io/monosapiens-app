import {northStarText,signatureStudio,visiblePillarItems} from './signature';
import {icon,gem,names} from './craft';
import {localDates} from './dailyInsight';
import {bindDayPicker,dayText,shiftDay} from './dayPicker';

const idOf=(n:number)=>String(n+1).padStart(2,'0');
const pretty=(s:unknown)=>String(s??'').replaceAll('_',' ');
const amount=(v:unknown)=>Number(v||0).toLocaleString('en-GB',{maximumFractionDigits:2});
const bar=(value:number,max=100)=>'<span class="lsTrack"><i style="width:'+Math.min(100,Math.max(0,Number(value||0)*100/(max||1)))+'%"></i></span>';
const title=(text:string)=>'<h3>'+text+'</h3>';
const tools='tools-all';

export function makeLifeStudio(ctx){
 const {api,life,show,btn,item,main,small,tone,escape:e,handle,compose,filed,refresh,isTrial,hud}=ctx;
 let keys=new Map<string,()=>void>(),seq=0;
 // The browser owns the initial values, including time zone defaults and
 // checked interests. Nothing from the form is persisted until Save.
 const editor=()=>document.querySelector<HTMLElement>('#dialog .lifeStudio .lsView:has(.lsField):not([data-saved])');
 const saving=()=>editor()?.getAttribute('aria-busy')==='true'||!!document.querySelector('#dialog :is(.timePlanner,.paTool)[aria-busy=true]');
 function dirty(){
  if(document.querySelector('#dialog :is(.timePlanner,.paTool)[data-draft]'))return true;
  const root=editor();
  return !!root&&Array.from(root.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea')).some(el=>
   el instanceof HTMLInputElement&&el.type==='checkbox'?el.checked!==el.defaultChecked:el.value!==el.defaultValue)
 }
 const unsaved=()=>saving()||dirty();
 function canLeave(){
  if(saving())return false;
  if(!dirty())return true;
  if(!window.confirm('Discard your unsaved changes? Choose Cancel to keep editing.'))return false;
  // Multiple guards can run during the same navigation. Ask just once.
  const draft=document.querySelector('#dialog :is(.timePlanner,.paTool)[data-draft]');
  if(draft){
   draft.removeAttribute('data-draft');
   queueMicrotask(()=>{if(draft.isConnected)draft.setAttribute('data-draft','true')})
  }
  return true
 }
 function key(fn:()=>void){const k='ls-'+(++seq);keys.set(k,fn);return k}
 function open(name:string,caption:string,back:string,backLabel:string){
  keys.clear();
  show(e(name),'<div class="lsBody">'+small(back,backLabel,'left')+'<div class="lsView" aria-live="polite">'+tone('Loading…')+'</div></div>',e(caption),'lifeStudio');
  return document.querySelector<HTMLElement>('#dialog .lsView')!
 }
 async function draw(root:HTMLElement,load:()=>Promise<any>,render:(data:any)=>string){
  try{const data=await load();if(root.isConnected)root.innerHTML=render(data)}
  catch(err){if(root.isConnected)root.innerHTML=tone(e(err.message))+small(tools,'All tools','left')}
 }
 async function write(root:HTMLElement,run:()=>Promise<any>,success:()=>void){
  if(!root.isConnected||root.hasAttribute('aria-busy'))return;
  const error=root.querySelector<HTMLElement>('.error')!;
  const controls=root.querySelectorAll<HTMLInputElement>('input,textarea,button');
  root.setAttribute('aria-busy','true');error.textContent='Saving…';
  try{
   const response=run();controls.forEach(c=>c.disabled=true);
   await response;
   if(root.isConnected){root.dataset.saved="true";success()}else void refresh()
  }catch(err){
   error.textContent=err.message;controls.forEach(c=>c.disabled=false);root.removeAttribute('aria-busy')
  }
 }
 const error='<div class="error" role="alert"></div>';
 const field=(name:string,label:string,value:any='',multiline=false,placeholder='')=>
  '<label class="lsField">'+label+(multiline?'<textarea rows="4" maxlength="16000" name="'+name+'" placeholder="'+e(placeholder)+'">'+e(value)+'</textarea>':
   '<input name="'+name+'" maxlength="600" placeholder="'+e(placeholder)+'" value="'+e(value)+'">')+'</label>';
 const stats=(values:any[])=>'<div class="lsStats">'+values.map(([val,label])=>'<div><b>'+e(val)+'</b><small>'+e(label)+'</small></div>').join('')+'</div>';
 const pInfo=(n:number)=>life().pillars.find(p=>Number(p.id)===n+1)||{};
 const pRow=(n:number,caption:string)=>item('pillar-'+n,names[n],caption,'chev',gem(n,36));
 const dataField=(v:any)=>Array.isArray(v)?v.join(', '):typeof v==='object'?JSON.stringify(v):v;
 const recLink=(v:any,detail='')=>item(key(()=>record(v)),e(v.name),e([v.unconfirmed?'Review':'',pretty(v.type),detail].filter(Boolean).join(' · ')));
 const {directory,pillar,artwork}=signatureStudio({...ctx,key,pInfo,open,draw,recLink,pRow,record});
 function record(v:any){
  if(!v)return;
  const back=Number(v.pillars?.[0]?.id||v.pillars?.[0])-1;
  const root=open(v.name,pretty(v.type),names[back]?'pillar-'+back:'pillars',names[back]||'Twelve pillars');
  void draw(root,()=>api('/api/entities/'+encodeURIComponent(v.name)+'?type='+encodeURIComponent(v.type)),({entity:d})=>{
   if(!d||d.id!==v.id||d.type!==v.type)return tone('The record has changed. Reopen the pillar to find it.')+small('pillars','All pillars','left');
   const endpoint='/api/entities/'+encodeURIComponent(v.type)+'/'+encodeURIComponent(v.id);
   const confirm=key(()=>void write(root,()=>api(endpoint+'/confirm','POST'),()=>filed('Confirmed · '+v.name)));
   const forget=key(()=>{
    const check=open('Forget this record?',pretty(v.type),'pillars','All pillars');
    check.innerHTML=tone('Remove “'+e(v.name)+'” and its links from your vault? This cannot be undone. Conversation history and independent notes can still contain the original words.')+
     error+main(key(()=>void write(check,()=>api(endpoint+'/forget','POST'),()=>filed('Removed · '+v.name))),'Forget record','close')+
     small(key(()=>record(v)),'Keep this record','left')
   });
   const fields=Object.entries(d.fields||{}).filter(([k,x])=>!['name','type'].includes(k)&&x!=null&&x!=='');
   const links=(list:any[],label:string)=>list?.length?title(label)+list.map(r=>recLink(r,pretty(r.field))).join(''):'';
   return (d.unconfirmed||v.unconfirmed?tone('This entry is waiting for your review.')+main(confirm,'Confirm record','check'):'')+
    '<dl class="entityFields">'+fields.map(([k,x])=>'<dt>'+e(pretty(k))+'</dt><dd>'+e(dataField(x))+'</dd>').join('')+'</dl>'+
    (d.pillars?.length?title('Why it belongs here')+d.pillars.filter(a=>names[+a.id-1]).map(a=>pRow(+a.id-1,e(a.why?.join(' · ')))).join(''):'')+
    links(d.links,'Links to')+links(d.linked_from,'Mentioned in')+
    (v.type==='person'?small('rec-person-'+e(v.id),'Open contact','note'):'')+
    (isTrial()?'':small(key(()=>compose('Please correct the record “'+v.name+'”. The change is ')),'Prepare a correction','edit'))+
    error+(d.room?tone('Manage the original entry in '+e(d.room)+'.'):small(forget,'Forget this record','close'))
  })
 }
 function doc(kind:string){
  const profile=kind==='profile',name=profile?'My profile':kind==='north-star'?'North Star':'This season';
  const fromProfile=!!document.querySelector('#dialog .personalSpace');
  const root=open(name,'Life OS',fromProfile?'personal':tools,fromProfile?'Profile':'All tools'),endpoint='/api/vault/doc/'+kind;
  void draw(root,()=>api(endpoint),d=>{
   const meta=d.meta||{},get=(k:string)=>root.querySelector<HTMLInputElement>('[name="'+k+'"]')!.value;
   const focus=String(meta.focus||'');
   const save=(resume:boolean)=>key(()=>void write(root,async()=>{
    const data:any={};
    if(profile){
     data.alias=get('alias').trim();
     if(!data.alias)throw Error('Enter the name you’d like me to use.');
     data.timezone=get('timezone').trim();
     if(data.timezone)try{new Intl.DateTimeFormat('en',{timeZone:data.timezone})}catch{throw Error('Use a time zone such as Asia/Singapore.')}
     data.focus=Array.from(root.querySelectorAll<HTMLInputElement>('[name="focus"]:checked')).map(n=>n.value).join(', ');
     if(!meta.onboarded)data.onboarded=life().today||new Date().toISOString().slice(0,10);
    }
    return api(endpoint,'PUT',{version:d.version,body:get('body'),meta:data})
   },()=>{if(resume){void refresh();handle('guide-resume')}else filed(name)}));
   const intro=profile?field('alias','What should I call you?',meta.alias)+field('timezone','Time zone',meta.timezone||Intl.DateTimeFormat().resolvedOptions().timeZone)+
    title('Where would you like to start?')+'<div class="lsSelect">'+names.map((t,n)=>{
     const name=pInfo(n).title||t;
     return '<label><input type="checkbox" name="focus" value="'+e(name)+'" '+(focus.includes(name)||focus.split(', ').includes(t)?'checked':'')+'>'+gem(n,23)+t+'</label>'
    }).join('')+'</div>':tone(kind==='north-star'?'What do you want to be working towards over the next few years?':'What deserves your time and attention right now?');
   const body=kind==='north-star'&&!northStarText(d.body)?'':d.body;
   return intro+field('body',profile?'About me':'My priorities',body,true)+error+
    (profile?main(save(true),'Save & continue setup','next')+small(save(false),'Save profile','check'):main(save(false),'Save','check'))
  })
 }
 function resumeSetup(){
  const root=open('Getting to know you','Life OS','guide-profile','My profile');
  void draw(root,async()=>Promise.all([api('/api/vault/doc/profile'),api('/api/onboarding/questions')]),([d,{questions}])=>{
   const focus=String(d.meta.focus||'');
   const waiting=questions.filter(q=>!q.answered);
   const order=names.map((name,n)=>({name,n,p:pInfo(n)})).filter(v=>waiting.some(q=>q.pillar.startsWith(idOf(v.n)+'-')));
   const top=order.find(v=>focus.includes(v.p.title)||focus.split(', ').includes(v.name))||order[0];
   return title('Pillar questions')+stats([[questions.length-waiting.length,'Answered'],[waiting.length,'Remaining']])+
    (top?tone('Let’s start with '+e(top.name.toLowerCase())+'. Each answer is saved to your vault so you can pick up on either device.')+
      main('guide-'+idOf(top.n),'Continue with '+top.name,'next'):tone('You’re all caught up. Revisit any pillar when things change.'))+
    small('pillars','Browse all pillars','left')
  })
 }
 function questionnaire(n:number){
  const id=idOf(n),root=open(names[n],'Goals & answers','pillar-'+n,'Back to '+names[n]);
  artwork(root,n,true);
  void draw(root,async()=>{
   const folder=pInfo(n).folder||(await api('/api/vault/pillars')).pillars.find(p=>p.id.startsWith(id+'-'))?.id;
   if(!folder)throw Error('This pillar is unavailable.');
   return api('/api/vault/pillars/'+encodeURIComponent(folder))
  },d=>{
   const qs=d.onboarding||[],done=qs.filter(q=>q.a).length,notes=visiblePillarItems(d.notes);
   const save=key(()=>void write(root,async()=>{
    const get=(k:string)=>root.querySelector<HTMLInputElement>('[name="'+k+'"]')!.value.trim();
    const data:any={version:d.version,why:get('why'),goals:get('goals'),current_state:get('current_state')};
    if(qs.length){
     data.answers=qs.map((q,i)=>get('q'+i));data.onboarding_version=d.onboarding_version
    }
    return api('/api/vault/pillars/'+encodeURIComponent(d.id),'PUT',data)
   },()=>{
    void refresh();
    const saved=open('Saved in '+names[n],'Life OS','pillar-'+n,'Open pillar');
    artwork(saved,n,true);
    saved.innerHTML=tone('Your goals and answers are in your vault.')+
     main('guide-resume','Continue setup','next')+small('guide-'+id,'Review answers','edit')
   }));
   return (qs.length?'<div class="lsProgress">'+done+' of '+qs.length+' answered'+bar(done,qs.length)+'</div>'+
    qs.map((q,i)=>field('q'+i,e(q.q),q.a,false,q.example||'Your answer')+
     (q.options?.length?'<div class="lsOptions">'+q.options.map(x=>btn(key(()=>{root.querySelector<HTMLInputElement>('[name="q'+i+'"]')!.value=x}),e(x),'lsOption')).join('')+'</div>':'')).join(''):'')+
    title('Your direction')+field('goals','What do you want to achieve?',d.goals)+field('why','Why does it matter?',d.why)+field('current_state','Where are you today?',d.current_state)+
    error+main(save,'Save to '+names[n],'check')+
    (notes.length?title('Pillar notes')+notes.map(note=>item('rec-note-'+e(note.id),e(note.title))).join(''):'')
  })
 }

 function measures(){
  const root=open('Measures','Life OS','pillars','All pillars');
  void draw(root,()=>api('/api/pillars/measures'),d=>{
   const overdue=d.people_overdue||[],review=d.unconfirmed||[],hours=d.hours_by_pillar||{},categories=d.hours_by_category||{},plan=d.budget?.hours||{};
   const rows=(obj:any,suffix='')=>Object.entries(obj).map(([k,v])=>'<div class="lsFact"><span>'+e(pretty(k))+'</span><b>'+amount(v)+suffix+'</b></div>').join('');
   return stats([[review.length,'To review'],[overdue.length,'Catch-ups due']])+
    (review.length?title('Check these entries')+review.map(v=>recLink(v)).join(''):'')+
    (overdue.length?title('Time to reconnect')+overdue.map(v=>item('rec-person-'+e(v.id),e(v.name),(Number.isFinite(v.days)?amount(v.days)+' days':'No meeting date recorded')+' · '+e(v.cadence))).join(''):'')+
    title('Hours by pillar · Last 7 days')+
    '<div class="lsHours">'+names.map((name,n)=>{const val=hours[idOf(n)]||0;
     return btn('pillar-'+n,'<span>'+name+'</span>'+bar(val,Math.max(1,...Object.values(hours) as number[]))+'<b>'+amount(val)+'h</b>','lsMeasure')
    }).join('')+'</div>'+tone('Only timed activities count. A single activity can appear in several pillars.')+
    (Object.keys(plan).length?title('Weekly time budget')+rows(plan,' h'):'')+
    (Object.keys(categories).length?title('Hours by category')+rows(categories,' h'):'')+
    title('Monthly cash flow')+(Object.entries(d.money_by_currency||{}).map(([currency,values])=>title(e(currency))+rows(values)).join('')||rows(d.money_per_month||{})||tone('No recurring amounts recorded.'))+small('pillar-9','View finance','next')
  })
 }
 function chronicle(){
  const root=open('Chronicle','Your progress',tools,'All tools');
  void draw(root,()=>api('/api/life'),d=>{
   const st=d.streak||{},all=d.overall||{},days=st.last9||[];
   const zone=d.person?.timezone||undefined,dayOf=localDates(zone),today=d.today||dayOf(new Date());
   const label=(day:string)=>dayText(day,{day:'numeric',month:'short',year:'numeric'});
   const clock=(timeZone?:string)=>new Intl.DateTimeFormat('en-GB',{timeZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
   let time:Intl.DateTimeFormat;
   try{time=clock(zone)}catch{time=clock()}
   const items=(d.activity||[]).map(a=>{
    const ts=String(a.ts||''),day=dayOf(ts);
    const at=day&&/(?:Z|[+-]\d\d:?\d\d)$/i.test(ts)?time.format(new Date(ts)):ts.slice(11,16);
    return {a,day,stamp:day?[label(day),at].filter(Boolean).join(' · '):''}
   });
   const markers=Array.from(new Set<string>(items.map(row=>row.day).filter(Boolean)));
   let selected=today;
   type Range='Day'|'Recent'|'Check-ins';
   const timeline=(mode:Range)=>{
    const list=items.filter(({day,a})=>mode==='Day'?day===selected:mode==='Recent'||a.kind==='checkin');
    const message=mode==='Day'?'No recent activity for this date.':
     mode==='Check-ins'?'No check-ins appear in your recent activity.':'Recent activity will appear here.';
    return list.map(({a,stamp})=>{
     const p=(a.pillars||[]).filter(id=>names[+id-1]);
     return '<details class="lsMoment"><summary><span><small>'+e([stamp,pretty(a.kind)].filter(Boolean).join(' · '))+'</small><b>'+e(a.note||pretty(a.kind))+'</b></span>'+icon('down',16)+'</summary>'+
      (p.map(id=>pRow(+id-1,'Open pillar')).join('')||tone('No pillar linked.'))+'</details>'
    }).join('')||tone(message)
   };
   const journal=()=>small('rec-day-'+selected,'Reflect on '+e(label(selected)),'pen');
   function display(mode:Range){
    root.querySelector('.lsTimeline')!.innerHTML=timeline(mode);
    root.querySelector('.chronJournal')!.innerHTML=journal();
    root.querySelectorAll('.chronRange .lsOption').forEach(el=>el.setAttribute('aria-pressed',String(el.textContent===mode)))
   }
   const swap=(mode:Range)=>btn(key(()=>display(mode)),mode,'lsOption','','aria-pressed="'+(mode==='Day')+'"');
   queueMicrotask(()=>{
    const target=root.querySelector<HTMLElement>('.chronPicker');
    if(!target?.isConnected)return;
    bindDayPicker(target,{today,selected,markers,onSelect(day){selected=day;display('Day')}})
   });
   return stats([[amount(st.days),'Day streak'],[amount(all.level||1),'Level'],[amount(all.xp),'Total XP']])+
    (days.length?title('Daily check-ins · Last 9 days')+'<div class="lsDays">'+days.map((yes,i)=>{
     // The server's streak is a sequence of civil dates, independent of the viewing device.
     const day=shiftDay(d.serverDay||today,i-days.length+1);
     return btn('rec-day-'+day,String(Number(day.slice(-2))),yes?'isMarked':'',day+(yes?' · checked in':' · journal'))
    }).join('')+'</div>':'')+
    '<div class="lsProgress">'+amount(all.into)+' of '+amount(all.need)+' XP towards the next level'+bar(all.into,all.need)+'</div>'+
    (d.noticed?.items?.length?title('Noticed')+d.noticed.items.map(m=>tone(e(m.note||m.text||m.title||m))).join(''):'')+
    title('Timeline')+'<div class="chronPicker"></div>'+
    '<div class="lsOptions chronRange" role="group" aria-label="Show activity">'+swap('Day')+swap('Recent')+swap('Check-ins')+'</div>'+
    '<small>Only your latest 30 activities appear here. Older days may be incomplete.</small>'+
    '<div class="lsTimeline">'+timeline('Day')+'</div><div class="chronJournal">'+journal()+'</div>'
  })
 }
 function action(k:string){
  if(keys.has(k))keys.get(k)!();
  else if(k==='pillars')directory();
  else if(k==='tools-chronicle'||k==='activity')chronicle();
  else if(k==='guide-measures')measures();
  else if(k==='guide-resume')resumeSetup();
  else if(/^guide-(profile|north-star|current-season)$/.test(k))doc(k.slice(6));
  else if(/^guide-(0[1-9]|1[0-2])$/.test(k))questionnaire(+k.slice(6)-1);
  else if(/^pillar-([0-9]|1[01])$/.test(k))pillar(+k.slice(7));
  else return false;
  return true
 }
 return {action,record,canLeave,unsaved}
}
