// Conversation and rooms share records. Only narrow, reversible voice captures
// bypass the draft. Typed requests and ambiguous changes still use review.
import {weeklyDecisions,reviewRows,visibleInAtrium,sameDayFollowUp} from './weeklyDecisions.js'
import {weekSeries} from './weekBrief.js'
import {personQuery,personMatches,personIndex,peopleQuestion,personCapture,personWhy} from './peopleProfile.js'
import {catalog,names,parseRoom,seed} from './roomData.js'
import {suggestRoom} from './roomDraft.js'
import {savePiece} from './capture.js'
import {extractPortfolio,dueDate} from './portfolio.js'
import {locateWork} from './workLocations.js'
import {birthdayLabel} from './roomUtilities.js'

const shift=(day,n)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10)
const dateLabel=day=>new Date(day+'T12:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'})
const tidy=s=>s.trim().replace(/\s+/g,' ').replaceAll('’',"'").replace(/[.!]+$/,'')
const norm=s=>tidy(s||'').toLowerCase()
const short=(s,n=130)=>s.length>n?s.slice(0,n-1)+'…':s
const pillar=r=>r.pillar||(r.kind==='reflection'?'Faith':'Learning')
const describe=({fields:f={},title,text,learnt,skill,kind})=>[
 f.company&&!norm(title).includes(norm(f.company))?f.company:'',
 f.review?'Review '+dateLabel(f.review):'',
 f.start&&f.minutes?f.start+' · '+f.minutes+' min':'',
 f.favourite&&!text?'Likes '+f.favourite:'',
 f.recreation&&!text?'Interests · '+f.recreation:'',
 f.birthday&&!text?'Birthday '+f.birthday:'',
 kind==='reflection'?'':kind,skill,learnt===title?'':learnt,text===title?'':text
].filter(Boolean).join(' · ')
const entry=(r,dated=false)=>({
 pillar:pillar(r),title:r.title,...(r.id?{id:r.id}:{}),
 detail:short([dated&&dateLabel(r.date),describe(r)].filter(Boolean).join(' · '),320)
})
const pair=rows=>[...new Set(rows.map(pillar))].join(' and ')
const routineMeal=s=>
 !/\b(?:nobody|no one|everyone|somebody|anyone|someone|she|he|they|we|who|my|our|your|his|her|this|that person|apparently|perhaps|sometimes|probably|only|think|guess|says|said|claims|really)\b/i.test(s)&&
 /^(?:remember (?:that )?)?[\p{L}'-]+(?: [\p{L}'-]+)? (?:loves|likes) (?:[\p{L}'-]+ ){0,3}(?:noodles|laksa|pasta|pizza|ramen|sushi|rice|curry|dumplings|tacos|salad|steak)$/iu.test(s)&&
 !/\b(?:or|and|but|also|then|maybe|might|if|unless|instead|never|not|no|don't|forget|private|confidential|hypothetical|draft|example|cancel|delete|send|share|email|schedule|call|pay|calendar)\b/i.test(s)
const external=/^(?:(?:can|could|would) you |please )*(?:send|email|text|message|call|invite|publish|schedule|book|cancel|update|pay|transfer|delete|remove|share|add (?:it|this|that|.+) to (?:my )?calendar)\b/i
const archiveRoom=name=>name==='Learning'||name==='Faith'
const followable=r=>Boolean(r.fields?.review&&r.pillar==='Work'||r.fields?.group==='Family'&&r.pillar==='People')
const learningKinds={book:'book',certificate:'certificate',course:'course',practice:'practice',workshop:'course',class:'course'}
function learning(input,date){
 const [,type,rest]=input.match(/^(?:the |a |my )?(book|course|certificate|practice|workshop|class)(?: (?:called |on |in )?|: *)(.+)$/i)||[]
 const [title,...details]=(rest||input).split(/(?:[.!;,] | — )(?=i (?:learned|learnt|can|will|want|plan|now|realised|realized)\b)/i)
 const row={kind:learningKinds[norm(type)]||'practice',title:title.trim(),date}
 for(const detail of details){
   const field=/^i (?:can|will|want|plan)\b/i.test(detail)?'apply':/^i (?:learned|learnt)\b/i.test(detail)?'learnt':'changed'
   row[field]=[row[field],detail].filter(Boolean).join('. ')
 }
 return row
}
function named(name,body,date){
 if(name==='Faith')return {kind:'reflection',title:'Daily reflection',text:body,date}
 if(name==='Learning')return learning(body,date)
 const guessed=suggestRoom(body,date)
 if(guessed?.pillar===name)return guessed
 return seed(name.toLowerCase(),body,date)
}

// Keep family commitments and personal notes out of the company record,
// including when the speech recogniser leaves out sentence punctuation.
const family=/^(?:i (?:don'?t want to miss|do not want to miss|need to protect|want to protect|want to make time for|need to make time for)|protect|make time for)(?: another| our| the| my)? (family (?:dinner|time|meal|lunch)|(?:dinner|lunch|time) with (?:my |the )?family)\b/i
const boundary=/(?:[.!;] +|,? +(?:and |but |also )*(?=(?:i (?:don'?t want to miss|do not want to miss|need to protect|want to protect|need to review|slept|want to make time for)|protect family|make time for family)\b))/i
function single(line,date){
 const person=family.exec(line)
 if(person)return {pillar:'People',title:person[1].replace(/^./,c=>c.toUpperCase()),text:line,date,fields:{group:'Family'}}
 const health=line.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten)(?= hours?\b| out of ten\b)/ig,
   s=>'zero one two three four five six seven eight nine ten'.split(' ').indexOf(norm(s))).replace(/(\d) out of (?:ten|10)\b/i,'$1/10')
 return suggestRoom(/^i slept |^(?:my )?energy /i.test(line)?health:line,date)
}
async function propose(raw,date,rooms,company=''){
 const text=tidy(raw).replace(/^(?:please |remember (?:that )?|make a note (?:that )?)+/i,'').replace(/\bi also (?=(?:need|don'?t|want)\b)/ig,'I ')
 if(!text||text.length>2400||/[?？]/.test(text)||external.test(text))return null
 const contact=personCapture(text,date)
 if(contact)return {rows:[contact]}
 const direct=parseRoom(text)
 if(direct?.action==='save'){
   if(direct.name==='Work'||direct.name==='Career'){
     const parts=direct.text.split(boundary)
     if(parts.some(p=>family.test(p.trim()))){
       const separated=parts.filter(p=>family.test(p.trim())).map(p=>single(p.trim(),date))
       const rest=parts.filter(p=>!family.test(p.trim())).join('. ').trim()
       if(!rest)return {rows:separated}
       const found=extractPortfolio(rest,{today:date,company,pillar:direct.name})
       if(found?.question)return {question:found.question}
       const items=found?.records?.length&&found.records.every(r=>r.pillar===direct.name)?found.records:[named(direct.name,rest,date)]
       return {rows:[...items,...separated]}
     }
   }
   return {rows:[named(direct.name,direct.text,date)]}
 }
 let m=text.match(/^(?:save|log|file|keep|record|add)(?: this| a note)? (?:in |under |to |for )?(?:my )?(faith|learning)(?: room| pillar)?[,: ]+(.+)$/i)
 if(m)return {rows:[named(norm(m[1])==='faith'?'Faith':'Learning',m[2],date)]}
 m=text.match(/^(?:(?:save|add|log|record) (?:my |a |this )?)?(?:daily |today's |my )?(?:reflection|journal|prayer|reflect)(?: is |[:, ]+)(.+)$/i)
 if(m)return {rows:[named('Faith',m[1],date)]}
 if(/^i(?:'m| am) (?:grateful|thankful) for |^i (?:prayed|meditated)\b/i.test(text))return {rows:[named('Faith',text,date)]}
 m=text.match(/^(?:i (?:just )?(?:read|finished reading|finished|completed|earned)|save|log|add|keep|record) (?:a |the |my )?((?:book|certificate|course|workshop|practice|class)[: ,]+.+)$/i)
 if(m)return {rows:[learning(m[1],date)]}
 m=text.match(/^i (?:just )?(?:finished reading|read the book) (.+)$/i)
 if(m)return {rows:[learning('book '+m[1],date)]}
 if(/^i (?:learnt|learned) (?:how to |that )?\S/i.test(text))return {rows:[{kind:'practice',title:short(text,96),learnt:text,date}]}
 const pieces=text.split(boundary).map(s=>s.replace(/^(and |but |also )+/i,'').trim()).filter(Boolean)
 if(!pieces.length||pieces.length>8)return null
 const rows=[]
 let firms
 for(const part of pieces){
   const item=single(part,date)
   if(item){rows.push(item);continue}
   if(!/\b(?:lease|company|business|office|project|decision|contract|review|founder|founded|started|joined|hired|promoted|expanded|launched|opened|own|run|manage|career|CEO|investor|partner|chairman|director|acquired|co-founded)\b/i.test(part))return null
   firms??=await (await rooms).list('Work')
   const result=extractPortfolio(part,{today:date,rows:[...firms,...rows],company,pillar:'Work'})
   if(result?.question)return {question:result.question}
   if(!result?.records.length)return null
   for(const row of result.records){
     const location=row.title.match(/^Review (.+) (?:lease|office|contract)$/i)?.[1]
     if(location&&!row.fields.location&&locateWork(location))row.fields.location=location
     rows.push(row)
   }
 }
 return {rows}
}

function preview({rows},prefix=''){
 const check=rows.some(followable)
 const message=rows.slice(0,3).map(r=>{
   const f=r.fields||{}
   const body=r.kind==='reflection'?r.text:r.pillar==='People'&&r.text?r.text:r.title
   return pillar(r)+' — '+short([f.company,body,f.review&&'by '+dateLabel(f.review),f.start&&dateLabel(r.date)+' at '+f.start+' for '+f.minutes+' minutes'].filter(Boolean).join(', '),100)
 }).join('. ')
 const count=rows.length>3?' Plus '+(rows.length-3)+' more.':''
 const note=rows.some(r=>r.pillar==='Time')?' This stays in Time. No calendar events will be added.':''
 const extra=check?' I’ll check back here tomorrow.':''
 return {message:prefix+message+'.'+count+note+extra+' Save '+(rows.length===2?'both':rows.length>2?'all':'this')+'?',
   preview:rows.map(r=>{
     const f=r.fields||{}
     const fields=catalog[pillar(r).toLowerCase()]?.fields||[]
     const details=[['Date',dateLabel(r.date)],['Type',r.kind],
       ...fields.map(([key,label])=>[label,f[key]]),
       ['Skill',r.skill||f.skill],['Learned',r.learnt],['Reflection',r.changed],['Application',r.apply],
       ['Note',r.title!==r.text?r.text:''],['Check-in',followable(r)?'Tomorrow':'']]
     return {pillar:pillar(r),title:r.title,details:details.filter(([,v])=>v!=null&&String(v).trim())}
   }),
   entries:rows.map(r=>entry(r,true)),actions:[rows.length===2?'Save both':rows.length>2?'Save all':'Save',...(check?['Save without check-in']:[]),'Discard'],follow:true}
}

// A date range describes the dates on entries. Future plans are excluded
// from the seven-day review even when they were entered today.
function query(input,day){
 const text=norm(input).replace(/[?？]$/,'').replace(/^(?:(?:can|could|would) you |please )+/,'')
 if(/^(?:review my week|weekly review|show (?:me )?my week|how was my week|what happened this week|what did i do this week|what should i focus on this week|what am i missing this week|my week)$/.test(text))return {week:true,from:shift(day,-6),to:day}
 if(peopleQuestion(text))return {name:'People',term:text,context:true}
 const person=text.match(/^(?:what (?:does|did) (.+?) (?:like|love|enjoy|prefer)|what(?:'s| is) (.+?)'s favou?rite (?:food|dish)|when(?:'s| is) (.+?)'s birthday)$/)
 if(person)return {name:'People',term:person[1]||person[2]||person[3],field:person[3]?'birthday':person[1]?'interests':'favourite'}
 let q=text.replace(/^(?:show(?: me)?|find|recall|read(?: back)?|list|what did i (?:say|save|log|record|write|tell you)|what do you (?:know|remember)|tell me)(?: about)? /,'')
 if(q===text&&!parseRoom(text)?.name)return null
 const date=q.match(/(?:^| )(?:from |on |for )?(today|yesterday|tomorrow|\d{4}-\d{2}-\d{2})$/)
 let when
 if(date){
   when=({today:day,yesterday:shift(day,-1),tomorrow:shift(day,1)})[date[1]]||date[1]
   q=q.slice(0,date.index)
 }
 q=q.replace(/^(?:my |the )/,'')
 if(/^(?:journal|reflections?|faith journal)$/.test(q))return {name:'Faith',when}
 if(/^(?:books?|courses?|certificates?|practices?)$/.test(q))return {name:'Learning',kind:q.replace(/s$/,''),when}
 const room=parseRoom(q)
 if(room?.action==='list')return {name:room.name,when}
 const name=names.find(n=>norm(n)===q.replace(/ (?:notes?|entries|memories|records?)$/,''))
 if(name&&(when||name.toLowerCase()!==q))return {name,when}
 if(when&&/^(?:entries|notes|memories|everything|records)?$/.test(q))return {when}
 const term=q.replace(/^(?:(?:notes|entries|records|memories) (?:about|for|on) |about )/,'')
 if(term&&term.length<=100&&/^(?:what did i (?:say|save|tell you)|what do you (?:know|remember)|find|recall|show(?: me)? (?:my )?(?:notes|entries|records|memories) (?:about|for|on))\b/.test(text))return {term,when}
 return null
}

async function lookup(q,rooms,archive){
 const [regular,special]=await Promise.all([
   archiveRoom(q.name)?[]:rooms.then(db=>db.list(q.name)),
   q.name&&!archiveRoom(q.name)?[]:archive.then(db=>db.list())
 ])
 const search=q.context?personQuery(q.term):null
 const all=[...regular,...special]
 if(q.week){
   const {visible,week}=reviewRows(all,q.to)
   const decisions=weeklyDecisions(visible,q.to)
   if(!week.length&&!decisions.length)return {message:'Nothing is dated this week yet. What would you like to remember?',follow:true}
   const evidence=decisions.map(d=>visible.find(r=>r.id&&r.id===d.id&&pillar(r)===d.room)).filter(Boolean)
   const entries=[...new Set([...evidence,...week])].slice(0,5).map(r=>entry(r,true))
   const count=new Set(week.map(pillar)).size
   const total=week.length?week.length+(week.length===1?' entry':' entries')+' across '+count+(count===1?' pillar':' pillars')+' in the last seven days.':'No new entries this week.'
   const lead=decisions.find(d=>d.label==='A trade-off to check')||decisions.find(d=>d.label==='Check back')||
     decisions.find(d=>d.label==='Next seven days')||decisions.find(d=>d.label==='From learning to practice')||decisions[0]
   const message=total+' '+lead.text
   return {message,spoken:lead.text,entries,follow:true,week:weekSeries(q.to,week),decisions}
 }
 const matches=all.filter(r=>{
   if(q.name&&pillar(r)!==q.name||q.kind&&r.kind!==q.kind)return false
   if(q.when&&q.when!==r.date)return false
   if(r.fields?.filedAway==='yes')return false
   if(q.context)return personMatches(personIndex(r),search)
   if(q.field)return norm(r.title)===q.term||norm(r.title).split(' ')[0]===q.term
   return !q.term||[r.title,r.text,r.skill,r.issuer,r.excerpt,...Object.values(r.fields||{})].some(v=>norm(v).includes(q.term))
 }).sort((a,b)=>(b.date||'').localeCompare(a.date||'')||(b.updated||0)-(a.updated||0))
 const rows=matches
 if(!rows.length)return {message:'I couldn’t find a matching entry'+(q.name?' in '+q.name:'')+'.',follow:true}
 if(q.context){
   const hits=rows.slice(0,5)
   const entries=hits.map(r=>({...entry(r),detail:short(personWhy(r,q.term)||r.text||r.fields.group||r.title,150)}))
   const line=entries.length===1?entries[0].title+' · '+entries[0].detail:rows.length+' matches in People. Choose a profile to see how you know them.'
   return {message:line,entries,follow:true,personId:rows.length===1?rows[0].id:null}
 }
 if(q.field){
   const valueOf=r=>q.field==='interests'?[...new Set([r.fields?.recreation,r.fields?.favourite].filter(Boolean))].join(', '):r.fields?.[q.field]
   const found=rows.filter(valueOf)
   const choices=[...new Set(rows.map(r=>r.title))]
   if(choices.length===1&&rows.length>1)return {message:'Several people share that name. Check the profile before using these details.',entries:rows.slice(0,5).map(r=>entry(r,true)),follow:true}
   if(choices.length>1)return {message:'Which one did you mean? '+choices.slice(0,4).join(' or ')+'?',entries:rows.slice(0,4).map(r=>entry(r,true)),follow:true,choices}
   if(found.length){
     const r=found[0]
     const value=valueOf(r)
     const label=q.field==='birthday'?birthdayLabel(value):value
     return {message:'On '+dateLabel(r.date)+', you noted '+r.title+(q.field==='birthday'?'’s birthday is ':' likes ')+label+'.',entries:[entry(r,true)]}
   }
 }
 const visible=rows.slice(0,5)
 const entries=await Promise.all(visible.map(async r=>{
   if(r.kind==='reflection'&&!q.week)return entry(await (await archive).read(r),true)
   return entry(r,true)
 }))
 const top=entries[0]
 const count=rows.length>1?' I found '+rows.length+' entries.':''
 const words=top.pillar==='Faith'?top.detail:top.title+(top.detail?' · '+top.detail:'')
 return {message:top.pillar+' — '+short(words,240)+'.'+count,entries}
}

// Explicit reasoning requests take priority over an incidental fact in
// the same utterance. Never split a mixed turn into a save and a model call.
export function asksForDiscussion(text){
 const line=norm(text)
 return /\b(?:think (?:through|about)|talk (?:it |this |that )?(?:through|over)|brainstorm|trade[- ]?offs?|pros and cons|challenge (?:me|my|the|this|that)|what (?:if|do you think|would you|am i missing|should i)|why (?:would|should|is|did|do)|help me (?:decide|choose|understand|weigh)|just listen|need to vent|thinking (?:aloud|out loud))\b/.test(line)
}

// Share read-only questions with the room guide. Navigation, filters and
// drafts are handled by each surface and never pass through a save handler.
export function memoryQuestion(text,day){
 const q=query(text,day)
 if(q&&(q.field||q.week||q.term))return q
}
export function recallEntries(q,rooms,archive){
 return lookup(q,Promise.resolve(rooms),Promise.resolve(archive))
}

export function createDailyMemory({rooms,archive,today,quickSaves=()=>false,canDiscuss=false}){
 rooms=Promise.resolve(rooms)
 archive=Promise.resolve(archive)
 let draft,receipt,reminder,clarify,personFocus,busy=false,version=0
 let editableReview,recentBook,askFirst=false
 const paused=[]
 function pauseDraft(){
   if(!canDiscuss||!(draft||clarify))return
   paused.push({draft,clarify})
   draft=clarify=null
 }
 function cancel(){version++;recentBook=editableReview=personFocus=draft=clarify=reminder=null}
 async function commit(offer,instant=false){
   const {rows}=draft
   const db=await (rows[0].pillar?rooms:archive)
   const day=today(),tomorrow=shift(day,1)
   let saved,undo
   if(rows[0].pillar){
     const group=rows.map(r=>offer&&followable(r)?{...r,fields:{...r.fields,checkIn:tomorrow}}:r)
     if(group.length===1&&group[0].id){
       const item=await db.save(group[0])
       saved=[item];undo=()=>db.undo(item)
     }else{
       saved=await db.addGroup(group)
       undo=()=>db.undoGroup(saved)
     }
   }else if(rows[0].kind==='reflection'){
     const row=rows[0],before=await db.read({kind:'reflection',date:row.date})
     const text=[before.text,row.text].filter(Boolean).join('\n\n')
     if(before.text?.split('\n\n').includes(row.text))throw Error('That reflection is already in today’s journal.')
     const item=await db.save({...before,text})
     if(db.undo)undo=()=>db.undo(item,before)
     else if(before.text)undo=()=>db.save({...before,version:item.version})
     // The receipt describes only the new thought but opens the whole journal day.
     saved=[{...row,id:item.id}]
   }else{
     const item=await savePiece(db,rows[0])
     if(db.undo)undo=async()=>{
       await db.undo(item)
       try{if(localStorage.getItem('lane.recent')===item.id)localStorage.removeItem('lane.recent')}catch{}
     }
     saved=[item]
     try{localStorage.setItem('lane.recent',item.id)}catch{}
   }
   receipt=undo
   cancel()
   if(instant){
     const item=saved[0],f=item.fields||{}
     const label=f.review?dateLabel(f.review):''
     if(label&&item.id&&item.version)editableReview={item:structuredClone(item),at:Date.now()}
     if(item.kind==='book'&&item.id&&item.version&&!item.apply)recentBook={item:structuredClone(item),at:Date.now()}
     const message=label?'I’ve put '+[f.company,item.title].filter(Boolean).join(' · ')+' in Work for '+label+'.':
       f.favourite?'I’ll remember '+item.title+' likes '+f.favourite+'.':
       item.kind==='book'?'I’ve added '+item.title+' to Learning. What idea will you try first?':
       'I’ve added '+item.title+' to '+pillar(item)+'.'
     return {message,spoken:message,saved:true,entries:[entry(item,true)],actions:['Undo','Review my week']}
   }
   const next=saved.some(r=>r.fields?.checkIn)?' I’ll check back when you return tomorrow.':''
   const note=rows.some(r=>r.pillar==='Time')?' Your calendar is unchanged.':''
   return {message:'Saved in '+pair(saved)+'.'+next+note,entries:saved.map(r=>entry(r,true)),actions:[...(undo?['Undo']:[]),'Review my week'],saved:true}
 }
 async function brief(){
   if(draft||clarify||busy)return null
   const token=version,day=today()
   const db=await rooms
   const due=(await Promise.all(['Work','People','Time'].map(name=>db.list(name)))).flat()
     .filter(r=>!r.readOnly&&r.fields?.checkIn&&r.fields.checkIn<=day&&!['Closed','Decided','Done'].includes(r.fields.status))
     .sort((a,b)=>a.fields.checkIn.localeCompare(b.fields.checkIn))
   if(token!==version||busy||!due.length)return null
   reminder=due[0]
   const f=reminder.fields
   const line=[f.company,reminder.title,f.review&&'due '+dateLabel(f.review)].filter(Boolean).join(' · ')
   return {message:'You asked me to check back. '+line+'. Have you taken care of this?',entries:[entry(reminder,true)],actions:['Mark reviewed','Tomorrow','Dismiss'],follow:true}
 }
 // Flag a competing commitment without reading a name or assuming a time clash.
 async function reviewHint(db,date,review){
   try{
     const person=sameDayFollowUp(await db.list('People'),date,review)
     return person?' You also have a People follow-up that day. Consider delegating the first pass.':''
   }catch{return ''}
 }
 async function handle(text,{voice=false}={}){
   if(typeof text!=='string'||!text.trim())return null
   if(busy)return {message:'I’m still finishing the last request.'}
   const raw=tidy(text)
   const cmd=norm(raw).replace(/^please /,'').replace(/,? please$/,'')
   const token=++version
   busy=true
   try{
     // A side conversation must never turn a later "yes" into consent
     // to an older draft. Restore the preview explicitly before editing it.
     if(canDiscuss&&(draft||clarify||paused.length)){
       if(/^(?:discard|cancel|drop) (?:the |my |that )?draft$/.test(cmd)){
         if(!draft&&!clarify)paused.pop()
         cancel()
         return {message:'Draft discarded. Your saved notes are unchanged.'}
       }
       if(/^(?:resume|review|show|open|back to|return to|save) (?:me )?(?:the |my |that )?draft$/.test(cmd)){
         if(!draft&&!clarify)({draft,clarify}=paused.pop())
         if(draft)return preview(draft)
         if(clarify.people)return clarify.question
         if(clarify.choices)return {message:'Which one did you mean?',actions:clarify.choices.slice(0,3),follow:true}
         return {message:clarify.question,actions:['Discard'],follow:true}
       }
       if((draft||clarify)&&(/[?？]$/.test(raw)||/^(?:why|what|who|when|how|where|should|would|could|let's talk|tell me|help me (?:think|decide)|i(?:'m| am) (?:not sure|worried|unsure)|i don'?t know|i disagree|just listen|thinking (?:aloud|out loud))\b/i.test(raw))){
         pauseDraft()
         return null
       }
     }
     const previous=editableReview,bookPrompt=recentBook
     recentBook=editableReview=null
     if(canDiscuss&&asksForDiscussion(raw)){
       pauseDraft()
       reminder=personFocus=null
       return null
     }
     if(voice&&/\b(?:just listen|off the record|thinking (?:out loud|aloud)|no advice|do not (?:file|save|record|remember)|don't (?:file|save|record|remember))\b/i.test(cmd)){
       cancel()
       return null
     }
     if(voice&&/^(?:ask (?:me )?before saving|turn off quick saves|turn on quick saves)$/.test(cmd)){
       askFirst=cmd!=='turn on quick saves'
       return {message:askFirst?'I’ll ask before filing voice notes in this chat.':'Quick voice notes are on. You can say undo.'}
     }
     if(voice&&!askFirst&&bookPrompt&&Date.now()-bookPrompt.at<120000&&!draft&&!clarify&&
        /^(?:i'll|i will|i plan to|i'm going to) (?:try|use|apply|practise|practice|test|start|change|read|write|ask|let|delegate|set aside) .{2,140}$/i.test(raw)&&
        !/[?？;]|\.\s|\b(?:maybe|if|unless|not|don't|secret|private|confidential|send|share|pay|email|schedule|delete|calendar|instead)\b/i.test(raw)){
       const db=await archive
       if(token!==version)return null
       const updated=await db.save({...bookPrompt.item,apply:raw})
       receipt=()=>db.undo(updated)
       const message='I’ve added how you’ll apply it to '+updated.title+'.'
       return {message,spoken:message,saved:true,entries:[entry(updated,true)],actions:['Undo','Review my week']}
     }
     // Correct a single, just-confirmed Work date. Require the same version and
     // the same source date. An unrelated turn ends this short edit window.
     if(voice&&!askFirst&&previous&&Date.now()-previous.at<120000&&!draft&&!clarify){
       const {item}=previous
       const move=cmd.match(/^(?:actually,? )?(?:change|move|make) (it|that|tomorrow|today|(?:mon|tues|wednes|thurs|fri|satur|sun)day) (?:to )?((?:mon|tues|wednes|thurs|fri|satur|sun)day|tomorrow|today)(?: instead)?$/)
       if(move){
         const date=today(),old=item.fields.review
         const target=dueDate('on '+move[2],date).review
         if(!target||(!['it','that'].includes(move[1])&&dueDate('on '+move[1],date).review!==old))
           return {message:'I have '+item.title+' down for '+dateLabel(old)+'. Which review do you want to move?',follow:true}
         if(target===old)return {message:'That review is already set for '+dateLabel(old)+'.'}
         const db=await rooms
         if(token!==version)return null
         const hint=await reviewHint(db,date,target)
         if(token!==version)return null
         const base=dueDate(item.text,date).line
         const saved=await db.save({...item,text:base+' on '+target,fields:{...item.fields,review:target}})
         receipt=()=>db.undo(saved)
         editableReview={item:structuredClone(saved),at:Date.now()}
         const message='Moved the review to '+dateLabel(target)+'.'+hint
         return {message,spoken:message,entries:[entry(saved,true)],saved:true,actions:['Undo','Review my week']}
       }
     }
     if(/^(?:cancel|discard|never mind|nevermind|no|no thanks|stop|forget it|discard it|don'?t save)(?: that)?$/.test(cmd)){
       if(!draft&&!clarify&&!reminder)return null
       cancel()
       return {message:'Okay. Nothing changed.'}
     }
     if(/^(?:undo|undo (?:that|it|last save|my last save))$/.test(cmd)){
       if(draft||clarify){cancel();return {message:'Draft discarded. Your saved notes are unchanged.'}}
       if(!receipt)return {message:'There’s no change I can undo here.'}
       await receipt()
       receipt=null;cancel()
       return {message:'Undone.',saved:true}
     }
     if(reminder&&/^(?:yes|mark reviewed|done|tomorrow|ask me tomorrow|dismiss|remind me tomorrow)$/.test(cmd)){
       const later=cmd.includes('tomorrow')
       const fields={...reminder.fields}
       if(later)fields.checkIn=shift(today(),1)
       else delete fields.checkIn
       if(!later&&cmd!=='dismiss'){
         fields.reviewedOn=today()
         if(reminder.pillar==='Time')fields.status='Done'
       }
       const db=await rooms
       const item=await db.save({...reminder,fields})
       receipt=()=>db.undo(item)
       cancel()
       return {message:later?'I’ll ask again here tomorrow.':cmd==='dismiss'?'Check-in dismissed.':'Marked as reviewed.',actions:['Undo'],saved:true}
     }
     reminder=null
     if(clarify?.people){
       const c=clarify
       const match=c.people.find((r,i)=>cmd===norm(c.labels[i])||cmd===String(i+1)||cmd===['one','two','three','four'][i]||
         (cmd===norm(r.title)&&c.people.filter(v=>norm(v.title)===cmd).length===1))
       if(!match&&cmd!=='new person')return c.question
       clarify=null
       const original=c.result.rows[0]
       const row=match?{...match,text:[match.text,original.text].filter(Boolean).join('\n'),fields:{...match.fields,...original.fields}}:original
       draft={raw:c.source,date:c.date,rows:[row]}
       return preview(draft,match?'Update '+match.title+'? ':'')
     }
     if(clarify?.choices){
       const {choices,q}=clarify
       clarify=null
       const hit=choices.find(n=>norm(n)===cmd)
       if(hit)return await lookup({...q,term:norm(hit)},rooms,archive)
     }
     if(draft&&/^(?:yes[, ]*)?(?:save|keep|confirm|file)(?: it| this| that| them| these| all| both| everything| without (?:a )?check[ -]?in)?$|^(?:yes|yes please|looks good|go ahead|that'?s right)$/.test(cmd)){
       return await commit(!cmd.includes('without'))
     }
     if(draft){
       const correction=raw.match(/^(?:please )?(?:change|replace|switch|move) (.+?) (?:to|with) (.+)$/i)
       if(correction){
         const [,old,value]=correction
         const revised=draft.raw.replace(new RegExp('(?<![\\p{L}\\d])'+old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'(?![\\p{L}\\d])','iu'),()=>value)
         if(draft.rows[0]?.id)return preview(draft,'Discard this draft and select the correct person before changing it. ')
       const result=revised!==draft.raw&&await propose(revised,draft.date,rooms,draft.company)
         if(token!==version)return null
         if(!result?.rows||result.rows.length!==draft.rows.length)return preview(draft,'I couldn’t make that change. ')
         draft={...draft,raw:revised,rows:result.rows}
         return preview(draft,'Updated. ')
       }
       const only=cmd.match(/^(?:just|only|keep only|keep just) (?:the )?(\w+)(?: one| note)?$/)
       if(only&&draft.rows.some(r=>norm(pillar(r))===only[1])){
         const rows=draft.rows.filter(r=>norm(pillar(r))===only[1])
         draft={...draft,rows,raw:rows.map(r=>r.text||r.title).join('. ')}
         return preview(draft)
       }
       if(canDiscuss){pauseDraft();return null}
       return preview(draft,'Nothing saved yet. Say “change” followed by the old and new words, or discard to start over. ')
     }
     const prior=personFocus
     personFocus=null
     if(/^what (?:do|did) i (?:owe|promise) (?:him|her|them)\??$/.test(cmd)){
       if(!prior)return {message:'Who do you mean? Tell me their name or where you met.',follow:true}
       const person=(await (await rooms).list('People')).find(r=>r.id===prior)
       if(person&&person.fields.filedAway!=='yes')return {message:person.title+' · '+(person.fields.promise||'No promise recorded.'),entries:[entry(person,true)]}
       return {message:'I couldn’t find that profile in your active contacts.',follow:true}
     }
     const q=query(raw,today())
     if(q){
       const answer=await lookup(q,rooms,archive)
       if(token===version)personFocus=answer.personId
       if(answer.choices&&token===version){
         clarify={choices:answer.choices,q}
         answer.actions=answer.choices.slice(0,3)
         delete answer.choices
       }
       return answer
     }
     // Explicit single-interest updates only. Ambiguous people, overwrites,
     // instructions and multi-part requests still need a decision.
     const interest=raw.match(/^remember that ([\p{L}’'-]+(?: [\p{L}’'-]+){0,3}) (?:likes|enjoys|loves) ([\p{L} '’-]{2,50})$/iu)
     if(!clarify&&interest&&!(voice&&routineMeal(raw))&&!external.test(raw)&&!/(?:\band\b|\bor\b|\bbut\b|\bthen\b|\bexcept\b|\bnot\b)/i.test(interest[2])){
       const profiles=(await (await rooms).list('People')).filter(r=>!r.archived&&r.fields?.filedAway!=='yes')
       if(token!==version)return null
       const who=norm(interest[1])
       const same=profiles.filter(r=>norm(r.title)===who||norm(r.title).split(' ')[0]===who)
       if(same.length>1)return {message:'I found more than one '+interest[1]+'. Please repeat that with their full name.',follow:true}
       const person=same[0]
       if(person&&!person.readOnly&&person.version&&visibleInAtrium(person)){
        const before=person.fields?.recreation||''
        if(before.split(/[,;\n]/).some(v=>norm(v)===norm(interest[2])))return {message:'Already on '+person.title+'’s card.',entries:[entry(person,true)]}
        const row={...person,fields:{...person.fields,recreation:[before,interest[2]].filter(Boolean).join(', ')}}
        draft={raw,date:today(),company:'',rows:[row]}
        const simple=!before&&interest[2].split(' ').length<=4&&!/\b(?:if|when|because|while|after|before|unless|instead|without|sometimes|only|maybe|never|also|doesn't|often|may|might|despite)\b/i.test(interest[2])
        if(simple&&(voice?!askFirst&&/^(?:cycling|running|reading|tennis|golf|chess|swimming|painting|photography|hiking|yoga|cooking|football|gardening|travel|badminton|sailing)$/i.test(interest[2]):quickSaves()))return await commit(false,voice)
        return {...preview(draft,'Add “'+interest[2]+'” to '+person.title+'’s interests? '),quickOption:simple&&!quickSaves()}
       }
     }
     let source=raw,date=today(),company=''
     if(clarify?.question){
       if(external.test(raw)||/[?？]/.test(raw)){cancel();return null}
       company=raw.replace(/^(?:it'?s |for |the company is )/i,'')
       if(!/^[\p{L}\d &.'-]{1,80}$/u.test(company)||company.split(' ').length>6)return {message:'Please say the company name or “discard”.',actions:['Discard'],follow:true}
       source=clarify.raw;date=clarify.date
     }
     if(voice&&!company)source=source.replace(/^(?:i need to|i have to|i must) (?=review the )/i,'')
     const result=await propose(source,date,rooms,company)
     if(token!==version)return null
     clarify=null
     if(!result)return null
     if(result.question){
       clarify={raw:source,date,question:result.question}
       return {message:result.question,actions:['Discard'],follow:true}
     }
     if(result.rows.some(r=>!r.title||r.title.length>320))return {message:'Please give me a shorter title to file this.',follow:true}
     if(result.rows.length===1&&result.rows[0].fields?.profileKind==='person'){
       const who=norm(result.rows[0].title)
       const people=(await (await rooms).list('People')).filter(r=>!r.readOnly&&visibleInAtrium(r)&&
         (norm(r.title)===who||voice&&!who.includes(' ')&&norm(r.title).split(' ')[0]===who))
       if(token!==version)return null
       if(people.length){
         const note=result.rows[0],person=people[0]
         if(voice&&!askFirst&&people.length===1&&person.version&&note.fields.favourite&&routineMeal(raw)){
           const dish=note.fields.favourite
           if(norm(person.fields.favourite)===norm(dish))return {message:'I already have '+dish+' for '+person.title+'.',entries:[entry(person,true)]}
           if(!person.fields.favourite){
             draft={raw,date,rows:[{...person,fields:{...person.fields,favourite:dish}}]}
             return await commit(false,true)
           }
           draft={raw,date,rows:[{...person,fields:{...person.fields,favourite:dish}}]}
           return preview(draft,person.title+' already has '+person.fields.favourite+' listed. Replace it? ')
         }
         const pick=people.slice(0,4)
         const labels=pick.map((r,i)=>(i+1)+' · '+short([r.title,r.fields.company||r.fields.group].filter(Boolean).join(', '),48))
         const question={message:'Which '+result.rows[0].title+' do you mean? '+labels.join(' or ')+'?',entries:pick.map(r=>entry(r,true)),actions:[...labels,'New person','Discard'],follow:true}
         clarify={people:pick,question,labels,result,source,date}
         return question
       }
     }
     draft={raw:source,date,company,rows:result.rows}
     if(voice&&!askFirst&&!company&&result.rows.length===1&&source.length<=170&&
        !/[;?!？]|\.\s|\b(?:or|and|but|also|then|maybe|might|if|unless|instead|never|not|no|don't|forget|private|confidential|hypothetical|draft|example|cancel|delete|send|share|email|schedule|book a|call|pay|calendar|dont|text|transfer|before|after|except|perhaps|possibly|thinking|secret|password)\b/i.test(source)){
       const row=result.rows[0],f=row.fields||{}
       const work=row.pillar==='Work'&&f.company&&f.review&&f.review>=date&&
         /^(?:please )?review (?:the )?(?:lease|contract|project|proposal|budget) (?:for|with) /i.test(source)
       const meal=row.pillar==='People'&&f.profileKind==='person'&&f.favourite&&routineMeal(source)
       const book=row.kind==='book'&&/^i (?:just )?finished reading /i.test(source)
       const direct=parseRoom(source)
       const note=direct?.action==='save'&&direct.name===row.pillar&&
         ['Work','Career','Lifestyle','Legacy','Brand','Identity'].includes(row.pillar)&&
         !row.id&&!f.company&&!f.review&&norm(row.text||row.title)===norm(direct.text)
       if(work||meal||book||note){
         const db=await (book?archive:rooms)
         const existing=await db.list(row.pillar)
         if(token!==version)return null
         const matches=existing.filter(r=>meal?norm(r.title).split(' ')[0]===norm(row.title).split(' ')[0]:
           norm(r.title)===norm(row.title)&&(book?r.kind==='book':norm(r.fields?.company)===norm(f.company)&&r.fields?.review===f.review))
         if(!matches.length&&typeof db[book?'undo':'undoGroup']==='function'){
           const hint=work?await reviewHint(db,date,f.review):''
           if(token!==version)return null
           const answer=await commit(false,true)
           answer.message+=hint
           answer.spoken=answer.message
           return answer
         }
         if(work&&matches.length===1&&visibleInAtrium(matches[0])&&norm(matches[0].text)===norm(row.text)){
           draft=null
           const item=matches[0]
           if(item.id&&item.version&&!item.readOnly)editableReview={item:structuredClone(item),at:Date.now()}
           return {message:'That review is already in Work for '+dateLabel(f.review)+'.',entries:[entry(item,true)]}
         }
         if(matches.length&&meal){
           draft=null
           return {message:'I found an existing contact with that name. Which full name should I use?',follow:true}
         }
       }
     }
     return preview(draft)
   }catch(error){
     // A connected batch can stop after a partial write. Do not leave a
     // retry button that may double-file the entries that did reach disk.
     cancel();receipt=null
     return {message:error?.message||'I couldn’t verify that change. Check your entries before trying again.'}
   }finally{busy=false}
 }
 function plan(name,answer){
   if(busy||draft||clarify||!Object.hasOwn(catalog,name.toLowerCase())||typeof answer!=='string'||!answer.trim())return null
   const title='90-day '+name.toLowerCase()+' plan'
   const row=seed(name.toLowerCase(),title+'\n'+answer.trim(),today())
   if(name==='Career')row.fields.stage='Planned'
   draft={raw:'Save in '+name+': '+title+'\n'+answer.trim(),date:row.date,company:'',rows:[row]}
   return preview(draft)
 }
 async function keepPlan(name,answer){
   const proposal=plan(name,answer)
   if(!proposal||askFirst)return proposal
   return handle('save without check-in',{voice:true})
 }
 return {handle,brief,cancel(){paused.length=0;cancel()},plan,keepPlan,pauseDraft,
   get paused(){return !!paused.length&&!draft&&!clarify},
   get draftPillar(){
     const rows=(draft||paused.at(-1)?.draft)?.rows
     return rows?.length===1?pillar(rows[0]):undefined
   },
   get pending(){return !!(draft||clarify||reminder)}}
}
