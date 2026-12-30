// The ten rooms that use dated, structured notes. Learning and the daily
// journal have their own formats and never appear in this collection.
import {uploadPhoto} from './archive.js'
const folders={
  Identity:'02-identity',Health:'03-health',Time:'04-time',People:'05-people',
  Career:'07-career',Brand:'08-brand',Work:'09-work',Finance:'10-finance',
  Lifestyle:'11-lifestyle',Legacy:'12-legacy'
}
// Prior builds used the boardroom nickname on disk. Migrate in memory only.
const migrate=r=>r?.pillar==='Business'?{...r,pillar:'Work'}:r
const conflict='This entry changed elsewhere. Reopen it before making another change.'
const check=(v,msg='Check the entry and try again.')=>{if(!v)throw Error(msg)}
const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&!s.startsWith('0000')&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const stamp=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
const isRoom=name=>typeof name==='string'&&Object.hasOwn(folders,name)
const newest=(a,b)=>b.date.localeCompare(a.date)||b.updated-a.updated||a.id.localeCompare(b.id)
const simple=s=>typeof s==='string'&&s.length>0&&s.length<=320&&!/[\u0000-\u001f\u0085\u2028\u2029]/.test(s)
const body=s=>{
  check(typeof s==='string'&&s.length<=100000&&!s.includes('\u0000'))
  return s.replace(/\r\n?/g,'\n')
}
function clean(row){
  row=migrate(row)
  check(row&&isRoom(row.pillar)&&!row.readOnly,'This entry can only be viewed here.')
  check(validDay(row.date),'Choose a valid date.')
  check(simple(row.title)&&row.title.trim(),'Give this entry a short title.')
  const source=row.fields??{},fields={}
  check(typeof source==='object'&&!Array.isArray(source)&&Object.keys(source).length<=80)
  for(const [key,value] of Object.entries(source)){
    check(simple(key)&&key===key.trim()&&!['__proto__','constructor','prototype'].includes(key))
    fields[key]=body(value)
  }
  if(row.photo)check(typeof row.photo==='string'&&row.photo.length<=1398100&&/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(row.photo),'Choose a JPEG photo.')
  if(row.attachment)check(typeof row.attachment==='string'&&/^study-[0-9a-f]{32}\.jpg$/.test(row.attachment))
  return {pillar:row.pillar,date:row.date,title:row.title.trim(),text:body(row.text??''),fields,
    ...(row.photo?{photo:row.photo}:{}),...(row.attachment?{attachment:row.attachment}:{})}
}
function fingerprint(row){
  return JSON.stringify([row.pillar,row.date,row.title,row.text,row.attachment||row.photo,Object.entries(row.fields).sort(([a],[b])=>a.localeCompare(b))])
}
function unique(rows,row){
  const key=fingerprint(row)
  check(!rows.some(r=>!r.archived&&!r.readOnly&&r.id!==row.id&&fingerprint(r)===key),'This entry is already in '+row.pillar+'. Open it to make changes.')
}
function current(old,row){
  check(old&&!old.archived&&!old.readOnly&&old.version&&old.version===row.version&&old.pillar===row.pillar,conflict)
}

async function localRecords(){
  const db=await new Promise((resolve,reject)=>{
    const req=indexedDB.open('monosapiens-memory-lane-rooms',1)
    req.onupgradeneeded=()=>req.result.createObjectStore('records',{keyPath:'id'})
    req.onsuccess=()=>resolve(req.result)
    req.onerror=()=>reject(req.error)
  })
  db.onversionchange=()=>db.close()
  // The read, duplicate check and versioned write all share one transaction,
  // including when the Overview and the 3D room are open in separate tabs.
  const withRows=(mode,work)=>new Promise((resolve,reject)=>{
    const tx=db.transaction('records',mode),store=tx.objectStore('records')
    const get=store.getAll()
    let result
    get.onsuccess=()=>{
      try{result=work(get.result.map(migrate),store)}catch(err){reject(err);tx.abort()}
    }
    tx.oncomplete=()=>resolve(result)
    tx.onabort=()=>reject(tx.error||Error('Check browser storage and try again.'))
  })
  const list=name=>withRows('readonly',rows=>rows.filter(r=>!r.archived&&(!name||r.pillar===name)).sort(newest))
  const commit=(data,expected)=>withRows('readwrite',(rows,store)=>{
    const old=expected&&rows.find(r=>r.id===expected.id)
    if(expected)current(old,expected)
    const saved={...data,id:old?.id||stamp(),version:stamp(),updated:Date.now()}
    if(!saved.archived)unique(rows,saved)
    if(old)store.put(saved)
    else store.add(saved)
    return {saved,old}
  })
  async function backup(){
    return JSON.stringify({format:'monosapiens-rooms',version:1,rows:await list()})
  }
  async function restore(raw){
    const data=JSON.parse(raw)
    check(data?.format==='monosapiens-rooms'&&data.version===1&&Array.isArray(data.rows),'Choose an Atrium room backup.')
    const batch=data.rows.map(r=>{
      check(typeof r?.id==='string'&&/^[a-f0-9]{32}$/.test(r.id)&&Number.isSafeInteger(r.updated)&&r.updated>=0)
      return {...clean(r),id:r.id,version:stamp(),updated:r.updated}
    })
    return withRows('readwrite',(rows,store)=>{
      const ids=new Set(rows.map(r=>r.id))
      const entries=new Set(rows.filter(r=>!r.archived).map(fingerprint))
      let count=0
      for(const row of batch){
        const key=fingerprint(row)
        if(ids.has(row.id)||entries.has(key))continue
        store.add(row)
        ids.add(row.id)
        entries.add(key)
        count++
      }
      return count
    })
  }
  // A single utterance can contain several rooms. Commit it in one transaction.
  function batch(data,undo=false){
    return withRows('readwrite',(rows,store)=>data.map(item=>{
      const row={...clean(item),id:undo?item.id:stamp(),version:stamp(),updated:Date.now()}
      if(undo){
        current(rows.find(r=>r.id===item.id),item)
        row.archived=true
        store.put(row)
      }else{
        unique(rows,row)
        store.add(row)
      }
      rows.push(row)
      return row
    }))
  }
  return {list,commit,batch,backup,restore}
}

import {desktopRequest} from './request.js'
async function vaultAPI(suffix='',method='GET',payload,base='/api/vault/notes'){
  const options={method,credentials:'same-origin',mode:'same-origin',redirect:'error',cache:'no-store'}
  if(payload){
    options.headers={'Content-Type':'application/json'}
    options.body=JSON.stringify(payload)
  }else if(AbortSignal.timeout)options.signal=AbortSignal.timeout(18000)
  const res=await desktopRequest(base+suffix,options)
  if(res.status===409)throw Error(conflict)
  const value=await res.json().catch(()=>null)
  check(res.ok&&value?.ok===true,value?.message||'Could not reach your vault. Reopen the room and try again.')
  return value
}

// Keep each note legible in the regular vault. Body lines are quoted so
// headings, blank lines and lists inside someone's own words round-trip.
const heading=row=>[row.pillar,row.date,row.title].join(' · ')
const quote=value=>'> '+value.replaceAll('\n','\n> ')
function content(row){
  const lines=['Memory Lane · '+row.updated+(row.archived?' · Archived':''),quote(row.text)]
  for(const [key,value] of Object.entries(row.fields))lines.push(key+'\n'+quote(value))
  if(row.attachment)lines.push('Photo copy · inbox/files/'+row.attachment)
  return lines.join('\n\n')
}
function unpack(note,pillar,date){
  const {id,version,title,body}=note
  check(typeof version==='string'&&version&&typeof body==='string'&&typeof title==='string',conflict)
  const fallback={id,version,pillar,date,title,text:body,fields:{},updated:Date.parse(date)||0,readOnly:true}
  const [kind,day,...rest]=title.split(' · ')
  const legacy=pillar==='Work'&&kind==='Business'
  if(kind!==pillar&&!legacy||!validDay(day))return fallback
  const whole=body.replace(/\r\n?/g,'\n').replace(/\n$/,'')
  const [header,text,...sections]=whole.split('\n\n')
  const marker=/^Memory Lane · (\d+)( · Archived)?$/.exec(header)
  if(!marker||!text)return fallback
  try{
    const attachment=/^Photo copy · inbox\/files\/(study-[0-9a-f]{32}\.jpg)$/.exec(sections.at(-1))?.[1]
    if(attachment)sections.pop()
    const unquote=value=>value.slice(2).replaceAll('\n> ','\n')
    const fields=Object.fromEntries(sections.map(part=>{
      const i=part.indexOf('\n')
      return [part.slice(0,i),unquote(part.slice(i+1))]
    }))
    const values=clean({pillar,date:day,title:rest.join(' · '),text:unquote(text),fields,attachment})
    const row={...values,id,version,updated:Number(marker[1])}
    if(marker[2])row.archived=true
    // Never replace unrecognised or manually appended content with a form.
    if(Number.isSafeInteger(row.updated)&&heading(legacy?{...row,pillar:kind}:row)===title&&content(row)===whole)return row
  }catch{}
  return fallback
}
export const profileAPI=(id,view='room',payload)=>{
  if(id&&!/^people\/[a-z0-9-]{1,80}$/.test(id))throw Error('Reopen this person.')
  return vaultAPI((id?'/'+id.slice(7):'')+'?view='+view,payload?(id?'PUT':'POST'):'GET',payload,'/api/vault/people')
}
function vaultRecords(config){
  let profiles=false
  const api=config?.api||vaultAPI
  const known=new Map()
  for(const [pillar,folder] of Object.entries(folders)){
    const supplied=config?.[pillar.toLowerCase()]??(pillar==='Work'?config?.business:null)
    if(supplied===folder||pillar==='Work'&&supplied==='09-business')known.set(pillar,supplied)
  }
  const valid=(id,folder)=>typeof id==='string'&&id.startsWith(folder+'/')&&/^[a-z0-9-]{1,80}$/.test(id.slice(folder.length+1))&&!/\/(readme|onboarding)$/.test(id)
  async function load(id,pillar,updated=''){
    const folder=known.get(pillar)
    check(folder&&valid(id,folder))
    const note=await api('/'+id)
    check(note.id===id&&note.folder===folder,conflict)
    return unpack(note,pillar,validDay(updated)?updated:'')
  }
  async function list(name,projection){
    if(name)check(known.has(name),'This room is not connected to the vault.')
    const byFolder=new Map([...known].filter(([k])=>!name||name===k).map(([k,v])=>[v,k]))
    const {notes,peopleProfiles,roomRows=[]}=projection||await api(config?.api?'':'?view=rooms')
    if(!projection)profiles=!!peopleProfiles
    const todo=notes.filter(n=>byFolder.has(n.folder)&&valid(n.id,n.folder))
    // These summaries are read-only. Saves always resolve the original and its version.
    if(projection)return todo.filter(n=>!n.map?.archived).map(n=>({
      id:n.id,pillar:byFolder.get(n.folder),title:n.map?.title||n.title,
      date:n.map?.date||(validDay(n.updated)?n.updated:''),fields:n.map?.fields||{},readOnly:true
    }))
    const rows=roomRows.filter(r=>r.readOnly&&known.has(r.pillar)&&(!name||r.pillar===name))
    let at=0
    // Bound I/O while a large archive opens. Never send requests for a
    // different room when a single room was requested.
    async function loadNext(){
      while(at<todo.length){
        const note=todo[at++]
        const row=await load(note.id,byFolder.get(note.folder),note.updated)
        if(!row.archived)rows.push(row)
      }
    }
    await Promise.all(Array.from({length:Math.min(4,todo.length)},loadNext))
    if(profiles&&byFolder.has('05-people')){
      const result=await profileAPI('')
      if(result.unreadable)throw Error('Some people have unreadable profile fields. Review them in your contact book.')
      rows.push(...result.profiles)
    }
    return rows.sort(newest)
  }
  async function commit(data,expected){
    const folder=known.get(data.pillar)
    check(folder,'This room is not connected to the vault.')
    const rows=await list(data.pillar)
    const old=expected&&rows.find(r=>r.id===expected.id)
    if(expected)current(old,expected)
    const saved={...data,updated:Date.now()}
    if(!saved.archived)unique(rows,{...saved,id:old?.id})
    const upload=saved.photo&&!saved.attachment
    if(upload)saved.attachment=await uploadPhoto(saved.photo)
    try{
      if(profiles&&data.pillar==='People'&&(old?old.id.startsWith('people/'):data.fields.profileKind==='person')){
        const room={...saved,priorIntroducer:old?.fields.introducedBy}
        delete room.photo
        const result=await profileAPI(old?.id,'room',{room,version:old?.version})
        const id=old?.id||'people/'+result.id
        const {profile}=await profileAPI(id)
        check(profile.id===id&&profile.title===saved.title&&(!old||result.version===profile.version),conflict)
        if(saved.photo)profile.photo=saved.photo
        return {saved:profile,old}
      }
      const payload={title:heading(saved),body:content(saved)}
      const result=old?await api('/'+old.id,'PUT',{...payload,version:old.version})
                      :await api('','POST',{...payload,folder})
      // Read the one affected note after both create and edit. A failed
      // verification never repeats the write or searches for a similar title.
      let checked
      try{
        checked=await load(old?.id||result.id,data.pillar)
      }catch{
        throw Error('The vault accepted the change, but I couldn’t verify it. Check '+data.pillar+' before retrying.')
      }
      check(!old||result.version&&checked.version===result.version,conflict)
      check(!checked.readOnly&&heading(checked)===payload.title&&content(checked)===payload.body,conflict)
      if(saved.photo)checked.photo=saved.photo
      return {saved:checked,old}
    }catch(error){
      if(upload)throw Error('Your photo is in Inbox files. Check '+data.pillar+' before retrying. '+error.message)
      throw error
    }
  }
  const localOnly=async()=>{throw Error('Use your vault backup on the desktop.')}
  return {list,commit,backup:localOnly,restore:localOnly}
}

export async function openRecords(context){
  check(context==null||context.desktop===true,'This connection cannot access your rooms.')
  const {list,commit,batch,backup,restore}=context==null?await localRecords():vaultRecords(context.folders)
  // Keep a bounded undo history per open session. Only restore a snapshot
  // we actually read, and only if this exact save is still current.
  const history=new Map()
  let tail=Promise.resolve()
  function serial(fn){
    const next=tail.then(fn)
    tail=next.catch(()=>{})
    return next
  }
  async function save(row){
    const data=clean(row)
    const expected=row.id?{id:row.id,pillar:data.pillar,version:row.version}:null
    if(expected)check(expected.version,conflict)
    return serial(async()=>{
      const {saved,old}=await commit(data,expected)
      history.set(saved.version,{saved:structuredClone(saved),old})
      if(history.size>24)history.delete(history.keys().next().value)
      return saved
    })
  }
  async function undo(saved,before){
    return serial(async()=>{
      const change=history.get(saved.version)
      check(change&&change.saved.id===saved.id,conflict)
      if(before)check(change.old?.id===before.id&&change.old?.version===before.version,conflict)
      const data=change.old?clean(change.old):{...clean(change.saved),archived:true}
      const result=await commit(data,change.saved)
      history.delete(saved.version)
      return change.old?result.saved:null
    })
  }
  async function addGroup(entries){
    check(Array.isArray(entries)&&entries.length&&entries.every(e=>!e.id&&!e.photo))
    const data=entries.map(clean)
    if(batch)return serial(async()=>{
      const saved=await batch(data)
      for(const row of saved)history.set(row.version,{saved:structuredClone(row)})
      if(history.size>80)for(const k of [...history.keys()].slice(0,-80))history.delete(k)
      return saved
    })
    // The connected notes API only accepts one document per call.
    const saved=[]
    try{for(const row of data)saved.push(await save(row))}
    catch(e){
      if(saved.length)throw Error(saved.length+' saved before the interruption. Check your entries before retrying. '+e.message)
      throw e
    }
    return saved
  }
  async function undoGroup(entries){
    if(!batch){for(const row of entries)await undo(row);return}
    return serial(async()=>{
      const actual=entries.map(r=>{
        const item=history.get(r.version)
        check(item&&!item.old&&item.saved.id===r.id,conflict)
        return item.saved
      })
      await batch(actual,true)
      for(const row of entries)history.delete(row.version)
    })
  }
  async function visible(name,{includeFiled=false,projection}={}){
    const rows=await list(name,projection)
    return includeFiled?rows:rows.filter(r=>r.fields?.filedAway!=='yes')
  }
  return {list:visible,save,undo,addGroup,undoGroup,backup,restore}
}
