// Only the standalone desktop uses this store. The connected edition keeps
// the original chat service and never imports a browser's local conversations.
import {names} from './roomData.js'

const response=req=>new Promise((resolve,reject)=>{
 req.onsuccess=()=>resolve(req.result)
 req.onerror=()=>reject(req.error)
})
const main='main'
const defaultThread=(id,title)=>({id,title,messages:0,updated:new Date().toISOString()})
const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
const ensure=(value,message)=>{if(!value)throw Error(message)}
function titleOf(data){
 const title=typeof data?.title==='string'?data.title.trim():''
 ensure(title&&title.length<=80&&!/[\r\n]/.test(title),'Enter a chat name of up to 80 characters.')
 return title
}
function receiptLinks(values){
 if(!Array.isArray(values))return []
 return values.filter(v=>v&&names.includes(v.pillar)&&typeof v.id==='string'&&(
  v.pillar==='Faith'?/^journal\/\d{4}-\d\d-\d\d$/.test(v.id):/^[a-f0-9]{32}$/.test(v.id)
 )&&typeof v.title==='string'&&v.title.trim()).map(({pillar,id,title})=>({pillar,id,title:title.trim().slice(0,320)}))
}

export function localChats(answer){
 let opening
 function store(){
  if(!opening){
   const req=indexedDB.open('monosapiens-local-chats',1)
   req.onupgradeneeded=()=>{
    const topics=req.result.createObjectStore('topics',{keyPath:'id'})
    topics.add(defaultThread(main,'Main'))
    req.result.createObjectStore('turns',{keyPath:['id','index']})
   }
   opening=response(req).then(db=>{
    db.onversionchange=()=>{db.close();opening=null}
    return db
   },err=>{opening=null;throw err})
  }
  return opening
 }
 // A turn and its directory count commit together. An in-flight response
 // cannot resurrect a topic removed in another tab.
 async function withChat(write,run){
  const db=await store()
  const tx=db.transaction(['topics','turns'],write?'readwrite':'readonly')
  const complete=new Promise((resolve,reject)=>{
   tx.oncomplete=resolve
   tx.onabort=()=>reject(tx.error||Error('Could not save this conversation in your browser.'))
  })
  try{
   const result=await run(tx.objectStore('topics'),tx.objectStore('turns'))
   await complete
   return result
  }catch(err){
   try{tx.abort()}catch{}
   await complete.catch(()=>{})
   throw err
  }
 }
 async function topic(topics,id){
  const row=await response(topics.get(id))
  ensure(row,'That conversation is no longer available.')
  return row
 }
 async function localTurn(text,reply,session=main,via='hud',filed=[],links=[]){
  ensure(typeof text==='string'&&text.trim()&&typeof reply==='string'&&reply.trim(),'The conversation needs a message and a reply.')
  return withChat(true,async(topics,turns)=>{
   const info=await topic(topics,session)
   const source={ts:new Date().toISOString(),via:via==='voice'?'voice':'hud'}
   const messages=[{role:'user',content:text,...source},{role:'assistant',content:reply,...source}]
   const labels=Array.isArray(filed)?filed.filter(s=>typeof s==='string'&&s.trim()):[]
   const destinations=receiptLinks(links)
   if(labels.length)messages[1].filed=labels
   if(destinations.length)messages[1].links=destinations
   await response(turns.add({id:session,index:info.messages,messages}))
   await response(topics.put({...info,updated:source.ts,messages:info.messages+messages.length}))
   return messages
  })
 }
 async function read(id,limit=Infinity){
  return withChat(false,async(topics,turns)=>{
   const info=await topic(topics,id)
   if(!info.messages||limit<=0)return []
   const start=Number.isFinite(limit)?Math.max(0,info.messages-Math.ceil(limit/2)*2):0
   const rows=await response(turns.getAll(IDBKeyRange.bound([id,start],[id,info.messages-1])))
   return rows.flatMap(row=>row.messages).slice(-limit)
  })
 }
 async function localHistory(session=main,limit=6){
  return (await read(session,limit)).map(({role,content})=>({role,content}))
 }
 async function request(path,method,data){
  const endpoint=path.split('?')[0]
  if(endpoint==='/api/chats'){
   if(method==='GET'){
    const rows=await withChat(false,topics=>response(topics.getAll()))
    return {main:rows.find(t=>t.id===main),chats:rows.filter(t=>t.id!==main).sort((a,b)=>b.updated.localeCompare(a.updated))}
   }
   if(method==='POST'){
    const id=crypto.randomUUID()
    const row=defaultThread(id,titleOf(data))
    await withChat(true,topics=>response(topics.add(row)))
    return row
   }
  }
  const match=endpoint.match(/^\/api\/chats\/(main|[a-f0-9-]{36})(?:\/(messages|send))?$/)
  const [,id,operation]=match||[]
  if(id&&operation==='messages'&&method==='GET')return {messages:await read(id)}
  if(id&&!operation&&method==='PATCH'){
   const title=titleOf(data)
   return withChat(true,async topics=>{
    const row={...await topic(topics,id),title,updated:new Date().toISOString()}
    await response(topics.put(row))
    return row
   })
  }
  if(id&&id!==main&&!operation&&method==='DELETE'){
   await withChat(true,async(topics,turns)=>{
    await topic(topics,id)
    await response(turns.delete(range(id)))
    await response(topics.delete(id))
   })
   return {}
  }
  if(method==='POST'&&(endpoint==='/api/chat'||operation==='send')){
   const text=typeof data?.input==='string'?data.input.trim():''
   ensure(text,'Enter a message first.')
   const reply=await answer(text,await localHistory(id))
   await localTurn(text,reply,id,data.via)
   return {text:reply}
  }
  throw Error('This conversation is unavailable.')
 }
 return {localTurn,localHistory,request}
}
