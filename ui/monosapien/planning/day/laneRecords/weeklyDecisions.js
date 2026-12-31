// Share the same read-only review in Chat and at the tree. Never infer that
// inactivity is failure, a booking is attendance, or an entry is progress.
const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const name=r=>String(r.pillar||(r.kind==='reflection'?'Faith':'Learning')).trim()
const outcomes=new Set(['Achieved','Done','Closed','Decided','Published','Enjoyed'])
// Filter before creating *any* preview, total, chart, link or spoken line.
export const visibleInAtrium=r=>r&&!r.private&&!r.hidden&&!r.archived&&!r.unconfirmed&&!r.guess&&
  !r.fields?.private&&!r.fields?.hidden&&!r.fields?.unconfirmed&&!r.fields?.archived&&!r.fields?.guess&&r.fields?.filedAway!=='yes'&&!/^finance$/i.test(name(r))
// A review date belongs to the commitment, not to its creation week.
export function reviewRows(records,day){
 if(!date(day))return {visible:[],week:[]}
 const known=new Set()
 const visible=records.filter(r=>visibleInAtrium(r)&&date(r.date)&&r.date<=day)
  .sort((a,b)=>b.date.localeCompare(a.date)).filter(r=>{
  const key=r.sourceId||r.id&&name(r)+'/'+r.id
  if(!key)return true
  if(known.has(key))return false
  known.add(key);return true
 })
 return {visible,week:visible.filter(r=>Date.parse(day)-Date.parse(r.date)<7*86400000)}
}
export function weeklyDecisions(records,day){
 const {visible,week}=reviewRows(records,day)
 const delta=d=>(Date.parse(d)-Date.parse(day))/86400000
 const points=[]
 const add=(label,text,room,source)=>points.push({label,text,room,...(source?.id?{id:source.id}:{})})
 const done=r=>[r.fields?.status,r.fields?.stage,r.fields?.trip].some(v=>outcomes.has(v))
 const completed=week.filter(done)
 const prior=visible.filter(r=>delta(r.date)>=-13&&delta(r.date)<-6)
 const previous=prior.filter(done)
 const baseline=prior.length?' Previous seven days · '+previous.length+' marked.':''
 if(completed.length){
  const r=completed[0]
  add('Recorded outcomes',completed.length+' marked complete or decided. Latest in '+name(r)+' on '+r.date+'.'+baseline,name(r),r)
 }
 const dates=visible.filter(r=>!done(r)).flatMap(r=>{
  const f=r.fields||{}
  const d=[f.review,f.next,f.checkIn,f.revisit].filter(date).sort()[0]
  return d&&delta(d)<=7?[{r,d}]:[]
 }).sort((a,b)=>a.d.localeCompare(b.d))
 const due=dates.find(x=>x.d<=day),upcoming=dates.find(x=>x.d>day)
 if(due)add('Check back',name(due.r)+' has a review or follow-up dated '+due.d+'. Is it still open?',name(due.r),due.r)
 const nextWork=dates.filter(x=>['Work','Career'].includes(name(x.r)))
 const privateDates=dates.filter(x=>['Health','People','Faith'].includes(name(x.r)))
 // Both lists are ordered by date. Prefer commitments on the same day,
 // then the closest pair and the smallest distance from today. Avoid a
 // quadratic scan for founders with years of review dates.
 let other,personal,best=Infinity,j=0
 for(const work of nextWork){
   while(j+1<privateDates.length&&privateDates[j+1].d<=work.d)j++
   for(const home of privateDates.slice(j,j+2)){
     const gap=Math.abs(delta(work.d)-delta(home.d))
     const distance=Math.max(Math.abs(delta(work.d)),Math.abs(delta(home.d)))
     if(distance>7||gap>2)continue
     const rank=gap*10+distance
     if(rank<best){best=rank;personal=home;other=work}
   }
 }
 if(personal&&other){
   add('A trade-off to check',name(other.r)+' review · '+other.d+'. '+name(personal.r)+' follow-up · '+personal.d+
     '. Could you delegate the first to protect the second?',name(other.r),other.r)
 }else if(nextWork.length>=2){
   const {r,d}=nextWork[0]
   add('A decision to delegate',nextWork.length+' work or career reviews by next week. The earliest is '+d+'. Does it need your decision?',name(r),r)
 }
 if(prior.length&&week.length){
   const earlier=new Set(prior.map(name)),current=new Set(week.map(name))
   const lead=week.find(r=>!earlier.has(name(r)))||week[0]
   add('Across two weeks',week.length+' entries in '+current.size+' rooms this week, compared with '+prior.length+' in '+earlier.size+' rooms the week before. Does the change match your priorities?',name(lead),lead)
 }
 const applied=week.find(r=>name(r)==='Learning'&&r.apply)
 const focused=week.filter(r=>name(r)==='Time'&&r.fields?.status==='Done')
 if(applied){
  add('From learning to practice','You recorded an application on '+applied.date+'. What happened when you tried it?','Learning',applied)
 }
 if(focused.length){
  const mins=focused.reduce((n,r)=>{const m=Number(r.fields.minutes);return m>0&&m<=1440?n+m:n},0)
  const before=prior.filter(r=>name(r)==='Time'&&r.fields?.status==='Done').reduce((sum,r)=>{
    const m=Number(r.fields.minutes);return sum+(m>0&&m<=1440?m:0)
  },0)
  if(mins)add('Time protected',mins+' minutes in completed blocks.'+(before?' Previous week · '+before+' minutes.':'')+' What did that time make possible?','Time',focused[0])
 }
 if(upcoming)add('Next seven days',name(upcoming.r)+' has a follow-up on '+upcoming.d+'. Keep it or choose another date?',name(upcoming.r),upcoming.r)
 if(week.length&&!points.length)add('Look back','Your latest entry was in '+name(week[0])+'. What changed as a result?',name(week[0]),week[0])
 return points
}
