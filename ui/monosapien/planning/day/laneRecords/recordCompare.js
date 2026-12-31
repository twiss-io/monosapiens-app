// The selection lives only in this open inspector. Restrict the comparison to
// the same rows and fields the user can already see in this filtered table.
export function comparisonLead(key,row,other){
 const day=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
 const order=day(row.date)&&day(other.date)?row.date.localeCompare(other.date):0
 const [old,recent]=order<0?[row,other]:[other,row]
 const before=old.fields||{},after=recent.fields||{}
 const diff=(id,scale=1)=>{
   const a=before[id],b=after[id]
   if(!String(a??'').trim()||!String(b??'').trim()||!Number.isFinite(+a)||!Number.isFinite(+b))return null
   return Math.round((b-a)*scale*100)/100
 }
 const change=n=>n===0?'unchanged':Math.abs(n)+(n>0?' more':' less')
 const between=(id,label)=>order&&before[id]&&after[id]&&before[id]!==after[id]?label+' · '+before[id]+' → '+after[id]:''
 switch(key){
  case 'health':{
   const sleep=diff('hours',60),energy=diff('energy')
   if(!order||sleep===null||energy===null)return ''
   return 'Later check-in · '+(sleep?Math.abs(Math.round(sleep))+' min '+(sleep>0?'more':'less')+' sleep':'same sleep duration')+
     ', energy '+(energy?(energy>0?'up ':'down ')+Math.abs(energy):'unchanged')+'. What else was different?'
  }
  case 'time':{
   const mins=diff('minutes')
   return order&&mins!==null&&before.status==='Done'&&after.status==='Done'?
    'Completed blocks · '+(mins?change(mins)+' minutes in the later block.':'same duration.'):''
  }
  case 'finance':{
   const amount=diff('amount')
   if(!order||!['Asset','Liability'].includes(before.kind)||before.kind!==after.kind||
    !before.account||before.account!==after.account||!before.currency||before.currency!==after.currency||
    !old.title||old.title!==recent.title||amount===null)return ''
   return 'Balance change · '+before.currency+' '+(amount>0?'+':'')+amount.toLocaleString('en-US',{maximumFractionDigits:2})
  }
  case 'work':return before.company&&before.company===after.company?between('owner','Owners on the two records')||between('status','Stages'):''
  case 'career':return between('role','Roles')||between('stage','Stages')
  case 'brand':return between('audience','Audiences')||between('channel','Channels')
  case 'identity':return between('chapter','Chapters')||'Where did these principles change a decision?'
  case 'faith':{
   const gap=Math.abs(Date.parse(row.date)-Date.parse(other.date))/86400000
   return order?'Reflections · '+gap+(gap===1?' day':' days')+' apart':''
  }
  case 'legacy':return between('to','Written for')||between('kind','Collections')
  case 'people':return before.introducedBy&&before.introducedBy===after.introducedBy?'Both introduced by '+before.introducedBy:
    before.company&&before.company===after.company?'Shared company · '+before.company:''
  case 'lifestyle':return between('place','Places')||between('activity','Activities')
  case 'learning':return old.skill&&old.skill===recent.skill?'Shared skill · '+old.skill:'Where have you used these lessons together?'
 }
 return ''
}

export function recordCompare({key,row,items,model,el,scroll}){
 if(items.length<2)return
 const container=el('details',scroll,null,'wsCompare')
 const summary=el('summary',container,'Compare entries')
 summary.title='Compare entries (C)'
 let built=false
 container.ontoggle=()=>{
   if(!container.open||built)return
   built=true
   const label=el('label',container,'Compare with')
   const select=el('select',label)
   const note=el('p',container,null,'wsComparisonNote')
   const fields=el('div',container,null,'wsPairs')
   fields.setAttribute('aria-live','polite')
   const name=r=>model.columns[0].value(r)||'Untitled'
   const alternatives=items.filter(r=>r.id!==row.id)
   for(const [index,other] of alternatives.entries()){
     const option=el('option',select,[other.date,name(other)].filter(Boolean).join(' · '))
     option.value=String(index)
   }
   function draw(){
     const other=alternatives[select.selectedIndex]
     fields.replaceChildren()
     if(!other)return
     note.textContent=comparisonLead(key,row,other)
     note.hidden=!note.textContent
     const pair=(key,a,b)=>{
       el('strong',fields,key)
       for(const value of [a,b])el('span',fields,value==null||value===''?'—':String(value))
     }
     pair('Entry',name(row),name(other))
     if(key!=='faith')pair('Recorded',row.date,other.date)
     for(const col of model.columns.slice(1)){
       if(col.id==='date')continue
       const a=col.value(row),b=col.value(other)
       if((a!=null&&a!=='')||(b!=null&&b!==''))pair(col.label,a,b)
     }
   }
   select.onchange=draw
   draw()
 }
}