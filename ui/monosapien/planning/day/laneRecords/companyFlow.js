import {extractPortfolio} from './portfolio.js'

const strip=s=>String(s||'').toLowerCase().trim().replace(/\s+/g,' ').replace(/[.!?,]+$/,'')
const command=s=>strip(s).replace(/^(?:could you |can you |please )*/,'')
export function reviseDraft(text,initial,current){
 const changes=new Map()
 for(const key of ['company','location','year','role','review']){
   if(initial[key]&&initial[key]!==current[key])changes.set(initial[key].toLowerCase(),current[key]||'')
 }
 if(!text||!changes.size)return text
 const names=[...changes.keys()].sort((a,b)=>b.length-a.length).map(v=>v.replace(/[.*+?^$()|[\]\\]/g,'\\$&'))
 const match=new RegExp('(^|[^\\p{L}\\d])('+names.join('|')+')(?=$|[^\\p{L}\\d])','igu')
 return text.replace(match,(_,space,name)=>space+changes.get(name.toLowerCase())).trim()
}
const softKey=r=>[r.pillar,r.title,...['company','location','year','stage','role','kind','review','status'].map(k=>r.fields[k])].map(strip).join('|')
const fresh=(list,old)=>{
 const seen=new Set(old.map(softKey))
 return list.filter(r=>{const id=softKey(r);if(seen.has(id))return false;seen.add(id);return true})
}
export function previewSpeech(text,rows=[],company=''){
 const parsed=extractPortfolio(text,{rows,company})
 if(!parsed?.records.length)return ''
 const labels=new Set(parsed.records.map(r=>[r.fields.company,r.fields.location].filter(Boolean).join(' · ')))
 return [...labels].join('   /   ')
}
export function spokenReview(records){
 const entries=records.slice(0,3).map(r=>[r.title,...['company','location','year','review'].map(k=>r.fields[k]).filter(v=>v&&!strip(r.title).includes(strip(v)))].join(', '))
 if(records.length>3)entries.push('and '+(records.length-3)+' more')
 return entries.join('. ').slice(0,395)+'. Say save to keep this, or discard to cancel.'
}
export function portfolioCommand(text,rows,place){
 const q=command(text)
 if(/^(?:show (?:me )?(?:the )?|open (?:the )?)?(?:career )?(?:stairs|staircase|career ladder|section view|sectional view|sky gallery|career gallery)$/.test(q))return ['career','section']
 if(/^(?:enter|walk (?:up|inside|in)|climb)(?: the)?(?: (?:stairs|staircase|career gallery))?$/.test(q)&&place==='career')return ['career','walk']
 const here=place==='career'||place==='work'
 if(here&&/^(?:hide|close)(?: the| my)? (?:workspace|dashboard|panels|windows)$|^full room$/.test(q))return [place,'hide']
 const match=q.match(/^(?:(?:show(?: me)?|open|find|go to|switch to|filter(?: by)?|bring up|pull up|take me to|visit)(?: my| the)? |what(?:'s| is)? (?:happening|going on) (?:in|at) |what (?:do i have|needs (?:my )?attention) (?:in|at|across) |my )(.+)$/)
 const arg=match?.[1]||q
 const kind=arg.includes('career')||arg.includes('milestone')?'career':/\b(?:map|work|companies|locations|decisions|boardroom)\b/.test(arg)?'work':here?place:'work'
 if(/^(?:all |my )?(?:companies|portfolio|company map|world map|map|boardroom|locations)$/.test(arg))return [kind,'places','']
 if(/^(?:(?:work|career) )?(?:workspace|dashboard|decisions|company records|records|milestones|plans)$/.test(arg))return [kind,arg.includes('records')?'files':'primary']
 if(!match||!rows)return
 const words=arg.replace(/^(?:all |my )?(?:(?:work|career|company) )?(?:records|decisions|notes|locations|offices|companies|milestones|map|history|dashboard) (?:in|at|for|of) /,'').replace(/(?:'s)? (?:decisions|offices|locations|notes|records|history|milestones|map|workspace)$/,'')
 const find=(field,name)=>rows.find(r=>strip(r.fields[field])===name)?.fields[field]
 const company=find('company',words),city=find('location',words)
 if(company)return [kind,arg.includes('decision')?'primary':kind==='career'?'section':'places',company]
 if(city)return ['work','places','',city]
 for(const r of rows){
   const c=strip(r.fields.company),l=strip(r.fields.location)
   if(c&&l&&(words===c+' '+l||words===c+' in '+l))return ['work','places',r.fields.company,r.fields.location]
 }
}

// One review for a whole spoken update. Only a deliberate confirmation creates records.
// The same flow is used in the daily composer and 3D companion.
export function companyFlow({today,db,context,show,change,open,hide}){
 let pending,clarify,last,busy=false,version=0
 const companyRows=async()=>{const d=await db();return (await Promise.all([d.list('Work'),d.list('Career')])).flat()}
 const confirm=/^(?:yes[ ,]*)?(?:please )?(?:save|file|keep|confirm|add)(?: it| them| all| everything| that| these| this| all of them)?(?: please)?$|^(?:yes|yes please|go ahead|looks good)$/
 function discard(){
   version++
   pending=clarify=null
   hide?.()
 }
 function present(){
   if(!pending)return
   show({message:'Here’s what I picked up. Say “save” to keep it.',records:pending.records,
     actions:[['Save',save],['Discard',discard]],follow:true})
 }
 // Corrections are scoped to exact values in this draft. Never rename a
 // whole stored company or infer a correction from a sentence about a plan.
 function correct(text){
   const match=text.trim().replace(/[.!?]+$/,'').match(/^(?:please )?(?:change|replace|correct) (.+?) (?:to|with) (.+)$/i)
   if(!match)return false
   const [,old,value]=match
   const hits=[]
   for(const row of pending.records)for(const k of ['company','location','role','year','review']){
     if(row.fields[k]&&strip(row.fields[k])===strip(old))hits.push([row,k])
   }
   if(!hits.length||new Set(hits.map(([,k])=>k)).size>1||!value.trim()||value.length>160||
      hits.some(([,k])=>k==='year'&&!/^[1-9][0-9]{3}$/.test(value)||k==='review'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))){
     show({message:'I couldn’t match that correction. Select an entry to edit it.',records:pending.records,actions:[['Save',save],['Discard',discard]]})
     return true
   }
   for(const [row,k] of hits){
     const before=row.fields[k]
     const replacement=value.trim().replace(/^\p{Ll}/u,c=>c.toUpperCase())
     row.fields[k]=replacement
     row.title=reviseDraft(row.title,{[k]:before},row.fields)
     row.text=reviseDraft(row.text,{[k]:before},row.fields)
     if(k==='year'&&replacement>today().slice(0,4)&&row.fields.stage==='Achieved')row.fields.stage='Planned'
   }
   present()
   return true
 }
 async function save(){
   if(!pending||busy||clarify)return
   const generation=version
   busy=true
   try{
     if(pending.records.some(r=>!r.title.trim()||!r.fields.company?.trim()||(r.fields.year&&!/^[1-9][0-9]{3}$/.test(r.fields.year)))){
       show({message:'Check each title, company and four-digit year before saving.',records:pending.records,actions:[['Save',save],['Discard',discard]]})
       return
     }
     const storedRows=await companyRows()
     if(version!==generation||!pending)return
     const remaining=fresh(pending.records,storedRows)
     if(!remaining.length){pending=null;show({message:'These details are already saved.'});return}
     const stored=await (await db()).addGroup(remaining)
     last=stored
     pending=null
     try{await change(stored)}catch{show({message:'Saved. Reopen the room to refresh it.',actions:[['Undo',undo]]});return}
     if(version!==generation)return
     show({message:'Saved '+stored.length+(stored.length===1?' entry.':' entries.')+' Career and Work now share these details.',
       actions:[['View Career',()=>open('career','section','')],['Open Work',()=>open('work','primary','')],['Undo',undo]]})
   }catch(e){if(version===generation)show({message:e.message,actions:[['Review again',present],['Discard',discard]]})}
   finally{busy=false}
 }
 async function undo(){
   if(!last||busy)return
   busy=true
   try{
     await (await db()).undoGroup(last);last=null;await change([])
     show({message:'I’ve undone that update.'})
   }catch(e){show({message:e.message})}
   finally{busy=false}
 }
 async function handle(text,voice=false){
   if(busy)return true
   const generation=version
   const q=command(text)
   if(!clarify&&pending&&correct(text))return true
   if(!clarify&&voice&&pending&&/^(?:yes|yes please|go ahead|looks good)$/.test(q)){present();return true}
   if(!clarify&&pending&&confirm.test(q)){await save();return true}
   if((pending||clarify)&&/^(?:never mind|nevermind|no|cancel|discard|stop|forget it)$/.test(q)){discard();return true}
   if(!pending&&last&&/^undo(?: that| last update)?$/.test(q)){await undo();return true}
   const {place,company}=context()
   const nav=portfolioCommand(text,null,place)
   if(nav){discard();open(...nav);return true}
   if(!clarify&&!extractPortfolio(text,{today:today(),company,pillar:place})&&!/^(?:show|filter|open|take me|what (?:is happening|needs|do i have)|bring up|visit|go to|switch|find|my |pull up|review|revisit|choose|approve|schedule|remind|prepare|draft|(?:i |we )?(?:opened|expanded|joined|started|launched|sold|left|decided|need to|have to))/i.test(q))return false
   const rows=await companyRows()
   if(generation!==version)return true
   const destination=portfolioCommand(text,rows,place)
   if(destination){discard();open(...destination);return true}
   const prior=pending?.records||[]
   const namesInDraft=[...new Set(prior.map(r=>r.fields.company).filter(Boolean))]
   let source=text,active=company||(namesInDraft.length===1?namesInDraft[0]:'')
   if(clarify){
     const reply=text.trim().replace(/[.?!]+$/,'').replace(/^(?:(?:it's|it’s|it is|this is|for|the company is) )+/i,'')
     const found=rows.find(r=>strip(r.fields.company)===strip(reply)&&r.fields.company)
     if(!found&&(!/^[\p{L}\d][\p{L}\d &.'’-]{0,54}$/u.test(reply)||/^(?:show|save|open|yes|i |we |what|how|take |never|don't|not )/i.test(reply))){
       show({message:'Which company should I use? Say the name or “cancel”.',actions:[['Discard',discard]]});return true
     }
     active=found?.fields.company||reply;source=clarify
   }
   const result=extractPortfolio(source,{today:today(),rows:rows.concat(prior),company:active,pillar:place})
   if(!result)return false
   if(result.question){
     clarify=source
     const names=[...new Set([...namesInDraft,...rows.map(r=>r.fields.company).filter(Boolean)])]
     show({message:result.question,actions:[...names.slice(0,4).map(s=>[s,()=>handle(s)]),['Discard',discard]],follow:true})
     return true
   }
   clarify=null
   const records=fresh([...(pending?.records||[]),...result.records],rows)
   if(!records.length){show({message:'I already have those details. No duplicate added.',actions:[['Show companies',()=>open('work','places','')]]});return true}
   pending={records}
   present();return true
 }
 return {handle,discard,get pending(){return !!(pending||clarify)},forget(){last=null}}
}
