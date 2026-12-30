// One explicit gesture starts a conversation. Never record while reading back,
// while the user types, or when this surface is no longer in the foreground.
export const nativeVoice=typeof document!=='undefined'&&!!document.querySelector('meta[name=lane-local-voice]')&&location.hostname==='127.0.0.1'
import {desktopRequest} from './request.js'
async function request(op,body,signal,connected=false){
 const headers=connected?{'Content-Type':op==='say'?'application/json':'application/octet-stream'}:{'X-Lane':'1'}
 const res=await desktopRequest((connected?'/api/learning/':'/voice/')+op,{method:'POST',headers,body,signal,redirect:'error',mode:'same-origin'})
 if(!res.ok)throw Error('Local voice service unavailable.')
 return op==='say'?res.arrayBuffer():(await res.json()).text
}
export const askLocal=(text,context)=>request('ask',JSON.stringify({text,context}),AbortSignal.timeout(75000))
export function voiceLoop({status,submit,available,connected=false}){
 const serverAudio=connected||nativeVoice
 let session,ctx,stream,mic,node,recognition,source,timer
 const valid=s=>s===session&&s&&!s.signal.aborted&&available()&&!document.hidden
 const release=()=>{
  clearTimeout(timer)
  if(node){node.onaudioprocess=null;node.disconnect();node=null}
  mic?.disconnect();mic=null
  if(stream)for(const track of stream.getTracks())track.stop()
  stream=null
 }
 function stop(hint=''){
  session?.abort();session=null;release()
  recognition?.abort();recognition=null
  if(source){try{source.stop()}catch{}source=null}
  if(ctx){ctx.close().catch(()=>{});ctx=null}
  if(window.speechSynthesis?.speaking)speechSynthesis.cancel()
  status('off',hint)
 }
 const fail=(s,e)=>{
  if(s!==session)return
  stop(/NotAllowed|denied|not-allowed/i.test(e?.name||e?.error||'')?'Microphone blocked. Allow access or type below.':'Voice paused. Tap to retry or type instead.')
 }
 async function read(s,line,clip,previous){
  if(!line||!valid(s))return
  status('reply','Preparing voice…')
  if(serverAudio||clip){
   // Start the first sentence while the remainder is synthesised.
   const speech=line.replace(/[*#`]/g,'').replace(/\s+/g,' ').trim()
   const summary=speech.length<=380?speech:speech.slice(0,305).replace(/\s+\S*$/,'')+'. The rest is on screen.'
   const parts=clip?[line]:spokenParts(summary)
   const render=async text=>{
    const wav=clip?Uint8Array.from(atob(clip),c=>c.charCodeAt(0)).buffer:await request('say',JSON.stringify({text:text.trim()}),s.signal,connected)
    if(valid(s))return ctx.decodeAudioData(wav)
   }
   let next=render(parts[0])
   if(previous){next.catch(()=>{});await previous}
   for(let i=0;i<parts.length;i++){
    const audio=await next
    if(!valid(s)||!audio)return
    if(i+1<parts.length){next=render(parts[i+1]);next.catch(()=>{})}
    status('speaking','Speaking')
    await new Promise(resolve=>{
     const player=source=ctx.createBufferSource()
     player.buffer=audio;player.connect(ctx.destination)
     player.onended=resolve;player.start()
    })
   }
  }else if(window.speechSynthesis){
   if(previous)await previous
   if(!valid(s))return
   status('speaking','Speaking')
   await new Promise(resolve=>{
    const u=new SpeechSynthesisUtterance(line.slice(0,380));u.lang='en-GB'
    u.onend=u.onerror=resolve;speechSynthesis.speak(u)
   })
  }
 }
 async function turn(s,text){
  if(!valid(s))return
  if(!text?.trim()){stop('I missed that. Tap to try again or type below.');return}
  if(/^(?:please )?(?:stop listening|stop voice|end voice(?: chat)?|back to (?:text|chat)|goodbye)[.!? ]*$/i.test(text.trim())){stop('Voice off');return}
  status('working',text)
  // A confirmed write can be announced while Hermes prepares a follow-up.
  // Keep the microphone closed until both utterances have finished.
  let early
  const answer=await submit(text.trim(),message=>{
   if(!early&&valid(s))early=read(s,message).catch(e=>fail(s,e))
  })
  if(!valid(s))return
  if(answer)await read(s,answer,null,early)
  else if(early)await early
  if(valid(s))timer=setTimeout(()=>listen(s),320)
 }
 async function listen(s){
  if(!valid(s)){if(session===s)stop();return}
  try{
   if(!serverAudio){
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
    if(!Speech){stop('Voice recognition unavailable here. You can type instead.');return}
    const r=recognition=new Speech()
    r.lang='en-SG';r.interimResults=true;r.continuous=false
    let words=''
    r.onstart=()=>{if(valid(s))status('listening','Listening…')}
    r.onresult=e=>{
     words=Array.from(e.results,v=>v[0].transcript).join(' ')
     if(valid(s))status('listening',words)
    }
    r.onerror=e=>fail(s,e)
    r.onend=()=>{if(valid(s))turn(s,words).catch(e=>fail(s,e))}
    r.start();return
   }
   const captured=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},video:false})
   if(!valid(s)){captured.getTracks().forEach(track=>track.stop());return}
   stream=captured
   mic=ctx.createMediaStreamSource(stream)
   node=ctx.createScriptProcessor(2048,1,1)
   mic.connect(node);node.connect(ctx.destination)
   const frames=[],hz=ctx.sampleRate
   let count=0,start=0,last=0,voiced=0
   status('listening','Listening…')
   timer=setTimeout(()=>{if(valid(s))stop('Voice paused after silence. Tap to continue.')},50000)
   node.onaudioprocess=e=>{
    if(!valid(s)||!node)return
    const samples=e.inputBuffer.getChannelData(0).slice()
    let power=0
    for(const x of samples)power+=x*x
    frames.push(samples);count+=samples.length
    if(Math.sqrt(power/samples.length)>.012){last=count;voiced+=samples.length;if(!start)start=count}
    if(!start||voiced<hz*.09||count-last<hz*.82&&count-start<hz*38)return
    release()
    const signal=new Float32Array(count)
    let j=0
    for(const frame of frames){signal.set(frame,j);j+=frame.length}
    const begin=Math.max(0,Math.floor(start-hz*.32)),pcm=new Int16Array(Math.floor((count-begin)*16000/hz))
    for(let k=0;k<pcm.length;k++)pcm[k]=Math.max(-32768,Math.min(32767,signal[begin+Math.floor(k*hz/16000)]*32767))
    status('recognising','Transcribing…')
    request('hear',pcm,s.signal,connected).then(text=>turn(s,text)).catch(e=>fail(s,e))
   }
  }catch(e){fail(s,e)}
 }
 function toggle(){
  if(session){stop('Voice off');return}
  if(!available())return
  session=new AbortController()
  const s=session
  status('starting','Opening microphone…')
  if(serverAudio){
   try{ctx=new AudioContext();ctx.resume().then(()=>listen(s)).catch(e=>fail(s,e))}catch(e){fail(s,e)}
  }else listen(s)
 }
 function narrate(text,clip){
  if(session)stop()
  if((!nativeVoice&&!clip)||!text?.trim()||!available())return
  session=new AbortController()
  const s=session
  try{
   ctx=new AudioContext()
   ctx.resume().then(()=>read(s,text,clip)).then(()=>{if(session===s)stop()}).catch(e=>fail(s,e))
  }catch(e){fail(s,e)}
 }
 return {toggle,stop,narrate,get active(){return !!session}}
}
// Split on sentence boundaries before synthesis. Never enqueue whitespace,
// which can otherwise play the previous audio buffer a second time.
export function spokenParts(text){
 const pieces=text.trim().split(/(?<=[.!?])\s+/)
 const parts=[]
 for(const value of pieces){
  if(!value)continue
  if(parts.length&&parts.at(-1).length<12)parts[parts.length-1]+=' '+value
  else parts.push(value)
 }
 if(parts[0]?.length>66){
  const clause=parts[0].slice(0,52)
  const cut=clause.lastIndexOf(', ')>13?clause.lastIndexOf(', '):clause.lastIndexOf(' ')
  if(cut>14)parts.splice(0,1,parts[0].slice(0,cut+1).trim(),parts[0].slice(cut+1).trim())
 }
 return parts
}
