export async function photoCopy(file){
 if(!/^image\/(jpeg|png|webp|avif|heic|heif)$/i.test(file.type)||file.size>24*1024*1024)throw Error('Choose a photo under 24 MB. JPEG and PNG work best.')
 const img=new Image(),url=URL.createObjectURL(file)
 try{
   img.src=url
   try{await img.decode()}catch{throw Error('This browser can’t read that image. Try a JPEG or PNG.')}
   const factor=Math.min(1,1800/Math.max(img.width,img.height))
   const page=document.createElement('canvas')
   page.width=Math.max(1,Math.round(factor*img.width));page.height=Math.max(1,Math.round(factor*img.height))
   const c=page.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,page.width,page.height)
   c.drawImage(img,0,0,page.width,page.height)
   for(const q of [.91,.78,.61,.45]){
     const data=page.toDataURL('image/jpeg',q)
     if(data.length<1398100)return data
   }
   throw Error('Try a smaller photo.')
 }finally{URL.revokeObjectURL(url)}
}

const labels = {
  certificate: /\b(?:certificate|certification|cert|diploma|credential)\b/i,
  book: /\b(?:book|ebook|audiobook)\b/i,
  course: /\b(?:course|class|workshop|lesson|seminar)\b/i,
  practice: /\b(?:practice|practise|training|exercise)\b/i
}
const validDate = s=>typeof s==='string' && /^\d{4}-\d\d-\d\d$/.test(s) &&
  !s.startsWith('0000') && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0,10)===s

// File names provide editable hints only. No date from file modification
// time, which is often the time of export rather than the original event.
export function suggestPiece(file,today){
  const now=typeof today==='function'?today():today
  if(!validDate(now))throw Error('Check today’s date before adding this piece.')
  const stem=String(file?.name||'').split(/[\\/]/).pop().replace(/\.[^.]+$/,'')
  const match=stem.match(/(?:^|[^0-9])(\d{4}-\d\d-\d\d)(?!\d)/)?.[1]
  const date=validDate(match)&&match<=now?match:now
  const raw=stem.replace(match||'','').replace(/[_-]+/g,' ').replace(/\s+/g,' ').trim()
  const kind=Object.keys(labels).find(k=>labels[k].test(raw))||'certificate'
  const generic=/^(?:img|pxl|dsc[fno]?|image|photo|picture|scan|screenshot|screen shot|camera|file|capture|untitled)(?:$|\s+(?:\d|at\b))/i
  const title=generic.test(raw)||!/[\p{L}]/u.test(raw)||/^[a-f0-9 -]{24,}$/i.test(raw)?'':raw.slice(0,320)
  const source=(title?'Title suggested from the filename.':'Add a title from the photo.')+
    (date===match?' Check the date from the filename.':' The date defaults to today.')
  return {title,kind,date,source}
}

// Mirror the gallery's nine-frame walls, newest date first. A legacy piece
// without an assigned frame occupies the first free position on its wall.
const frameKinds=['certificate','book','course','practice','certificate','certificate','book','course','practice']
function available(rows,date,kind){
  rows.sort((a,b)=>b.date.localeCompare(a.date))
  const position=rows.filter(row=>row.date>=date).length
  const start=Math.floor(position/9)*9
  const occupied=new Set()
  const free=()=>frameKinds.findIndex((_,i)=>!occupied.has(i))
  for(const {slot} of rows.slice(start,start+9)){
    occupied.add(Number.isInteger(slot)&&slot>=0&&slot<9&&!occupied.has(slot)?slot:free())
  }
  if(!occupied.has(0)||occupied.size===9)return 0
  const match=frameKinds.findIndex((v,i)=>v===kind&&!occupied.has(i))
  return match<0?free():match
}

// Serialise rapid submissions from the same capture session so a second tap
// sees the first successful save before checking for duplicates.
const pending=new WeakMap()
export async function savePiece(db,data){
  const {image,title,kind,date,issuer,skill,learnt,changed,apply}=data
  if(!Object.hasOwn(labels,kind))throw Error('Choose a certificate, book, course or practice.')
  if(typeof title!=='string'||!title.trim()||!validDate(date))throw Error('Add a title and a valid date.')
  const record={title:title.trim(),kind,date,issuer,skill,learnt,changed,apply}
  if(image)record.image=image
  const previous=pending.get(db)||Promise.resolve()
  const task=previous.catch(()=>{}).then(async()=>{
    const rows=(await db.list()).filter(row=>Object.hasOwn(labels,row.kind))
    if(rows.some(row=>row.date===date&&row.kind===kind&&row.title===record.title)){
      throw Error('This '+kind+' is already in Learning for that date. Open the existing frame or change the title or date.')
    }
    return db.save({...record,slot:available(rows,date,kind)})
  })
  pending.set(db,task)
  try{return await task}finally{if(pending.get(db)===task)pending.delete(db)}
}
