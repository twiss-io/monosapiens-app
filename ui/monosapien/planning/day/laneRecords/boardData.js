import {names,seed} from './roomData.js'
import {parse} from './ideaParser.ts'
import {suggestRoom} from './roomDraft.js'
import {savePiece} from './capture.js'
import {validDay} from './roomUtilities.js'
import {desktopRequest} from './request.js'

const compact=s=>s.trim().replace(/\s+/g,' ')
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
export const summary=t=>t.person?[t.person.name,t.person.category,t.person.birthday,t.person.dish,t.person.notes,
 t.person.introducedBy?'Introduced by '+t.person.introducedBy:''].filter(Boolean).join(' · '):t.text.trim()

export function parseCards(input,day,room){
 return parse(input).map(t=>{
   const structured=suggestRoom(t.source,day)
   if(structured&&!t.person)t.n=names.indexOf(structured.pillar)
   if(t.n<0&&room)t.n=names.findIndex(n=>n.toLowerCase()===room)
   return t
 })
}
// Enter a reviewable draft only for note-taking or a personal update with
// multiple distinct subjects. Questions and requests for plans stay in Chat.
export function noteRequest(input,day){
 const text=input.trim()
 const explicit=text.match(/^(?:(?:can you|could you|please|would you)\s+)*(?:take (?:some |my |these |meeting )?notes(?: for me)?|start (?:taking notes|note[- ]taking)|jot (?:this|these) down|note (?:this|these) down|capture (?:this|these) (?:notes|ideas|thoughts))(?=$|[.!,:\s–-])[.,!:?\s–-]*(.*)$/is)
 if(explicit&&!/^(?:on how|about how|or|if|when|why|while|from my)\b/i.test(explicit[1]))return explicit[1].trim()
 if(text.length>4200||/[?]/.test(text)||!/^I(?:['’]ve|['’]m|\s+(?:slept|ran|finished|learned|learnt|went|met|read|cycled|am|had|spent|did))\b/i.test(text)||
   /\b(?:plan for|plan my|help me|can you|could you|please|remind me|how (?:do|can|should))\b/i.test(text))return
 const cards=parseCards(text,day)
 if(cards.length>=2&&new Set(cards.map(c=>c.n).filter(n=>n>=0)).size>=2)return text
}
function birthday(s){
 if(/^\d\d-\d\d$/.test(s)&&validDay('2000-'+s))return s
 const match=s.replace(/(\d)(?:st|nd|rd|th)\b/gi,'$1').replace(/^([a-z]+) (\d\d?)$/i,'$2 $1').match(/^(\d\d?) ([a-z]+)$/i)
 if(match){
   const month=months.indexOf(match[2].toLowerCase().slice(0,3))+1
   const mmdd=String(month).padStart(2,'0')+'-'+match[1].padStart(2,'0')
   if(month&&validDay('2000-'+mmdd))return mmdd
 }
 throw Error('Check the birthday. Use a day and month, like 4 April.')
}
export function cardData(card,date){
 const pillar=names[card.n],text=card.text.trim()
 if(!pillar)throw Error('Choose where to save this card.')
 if(card.person){
   const {name,category,dish,introducedBy,birthday:day}=card.person
   if(!name.trim())throw Error('Add a name for this contact.')
   const fields={}
   for(const [k,v] of Object.entries({group:category,favourite:dish,introducedBy}))if(v?.trim())fields[k]=v.trim()
   if(day?.trim())fields.birthday=birthday(day.trim())
   return {title:compact(name),pillar:'People',date,fields,text:[card.person.notes?.trim(),fields.introducedBy?'Introduced by '+fields.introducedBy:''].filter(Boolean).join('\n')}
 }
 if(!text)throw Error('Add a note or remove the empty card.')
 if(pillar==='Faith')return {kind:'reflection',date,text}
 if(pillar==='Learning')return {kind:'practice',date,title:compact(text).slice(0,260),
   ...(/\b(want|will|plan|hope|need) to\b|^learn\b/i.test(text)?{apply:text}:{learnt:text})}
 const inferred=suggestRoom(text,date)
 return inferred?.pillar===pillar?inferred:seed(pillar.toLowerCase(),text,date)
}

// The demo keeps layouts in its sandbox. In the desktop app even a note
// identifier may contain a name, so keep references inside the vault.
export const historyKey='ms.conversationBoards.v1'
async function vaultLayout(entry){
 const opts={method:entry?'PUT':'GET',credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store'}
 if(entry){opts.headers={'Content-Type':'application/json'};opts.body=JSON.stringify(entry)}
 if(AbortSignal.timeout)opts.signal=AbortSignal.timeout(18000)
 const r=await desktopRequest('/api/vault/boards',opts)
 const body=await r.json().catch(()=>null)
 if(!r.ok||body?.ok!==true||!entry&&!Array.isArray(body.boards))
   throw Error(body?.message||'Your board layout is unavailable. Check the desktop connection and try again.')
 return body.boards
}
export function boards(connected=false){
 if(connected)return vaultLayout()
 const data=JSON.parse(localStorage.getItem(historyKey)||'[]')
 if(!Array.isArray(data))throw Error('Couldn’t read your saved boards.')
 return data
}
export function saveLayout(id,cards,connected=false){
 const ids=new Set(cards.map(card=>card.uid))
 const nodes=cards.map(({n,uid,parent,x,y,record,ref})=>({n,uid,parent:ids.has(parent)?parent:null,x,y,id:record?.id||ref}))
 const entry={id,at:Date.now(),nodes}
 if(connected)return vaultLayout(entry)
 const history=boards()
 localStorage.setItem(historyKey,JSON.stringify([entry,...history.filter(b=>b.id!==id)]))
}
export function linkedCard(n,record){
 const label=record?.kind==='reflection'?record.date+' · '+(record.excerpt||'Daily reflection'):record?.title
 return {n,record,text:!record?'No longer available':n===9?'Private financial entry':label,saved:true}
}
export async function restoreLayout(entry,stores){
 const pillars=new Set(entry.nodes.map(node=>node.n))
 const byId=new Map()
 const rooms=await stores.rooms
 for(const n of pillars){
   if(n===0||n===5)continue
   if(!names[n])throw Error('Unknown pillar in this board.')
   for(const row of await rooms.list(names[n]))byId.set(row.id,row)
 }
 if(pillars.has(0)||pillars.has(5)){
   for(const row of await (await stores.archive).list())byId.set(row.id,row)
 }
 return entry.nodes.map(({uid,x,y,parent,id,n})=>{
   const row=byId.get(id)
   const record=row&&(row.pillar|| (row.kind==='reflection'?'Faith':'Learning'))===names[n]?row:null
   return {uid,x,y,parent,ref:id,...linkedCard(n,record)}
 })
}
export async function saveCard(data,stores){
 if(data.pillar)return (await stores.rooms).save(data)
 const db=await stores.archive
 if(data.kind==='reflection'){
   const prev=await db.read(data)
   return db.save({...prev,text:[prev.text?.trimEnd(),data.text].filter(Boolean).join('\n\n')})
 }
 return savePiece(db,data)
}
