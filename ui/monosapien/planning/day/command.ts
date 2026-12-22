import {mountScenery} from './scenery';
import {release} from './release';
import {createTimeline} from './timeline';
import {$,icon,names} from './craft';
import {preview,standalone,now} from './showcase';
import {dailyTasks,due} from './dayContext';
import {dayText} from './dayPicker';

const num=(x:number)=>x.toFixed(2);
const sequence=(count:number,fn:(index:number)=>string)=>Array.from({length:count},(_,i)=>fn(i)).join('');
const radial=(r:number,a:number)=>num(Math.cos(a)*r)+' '+num(Math.sin(a)*r);
const arc=(r:number,a:number,b:number)=>'M'+radial(r,a)+' A'+r+' '+r+' 0 '+(b-a>Math.PI?1:0)+' 1 '+radial(r,b);
const tau=Math.PI*2;
const timeMinutes=(s:string)=>/^\d\d:\d\d/.test(s)?+s.slice(0,2)*60 + +s.slice(3,5):NaN;
const stamp=(m:number)=>String(Math.floor(m/60)%24).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const pct=(n:number)=>Math.max(0,Math.min(100,Number(n)||0));

export function commandDeck({host,visual,btn,escape:e,handle,api,show,small,tone}){
 host.classList.add('commandDeck');
 if(preview)host.classList.add('isSample');
 mountScenery(host);
 $('dcStage').insertAdjacentHTML('beforeend','<div id="cmLabel" hidden></div>');
 const toggle=preview?'tour-intro':'tour-open';
 // In the release the avatar is the single profile menu. The separate
 // switch is only for moving in and out of the offline presentation.
 if(!release)host.querySelector('.dcTools')!.insertAdjacentHTML('afterbegin',
  btn(toggle,'<i></i><span>'+(preview?'Sample day':'View sample')+'</span>'+icon(preview&&!standalone?'open':'chev',14),'cmSwitch',preview?(standalone?'Sample data':'Sample day · About this preview'):'Explore sample dashboards'));
 $('dcFollow').classList.add('cmPrimary');
 const ribbon=()=>'<i aria-hidden="true" class="cmBead"></i>';
 const header=(t:string,k:string,meta='')=>btn(k,ribbon()+'<span>'+t+'</span><small>'+meta+'</small>'+icon('chev',15),'cmHead');
 let snapshot:any;
 const dates=release?createTimeline({api,show,btn,small,tone,escape:e,redraw:timeline}):null;
 let dial:(n:number)=>void=()=>{};
 const symbols=visual.querySelectorAll("#orbit button");
 function clear(){
  dates?.clear();
  snapshot=null;dial=()=>{};
  for(const id of ['events','dcFollow','dcActions','dcActivity','cmPeek','cmLabel'])$(id).replaceChildren();
  $('dcAgenda').querySelector('.dcHead')!.replaceChildren();
  mark(-1);
 }
 function mark(n:number){
  const top=$('cmLabel');
  if(!top)return;
  dial(n);
  symbols.forEach((target,i)=>target.classList.toggle("cmActive",i===n));
  top.hidden=n<0||!snapshot;
  if(n<0||!snapshot)return;
  const p=snapshot.life.pillars[n];
  top.textContent=names[n]+(p?.title?.includes(' & ')?'  ·  '+p.title.split(' & ').slice(1).join(' & '):'');
 }
 symbols.forEach((target,n)=>{
  for(const name of ['pointerenter','focus'])target.addEventListener(name,()=>mark(n));
  for(const name of ['pointerleave','blur'])target.addEventListener(name,()=>mark(-1));
 });
 function radialSummary(){
  const {life}=snapshot;
  const list=life.pillars;
  const score=()=>Math.round(list.reduce((a,p)=>a+pct(p.pct),0)/Math.max(1,list.length));
  const segments=sequence(12,i=>{
   const a=(i-3)*tau/12+.035,b=a+tau/12-.07,d=a+(b-a)*.5;
   const v=pct(list[i]?.pct);
   return '<g data-sector="'+i+'" tabindex="0" role="button" aria-label="'+names[i]+', '+v+'% known"><path d="'+arc(80,a,b)+'" stroke="#ffffff21" stroke-width="10"/>'+
    (v?'<path class="cmPercent" d="'+arc(80,a,a+(b-a)*v/100)+'" stroke="url(#cmSilver)" stroke-width="10" pathLength="100"/>':'')+
    '<path class="cmHot" d="'+arc(80,a,b)+'" stroke-width="32" stroke="transparent" pointer-events="stroke"/>'+
    '<circle cx="'+num(Math.cos(d)*96)+'" cy="'+num(Math.sin(d)*96)+'" r="1.9" fill="#f0d5a8"/></g>'
  });
  const ticks=sequence(96,i=>'<path d="M'+radial(i%8?104:100,i*tau/96)+'L'+radial(108,i*tau/96)+'"/>');
  const gauge='<div class="cmMeter"><svg viewBox="-112 -112 224 224" fill="none" role="group" aria-label="Profile coverage by pillar"><defs><linearGradient id="cmSilver" x2=".9" y2="1"><stop stop-color="#fff3d9"/><stop offset="1" stop-color="#bb9563"/></linearGradient></defs>'+
   '<g stroke="#f1ddbd" stroke-opacity=".47">'+ticks+'</g><circle r="68" stroke="#e9dfd622"/>'+segments+'</svg>'+
   btn('pillars','<strong>'+score()+'<em>%</em></strong><small>Filled in</small>','cmScore','All twelve pillars')+'</div>';
  dial=(n:number)=>{
   const p=list[n],label=$('cmFocusLabel'),key=$('cmFocusName'),count=$('cmFocusStat');
   if(!label)return;
   label.textContent=p?'Pillar '+String(n+1).padStart(2,'0'):'Your profile';
   key.textContent=p?names[n]:'12 pillars';
   count.textContent=p?p.pct+'% filled in':life.streak?.days?life.streak.days+' day streak':'View progress';
   $('dcFollow').querySelector('.cmScore strong')!.innerHTML=(p?pct(p.pct):score())+'<em>%</em>';
   $('dcFollow').querySelectorAll('[data-sector]').forEach(el=>el.classList.toggle('active',el.getAttribute('data-sector')===String(n)));
  };
  $('dcFollow').innerHTML='<div class="cmMeterWrap">'+gauge+btn('brief-gallery','<small id="cmFocusLabel"></small><b id="cmFocusName"></b><span id="cmFocusStat"></span>'+icon('chev',15),'cmFocus','','id="cmFocus"')+'</div>';
  mark(-1);
  $('dcFollow').querySelectorAll<SVGGElement>('[data-sector]').forEach(el=>{
   const n=Number(el.dataset.sector);
   el.onpointerenter=el.onfocus=()=>mark(n);
   el.onpointerleave=el.onblur=()=>mark(-1);
   el.onclick=()=>handle('pillar-'+n);
   el.onkeydown=ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();handle('pillar-'+n)}}
  })
 }

 function timeline(){
  const {timeFor,clock}=snapshot;
  const events=dates?.rows()||snapshot.events;
  const isToday=!dates||dates.current();
  const current=isToday?timeMinutes(clock(now())):720;
  const entries=events.map((s,j)=>({j,minute:timeMinutes(timeFor(s)),s})).filter(v=>Number.isFinite(v.minute));
  const first=Math.min(360,Math.floor(current/60)*60,...entries.map(v=>Math.floor(v.minute/60)*60));
  const last=Math.max(1320,Math.ceil(current/60)*60,...entries.map(v=>Math.ceil(v.minute/60)*60));
  const pos=(m:number)=>pct((m-first)/(last-first)*100);
  const controls=sequence((last-first)/15+1,i=>{
   const minute=first+i*15;
   return '<span class="cmTick '+(minute%60?'':'major')+'" style="left:'+pos(minute)+'%">'+(minute%180===0?'<time>'+stamp(minute)+'</time>':'')+'</span>'
  });
  const selectedButton=$('dcActivity');
  const returningToday=document.activeElement?.matches('#dcActivity .tmDock [data-act="timeline-today"]');
  selectedButton.innerHTML=(dates?dates.bar():header('Timeline','calendar'))+'<div class="cmTrack">'+(isToday?'<div class="cmPlayed" style="width:'+pos(current)+'%"></div>':'')+controls+
   (isToday?'<b class="cmHere" style="left:'+pos(current)+'%"></b>':'')+
   entries.map(({j,s,minute})=>'<button type="button" data-position="'+j+'" class="cmPoint" style="left:'+pos(minute)+'%" aria-label="'+e(timeFor(s)+' '+s.title)+'"><i></i></button>').join('')+
   '<div class="cmMarker" hidden></div></div>'+btn('activity',icon('time',18)+'<span>Activity</span>'+icon('chev',15),'cmHistory');
  const track=selectedButton.querySelector<HTMLElement>('.cmTrack')!;
  // Today disappears when selected. Keep keyboard users on the date.
  if(returningToday&&isToday)selectedButton.querySelector<HTMLButtonElement>('.tmOpen')?.focus({preventScroll:true});
  const tip=track.querySelector<HTMLElement>('.cmMarker')!;
  function highlight(p:number,j=-1){
   const m=Math.round((first+p/100*(last-first))/5)*5;
   const hit=j>=0?entries.find(v=>v.j===j):entries.filter(v=>Math.abs(pos(v.minute)-p)<1.7)
    .sort((a,b)=>Math.abs(pos(a.minute)-p)-Math.abs(pos(b.minute)-p))[0];
   tip.hidden=false;tip.style.left='clamp(84px,'+p+'%,100% - 84px)';
   tip.textContent=hit?timeFor(hit.s)+' · '+hit.s.title:stamp(m);
  }
  track.onpointermove=ev=>{
   const r=track.getBoundingClientRect(),b=(ev.target as Element).closest<HTMLButtonElement>('[data-position]');
   if(b)highlight(timePos(Number(b.dataset.position)),Number(b.dataset.position));
   else highlight(pct((ev.clientX-r.x)/r.width*100))
  };
  const timePos=(j:number)=>pos(timeMinutes(timeFor(events[j])));
  track.onpointerleave=()=>tip.hidden=true;
  track.querySelectorAll<HTMLButtonElement>('[data-position]').forEach(b=>{
   const j=Number(b.dataset.position);
   b.onfocus=()=>highlight(timePos(j),j);b.onblur=()=>tip.hidden=true;
   b.onclick=()=>handle((dates?'timeline-event-':'event-')+j)
  });
  track.onclick=ev=>{if(!(ev.target as Element).closest('button'))handle(dates?'timeline':'calendar')}
 }
 function render(s){
  snapshot=s;
  const {events,approvals,tasks,people,calendarState,taskState,queueState,peopleState,timeFor,clock}=s;
  const open=dailyTasks(tasks,s.life.today);
  const personal=host.querySelector('.cmSwitch');
  if(!release&&!preview&&s.native){
   personal.dataset.act='personal';
   personal.setAttribute('aria-label','Personalize Monosapiens');
   personal.querySelector('span').textContent=s.life.person?.alias?'Your space':'Make it yours';
  }
  const current=clock(now()),next=events.findIndex(ev=>!ev.done&&!ev.all_day&&timeMinutes(timeFor(ev))>=timeMinutes(current));
  const first=next<0?Math.max(0,events.length-3):Math.min(next,Math.max(0,events.length-3));
  $('dcAgenda').querySelector('.dcHead')!.innerHTML=header(next>=0?'Coming up':'Today','calendar',calendarState==='Cached schedule'?'Cached':events.length?String(events.length).padStart(2,'0'):'');
  $('events').innerHTML=events.length?events.slice(first,first+3).map((ev,j)=>{
   const n=j+first;
   const sub=ev.location||(ev.all_day?'All day':ev.done?'Completed':ev.end?'Until '+timeFor({start:ev.end}):'Calendar');
   return btn('event-'+n,'<time>'+e(timeFor(ev))+'</time><span class="dcPin"></span><div><b>'+e(ev.title||ev.summary||'Event')+'</b><small>'+e(sub)+'</small></div>'+icon('chev',14),'dcEvent '+(n===next?'next':ev.done?'past':''))
  }).join(''):btn('calendar','<span>'+(['No events today','Monosapiens calendar'].includes(calendarState)?'Nothing scheduled yet.':e(calendarState))+'</span><small>Open calendar '+icon('next',14)+'</small>','cmEmpty');
  const count=approvals.length;
  $('dcActions').innerHTML=header(count?'Approvals':'Priorities',count?'queue':'rec-tasks',count||open.length?String(count||open.length).padStart(2,'0'):'')+
   (count?btn('queue',icon('shield',20)+e(approvals[0].text||'Review an action')+icon('chev',15),'cmTask'):
    open.length?open.slice(0,2).map((t,j)=>{
     const d=due(t),dated=release&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d));
     const when=dated?(d===s.life.today?'Today':(d<s.life.today?'Earlier · ':'')+dayText(d)):'';
     return btn('rec-task-'+Number(t.id),'<span class="cmPriority">'+(t.star?icon('star',16):'0'+(j+1))+'</span><span>'+(when?'<small style="display:block;color:#e2c399">'+e(when)+'</small>':'')+e(t.text||t.title)+'</span>'+icon('chev',15),'cmTask')
    }).join(''):
    btn('rec-addTask','<span>'+e(taskState||'Nothing pending.')+'</span><small>New task '+icon('plus',14)+'</small>','cmEmpty'))+
    (queueState?btn('queue',e(queueState),'cmMinor'):'')+
    btn('rec-people','<span class="cmStack">'+(people.length?people.slice(0,3).map(p=>'<i>'+e(String(p.name||'').split(/\s+/).slice(0,2).map(w=>w[0]).join(''))+'</i>').join(''):'<i>'+icon('plus',16)+'</i>')+'</span><span>'+e(peopleState||'People')+'</span>'+icon('chev',15),'cmPeople');
  radialSummary();dates?.sync(s);timeline();
  const brief=$('cmPeek');
  if(brief){
   if(events.length&&(next>=0||!open.length)){
    const step=(delta:number)=>events.length<2?'':'<button type="button" class="cmStep" data-step="'+delta+'" aria-label="'+(delta<0?'Previous event':'Next event')+'">'+icon(delta<0?'left':'chev',16)+'</button>';
    let selected=next<0?events.length-1:next;
    brief.innerHTML=step(-1)+'<button type="button" class="cmPeekBtn" aria-live="polite"></button>'+step(1);
    const face=brief.querySelector<HTMLButtonElement>('.cmPeekBtn')!;
    const display=(change:number)=>{
     selected=(selected+change+events.length)%events.length;
     const event=events[selected];
     face.dataset.act='event-'+selected;
     face.innerHTML='<time>'+e(timeFor(event))+'</time><span>'+e(event.title||event.summary||'Event')+'</span>'+
       (events.length>1?'<b aria-hidden="true" class="cmProgress" style="--at:'+pct(100*selected/(events.length-1))+'%"></b>':icon('chev',15));
    };
    display(0);
    brief.querySelectorAll<HTMLButtonElement>('[data-step]').forEach(el=>el.onclick=()=>display(Number(el.dataset.step)));
   }else{
    const when=open.length&&due(open[0]),label=when&&when<=s.life.today?(when===s.life.today?'Today':'Overdue'):'';
    brief.innerHTML=btn(open.length?'rec-task-'+Number(open[0].id):'pillars',
     (label?'<time>'+label+'</time>':icon(open.length?'star':'sun',17))+'<span>'+e(open[0]?.text||'Explore the twelve pillars')+'</span>'+icon('chev',15),'cmPeekBtn');
   }
  }
  return {next,pending:count,open}
 }
 return {render,clear,action:(k:string)=>dates?.action(k)}
}
