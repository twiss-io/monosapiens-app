// Room dates are civil days, including in a vault whose time zone differs
// from this device. Never let a display or reminder change the saved date.
export const validDay=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export const entryYear=row=>['Career','Work'].includes(row.pillar)&&/^\d{4}$/.test(row.fields.year)?row.fields.year:row.date.slice(0,4)
export const inPeriod=(row,year,quarter)=>(!year||entryYear(row)===year)&&
  // A milestone recorded later with only its year has no known quarter.
  (!quarter||row.date.startsWith(entryYear(row))&&Math.ceil(+row.date.slice(5,7)/3)===+quarter)

const months='january february march april may june july august september october november december'.split(' ')
const pad=n=>String(n).padStart(2,'0')
export function birthdayLabel(value){
 if(!/^\d\d-\d\d$/.test(value)||!validDay('2000-'+value))return value
 return new Date('2000-'+value+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',timeZone:'UTC'})
}
export function nextBirthday(value,day){
 if(!value)return
 const words=value.toLowerCase().trim().replace(/(\d)(?:st|nd|rd|th)\b/,'$1').replace(/,? +\d{4}$/,'').split(/\s+/)
 const iso=/^(?:\d{4}-)?(\d\d)-(\d\d)$/.exec(value)
 let tail
 if(iso)tail=iso[1]+'-'+iso[2]
 else if(words.length===2){
   const [m,d]=/^\d+$/.test(words[0])?words.reverse():words
   const month=months.findIndex(x=>x===m||x.slice(0,3)===m||x==='september'&&m==='sept')+1
   if(month&&/^\d{1,2}$/.test(d))tail=pad(month)+'-'+pad(d)
 }
 if(!tail)return
 // A leap-day birthday is kept as entered, including across 2100.
 for(let year=+day.slice(0,4);year<=+day.slice(0,4)+8;year++){
   const date=year+'-'+tail
   if(date>=day&&validDay(date))return date
 }
}

export function reminders(rows,day){
 const events=[]
 for(const row of rows){
   const f=row.fields
   const add=(date,label)=>{if(validDay(date))events.push({date,label,row})}
   switch(row.pillar){
    case 'People':
      add(f.next,'Reach out')
      add(nextBirthday(f.birthday,day),'Birthday')
      break
    case 'Legacy': add(f.revisit,'Read again');break
    case 'Identity': add(f.review,'Reflect');break
    case 'Brand': if(f.status!=='Published')add(f.review,'Review draft');break
    case 'Lifestyle': if(f.trip!=='Enjoyed')add(f.planned,'Planned visit');break
    case 'Finance': if(!reached(f))add(f.review,'Review goal');break
    case 'Career': if(f.stage!=='Achieved')add(f.review,'Review milestone');break
    case 'Work': if(!['Closed','Decided'].includes(f.status))add(f.review,'Review decision');break
   }
 }
 return events.sort((a,b)=>a.date.localeCompare(b.date))
}
export const reached=f=>Number(f.target)>0&&Number(f.amount)>=Number(f.target)
export function timedBlock(f){
 return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(f.start)&&Number.isInteger(+f.minutes)&&+f.minutes>0&&+f.minutes<=1440
}

// Every shortcut is a versioned edit with the same undo as the full editor.
// No transition sends a message, publishes a draft or writes to a calendar.
export function transition(row,day){
 if(row.readOnly)return
 const f=row.fields
 const patch=(label,changes)=>({label,changes})
 switch(row.pillar){
  case 'Time': return f.status==='Done'?patch('Reopen block',{status:'Planned'}):patch('Mark done',{status:'Done'})
  case 'People': if(f.lastContact!==day)return patch('We spoke today',{lastContact:day,...(f.next<=day?{next:''}:{})});break
  case 'Identity':
  case 'Legacy': {
    const field=row.pillar==='Legacy'?'revisit':'review'
    if(f.lastRead!==day)return patch('Mark revisited',{lastRead:day,...(f[field]<=day?{[field]:''}:{})})
    break
  }
  case 'Brand': {
    const stage=({Idea:'Draft',Draft:'Ready',Ready:'Published'})[f.status||'Idea']
    if(typeof stage==='string')return patch(stage==='Published'?'Mark as published':stage==='Draft'?'Move to draft':'Mark ready',{status:stage})
    break
  }
  case 'Career':
    if(f.stage==='In progress')return patch('Mark achieved',{stage:'Achieved',year:f.year||day.slice(0,4)})
    if(!f.stage||f.stage==='Planned')return patch('Start milestone',{stage:'In progress'})
    break
  case 'Work':
    if(f.kind==='Decision'&&!['Closed','Decided'].includes(f.status))return patch('Mark decided',{status:'Decided'})
    if(f.kind!=='Company'&&f.status!=='Closed')return patch('Close entry',{status:'Closed'})
    break
  case 'Lifestyle':
    if(f.trip==='Wishlist')return patch('Move to planned',{trip:'Planned'})
    if(f.trip!=='Enjoyed')return patch('Mark enjoyed',{trip:'Enjoyed'})
 }
}

export function planFrom(row,day){
 const f=row.fields
 const next=reminders([row],day).find(e=>e.date>=day)
 const action={
   Identity:f.example||'Reflect on '+row.title, Health:f.training||'Check in on '+row.title,
   People:'Catch up with '+row.title, Career:f.step||'Review '+row.title,
   Work:f.step||'Review '+row.title, Brand:(f.status==='Published'?'Review ':'Write ')+row.title,
   Lifestyle:row.title, Legacy:'Revisit '+row.title
 }[row.pillar]
 if(!action)return
 return {pillar:'Time',date:next?.date||day,title:action.slice(0,320),text:'',fields:{from:row.pillar,sourceId:row.id}}
}
