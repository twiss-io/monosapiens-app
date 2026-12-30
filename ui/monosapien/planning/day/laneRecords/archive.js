// The standalone walk uses its own browser database. An embedded desktop
// session must never silently fall back to a different, local collection.
const kinds=['certificate','book','course','practice']
const conflict='This changed elsewhere. Keep your draft and reopen the entry before saving.'
const fail=msg=>{throw Error(msg)}
const check=(test,message='Invalid Atrium entry.')=>{if(!test)fail(message)}
const stamp=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('')
const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!s.startsWith('0000')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const reflection=date=>({id:'journal/'+date,date,kind:'reflection',title:'Daily reflection'})
const fields={issuer:'From',skill:'Skill',learnt:'What I learnt',changed:'What changed for me',apply:'How I will use it'}
const copyKey=/^study-[0-9a-f]{32}\.jpg$/
function clean(row){
  check(row&&validDay(row.date))
  if(row.kind==='reflection'){
    check(!row.id||row.id===reflection(row.date).id,conflict)
    check(typeof row.text==='string'&&row.text.trim()&&row.text.length<=1000000,'Write a reflection before saving.')
    return {...reflection(row.date),text:row.text}
  }
  check(kinds.includes(row.kind)&&Number.isInteger(row.slot)&&row.slot>=0&&row.slot<9)
  check(typeof row.title==='string'&&row.title.trim()&&!/[\r\n\u0000]/.test(row.title)&&row.title.length<=320,'Give this piece a short title.')
  const data={kind:row.kind,date:row.date,title:row.title.trim(),slot:row.slot}
  for(const k of Object.keys(fields)){
    const value=row[k]??''
    check(typeof value==='string'&&value.length<=50000)
    data[k]=value.replace(/\r\n?/g,'\n')
  }
  return data
}

// Same JPEG dimensions, transport and attachment ceiling as /study-image.
// Check the frame size before asking a decoder to allocate pixel storage.
async function jpeg(source){
  const error='Use a JPEG copy up to 1 MB and 4096 pixels per side.'
  check(typeof source==='string'&&source.startsWith('data:image/jpeg;base64,/9j/')&&source.length<=1398127,error)
  let raw
  try{raw=atob(source.slice(23))}catch{fail(error)}
  check(raw.length<=1048576&&raw.endsWith('\xff\xd9')&&btoa(raw)===source.slice(23),error)
  const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0)),data=new DataView(bytes.buffer)
  let frame=false,table=false,huffman=false,scan=false
  for(let i=2;i+4<bytes.length&&bytes[i]===255;){
    const marker=bytes[i+1],n=data.getUint16(i+2),end=i+2+n
    check(n>2&&end<=bytes.length-2,error)
    if(marker===192||marker===194){
      check(!frame&&n>=11&&bytes[i+4]===8&&[1,3].includes(bytes[i+9]),error)
      for(const at of [i+5,i+7])check(data.getUint16(at)>0&&data.getUint16(at)<=4096,error)
      frame=true
    }else if(marker===219)table=n>=67
    else if(marker===196)huffman=n>=20
    else if(marker===218){scan=end<bytes.length-2;break}
    i=end
  }
  check(frame&&table&&huffman&&scan,error)
  const blob=new Blob([bytes],{type:'image/jpeg'})
  const img=new Image()
  img.src=source
  try{await img.decode()}catch{fail(error)}
  return blob
}

function localDB(){
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open('monosapiens-memory-lane',1)
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('records',{keyPath:'id'})
      req.result.createObjectStore('photos')
    }
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
}

async function standalone(){
  const db=await localDB()
  // Keep a before-image only while a caller holds the original save receipt.
  // A row read from storage (or passed from another tab) cannot authorize undo.
  const receipts=new WeakMap()
  db.onversionchange=()=>db.close()
  // A compare-and-write and its image must commit or abort together.
  function transact(mode,run){
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction(['records','photos'],mode)
      const get=req=>new Promise((ok,no)=>{
        req.onsuccess=()=>ok(req.result)
        req.onerror=()=>no(req.error)
      })
      let result
      transaction.oncomplete=()=>resolve(result)
      transaction.onabort=()=>reject(transaction.error||Error('Could not save this change. Check browser storage.'))
      run(transaction.objectStore('records'),transaction.objectStore('photos'),get)
        .then(value=>{result=value},error=>{reject(error);try{transaction.abort()}catch{}})
    })
  }
  const list=()=>transact('readonly',async(records,_,get)=>{
    const rows=await get(records.getAll())
    return rows.map(row=>row.kind==='reflection'?{...reflection(row.date),updated:row.updated,excerpt:row.text.slice(0,106)}:{
      id:row.id,date:row.date,kind:row.kind,title:row.title,slot:row.slot,skill:row.skill,issuer:row.issuer,updated:row.updated
    })
  })
  // Learning IDs are lowercase hexadecimal. Journal IDs start with "journal/".
  // Read the requested room in one transaction, leaving JPEGs in the photos store.
  const dashboardRows=key=>transact('readonly',async(records,_,get)=>{
    check(key==='faith'||key==='learning')
    const range=key==='faith'?IDBKeyRange.bound('journal/','journal/\uffff'):IDBKeyRange.bound('0','g',false,true)
    const rows=await get(records.getAll(range))
    if(key==='faith')for(const row of rows)row.excerpt=row.text.slice(0,106)
    return rows
  })
  const fetchRecord=(row,includeImage)=>transact('readonly',async(records,photos,get)=>{
    const day=row.kind==='reflection'&&validDay(row.date)?reflection(row.date):null
    const id=day?day.id:row.id
    const data=await get(records.get(id))
    if(day&&!data)return {...day,text:'',version:'0'}
    check(data,'That entry no longer exists.')
    if(includeImage&&data.hasImage)data.image=await get(photos.get(id))
    return data
  })
  const read=row=>fetchRecord(row,true)
  const readText=row=>fetchRecord(row,false)
  async function save(row){
    const data=clean(row)
    if(!data.id)data.id=row.id||stamp()
    if(data.kind!=='reflection')check(/^[a-f0-9]{32}$/.test(data.id))
    const image=row.image||''
    if(image){check(data.kind!=='reflection');await jpeg(image)}
    return transact('readwrite',async(records,photos,get)=>{
      const current=await get(records.get(data.id))
      check((current?.version??'0')===(row.version??'0'),conflict)
      const priorImage=current?.hasImage?await get(photos.get(data.id)):null
      const keep=current?.hasImage&&row.image===undefined
      data.hasImage=!!image||!!keep
      data.updated=Date.now()
      data.version=stamp()
      records.put(data)
      if(image)photos.put(image,data.id)
      else if(!keep&&current?.hasImage)photos.delete(data.id)
      const saved=data.hasImage?{...data,image:image||priorImage}:data
      receipts.set(saved,{id:data.id,version:data.version,current,priorImage})
      return saved
    })
  }
  const backup=()=>transact('readonly',async(records,photos,get)=>{
    const rows=await get(records.getAll())
    await Promise.all(rows.filter(row=>row.hasImage).map(async row=>{row.image=await get(photos.get(row.id))}))
    return JSON.stringify({format:'monosapiens-memory-lane',version:1,rows})
  })
  async function restore(json){
    const source=JSON.parse(json)
    check(source?.format==='monosapiens-memory-lane'&&source.version===1&&Array.isArray(source.rows),'Choose an Atrium backup.')
    const batch=[]
    for(const row of source.rows){
      const data=clean(row)
      check(typeof row.id==='string'&&(data.id?row.id===data.id:/^[a-f0-9]{32}$/.test(row.id)))
      check(row.hasImage===!!row.image)
      if(row.image){check(!data.id);await jpeg(row.image)}
      batch.push([{...data,id:row.id,version:stamp(),hasImage:!!row.image},row.image])
    }
    return transact('readwrite',async(records,photos,get)=>{
      const ids=new Set(await get(records.getAllKeys()))
      let count=0
      for(const [data,image] of batch){
        if(ids.has(data.id))continue
        ids.add(data.id)
        records.add(data)
        if(image)photos.add(image,data.id)
        count++
      }
      return count
    })
  }
  async function undo(saved){
    const receipt=receipts.get(saved)
    check(receipt&&receipt.id===saved.id&&receipt.version===saved.version,conflict)
    const {id,version,current:prior,priorImage}=receipt
    const result=await transact('readwrite',async(records,photos,get)=>{
      const current=await get(records.get(id))
      check(current?.version===version,conflict)
      if(!prior){
        records.delete(id)
        if(current.hasImage)photos.delete(id)
        return null
      }
      check(!prior.hasImage||priorImage,'The previous photo is unavailable. Nothing was changed.')
      const restored={...prior,version:stamp()}
      records.put(restored)
      if(prior.hasImage)photos.put(priorImage,id)
      else if(current.hasImage)photos.delete(id)
      return restored
    })
    receipts.delete(saved)
    return result
  }
  return {list,dashboardRows,read,readText,save,backup,restore,undo,undoSave:undo,canUndo:saved=>receipts.has(saved)}
}

async function api(path,method='GET',data){
  const options={method,mode:'same-origin',credentials:'same-origin',redirect:'error',cache:'no-store'}
  if(data instanceof Blob)options.body=data
  else if(data){
    options.headers={'Content-Type':'application/json'}
    options.body=JSON.stringify(data)
  }
  if(method==='GET'&&AbortSignal.timeout)options.signal=AbortSignal.timeout(18000)
  const response=await desktopRequest('/api/vault/'+path,options)
  if(response.status===409)fail(conflict)
  const value=await response.json().catch(()=>null)
  check(response.ok&&value?.ok===true,value?.message||'Could not reach your vault. Reopen the Atrium and try again.')
  return value
}
// The same scoped, validated JPEG endpoint serves Learning and room photos.
export async function loadPhoto(name){
  check(copyKey.test(name))
  const {image}=await api('study-image?name='+name)
  await jpeg(image)
  return image
}
export async function uploadPhoto(image){
  const name='study-'+stamp()+'.jpg'
  const {path}=await api('upload?name='+name,'POST',await jpeg(image))
  check(path?.replaceAll('\\','/')==='inbox/files/'+name,'The photo was saved with a different name. Check Inbox files.')
  return name
}
const dated=/^(Certificate|Photo|Reflection|Lesson|Milestone) · (\d{4}-\d\d-\d\d) · (.+)$/i
const lane=/^(Certificate|Book|Course|Practice) · Frame ([1-9]) · (.+)$/
const copyLine=/^Photo copy · inbox\/files\/(study-[0-9a-f]{32}\.jpg)$/m
const cap=s=>s[0].toUpperCase()+s.slice(1)
export function noteTitle(data){
  return [data.kind==='certificate'?'Certificate':'Milestone',data.date,cap(data.kind),'Frame '+(data.slot+1),data.title].join(' · ')
}
function metadata(note){
  const parts=dated.exec(note.title)
  if(!parts||!validDay(parts[2]))return null
  const [,label,date,title]=parts
  const frame=lane.exec(title)
  if(frame)return {id:note.id,date,kind:frame[1].toLowerCase(),slot:Number(frame[2])-1,title:frame[3]}
  return {id:note.id,date,kind:label.toLowerCase()==='certificate'?'certificate':'practice',title,readOnly:true}
}
// Keep the same dated notes and photo line that Learning already shows.
// Quoted lines allow personal reflections to include arbitrary headings.
export function noteBody(data,attachment){
  const sections=['Memory Lane · '+cap(data.kind)]
  for(const [key,label] of Object.entries(fields)){
    if(data[key])sections.push(label+'\n> '+data[key].replaceAll('\n','\n> '))
  }
  if(attachment)sections.push('Photo copy · inbox/files/'+attachment)
  return sections.join('\n\n')
}
export function parseNote(note){
  const data=metadata(note)
  check(data&&typeof note.body==='string'&&note.version,'This entry is unavailable in the Atrium.')
  const body=note.body.replace(/\r\n?/g,'\n').replace(/\n$/,'')
  data.version=note.version
  data.attachment=body.match(copyLine)?.[1]||''
  for(const [key,label] of Object.entries(fields)){
    const section=body.split('\n\n').find(chunk=>chunk.startsWith(label+'\n> '))
    data[key]=section?section.slice(label.length+3).replaceAll('\n> ','\n'):''
  }
  // If a note was written elsewhere, never replace unseen text with a form.
  if(data.readOnly||noteTitle(data)!==note.title||noteBody(data,data.attachment)!==body){
    data.readOnly=true
    data.learnt=body.replace(copyLine,'').trim()
  }
  return data
}
function desktop(folder){
  const receipts=new WeakMap()
  check(typeof folder==='string'&&/^06-[a-z0-9-]+$/.test(folder),'Learning folder unavailable.')
  const validID=id=>typeof id==='string'&&id.startsWith(folder+'/')&&/^[a-z0-9-]{1,80}$/.test(id.slice(folder.length+1))
  const linked=new Map()
  async function list(projection){
    const [{days},{notes,roomRows=[]}]=await Promise.all([api('journal'),projection||api('notes?view=rooms')])
    if(!projection){
      linked.clear()
      for(const r of roomRows)if(r.readOnly&&r.id.startsWith('hermes/')&&['Faith','Learning'].includes(r.pillar))linked.set(r.id,r)
    }
    check(Array.isArray(days)&&Array.isArray(notes),'The journal or learning archive is unavailable.')
    const learning=notes.filter(n=>n.folder===folder&&validID(n.id)&&!n.map?.archived).map(n=>{
      const row=metadata(n)
      if(row&&n.map?.fields){row.skill=n.map.fields.skill;row.issuer=n.map.fields.issuer}
      return row
    }).filter(Boolean)
    return [...days.filter(validDay).map(reflection),...learning,...(projection?[]:linked.values())]
  }
  async function load(id){
    check(validID(id))
    const note=await api('notes/'+id)
    check(note.id===id&&note.folder===folder)
    return parseNote(note)
  }
  async function readBody(row){
    if(linked.has(row.id))return {...linked.get(row.id)}
    if(row.kind==='reflection'){
      check(validDay(row.date))
      const day=reflection(row.date)
      check(!row.id||row.id===day.id)
      const {body,version,day:date}=await api(day.id)
      check(date===day.date&&typeof body==='string'&&version)
      return {...day,text:body,version}
    }
    return load(row.id)
  }
  // The vault list endpoints contain titles and dates only. Fetch text for
  // requested records, coalesce duplicates in flight and never cache a body
  // after it has settled (it might be edited outside the Atrium).
  const pending=new Map(),queue=[]
  let active=0
  async function run({row,id,waiters}){
    active++
    try{
      const data=await readBody(row)
      for(const w of waiters)w.resolve(data)
    }catch(error){
      for(const w of waiters)w.reject(error)
    }finally{
      for(const w of waiters)w.signal?.removeEventListener('abort',w.abort)
      pending.delete(id)
      active--
      pump()
    }
  }
  function pump(){
    while(active<3&&queue.length){
      const job=queue.shift()
      if(job.waiters.size)void run(job)
      else pending.delete(job.id)
    }
  }
  async function readText(row,signal){
    signal?.throwIfAborted()
    if(linked.has(row.id))return {...linked.get(row.id)}
    const id=row.kind==='reflection'?reflection(row.date).id:row.id
    check(row.kind==='reflection'?validDay(row.date)&&(!row.id||row.id===id):validID(id))
    if(!pending.has(id)){
      const job={id,row,waiters:new Set()}
      pending.set(id,job)
      queue.push(job)
    }
    const {waiters}=pending.get(id)
    return new Promise((resolve,reject)=>{
      // A page change cancels just that caller. Skip a queued request if
      // nobody still needs it, without interrupting other visible rows.
      const abort=()=>{waiters.delete(waiter);reject(signal.reason)}
      const waiter={resolve,reject,signal,abort}
      waiters.add(waiter)
      signal?.addEventListener('abort',abort,{once:true})
      pump()
    })
  }
  async function read(row){
    const data=await readBody(row)
    if(data.attachment){
      try{data.image=await loadPhoto(data.attachment)}
      catch{data.imageUnavailable=true}
    }
    return data
  }
  async function save(row){
    check(!row.readOnly,'Open the original record to edit this entry.')
    const data=clean(row)
    if(data.kind==='reflection'){
      const prior=row.version&&row.version!=='0'?await readBody(data):null
      if(prior)check(prior.version===row.version,conflict)
      const {version}=await api(data.id,'PUT',{body:data.text,version:row.version||'0'})
      check(version)
      const saved={...data,version}
      if(prior)receipts.set(saved,{id:data.id,version,prior})
      return saved
    }
    const previous=row.id?await load(row.id):null
    if(previous)check(!previous.readOnly&&previous.version===row.version,conflict)
    let attachment=previous?.attachment||'',uploaded=false
    const image=row.image
    if(image){
      if(!attachment||image!==await loadPhoto(attachment).catch(()=>null)){
        attachment=await uploadPhoto(image)
        uploaded=true
      }
    }else if(row.image===''&&!row.imageUnavailable)attachment=''
    const content={body:noteBody(data,attachment),title:noteTitle(data)}
    try{
      let id,version
      if(previous){
        id=previous.id
        ;({version}=await api('notes/'+id,'PUT',{...content,version:previous.version}))
      }else{
        ;({id}=await api('notes','POST',{...content,folder}))
        const saved=await load(id)
        check(!saved.readOnly&&noteTitle(saved)===content.title&&noteBody(saved,saved.attachment)===content.body,conflict)
        version=saved.version
      }
      check(version)
      const saved={...data,id,version,attachment,image:attachment?image:undefined}
      if(previous)receipts.set(saved,{id,version,prior:previous})
      return saved
    }catch(error){
      if(uploaded)fail('Your photo is in Inbox files. Check Learning before retrying. '+error.message)
      throw error
    }
  }
  // Only edits have a safe reverse operation on the vault. The server checks
  // the exact version on PUT. Never delete a shared journal or uploaded file.
  async function undoSave(saved){
    const receipt=receipts.get(saved)
    check(receipt&&receipt.id===saved.id&&receipt.version===saved.version,conflict)
    const {id,version,prior}=receipt
    const restored=prior.kind==='reflection'
      ?await api(id,'PUT',{body:prior.text,version})
      :await api('notes/'+id,'PUT',{title:noteTitle(prior),body:noteBody(prior,prior.attachment),version})
    check(restored.version)
    receipts.delete(saved)
    return {...prior,version:restored.version}
  }
  const localOnly=async()=>fail('This action is only available for local collections.')
  return {list,readText,read,save,backup:localOnly,restore:localOnly,undoSave,canUndo:saved=>receipts.has(saved)}
}
import {desktopRequest} from './request.js'
export async function openArchive(context){
  if(context==null)return standalone()
  check(context.desktop===true,'This connection cannot access the Atrium.')
  return desktop(context.folders?.learning)
}
