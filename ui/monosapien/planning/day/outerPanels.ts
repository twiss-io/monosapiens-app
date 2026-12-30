// The showcase uses fictional records in memory only. Live mode takes its values from the active vault.
type Entry={id:string;name:string;type:string;fields:Record<string,unknown>};
type Task={id:number;text:string;done:boolean};
type Project={id:number;name:string;status:string;tasks:Task[];notes:string[];window?:[number,number]};
const trips=[
 {name:'Kyoto',code:'KIX',country:'Japan',lat:35.01,lon:135.77,season:'8 – 14 Apr 2027',plan:'A week of gardens and tea houses',cost:4200},
 {name:'Bali',code:'DPS',country:'Indonesia',lat:-8.65,lon:115.22,season:'5 – 8 Feb 2027',plan:'Four quiet days on the coast',cost:1800},
 {name:'Chiang Mai',code:'CNX',country:'Thailand',lat:18.79,lon:98.98,season:'12 – 16 Nov 2027',plan:'Mountain trails and night markets',cost:2200}
];
function entry(type:string,id:string,name:string,fields:Record<string,unknown>):Entry{return {id,name,type,fields}}
function sample(entities:Entry[],goals:string,hours:number,extra?:unknown,numbers={}){
 return {data:{entities,numbers:{hours_this_week:hours,...numbers}},detail:{goals,notes:[]},extra}
}
export function outerSample(n:number){
 if(n===8){
  const project=(id:number,name:string,window:[number,number],next:string,done:number,topics:string[]):Project=>({
    id,name,status:'doing',window,notes:[next],tasks:topics.map((text,i)=>({id:i,text,done:i<done}))});
  const projects=[
   project(0,'Northline Studio',[0,24],'Review the pilot with Maya',4,['Confirm scope','Set design direction','Map the customer journey','Build first prototype','Review the pilot with Maya','Present the final brief']),
   project(1,'Founder series',[5,34],'Invite two guest founders',2,['Select a theme','Reserve the studio','Invite two guest founders','Record the first interview','Publish the trailer']),
   project(2,'Singapore salon',[10,42],'Shortlist three private rooms',1,['Set the guest list','Shortlist three private rooms','Confirm the menu','Send invitations'])];
  const dates=['31 Dec','10 Jan','18 Jan'];
  return sample(projects.map((p,i)=>entry('project','work-'+i,p.name,{status:'In progress',next_step:p.notes[0],target:dates[i]})),
   'Launch Northline’s first client pilot before the year closes.',19.5,{projects})
 }
 if(n===9){
  const flow={income:28400,needs:5200,commitments:3700,lifestyle:1800,investment:8200};
  return sample(Object.entries(flow).map(([k,amount],i)=>entry('money','money-'+k,
   ['Consulting income','Household essentials','Fixed commitments','Travel and leisure','Investment transfer'][i],
   {kind:i?'expense':'income',amount,currency:'SGD',frequency:'monthly',...(i?{tier:k}:{})})),
   'Build a six-month reserve for the studio.',1.25,undefined,{money_per_month:flow})
 }
 if(n===10)return sample(trips.map(t=>entry('goal','trip-'+t.code.toLowerCase(),t.name+' · '+t.country,
  {travel_window:t.season,experience:t.plan,budget:'S$'+fmt(t.cost),status:'Planning'})),
  'Protect time for three unhurried trips next year.',5);
 if(n===11)return sample([
  entry('goal','first-letter','A letter to my future self',{recipient:'My future self',open:'17 Dec 2027',message:'Remember the people who stood by you before anyone noticed the work.'}),
  entry('goal','mentors','For the next founder',{recipient:'A first-time founder',open:'1 Jan 2030',message:'The first time a client said yes, I wrote down what I had promised them.'}),
  entry('goal','family-table','The family table',{recipient:'My family',open:'17 Dec 2036',message:'If you remember one thing about our home, let it be the long dinners.'})],
  'Leave a letter for the people who shaped my life.',1.5);
}

const fmt=(v:number)=>v.toLocaleString('en-GB',{maximumFractionDigits:2});
const two=(v:number)=>String(v).padStart(2,'0');
const range=(len:number)=>Array.from({length:len},(_,i)=>i);
const cap=(text:string)=>'<span class="opCap">'+text+'</span>';
const row=(a:string,b:string)=>'<div class="opRow">'+a+b+'</div>';
const tag=(text:string)=>'<span class="opTag">'+text+'</span>';
type Pick=(i:number,text:string,label:string,cls?:string)=>string;
let nextId=0;
// Register each action once. Only the local instrument is refreshed, preserving the sheet's scroll position.
function instrument(ctx:any,kind:string,count:number,paint:(i:number,pick:Pick)=>string){
 const rootId='opInstrument'+(++nextId);
 let active=0;
 const actions=range(count).map(i=>ctx.key(()=>{
  const el=document.getElementById(rootId);
  if(!el||i===active)return;
  const focus=el.contains(document.activeElement);
  active=i;
  el.innerHTML=paint(active,pick);
  if(focus)el.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true})
 }));
 const pick:Pick=(i,text,label,cls='opKey')=>ctx.btn(actions[i],text,cls,label,'aria-pressed="'+(active===i)+'"'+(i===active?'':' data-pick="'+i+'"'));
 return '<section id="'+rootId+'" class="opInstrument op'+kind+'" data-instrument="'+kind+'">'+paint(0,pick)+'</section>'
}
const controls=(labels:string[],pick:Pick,escape:(v:string)=>string)=>'<div class="opSwitch">'+labels.map((v,i)=>pick(i,escape(v),v)).join('')+'</div>';

function work(ctx:any){
 const {escape:e,preview}=ctx;
 const projects:Project[]=(ctx.extra?.projects||[]).filter((p:Project)=>p.status!=='done').slice(0,4);
 if(!projects.length)return '';
 const dated=preview&&projects.every(p=>p.window);
 const ticks=dated?['7 Dec','21','4 Jan','18']:['0%','33','67','100%'];
 return instrument(ctx,'Work',projects.length,(selected,pick)=>{
  const active=projects[selected];
  const done=(p:Project)=>p.tasks.filter(t=>t.done).length;
  const total=projects.reduce((s,p)=>s+p.tasks.length,0),finished=projects.reduce((s,p)=>s+done(p),0);
  const next=active.tasks.find(t=>!t.done)?.text||active.notes?.[0]||'No outstanding tasks';
  const tracks=projects.map((p,i)=>{
   const progress=p.tasks.length?Math.round(100*done(p)/p.tasks.length):0;
   const [start,end]=dated?p.window!:[0,42];
   return pick(i,'<span class="opProject">'+e(p.name)+'</span><span class="opLane"><span class="opBar" style="left:'+start/42*100+'%;width:'+(end-start)/42*100+'%"><i style="width:'+progress+'%"></i></span></span><span class="opPercent">'+(p.tasks.length?progress+'%':'—')+'</span>',
      p.name+' · '+done(p)+' of '+p.tasks.length+' tasks finished','opLaneRow')
  }).join('');
  return row(cap(dated?'Project timeline':'Project progress'),tag(finished+' / '+total+' tasks'))+
   '<div class="opAxis"><span>'+(dated?'6 weeks':'Progress')+'</span><span>'+ticks.map(v=>'<i>'+v+'</i>').join('')+'</span></div>'+
   '<div class="opLanes">'+tracks+'</div><div class="opDetail">'+
   row(cap('Next step'),tag(e(active.name)))+'<div class="opTitle">'+e(next)+'</div></div>'+
   (preview?'':'<div class="opLinks">'+ctx.btn('tools-projects','Projects','opShortcut')+ctx.btn('tools-business','Business','opShortcut')+'</div>')
 })
}

// Sample net worth, in Singapore dollars. No estimates or interpolation of missing account data in live mode.
const history=[
 [814200,819000,831700,824200,829300,836800,842500,838900,851300,859050,864900,874220,870500,885250,883500,890630,894100,890400,897500,904820,910400,906500,915450,920830,926400,923100,917680,928300,936500,930600,942200],
 [728500,748000,743450,770100,753500,786200,798300,783500,795500,829300,817850,848100,835500,897400,888400,942200],
 [622000,710400,682100,723500,709200,701450,743450,765800,759550,830600,814200,942200]
];
function finance(ctx:any){
 const {escape:e,preview}=ctx;
 const flow:Record<string,number>=ctx.data.numbers?.money_per_month||{};
 const rows=Object.entries(flow).filter(([,v])=>Number.isFinite(v));
 const units=Object.keys(ctx.data.numbers?.money_by_currency||{});
 if(units.length>1)return ctx.btn('guide-measures','Monthly amounts by currency','opShortcut');
 if(!rows.length&&!preview)return '';
 const value=(v:number)=>(preview?'S$':units.length?e(units[0])+' ':'')+fmt(v);
 const cash=()=>{
  const out=rows.filter(([k])=>k!=='income'),income=flow.income||0;
  const spent=out.reduce((s,[,v])=>s+v,0);
  const max=Math.max(1,...rows.map(([,v])=>Math.abs(v)));
  return row(cap('Monthly cash flow'),tag(value(income-spent)+' remaining'))+
   '<div class="opRows">'+rows.map(([label,v])=>'<div><b>'+e(label.replaceAll('_',' '))+'</b><i><span style="width:'+100*Math.abs(v)/max+'%"></span></i><span>'+value(v)+'</span></div>').join('')+'</div>'
 };
 if(!preview){
  const total=rows.reduce((s,[,v])=>s+Math.abs(v),0);
  return instrument(ctx,'Money',rows.length,(i,pick)=>{
   const [label,amount]=rows[i];
   return row(cap('Monthly cash flow'),tag(e(label.replaceAll('_',' '))))+
    '<div class="opTitle">'+value(amount)+'</div><div class="opFlows">'+rows.map(([k,v],j)=>
     pick(j,'<b>'+e(k.replaceAll('_',' '))+'</b><i><span style="width:'+Math.abs(v)/(total||1)*100+'%"></span></i><span>'+value(v)+'</span>',k+' · '+value(v),'opCashRow')).join('')+'</div>'+
     '<div class="opLinks">'+ctx.btn('guide-measures','See breakdown','opShortcut')+'</div>'
  })
 }
 const labels=['1M','6M','YTD','Flow'];
 return instrument(ctx,'Money',labels.length,(i,pick)=>{
  const nav=controls(labels,pick,e);
  if(i===3)return cash()+nav;
  const series=history[i],last=series.length-1,min=Math.min(...series),max=Math.max(...series);
  const points=series.map((v,j)=>[8+384*j/last,108-(v-min)/(max-min||1)*92]);
  let path='M'+points[0].join(' ');
  for(let j=1;j<=last;j++){
   const [x,y]=points[j],[x0,y0]=points[j-1],mid=(x+x0)/2;
   path+=' C'+mid+' '+y0+' '+mid+' '+y+' '+x+' '+y
  }
  const chart='<svg viewBox="0 0 400 118" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="opMist" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#edd2a4" stop-opacity=".32"/><stop offset="1" stop-color="#edd2a4" stop-opacity=".01"/></linearGradient></defs>'+
   '<path d="M8 16H392 M8 48H392 M8 80H392 M8 112H392" stroke="#ffffff21" stroke-dasharray="2 4" fill="none"/>'+
   '<path class="opFill" fill="url(#opMist)" d="'+path+' L392 118 H8Z"/><path class="opTrend" pathLength="1" fill="none" stroke="#f2d6aa" stroke-width="1.8" vector-effect="non-scaling-stroke" d="'+path+'"/></svg>';
  const axis=[['17 Nov','2 Dec','17 Dec'],['17 Jun','17 Sep','17 Dec'],['Jan','Jul','Dec']][i];
  const cursor='<div class="opLocator" style="left:98%;top:'+points[last][1]/118*100+'%"></div>';
  const initial=priceAt(i,last);
  return row(cap('Net worth'),'<span class="opTag" data-op-date>'+initial.when+'</span>')+
    '<div class="opWorth">'+row('<strong data-op-value>'+initial.sum+'</strong>','<span data-op-delta>'+initial.delta+'</span>')+'</div>'+
    '<div class="opGraph">'+chart+cursor+'<input type="range" min="0" max="'+last+'" value="'+last+'" step="1" aria-label="Explore balance by date" aria-valuetext="'+initial.when+' · '+initial.sum+'" data-op-range="'+i+'"></div>'+
    '<div class="opDates">'+axis.map(d=>'<span>'+d+'</span>').join('')+'</div>'+nav
 })
}
function priceAt(i:number,j:number){
 const points=history[i],v=points[j],first=points[0];
 const end=Date.UTC(2026,11,17),start=[Date.UTC(2026,10,17),Date.UTC(2026,5,17),Date.UTC(2026,0,1)][i];
 const date=new Date(start+(end-start)*j/(points.length-1));
 const when=date.toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short'});
 return {when,sum:'S$'+fmt(v),delta:(v>=first?'+':'')+((v/first-1)*100).toFixed(1)+'%'}
}
if(typeof document!=='undefined')document.addEventListener('input',event=>{
 const target=event.target;
 if(!(target instanceof HTMLInputElement)||!target.matches('.opMoney [data-op-range]'))return;
 const root=target.closest('.opMoney')!;
 const i=Number(target.dataset.opRange),j=target.valueAsNumber;
 const {when,sum,delta}=priceAt(i,j),series=history[i],min=Math.min(...series),max=Math.max(...series);
 root.querySelector('[data-op-value]')!.textContent=sum;
 root.querySelector('[data-op-date]')!.textContent=when;
 root.querySelector('[data-op-delta]')!.textContent=delta;
 target.setAttribute('aria-valuetext',when+' · '+sum);
 const marker=root.querySelector<HTMLElement>('.opLocator')!;
 marker.style.left=(2+96*j/(series.length-1))+'%';
 marker.style.top=(108-92*(series[j]-min)/(max-min||1))/118*100+'%';
});

// Schematic coastlines and engraved relief on a simple longitude/latitude projection.
const coast=[
 'M0 0H333L309 11L322 24L294 33L286 27L278 36L286 49L272 45L266 35L245 39L254 43L251 51L265 57L247 69L211 77L191 79L184 92L199 112L190 126L176 123L161 111L149 109L146 104L141 115L159 133L151 140L139 134L132 118L128 106L111 94L94 83L82 88L56 103L41 122L29 109L20 89L0 79Z',
 'M282 24L290 19L310 23L321 18L329 13L345 11L339 22L329 29L303 31L294 37L285 34Z',
 'M335 12L346 2L361 7L350 13Z M273 64L280 61L276 70L270 75Z',
 'M269 75L281 84L279 97L292 103L286 109L270 99L262 84Z M290 110L300 109L307 115L294 123L286 118Z',
 'M104 115L126 124L146 142L175 153L160 157L144 149L116 134Z M161 158L188 159L211 163L208 168L165 163Z',
 'M178 138L193 132L221 112L242 120L225 139L217 150L194 148Z',
 'M230 156L240 135L253 130L264 137L246 136L243 145L263 144L259 150L241 150L244 161Z M213 164L235 165L230 169L214 168Z',
 'M310 139L341 146L365 155L394 152L400 171H367L349 155L307 147Z'
].join(' ');
function atlas(index:number){
 const t=trips[index],sx=153,sy=140,tx=15+(t.lon-75)*5,ty=(45-t.lat)*2.9+3;
 const route='M'+sx+' '+sy+' Q'+(index===0?200:index===1?189:111)+' '+(index===0?16:index===1?106:128)+' '+tx+' '+ty;
 const ridges=range(22).map(i=>'<path d="M-35 '+(i*7-26)+' q50 -26 88 16 t64 12 t87 -8 t62 -19 t99 14 t80 6"/>').join('');
 return '<svg class="opMap" viewBox="0 0 400 177" role="img" aria-label="Illustrative route from Singapore to '+t.name+'"><defs>'+
  '<pattern id="opDots" width="3.5" height="3.5" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r=".72" fill="#d8d7d1" opacity=".63"/></pattern>'+
  '<pattern id="opGrid" width="54" height="28" patternUnits="userSpaceOnUse"><path d="M0 28V0H54" fill="none" stroke="#ddd" stroke-opacity=".14" stroke-width=".7"/></pattern>'+
  '<clipPath id="opCoast"><path d="'+coast+'"/></clipPath></defs>'+
  '<rect width="400" height="177" fill="url(#opGrid)"/><path d="'+coast+'" fill="url(#opDots)" stroke="#dbd9d498" stroke-width=".44"/>'+
  '<g clip-path="url(#opCoast)" fill="none" stroke="#ebe2d8" stroke-opacity=".34" stroke-width=".8">'+ridges+'</g>'+
  '<path d="'+route+'" stroke="#edd2a7" stroke-width="1.4" pathLength="1" class="opFly" fill="none"/>'+
  '<circle cx="'+sx+'" cy="'+sy+'" r="3" fill="#f9faf7"/><text x="148" y="154" text-anchor="end">SIN</text>'+
  '<g transform="translate('+tx+' '+ty+')"><circle r="10" class="opWave" fill="none" stroke="#eac899"/><circle r="5" stroke="#eac899" stroke-width="1.6" fill="#18181c"/><circle r="2" fill="#eac899"/><text x="14" y="4">'+t.code+'</text></g></svg>'
}
// These selectors are a preview. The live pillar history holds the complete
// collection, including notes and records that are not in the preview.
function collection(ctx:any,all:any[]){
 const items=ctx.preview?all:all.slice(0,4);
 if(items.length===all.length)return {items,more:''};
 const browse=ctx.key(()=>{
  const history=document.querySelector('#dialog .psSheet .psActivity');
  const target=history?.querySelector<HTMLElement>('.psFind:not([hidden]),.item:not([hidden])');
  target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'center',behavior:'instant'})
 });
 const more='<div class="opBrowse"><span>Showing '+items.length+' of '+fmt(all.length)+'</span>'+
  ctx.btn(browse,'Browse all','opShortcut','Browse all records and notes')+'</div>';
 return {items,more}
}
function lifestyle(ctx:any){
 const {escape:e,preview,data,detail}=ctx;
 if(preview){
  return instrument(ctx,'Travel',trips.length,(i,pick)=>{
   const t=trips[i];
   return row(cap('From Singapore'),tag(t.season))+atlas(i)+
    row('<span class="opRoute">'+e(t.plan)+'</span>',tag('S$'+fmt(t.cost)))+
    controls(trips.map(x=>x.name),pick,e)
  })
 }
 // No travel coordinates or prices inferred from notes.
 const {items,more}=collection(ctx,[...data.entities.filter(v=>v.type==='goal'&&!v.unconfirmed),...(detail?.notes||[])]);
 if(items.length<2)return '';
 return instrument(ctx,'Travel',items.length,(i,pick)=>{
  const active=items[i];
  return row(cap('Plans & adventures'),tag(more?'Preview':two(i+1)+' of '+two(items.length)))+
   '<div class="opTripNote">'+e(active.name||active.title)+'</div>'+
   '<div class="opStrip">'+items.map((v,j)=>pick(j,two(j+1),v.name||v.title)).join('')+'</div>'+more+
   '<div class="opLinks">'+ctx.btn('calendar','Plan a date','opShortcut')+'</div>'
 })
}
function seal(){
 return '<svg viewBox="0 0 60 60" width="48" height="48" aria-hidden="true">'+
  '<defs><radialGradient id="opWax" cx=".34" cy=".26" r=".9"><stop stop-color="#e7c598"/><stop offset=".42" stop-color="#8c6c42"/><stop offset=".78" stop-color="#51351c"/><stop offset="1" stop-color="#c09968"/></radialGradient></defs>'+
  '<circle cx="30" cy="30" r="28" fill="url(#opWax)" stroke="#ead6b7"/><circle cx="30" cy="30" r="24" stroke="#433019" fill="none"/><circle cx="30" cy="30" r="22" stroke="#e4ba80" fill="none"/>'+
  '<g fill="none" stroke="#f7dfae" stroke-width=".8">'+range(10).map(i=>'<ellipse cx="30" cy="30" rx="6.5" ry="16" transform="rotate('+i*18+' 30 30)"/>').join('')+'</g></svg>'
}
function legacy(ctx:any){
 const {escape:e,preview,data,detail}=ctx;
 const {items,more}=collection(ctx,preview?data.entities:[...(detail?.notes||[]),...data.entities.filter(v=>v.type==='goal'&&!v.unconfirmed)]);
 if(!items.length)return '';
 return instrument(ctx,'Legacy',items.length,(i,pick)=>{
  const selected=items[i],f=selected.fields||{};
  const name=selected.name||selected.title;
  const message=preview?f.message:(f.description||detail?.goals||'');
  const dates=items.map((item,j)=>preview?item.fields.open.split(' ').at(-1):two(j+1));
  return row(cap(preview?'Letters to the future':'A lasting record'),tag(more?'Preview':two(i+1)+' of '+two(items.length)))+
   '<div class="opCapsule"><div class="opEnvelope" aria-hidden="true"><div>'+seal()+'</div></div>'+
    '<div class="opLetter">'+(preview?cap('Open '+e(f.open)):'')+'<div class="opTitle">'+e(name)+'</div></div></div>'+
   (message?'<div class="opWords">'+e(message)+'</div>':'')+
   '<div class="opYears">'+items.map((item,j)=>pick(j,e(dates[j]),(item.name||item.title)+(preview?' · '+item.fields.open:''),'opYear')).join('')+'</div>'+more
 })
}
export function outerPanel(n:number,ctx:any):string{
 switch(n){
  case 8:return work(ctx);
  case 9:return finance(ctx);
  case 10:return lifestyle(ctx);
  case 11:return legacy(ctx);
  default:return ''
 }
}
