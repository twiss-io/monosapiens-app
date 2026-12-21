// Four self-contained views. Sample records are created only by the preview adapter.
type Entry={id:string,type:string,name:string,fields?:Record<string,any>,unconfirmed?:boolean};
type Escape=(s:unknown)=>string;
const count=(value:number,unit:string)=>value+' '+unit+(value===1?'':'s');
const num=(n:number)=>n.toLocaleString('en-GB');
const limits:Record<string,number>={weekly:7,monthly:31,quarterly:92,yearly:366};
const titleCase=(s:unknown)=>String(s||'').replace(/^./,v=>v.toUpperCase());
const text=(v:unknown)=>String(v??'').replace(/^\[\[|\]\]$/g,'').replaceAll('_',' ');
const utc=(v:unknown)=>/^\d{4}-\d\d-\d\d$/.test(String(v||''))?Date.parse(v+'T00:00:00Z'):NaN;
const date=(value:number,year=false)=>Number.isFinite(value)?new Date(value).toLocaleDateString('en-GB',
 {day:'numeric',month:'short',timeZone:'UTC',year:year?'numeric':undefined}):'';
const DAY=86400000;

export function growthSample(n:number){
 const entities:Entry[]=[];
 const add=(type:string,name:string,fields:Record<string,any>)=>entities.push({
  id:name.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/-$/,''),name,type,fields});
 const numbers:Record<string,any>={hours_this_week:[4.5,3,2,1.5][n-4],today:'2026-12-17'};
 const goals=[
  'Keep a regular breakfast date with old friends.',
  'Put one idea from every book into practice.',
  'Prepare a second team to lead regional projects.',
  'Share a useful lesson from the studio each week.'
 ];
 if(n===4){
  [
   ['Adrian Lim','friend','Monthly breakfast','monthly','2026-11-20','Ask how the first month at his new studio went.'],
   ['Maya Chen','work','Founder, Bright Studio','monthly','2026-11-12','Bring the pilot outline to coffee at Mandarin Oriental.'],
   ['Nina Wong','mentor','Creative director','quarterly','2026-10-19','Bring two concepts for the next design critique.'],
   ['Daniel Lee','friend','Running partner','weekly','2026-12-09','Suggest a morning run at East Coast Park.'],
   ['Clara Koh','family','Cousin','monthly','2026-12-12','Pick a date for the family dinner.']
  ].forEach(([name,circle,role,cadence,last_met,next])=>add('person',name,{circle,role,cadence,last_met,next}));
  numbers.people_overdue=entities.flatMap(({id,name,fields:f})=>{
   const days=(utc(numbers.today)-utc(f!.last_met))/DAY;
   return days>limits[f!.cadence]?[{id,name,cadence:f!.cadence,days}]:[];
  });
 }else if(n===5){
  [
   ['The Creative Act','Rick Rubin','done',100,'Start a practice session without deciding what it has to become.'],
   ['Thinking in Systems','Donella Meadows','done',100,'Look for the feedback loop behind a recurring problem.'],
   ['Deep Work','Cal Newport','doing',68,'Keep the first 90 minutes of Tuesday clear for the pitch.'],
   ['The Art of Gathering','Priya Parker','doing',23,'Give the next client dinner a specific purpose.'],
   ['The Psychology of Money','Morgan Housel','want',0,'Read next for the annual family finance review.']
  ].forEach(([name,by,status,progress,takeaway])=>add('resource',String(name),{kind:'book',by,status,progress,takeaway}));
 }else if(n===6){
  add('role','Strategy lead',{since:'2019-03-04',status:'past',at:'Northline Studio',result:'Built the first multidisciplinary project team.'});
  add('role','Studio founder',{since:'2021-07-01',status:'current',at:'Singapore',result:'Opened an independent design practice in Singapore.'});
  add('credential','Design leadership award',{kind:'award',issuer:'Studio Forum',date:'2024-06-07',result:'Recognised for mentoring five emerging designers.'});
  add('chapter','Regional launch',{period:'2026',lesson:'Brought the Singapore and Kuala Lumpur teams together for one launch.'});
  add('goal','Build the regional team',{kind:'milestone',deadline:'2027-06-30',status:'active',target:'Appoint a lead who can deliver the next project independently.'});
 }else if(n===7){
  [
   ['Why we still sketch','post','LinkedIn','2026-12-02',4800],
   ['Inside the studio','video','Instagram','2026-12-05',9300],
   ['A better client brief','newsletter','Studio Notes','2026-12-07',2400],
   ['Designing for trust','video','YouTube','2026-12-10',12600],
   ['What a prototype reveals','article','LinkedIn','2026-12-13',7100],
   ['The value of restraint','post','Instagram','2026-12-16',5500]
  ].forEach(([name,kind,channel,date,reach])=>add('content',String(name),{kind,channel,date,reach}));
 }
 return {data:{entities,numbers},detail:{goals:goals[n-4]}};
}

// Keep the graphic and its readout in the same panel. Nothing is written or fetched on selection.
if(typeof document!=='undefined')document.addEventListener('click',ev=>{
 if(!(ev.target instanceof Element))return;
 const b=ev.target.closest<HTMLButtonElement>('.gpInstrument button[data-pick]');
 const group=b?.closest<HTMLElement>('.gpInstrument');
 if(!b||!group||b.getAttribute('aria-pressed')==='true')return;
 group.querySelectorAll<HTMLButtonElement>('button[data-pick]').forEach(el=>el.setAttribute('aria-pressed',String(el===b)));
 group.querySelectorAll<HTMLElement>('[data-gp-detail]').forEach(el=>{el.hidden=el.dataset.gpDetail!==b.dataset.pick});
});

function instrument(kind:string,heading:string,summary:string,marks:string,details:string[],selected:number){
 return '<div data-instrument="'+kind+'" class="gpInstrument gp'+kind+'">'+
  '<div class="gpHead"><span>'+heading+'</span><span>'+summary+'</span></div>'+
  '<div class="gpMarks">'+marks+'</div>'+
  '<div class="gpReadout" aria-live="polite" aria-atomic="true">'+details.map((body,i)=>
    '<div data-gp-detail="'+i+'"'+(i===selected?'':' hidden')+'>'+body+'</div>').join('')+'</div></div>'
}
const pick=(i:number,active:number,label:string,html:string,style='')=>
 '<button type="button" data-pick="'+i+'" aria-pressed="'+(i===active)+'" aria-label="'+label+'" style="--spot:'+i+';'+style+'">'+html+'</button>';
const readout=(name:string,label:string,body:string,extra='')=>
 '<div class="gpReadHeading"><span class="gpTitle">'+name+'</span>'+(label?'<span class="gpTag">'+label+'</span>':'')+'</div>'+
 extra+(body?'<div class="gpCopy">'+body+'</div>':'');
const svg=(box:string,body:string)=>'<svg viewBox="'+box+'" aria-hidden="true" focusable="false">'+body+'</svg>';
const initials=(s:string)=>s.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('').toUpperCase();
const short=(s:string)=>s.split(/\s+/)[0]||s;

function people(rows:Entry[],numbers:any,today:string,e:Escape){
 const overdue:any[]=numbers.people_overdue||[];
 const contacts=rows.filter(row=>row.type==='person').map(row=>{
  const due=overdue.find(o=>o.id===row.id),f=row.fields||{};
  const last=utc(f.last_met),now=utc(today);
  // The server includes linked meetings in its calculation. A null gap
  // means no dated meeting is known, not a meeting earlier today.
  const elapsed=due?(Number.isFinite(due.days)?due.days:NaN):(now-last)/DAY;
  const cadence=due?.cadence||f.cadence,limit=limits[cadence];
  const late=Number.isFinite(elapsed)&&limit?elapsed-limit:NaN;
  return {row,f,elapsed,cadence,limit,late,due:!!due||late>0}
 });
 if(!contacts.length)return '';
 const dueCount=contacts.filter(c=>c.due).length;
 const shown=contacts.slice().sort((a,b)=>Number(b.due)-Number(a.due)).slice(0,5);
 const selected=0;
 const marks=shown.map(({row,elapsed,limit,late,due},i)=>{
  const pct=Number.isFinite(late)?Math.max(0,Math.min(100,elapsed/limit*100)):0;
  const ring=svg('0 0 72 72','<circle cx="36" cy="36" r="33" fill="none" stroke="#ffffff3b" stroke-width="3" pathLength="100" stroke-dasharray=".48 1.52"/>'+
   '<circle cx="36" cy="36" r="29" fill="none" stroke="#ffffff14" stroke-width="1.3"/>'+
   '<circle class="gpSweep" cx="36" cy="36" r="29" fill="none" stroke="'+(late>0?'#efc285':'#d9d7d4')+'" stroke-linecap="round" stroke-width="1.8" pathLength="100" transform="rotate(-90 36 36)" stroke-dasharray="'+pct+' 100"/>');
  return pick(i,selected,e(row.name),'<span class="gpMedal">'+ring+'<span>'+e(initials(row.name))+'</span>'+(due?'<i></i>':'')+'</span><span class="gpGiven">'+e(short(row.name))+'</span>')
 }).join('');
 const details=shown.map(({row,f,elapsed,cadence,late,due})=>{
  const when=late>0?count(late,'day')+' late':late===0?'Due today':late<0?'In '+count(-late,'day'):'';
  const meta=[f.role||titleCase(f.circle),Number.isFinite(elapsed)&&elapsed>=0?'Last met '+(elapsed===0?'today':count(elapsed,'day')+' ago'):due?'No meeting date recorded':''].filter(Boolean).join(' · ');
  return readout(e(row.name),e(when||titleCase(cadence)),e(f.next||(!meta?'No meeting history yet.':'')),meta?'<div class="gpMeta">'+e(meta)+'</div>':'')
 });
 return instrument('People','Keep in touch',dueCount?count(dueCount,'catch-up')+' due':count(contacts.length,'contact'),marks,details,selected)
}

function motif(i:number){
 const lines=Array.from({length:15},(_,j)=>{
  const y=j*2.1;
  switch(i){
   case 0:return '<circle cx="32" cy="32" r="'+(2+j*1.8)+'"/>';
   case 1:return '<ellipse cx="32" cy="32" rx="27" ry="11" transform="rotate('+j*12+' 32 32)"/>';
   case 2:return '<path d="M3 '+(29+y)+' Q12 '+(-14+y)+' 32 '+(19+y)+' T61 '+(26+y)+'"/>';
   case 3:return '<path d="M32 '+(3+y*.64)+'L'+(60-y*.64)+' 32 32 '+(61-y*.64)+' '+(4+y*.64)+' 32Z"/>';
   default:return '<path d="M4 '+(6+y)+' Q55 '+(5+y)+' 56 '+(32+y)+'"/>';
  }
 }).join('');
 return svg('0 0 64 64','<g stroke="currentColor" stroke-width=".82" fill="none">'+lines+'</g>')
}
function learning(rows:Entry[],e:Escape){
 const shelf=rows.filter(r=>r.type==='resource');
 if(!shelf.length)return '';
 const shown=shelf.slice(0,5),complete=shelf.filter(r=>r.fields?.status==='done').length;
 const selected=Math.max(0,shown.findIndex(r=>r.fields?.status==='doing'));
 const marks=shown.map((row,i)=>pick(i,selected,e(row.name),'<span class="gpVolume"><span class="gpFoil">'+['I','II','III','IV','V'][i]+'</span>'+motif(i)+'<i></i></span>','--book:'+([88,98,95,92,100][i])+'px')).join('');
 const details=shown.map(({name,fields:f={}})=>{
  const progress=typeof f.progress==='number'?Math.max(0,Math.min(100,f.progress)):null;
  const status:Record<string,string>={done:'Finished',doing:'In progress',want:'Up next'};
  const label=progress!=null&&progress>0&&progress<100?progress+'% read':status[f.status]||titleCase(f.kind);
  const author=[text(f.by),f.skill?text(f.skill):''].filter(Boolean).join(' · ');
  return readout(e(name),e(label),e(f.takeaway||''),(author?'<div class="gpMeta">'+e(author)+'</div>':'')+
   (progress!=null?'<div class="gpTrack"><i style="width:'+progress+'%"></i></div>':''))
 });
 return instrument('Learning','Learning shelf',complete+' of '+shelf.length+' finished',marks,details,selected)
}

function career(rows:Entry[],e:Escape){
 const items=rows.filter(row=>['role','chapter','credential','goal'].includes(row.type)).map(({name,type,fields:f={}})=>{
  const stamp=String(f.date||f.since||f.period||f.deadline||'');
  return {name,type,f,year:stamp.match(/\b\d{4}\b/)?.[0]||'',stamp}
 }).sort((a,b)=>a.stamp.localeCompare(b.stamp)).slice(-5);
 if(!items.length)return '';
 const selected=Math.max(0,items.length-1-(items.at(-1)?.type==='goal'?1:0));
 // The plotted steps are sequential positions, with the actual dates below.
 const points=items.map((_,i)=>[(i+.5)*100/items.length,items.length===1?47:76-55*i/(items.length-1)]);
 const ridge=Array.from({length:20},(_,i)=>{
  const d=Array.from({length:121},(_,j)=>{
   const x=100*j/120;
   const h=12+9*Math.sin(j/19+i*.1)+11*Math.cos(j/8-i*.05)+29*Math.exp(-(((x-64-i*.4)/18)**2))+48*Math.exp(-(((x-95+i*.5)/9)**2));
   return (j?'L':'M')+x.toFixed(1)+' '+(89-h*(1-i/23)+i*.9).toFixed(1)
  }).join(' ');
  return '<path d="'+d+'" stroke="#ded8d1" stroke-opacity="'+(.19-i*.006)+'" stroke-width=".65" vector-effect="non-scaling-stroke"/>'
 }).join('');
 const stair=points.map(([x,y],i)=>i?'C'+(x-63/items.length)+' '+points[i-1][1]+' '+(x-37/items.length)+' '+y+' '+x+' '+y:'M'+x+' '+y).join(' ');
 const chart='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false"><g fill="none">'+ridge+
  '<path class="gpTrace" d="'+stair+'" stroke="#ead5b8" stroke-width="1.4" pathLength="1" vector-effect="non-scaling-stroke"/></g></svg>';
 const marks=chart+items.map(({name,year,type},i)=>pick(i,selected,e(name),'<span class="gpStop'+(type==='goal'?' gpGoal':'')+'"></span><span>'+e(year||String(i+1).padStart(2,'0'))+'</span>','--step:'+points[i][1]+'%')).join('');
 const details=items.map(({name,f,type,stamp})=>{
  const tag=type==='goal'?'Goal':type==='role'?'Role':type==='chapter'?'Chapter':titleCase(f.kind||'credential');
  const meta=[text(f.at||f.issuer),date(utc(stamp),true)||stamp].filter(Boolean).join(' · ');
  return readout(e(name),e(tag),e(f.result||f.lesson||f.target||f.statement||''),meta?'<div class="gpMeta">'+e(meta)+'</div>':'')
 });
 return instrument('Career','Career path',count(items.length,'milestone'),marks,details,selected)
}

function brand(rows:Entry[],e:Escape){
 const posts=rows.filter(row=>row.type==='content'&&String(row.fields?.reach??'').trim()&&Number.isFinite(Number(row.fields?.reach))&&Number(row.fields?.reach)>=0)
  .sort((a,b)=>String(a.fields?.date||'').localeCompare(String(b.fields?.date||''))).slice(-6);
 if(!posts.length)return '';
 const reach=posts.map(p=>Number(p.fields!.reach));
 const peak=Math.max(...reach),selected=reach.indexOf(peak);
 const marks=posts.map(({name,fields:f={}},i)=>{
  const waves=Array.from({length:15},(_,j)=>{
   const t=(j-7)/7;
   // Each peak is the individual post's reach divided by the largest one.
   const level=(peak?reach[i]/peak:0)*Math.exp(-3.4*t*t)*(.8+.2*Math.cos(t*14));
   return '<i style="height:'+(3+level*72).toFixed(2)+'px"></i>'
  }).join('');
  return pick(i,selected,e(name)+' · '+num(reach[i]),'<span class="gpSignal">'+waves+'</span><span class="gpDay">'+e(date(utc(f.date))||String(i+1).padStart(2,'0'))+'</span>')
 }).join('');
 const details=posts.map(({name,fields:f={}},i)=>{
  const channel=[f.channel,titleCase(f.kind)].filter(Boolean).join(' · ');
  return readout(e(name),num(reach[i])+' reach',e(channel||'Recorded reach'),peak>0?'<div class="gpTrack"><i style="width:'+reach[i]/peak*100+'%"></i></div>':'')
 });
 return instrument('Brand','Post reach',count(posts.length,'post')+' · '+num(reach.reduce((a,b)=>a+b,0))+' total',marks,details,selected)
}

export function growthPanel(n:number,ctx:any):string{
 const {data,life,escape}=ctx;
 const rows:Entry[]=(data.entities||[]).filter((v:Entry)=>v&&!v.unconfirmed);
 const numbers=data.numbers||{};
 switch(n){
  case 4:return people(rows,numbers,numbers.today||(typeof life==='function'?life():life)?.today||'',escape);
  case 5:return learning(rows,escape);
  case 6:return career(rows,escape);
  case 7:return brand(rows,escape);
  default:return ''
 }
}
