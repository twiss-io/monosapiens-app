// No external lookup or inferred sensitive details. Use the same vocabulary
// in room search, the directory and spoken/typed recall.
import {profileAPI} from './records.js'
export const profileFields=[
 ['company','Company or organisation'],['occupation','Occupation & expertise'],['region','Based in'],
 ['metAt','Where you met'],['introducedBy','Introduced by'],['aliases','Other names'],['tags','Other circles & tags'],
 ['family','Family'],['recreation','Recreation & interests'],['dreams','Dreams & ambitions'],
 ['cadence','Keep in touch',['weekly','monthly','quarterly','yearly']],['promiseDue','Promise due','date'],['promiseFrom','They promised']
]
const normal=t=>String(t||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase()
const tokens=t=>normal(t).match(/[\p{L}\p{N}]+/gu)||[]
const words={cyclist:'cycling',cyclists:'cycling',biking:'cycling',cycle:'cycling',bike:'cycling',founders:'founder',promises:'promise',promised:'promise',owed:'owe',kuala:'kl'}
const simplify=x=>words[x]||x
const skip=new Set('please find show me contacts people search for did do does my was is are i met at from through in the that who a an introduced introduce to with by via remember about whom what and which know'.split(' '))
export function personQuery(raw){
 const terms=tokens(normal(raw).replace(/kuala lumpur/g,'kl')).filter(t=>!skip.has(t)).map(simplify)
 return {terms,via:/\b(introduced?|via|through)\b/i.test(raw),raw}
}
export function personIndex(row,other=''){
 const f=row.fields||{}
 const joined=[row.title,row.text,other,f.promise?'promise owe':'',f.promiseFrom?'promise':'',...profileFields.map(([k])=>f[k]),f.group,f.promise,f.favourite,f.birthday,f.lastContact,f.next,row.date].join(' ')
 const s=normal(joined).replace(/kuala lumpur/g,'kl')
 return {s,keys:tokens(s).map(simplify),by:normal(f.introducedBy)}
}
export function personMatches(index,q){
 if(q.via&&!index.by)return false
 const identity=normal(q.raw).match(/(?:^who (?:did|has) |^.*?\b(?:via|through|introduced by) )([\p{L}'’-]+)|([\p{L}'’-]+) introduced me/u)
 const by=identity?.[1]||identity?.[2]
 if(q.via&&by&&!['i','who','me','was','my','the'].includes(by)&&!index.by.includes(by))return false
 if(!q.terms.length&&!q.via)return !q.raw.trim()||index.s.includes(normal(q.raw.trim()))
 return q.terms.every(t=>t==='owe'||t==='promise'?index.keys.includes(t):index.s.includes(t)||index.keys.includes(t))
}
export function personWhy(row,raw=''){
 const f=row.fields||{},q=personQuery(raw)
 if(q.terms.some(k=>k==='promise'||k==='owe')&&f.promise)return f.promise
 const v=[f.introducedBy&&'Via '+f.introducedBy,f.metAt,f.recreation,f.company,f.region,f.occupation,f.tags,f.aliases,f.dreams,f.family,f.promise,f.favourite].filter(Boolean)
 const matches=v.filter(value=>tokens(value).some(t=>q.terms.some(k=>simplify(t).includes(k))))
 return [...new Set([...matches,...v])].slice(0,3).join(' · ')
}
export function peopleQuestion(text){
 const s=normal(text).trim()
 if(/^(?:who (?:was|is) (?:that |the )?.{1,140}(?:introduced|met |through |from |in )|who (?:did|has) .{1,50} introduce|who introduced me to |who do i (?:know|owe) |(?:find|show|search)(?: me)? (?:people|contacts) (?:in |from |through |who |with )|what (?:do|did) i (?:owe|promise) )/.test(s))return s
}
export function personCapture(text,date){
 if(typeof text!=='string')return
 const s=text.trim().replace(/^(?:remember (?:that )?|save in people[: ,]+|add contact[: ,]+)/i,'')
 if(s.length>1200||/[?？\n]|\b(?:not|never|don't|maybe|forget|delete|ignore|instead|unless|medical|salary|diagnosis|income)\b/i.test(s))return
 const first=s.split(/[.!]\s+/)[0]
 const hit=first.match(/^(?:At (?:the )?([^,.]{2,64}),\s+)?([\p{L}'’-]+(?: [\p{L}'’-]+){0,3}) introduced me to ([\p{L}'’-]+(?: [\p{L}'’-]+){0,3}?)(?: (?:from|of) ([^,.]{1,70}?))?(?: at (?:the )?([^,.]{2,64}))?[.]?$/iu)
 const met=first.match(/^I met ([\p{L}'’-]+(?: [\p{L}'’-]+){0,3}?)(?: from ([^,.]{1,70}?))? at (?:the )?([^,.]{2,64})\.?$/iu)
 if(!hit&&!met)return
 const title=hit?.[3]||met?.[1]
 if(/^(him|her|them|someone|my .+|a .+|an .+|the .+)$/i.test(title))return
 const f={profileKind:'person'}
 const read=(id,v)=>{if(v?.trim())f[id]=v.trim()}
 read('introducedBy',hit?.[2]||s.match(/(?:^|[.!] )([\p{L}'’-]+(?: [\p{L}'’-]+){0,3}) introduced us/iu)?.[1])
 read('company',hit?.[4]||met?.[2]||s.match(/\b(?:runs|works at|founded) (.+?)(?:[.,!]| and |$)/i)?.[1])
 read('metAt',hit?.[1]||hit?.[5]||met?.[3])
 read('recreation',s.match(/\b(?:into|enjoys|likes|loves) (.+?)(?:[.,!]| and |$)/i)?.[1])
 read('dreams',s.match(/\b(?:wants?|hopes?|dreams) (?:to |of )(.+?)(?:[.,!]|$)/i)?.[1])
 read('promise',s.match(/\bI promised (?:to )?([^.!]+)/i)?.[1])
 const due=f.promise?.match(/\bby (?:this )?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)$/i)
 if(due){
   const d=new Date(date+'T12:00Z'),weekday='sun mon tue wed thu fri sat'.split(' ').indexOf(due[1].slice(0,3).toLowerCase())
   d.setUTCDate(d.getUTCDate()+(weekday-d.getUTCDay()+7)%7)
   f.promiseDue=d.toISOString().slice(0,10)
 }
 return {pillar:'People',title,date,text:s,fields:f}
}

// All user content goes through textContent. Sensitive fields are fetched
// only after a deliberate reveal, never spread into search or daily notes.
export function personPanel(parent,row,all=[],jump){
 const f=row.fields||{}
 const node=(tag,p,cls,text)=>{
   const el=document.createElement(tag)
   if(cls)el.className=cls
   if(text)el.textContent=text
   p.append(el);return el
 }
 const button=(p,label,fn)=>{
   const b=node('button',p,'ppButton',label);b.type='button';b.onclick=fn;return b
 }
 const box=node('section',parent,'peopleBrief')
 const block=(title,value,cls='')=>{
   const b=node('div',box,'ppSection '+cls)
   node('small',b,'',title);node('div',b,'',value);return b
 }
 const due=new Date(f.promiseDue+'T12:00:00Z')
 const by=f.promiseDue&&Number.isFinite(+due)?due.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):f.promiseDue
 if(f.promise)block('Your promise'+(by?' · '+by:''),f.promise,'ppPromise')
 if(f.promiseFrom)block('They promised',f.promiseFrom,'ppPromise')
 const context=[f.company,f.region,f.metAt&&'Met at '+f.metAt,f.introducedBy&&'Via '+f.introducedBy].filter(Boolean)
 if(context.length)block('How you know them',context.join(' · '))
 const connected=all.filter(r=>r.id!==row.id&&r.fields?.filedAway!=='yes'&&(
   r.introducedId?'people/'+r.introducedId===row.id:
   r.fields?.introducedBy&&normal(r.fields.introducedBy)===normal(row.title)&&all.filter(x=>normal(x.title)===normal(row.title)).length===1))
 if(connected.length&&jump){
   const group=block('Introduced you to','')
   for(const r of connected.slice(0,6))button(group,r.title+' ↗',()=>jump(r))
 }
 node('div',box,'ppCaption','FORM HD')
 for(const [label,v] of [['Family',f.family],['Occupation',f.occupation||f.company],['Recreation',f.recreation],['Dreams',f.dreams]]){
   if(v)block(label,v,'ppTopic')
 }
 const connectedProfile=row.id?.startsWith('people/')
 if(!connectedProfile){
   node('div',box,'ppFoot','Money and Health are private. Only available on connected profiles.')
   return
 }
 let observer
 const privateBox=node('div',box,'ppPrivate')
 const toggle=button(privateBox,'Reveal Money & Health',async()=>{
   if(privateBox.querySelector('form')){hide();return}
   toggle.disabled=true
   try{
     const data=await profileAPI(row.id,'private')
     if(!box.isConnected||document.hidden||!box.getClientRects().length)return
     if(row.version!==data.version)throw Error('Reopen this profile to see the latest version.')
     const form=node('form',privateBox)
     toggle.textContent='Hide private details'
     for(const key of ['money','health']){
       const label=node('label',form,'',key==='money'?'Money':'Health')
       const input=node('input',label)
       input.name=key;input.value=data[key]||'';input.placeholder='Only what they shared';input.maxLength=600
     }
     node('p',form,'ppFoot','Kept in your vault. Only save details you have permission to keep.')
     const save=node('button',form,'ppButton','Save private details')
     const status=node('div',form,'ppFoot');status.setAttribute('role','status')
     form.onsubmit=async e=>{
       e.preventDefault();save.disabled=toggle.disabled=true
       try{
         const result=await profileAPI(row.id,'private',{privateTopics:Object.fromEntries(new FormData(form)),version:data.version})
         row.version=result.version;hide();toggle.textContent='Saved · Reveal Money & Health'
       }catch(e){status.textContent=e.message}
       finally{save.disabled=toggle.disabled=false}
     }
     observer=new ResizeObserver(()=>{
       if(!form.isConnected||!privateBox.getClientRects().length)hide()
     })
     observer.observe(privateBox)
     document.addEventListener('visibilitychange',hide)
   }catch(e){toggle.textContent=e.message}
   finally{toggle.disabled=false}
 })
 function hide(){
   observer?.disconnect()
   document.removeEventListener('visibilitychange',hide)
   privateBox.querySelector('form')?.remove()
   toggle.textContent='Reveal Money & Health'
 }
}
