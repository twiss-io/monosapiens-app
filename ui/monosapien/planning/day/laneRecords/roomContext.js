import {catalog,names} from './roomData.js'

// Data only. No prompt concatenation, raw DOM, images, attachment handles,
// filenames, IDs or credentials travel in a chat message.
export const listenOnly=text=>/\b(?:just (?:listen|hear me out|let me vent)|i (?:need|want) to vent|no (?:advice|suggestions|actions)|don['’]?t (?:save|file|log|record|give advice|challenge me)|do not (?:save|file|log|record|give advice|challenge me))\b/i.test(text)
const plain=v=>typeof v==='string'||typeof v==='number'?String(v).trim().replace(/\s+/g,' ').slice(0,180):''
const bag=text=>new Set(text.toLowerCase().split(/[^\p{L}\d]+/u).filter(t=>t.length>=4&&!['this','that','with','when','have','from','what','will','next','last','should','that','into','about','they','their','which','could','more','would'].includes(t)))
const frame=['kind','issuer','skill','learnt','changed','apply']
function summary(row,key){
 const facts=[]
 const add=(label,value)=>{
   const text=plain(value)
   if(text)facts.push(plain(label+' · '+text))
 }
 add('Note',row.text||row.reflection)
 const fields=row.fields||row
 if(key==='learning')for(const name of frame)add(name,fields[name])
 else for(const [name,label] of catalog[key]?.fields||[])add(label.split(' · ')[0],fields[name])
 return {pillar:key==='learning'?'Learning':catalog[key]?.name||'Faith',title:plain(row.title),date:plain(row.date),facts:facts.slice(0,7)}
}

export function roomContext(key,text,{selected,draft,rows=[],period,review=false}={}){
 const pillar=names.find(p=>p.toLowerCase()===key)
 const room={mode:listenOnly(text)?'listen':'discuss'}
 const g={version:1,pillar,room}
 if(!pillar||room.mode==='listen')return g
 if(period)room.period=plain(period)
 if(selected)room.selected=summary(selected,key)
 if(draft)room.draft=summary(draft,key)
 g.topic=room.draft?.title||room.selected?.title||pillar
 // Never divulge finance balances in a general question or inspect a
 // different private journal. Comparisons are evidence, not inferences.
 if(key==='finance'||key==='faith')return g
 const compare=/\b(previous|compared?|earlier|progress|before|improv\w*|since)\b/i.test(text)
 const terms=bag([text,room.selected?.title,room.draft?.title,selected?.fields?.company,selected?.skill].join(' '))
 const work=['learning','work','career','identity']
 room.related=rows.filter(r=>r&&r!==selected&&(!selected?.id||r.id!==selected.id)&&!r.fields?.filedAway)
   .map(row=>{
     const k=row.pillar?.toLowerCase()||(row.kind==='reflection'?'faith':'learning')
     if(k!==key&&!(work.includes(key)&&work.includes(k)))return
     const item=summary(row,k)
     const overlap=[...bag([item.title,...item.facts].join(' '))].filter(t=>terms.has(t)).length
     const recent=k===key&&(!selected||compare&&(!selected.date||row.date<selected.date))
     if(!review&&!overlap&&!recent)return
     return {item,score:overlap+(recent&&compare?5:0)}
   }).filter(Boolean).sort((a,b)=>b.score-a.score||b.item.date.localeCompare(a.item.date))
   .slice(0,3).map(({item})=>({...item,facts:item.facts.slice(0,3)}))
 return g
}
