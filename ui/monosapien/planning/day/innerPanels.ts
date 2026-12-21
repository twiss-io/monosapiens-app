// The preview uses the same event, assessment, metric and weekly budget shapes as the vault.
type Row=Record<string,any>;
const isoNow=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Singapore'});
const fmt=(n:number)=>n.toLocaleString('en-GB',{maximumFractionDigits:1});
const day=(s:string)=>new Date(s.slice(0,10)+'T12:00:00Z');
const stamp=(s:string)=>day(s).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'UTC'});
const week=(date:string)=>Array.from({length:7},(_,i)=>new Date(day(date).valueOf()-(6-i)*86400000).toISOString().slice(0,10));

export function innerSample(n:number,today='2026-12-17'){
 const dates=week(typeof today==='string'&&/^\d{4}-\d\d-\d\d/.test(today)?today:'2026-12-17');
 const entry=(type:string,name:string,fields:Row)=>({id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-'),type,name,pillars:['0'+(n+1)],fields:{name,...fields}});
 const sample=(goals:string,entities:Row[],numbers:Row,extra?:any)=>({data:{entities,numbers},detail:{goals,notes:[]},extra});
 if(n===0)return sample('Start five mornings a week in stillness.',[
   ['Pause before work',0,12,'I gave myself some silence before checking messages.'],
   ['Walk at East Coast Park',1,24,'I left my phone in my pocket and listened to the waves.'],
   ['Sunday gratitude',2,16,'I called Dad to thank him for showing up.'],
   ['Quiet evening',4,18,'Rest made a difficult conversation much easier.'],
   ['Morning prayer',5,8,'I want to be more patient with my team.'],
   ['First light',6,12,'I set one intention before the day got busy.']
  ].map(([name,index,duration_min,reflection])=>entry('event',String(name),{kind:'practice',date:dates[+index],category:'faith',duration_min,reflection,status:'done'})),{hours_this_week:1.5});
 if(n===1)return sample('Make room for the people I lead to bring me their own solutions.',[
   ['Curiosity',9,'I asked what the client had already tried before pitching.'],
   ['Presence',7,'I left my phone at the door for dinner.'],
   ['Discipline',8,'I kept three mornings free for writing.'],
   ['Courage',6,'I told a partner where I thought our plan fell short.'],
   ['Generosity',9,'I made two introductions for a first-time founder.']
  ].map(([name,score,reflection])=>entry('assessment',String(name),{kind:'strengths',result:score+'/10',date:dates[6],reflection})),{hours_this_week:0},{body:'Build a generous team that can make good decisions without me.'});
 if(n===2){
  const metric=(name:string,unit:string,values:number[],target:string)=>entry('metric',name,{unit,target,readings:Object.fromEntries(dates.map((date,i)=>[date,values[i]]))});
  return sample('Keep two evenings free for a long walk on the coast.',[
   metric('Sleep','h',[6.2,7.5,7.1,8.1,6.6,7.2,7.8],'7.5 h'),metric('Steps','steps',[8100,12760,10245,6100,9350,8720,10820],'10,000 steps'),
   metric('Training','min',[35,60,25,0,45,30,45],'30 min'),
   entry('habit','Morning stretch',{status:'active',per_week:5}),
   entry('habit','Swim before breakfast',{status:'active',per_week:2})
  ],{hours_this_week:4});
 }
 if(n===3){
  const hours={work_delivery:42,sleep:56,family:25,health:10,rest:21,personal_development:14};
  return sample('Reserve the first 90 minutes after breakfast for creative work.',[
   entry('time_budget','December rhythm',{status:'active',season:'December',hours}),
   entry('event','Launch plan',{date:dates[6],start:'08:00',duration_min:90,kind:'deep_work',category:'work_delivery',status:'done'}),
   entry('event','Lunch with Mum',{date:dates[4],start:'12:30',duration_min:75,kind:'family',category:'family',status:'done'}),
   entry('event','Read by the river',{date:dates[5],start:'17:30',duration_min:45,kind:'reading',category:'personal_development',status:'done'})
  ],{hours_this_week:151,budget:{name:'December rhythm',hours,total:168},hours_by_category:{work_delivery:39,sleep:50.5,family:21,health:8.5,rest:17,personal_development:15}});
 }
}

const active=(i:number,selected:number)=>i===selected?'':' hidden';
const pick=(i:number,selected:number,label:string,html:string,extra='')=>'<button type="button" data-ip-pick="'+i+'" '+(i===selected?'':'data-pick="'+i+'"')+' aria-pressed="'+(i===selected)+'" aria-label="'+label+'" '+extra+'>'+html+'</button>';
const face=(i:number,selected:number,html:string,cls='')=>'<div class="ipFace '+cls+'" data-ip-face="'+i+'"'+active(i,selected)+'>'+html+'</div>';
const head=(name:string,right:string)=>'<div class="ipHead"><span>'+name+'</span><span>'+right+'</span></div>';
const focus=(v:string,unit:string)=>'<span class="ipValue">'+v+'<span>'+unit+'</span></span>';
const marks=(size:number,map:(i:number)=>string)=>Array.from({length:size},(_,i)=>map(i)).join('');
const coord=(angle:number,radius:number,center=100)=>[center+radius*Math.sin(angle),center-radius*Math.cos(angle)].map(v=>Number(v.toFixed(2))).join(',');
const tau=Math.PI*2;
const defs='<defs><linearGradient id="ipMetal" x1="0" x2="1" y1="0" y2=".6"><stop stop-color="#fff9eb"/><stop offset=".5" stop-color="#968772"/><stop offset=".78" stop-color="#f4d6a7"/><stop offset="1" stop-color="#d6b584"/></linearGradient><linearGradient id="ipShade" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#efd3a1" stop-opacity=".41"/><stop offset="1" stop-color="#8f764b" stop-opacity="0"/></linearGradient></defs>';
const ornament=(i:number,selected:number,html:string)=>'<g class="ipMark'+(i===selected?' ipLit':'')+'" data-ip-mark="'+i+'">'+html+'</g>';
const markers=(count:number,radius:number)=>marks(count,i=>'<path d="M'+coord(i*tau/count,radius)+'L'+coord(i*tau/count,radius-(i%5?2.5:5))+'" stroke="#c6c2bd" opacity="'+(i%5?.25:.55)+'" stroke-width=".65"/>');

function reflection(rows:Row[],today:string,e:(s:any)=>string){
 const dates=week(today),days=dates.map(date=>rows.filter(r=>r.type==='event'&&r.fields?.date?.slice?.(0,10)===date&&(!r.fields.status||r.fields.status==='done')&&(r.fields.kind==='practice'||r.fields.category==='faith')));
 const minutes=days.map(events=>events.reduce((s,{fields:f})=>s+Math.max(0,+f.duration_min||0),0));
 const count=days.filter(d=>d.length).length;
 if(count<2)return '';
 const selected=days.map(d=>d.length>0).lastIndexOf(true);
 const rings=days.map((events,i)=>{
  const r=31+i*8;
  return ornament(i,selected,'<path d="M'+(100-r)+' 100a'+r+' '+r+' 0 0 1 '+(r*2)+' 0" fill="none" stroke="transparent" stroke-width="8"/><path d="M'+(100-r)+' 100a'+r+' '+r+' 0 0 1 '+(r*2)+' 0" fill="none" class="ipOrbit" stroke-width="1.15"/>'+
   (events.length?'<circle cx="'+coord((i-3)*.38,r).replace(',','" cy="')+'" r="2.7" class="ipNode"/>':''))
 }).join('');
 return head('Quiet moments',stamp(dates[0])+' – '+stamp(dates[6]))+
  '<div class="ipSun"><svg viewBox="0 0 200 108" fill="none" aria-hidden="true">'+defs+
   '<path d="M0 100H200" stroke="#c8bca7" stroke-width=".6" opacity=".36"/>'+
   marks(81,i=>'<path d="M'+coord(-Math.PI/2+i*Math.PI/80,88)+'L'+coord(-Math.PI/2+i*Math.PI/80,i%8===0?96:91)+'" stroke="#e5d8c2" stroke-width=".5" opacity=".45"/>')+rings+
   '<path class="ipDawn" fill="url(#ipMetal)" d="M78 100a22 22 0 0 1 44 0z"/></svg>'+
   '<div>'+focus(''+count,'/ 7')+'<span>Days</span></div><div>'+focus(fmt(minutes.reduce((a,b)=>a+b,0)),'min')+'<span>Logged</span></div></div>'+
   '<div class="ipWeek">'+days.map((events,i)=>pick(i,selected,stamp(dates[i]),'<span>'+day(dates[i]).toLocaleDateString('en-GB',{weekday:'narrow',timeZone:'UTC'})+'</span><span>'+Number(dates[i].slice(-2))+'</span>','class="'+(events.length?'ipRecorded':'')+'"')).join('')+'</div>'+
   '<div class="ipReading" aria-live="polite">'+days.map((events,i)=>face(i,selected,'<b>'+e(events.map(r=>r.name).join(' · ')||'No practice logged')+(minutes[i]?' · '+fmt(minutes[i])+' min':'')+'</b><p>'+e(events[0]?.fields.reflection||stamp(dates[i]))+'</p>')).join('')+'</div>';
}
function identity(rows:Row[],e:(s:any)=>string){
 const strengths=rows.filter(r=>r.type==='assessment'&&/^\d+(?:\.\d+)?\s*\/\s*10$/.test(r.fields?.result)&&parseFloat(r.fields.result)<=10).slice(0,6);
 const len=strengths.length;
 if(len<3)return '';
 const score=(i:number)=>parseFloat(strengths[i].fields.result);
 const pts=(r:number)=>marks(len,i=>coord(i*tau/len,r||score(i)*7.6)+' ');
 const selected=1;
 return head('Strengths','Self-assessment')+
 '<div class="ipRadar"><svg aria-hidden="true" viewBox="0 0 200 200">'+defs+markers(100,96)+
 marks(5,i=>'<polygon fill="none" points="'+pts((i+1)*15.2)+'" stroke="#e9e5db" opacity=".21" stroke-width=".8"/>')+
 marks(len,i=>'<path d="M100 100L'+coord(i*tau/len,82)+'" stroke="#e8e4dc" opacity=".2" stroke-dasharray="2 3"/>')+
 '<polygon class="ipRadarFill" fill="url(#ipShade)" points="'+pts(0)+'" stroke="url(#ipMetal)" stroke-width="1.75"/>'+
 marks(len,i=>ornament(i,selected,'<path fill="transparent" d="M100 100L'+coord((i-.5)*tau/len,94)+'A94 94 0 0 1 '+coord((i+.5)*tau/len,94)+'Z"/><path stroke="#ffddad" stroke-width="1.2" d="M100 100L'+coord(i*tau/len,score(i)*7.6)+'"/><circle cx="'+coord(i*tau/len,score(i)*7.6).replace(',','" cy="')+'" r="4" class="ipNode"/>'))+'</svg>'+
 '<div class="ipAxes">'+strengths.map((s,i)=>pick(i,selected,e(s.name+' · '+score(i)+' out of ten'),'<span>'+e(s.name)+'</span><b>'+score(i)+'</b>')).join('')+'</div></div>'+
 '<div class="ipReading" aria-live="polite">'+strengths.map((s,i)=>face(i,selected,'<b>'+e(s.name)+' · '+score(i)+' / 10</b><p>'+e(s.fields.reflection||s.fields.date||'Self-assessment')+'</p>')).join('')+'</div>';
}

function health(rows:Row[],e:(s:any)=>string){
 const metrics=rows.filter(r=>r.type==='metric').map(r=>({name:r.name,fields:r.fields,points:Object.entries(r.fields?.readings||{}).filter(([d,v])=>/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Number(v))&&v!==null&&v!=='').sort().slice(-7)})).filter(m=>m.points.length>=2).slice(0,3);
 if(!metrics.length)return '';
 function graph(m:any){
  const points:[string,number][]=m.points,ys=points.map(([,v])=>Number(v)),last=points.length-1,max=Math.max(...ys),min=Math.min(...ys),average=fmt(ys.reduce((a,b)=>a+b,0)/ys.length);
  const X=(i:number)=>Number((320*(i+.5)/points.length).toFixed(2));
  const Y=(i:number)=>max===min?54:Number((88-70*(ys[i]-min)/(max-min)).toFixed(2));
  const d='M'+X(0)+' '+Y(0)+marks(last,j=>{const mid=(X(j)+X(j+1))/2;return 'C'+mid+' '+Y(j)+' '+mid+' '+Y(j+1)+' '+X(j+1)+' '+Y(j+1)});
  return '<div data-ip-group><div class="ipTrendTop"><div aria-live="polite">'+points.map(([date],i)=>face(i,last,focus(fmt(ys[i]),e(m.fields.unit||''))+'<p>'+stamp(date)+'</p>')).join('')+'</div>'+
  '<div><p>Average · '+points.length+' readings</p><b>'+average+' '+e(m.fields.unit||'')+'</b></div></div>'+
  '<div class="ipPlot"><svg viewBox="0 0 320 108" preserveAspectRatio="none" aria-hidden="true">'+
  marks(5,i=>'<path d="M0 '+(i*23+8)+'H320" stroke="#d7d2cd" opacity=".16" stroke-dasharray="2 4"/>')+
  '<path d="'+d+'V108H'+X(0)+'Z" fill="url(#ipShade)"/><path class="ipTrace" d="'+d+'" pathLength="1" stroke="url(#ipMetal)" stroke-width="2" fill="none"/>'+
  '</svg>'+points.map(([date],i)=>pick(i,last,stamp(date)+' · '+fmt(ys[i]),'<i style="--ip-y:'+Y(i)*100/108+'%"></i><span>'+Number(date.slice(-2))+'</span>')).join('')+'</div></div>'
 }
 return '<svg width="0" height="0" aria-hidden="true">'+defs+'</svg><div class="ipTabs">'+metrics.map((m,i)=>pick(i,0,e(m.name),e(m.name))).join('')+'</div>'+
 metrics.map((m,i)=>face(i,0,graph(m),'ipGraph')).join('');
}

function budget(numbers:Row,e:(s:any)=>string){
 const plan=numbers.budget?.hours||{},actual=numbers.hours_by_category||{};
 const list=[...new Set([...Object.keys(plan),...Object.keys(actual)])].filter(k=>plan[k]>0||actual[k]>0);
 if(list.length<2)return '';
 const total=list.reduce((s,k)=>s+(+plan[k]||0),0);
 const used=list.reduce((s,k)=>s+(+actual[k]||0),0);
 const title=(k:string)=>e(({work_delivery:'Work',personal_development:'Learning'} as Row)[k]||k.replaceAll('_',' ').replace(/^./,c=>c.toUpperCase()));
 const selected=1;
 let angle=0;
 function sector(k:string,i:number){
  const start=angle,size=tau*(+plan[k]||+actual[k]||0)/list.reduce((s,k)=>s+(+plan[k]||+actual[k]||0),0);
  angle+=size;
  const a=start+Math.min(.022,size*.2),b=angle-Math.min(.022,size*.2);
  const arc=(r:number,end:number)=>'M'+coord(a,r)+'A'+r+' '+r+' 0 '+(end-a>Math.PI?1:0)+' 1 '+coord(end,r);
  const ratio=Math.min(1,Math.max(0,(+actual[k]||0)/(+plan[k]||+actual[k]||1)));
  return ornament(i,selected,'<path stroke="transparent" stroke-width="38" d="'+arc(72,b)+'"/><path class="ipRim" stroke-width="13" d="'+arc(75,b)+'"/><path stroke="#ffedce" opacity=".94" stroke-width="4" d="'+arc(62,a+(b-a)*ratio)+'"/>')
 }
 return head('Weekly budget',fmt(total)+' h allocated')+'<div class="ipBudget"><div class="ipDial"><svg fill="none" viewBox="0 0 200 200" aria-hidden="true">'+defs+markers(120,95)+list.map(sector).join('')+'</svg>'+
 '<div>'+focus(fmt(used),'h')+'<p>Logged</p></div></div>'+
 '<div class="ipLegend">'+list.map((k,i)=>pick(i,selected,title(k),'<i></i><span>'+title(k)+'</span><b>'+fmt(+plan[k]||0)+'h</b>')).join('')+'</div></div>'+
 '<div class="ipReading" aria-live="polite">'+list.map((k,i)=>{
  const p=+plan[k]||0,a=+actual[k]||0;
  return face(i,selected,'<b>'+title(k)+' · '+fmt(a)+'h logged</b><p>'+(p?fmt(Math.abs(p-a))+'h '+(p>=a?'remaining':'over budget'):'No allocation')+'</p>'+(p?'<div class="ipMeter"><i style="width:'+Math.min(100,Math.max(0,a/p*100))+'%"></i></div>':''))
 }).join('')+'</div>';
}

function selectIP(b:HTMLButtonElement){
 const root=b.closest<HTMLElement>('[data-ip-group]');
 if(!root||b.getAttribute('aria-pressed')==='true')return;
 const index=b.dataset.ipPick;
 root.querySelectorAll<HTMLElement>('[data-ip-pick],[data-ip-face],[data-ip-mark]').forEach(el=>{
  if(el.closest('[data-ip-group]')!==root)return;
  if(el.dataset.ipPick!==undefined){
   const on=el.dataset.ipPick===index;
   el.setAttribute('aria-pressed',String(on));
   if(on)delete el.dataset.pick;else el.dataset.pick=el.dataset.ipPick;
  }
  else if(el.dataset.ipFace!==undefined)el.hidden=el.dataset.ipFace!==index;
  else el.classList.toggle('ipLit',el.dataset.ipMark===index)
 });
}
if(typeof document!=='undefined')document.addEventListener('click',ev=>{
 const target=ev.target as Element;
 const button=target?.closest<HTMLButtonElement>('.ipPanel [data-ip-pick]');
 if(button){selectIP(button);return}
 const mark=target?.closest<SVGElement>('.ipPanel [data-ip-mark]');
 if(mark){
  const buttons=mark.closest('[data-ip-group]')?.querySelectorAll<HTMLButtonElement>('[data-ip-pick]');
  const matching=buttons?.[Number(mark.dataset.ipMark)];
  if(matching)selectIP(matching)
 }
});
if(typeof document!=='undefined')document.addEventListener('pointermove',ev=>{
 const target=(ev.target as Element)?.closest<HTMLElement>('.ipPanel .ipPlot');
 if(!target)return;
 const box=target.getBoundingClientRect(),buttons=target.querySelectorAll<HTMLButtonElement>('button');
 const i=Math.floor(buttons.length*(ev.clientX-box.left)/box.width);
 if(buttons[i])selectIP(buttons[i])
},{passive:true});

export function innerPanel(n:number,ctx:any):string{
 const {data,escape:e}=ctx;
 const snapshot=typeof ctx.life==='function'?ctx.life():ctx.life;
 const rows=(data.entities||[]).filter(r=>!r.unconfirmed);
 const body=n===0?reflection(rows,snapshot?.today||isoNow(),e):n===1?identity(rows,e):n===2?health(rows,e):n===3?budget(data.numbers||{},e):'';
 return body?'<section class="ipPanel ipPanel'+n+'" data-instrument="'+['practice','strengths','readings','budget'][n]+'" data-ip-group>'+body+'</section>':''
}
