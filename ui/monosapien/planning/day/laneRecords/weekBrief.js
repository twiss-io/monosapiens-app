// One local calendar week, shared by room reviews, chat and the Atrium.
// Group by record date, never by the time an old record was last edited.
export function weekSeries(day,rows,metric=null){
 if(!day||!Number.isFinite(Date.parse(day)))return []
 const bins=Array.from({length:7},(_,i)=>({
   date:new Date(Date.parse(day)+(i-6)*86400000).toISOString().slice(0,10),count:0
 }))
 for(const row of rows){
   const bin=bins.find(b=>b.date===row.date)
   if(bin&&row.fields?.filedAway!=='yes')bin.count++
 }
 if(metric==='energy'){
   let sum=0,n=0
   for(const bin of bins){
     const readings=rows.filter(r=>r.date===bin.date).map(r=>Number(r.fields?.energy)).filter(v=>v>=1&&v<=10)
     if(readings.length){
       const total=readings.reduce((x,y)=>x+y,0)
       bin.score=+(total/readings.length).toFixed(1)
       sum+=total;n+=readings.length
     }
   }
   if(n)bins[0].average=+(sum/n).toFixed(1)
 }
 return bins
}
const fmt=(date,options)=>new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{...options,timeZone:'UTC'})
export function weekChart(parent,bins,caption='Entries'){
 if(!bins?.length)return
 if(!document.getElementById('weekChartStyle')){
   const style=document.createElement('style')
   style.id='weekChartStyle'
   style.textContent=`
   .msWeekChart{display:grid;grid-template-columns:minmax(82px,.85fr) minmax(0,2fr);gap:10px;align-items:center;
     box-sizing:border-box;width:100%;min-width:0;font:450 13px/1.25 Geist,system-ui,sans-serif;font-variant-numeric:tabular-nums;
     border:1px solid #f5faff24;border-radius:18px;padding:14px 16px;text-align:left;color:var(--pt-white);
     background:radial-gradient(ellipse 30% 2px at 27% 0,#f2f7fc69,transparent),linear-gradient(125deg,#ccd3da24,#fff1 54%,#c8dbed0d)}
   .msWeekChart .msPeriod{grid-column:1/-1;font-weight:520;color:var(--pt-accent);letter-spacing:.025em;font-size:12px}
   .msWeekChart .msTotal{font:450 12px/1.4 Geist,system-ui;color:var(--pt-accent);overflow-wrap:anywhere}
   .msWeekChart .msTotal b{display:block;color:var(--pt-white);font:430 34px/1.1 Geist,system-ui;letter-spacing:-.05em}
   .msWeekChart .msBars{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));align-items:end;gap:3px}
   .msWeekChart .msBars span{display:grid;align-content:end;text-align:center;justify-items:center;font:450 11px/1.35 Geist,system-ui;color:var(--pt-light);gap:4px}
   .msWeekChart .msBars i{display:block;width:65%;max-width:23px;border-radius:5px;background:linear-gradient(175deg,var(--pt-white),#a2a9b099)}
   .msWeekChart .msBars span:last-child i{background:linear-gradient(#f3ffff,#a9cdd8)}
   @media(max-width:440px){.msWeekChart{grid-template-columns:minmax(0,1fr);padding:12px}.msWeekChart .msTotal b{display:inline;margin-right:8px;font-size:24px}}
   `
   document.head.append(style)
 }
 const make=(host,tag,cls,text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;host.append(n);return n}
 const root=make(parent,'section','msWeekChart')
 const label=d=>fmt(d,{day:'numeric',month:'short'})
 const start=bins[0].date.slice(0,4),end=bins[6].date.slice(0,4)
 make(root,'span','msPeriod',label(bins[0].date)+(start===end?'':' '+start)+' – '+label(bins[6].date)+', '+end)
 const total=make(root,'span','msTotal')
 const energy=bins[0].average
 make(total,'b','',String(energy||bins.reduce((n,b)=>n+b.count,0)))
 total.append(energy?'Avg energy / 10':caption)
 const peak=energy?10:Math.max(1,...bins.map(b=>b.count))
 const chart=make(root,'span','msBars')
 for(const bin of bins){
   const date=bin.date,count=energy?bin.score:bin.count
   const column=make(chart,'span','',String(count??'–'))
   column.title=label(date)+' · '+(count??'No reading')
   column.setAttribute('aria-label',column.title)
   const bar=make(column,'i','')
   bar.style.height=(count?Math.max(5,36*count/peak):2)+'px'
   if(!count)bar.style.opacity='.25'
   column.append(fmt(date,{weekday:'short'}))
 }
}
