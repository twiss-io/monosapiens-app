// Only explicit, dated figures. A new snapshot supersedes the previous
// snapshot for the same account, item and currency. Transactions accumulate.
export function ledger(rows,day){
 const groups=new Map(),balances=new Set(),seen=new Set()
 for(const r of [...rows].sort((a,b)=>String(b.date).localeCompare(String(a.date))||(b.updated||0)-(a.updated||0))){
   const {currency,amount,kind,account,frequency}=r.fields||{}
   const code=String(currency||'').trim().toUpperCase()
   if(!code||!r.date||r.date>day||r.archived||r.hidden||r.guess||r.unconfirmed||r.fields?.filedAway==='yes'||frequency&&frequency!=='once'||
      !['Asset','Liability','Inflow','Outflow'].includes(kind)||!String(amount??'').trim()||!Number.isFinite(+amount)||+amount<0)continue
   const id=r.sourceId||r.id
   if(id&&seen.has(id))continue
   if(id)seen.add(id)
   const stock=kind==='Asset'||kind==='Liability'
   if(stock){
     const key=JSON.stringify([code,kind,account||'',r.title]).toLowerCase()
     if(balances.has(key))continue
     balances.add(key)
   }else if(!r.date.startsWith(day.slice(0,7)))continue
   if(!groups.has(code))groups.set(code,{code,Asset:0,Liability:0,Inflow:0,Outflow:0})
   const group=groups.get(code)
   group[kind]+=Number(amount)
   group[stock?'balances':'flow']=true
 }
 return Array.from(groups.values())
}
