import {dictate,stopVoice,finishVoice} from './companion.js'

const glyphs={
 mic:'M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0zM5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M9 21h6',
 map:'M4 4h6v6H4zM14 14h6v6h-6zM14 7h3v4M7 14v3h3',
 close:'M6 6l12 12M6 18 18 6',
 back:'M15 5l-7 7 7 7',
 layout:'M3 4h7v6H3zM14 4h7v6h-7zM3 14h7v6H3zM14 14h7v6h-7z',
 add:'M5 12h14M12 5v14',
 fit:'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 mark:'M6 7h12M6 12h8M6 17h4'
}
export function symbol(button,key,title,only=false){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':'1.75','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true',class:'uiGlyph'}))svg.setAttribute(k,v)
 const line=document.createElementNS(svg.namespaceURI,'path')
 line.setAttribute('d',glyphs[key]);svg.append(line)
 if(only)button.replaceChildren()
 button.prepend(svg)
 if(title){button.title=title;button.setAttribute('aria-label',title)}
 return button
}

export const words=line=>line.trim().toLowerCase().replace(/[.!?]+$/,'').replace(/^please /,'').replace(/ please$/,'')
// One opt-in spans several final utterances within this surface. No active
// microphone survives a hidden tab, a closed dialog, silence or a failure.
export function voiceSession(button,{available,start,partial,accept,ended}){
 const label=button.getAttribute('aria-label')
 let on=false,running=false,timer,epoch=0,finishing=false
 const blur=()=>{if(document.hidden)stop()}
 function stop(reason=''){
   if(!on)return
   ++epoch;on=false
   clearTimeout(timer)
   document.removeEventListener('visibilitychange',blur)
   window.removeEventListener('pagehide',stop)
   if(running)stopVoice()
   running=false
   button.setAttribute('aria-label',label);button.title=label
   button.setAttribute('aria-pressed','false')
   ended(typeof reason==='string'?reason:'')
 }
 function listen(){
   if(!on||!available()||document.hidden)return stop()
   running=true;start()
   const id=++epoch
   button.title='Stop listening';button.setAttribute('aria-label',button.title)
   dictate(button,text=>{
     if(epoch!==id)return
     running=false
     if(!available()||document.hidden||/^(?:stop listening|microphone off|stop dictation)$/.test(words(text)))return stop()
     const again=accept(text)
     if(!on||finishing||again===false)return stop()
     timer=setTimeout(listen,160)
   },message=>{if(epoch===id){running=false;stop(message)}},text=>{
     if(epoch!==id)return
     if(text)partial(text)
     else queueMicrotask(()=>{if(epoch===id&&running)stop()})
   },30000)
 }
 function toggle(){
   if(on){finishing=true;if(running)finishVoice();else stop();return}
   stopVoice();on=true;finishing=false
   document.addEventListener('visibilitychange',blur)
   window.addEventListener('pagehide',stop)
   listen()
 }
 button.onclick=toggle
 return {toggle,stop,get active(){return on}}
}
