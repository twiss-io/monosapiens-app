import {names} from './roomData.js'

// The dock and the doors enter the exact same scene. Keep all twelve reachable
// while the visitor is still learning which symbol belongs to which room.
export function atriumDock(nav){
 const dock=document.createElement('div')
 dock.id='atriumDock'
 dock.setAttribute('role','group')
 dock.setAttribute('aria-label','Enter a room')
 const footer=document.querySelector('body > footer')
 footer.append(dock)
 const mic=document.getElementById('quickMic')
 const micTitle=mic.title
 for(const name of names){
   const button=document.createElement('button')
   button.type='button'
   const key=button.dataset.door=name.toLowerCase()
   button.setAttribute('aria-label','Enter '+name)
   const icon=new Image()
   icon.alt='';icon.src=nav.mark(name)
   const caption=document.createElement('span')
   caption.textContent=name
   button.append(icon,caption)
   button.onclick=()=>nav.jump(key)
   dock.append(button)
 }
 dock.addEventListener('keydown',e=>{
   const direction=({'ArrowRight':1,'ArrowLeft':-1,Home:0,End:0})[e.key]
   if(direction==null)return
   e.preventDefault()
   const index=[...dock.children].indexOf(e.target)
   const next=e.key==='Home'?0:e.key==='End'?names.length-1:(index+direction+names.length)%names.length
   dock.children[next].focus()
 })
 function edges(){
   dock.classList.toggle('firstStop',dock.scrollLeft<2)
   dock.classList.toggle('lastStop',dock.scrollWidth-dock.clientWidth-dock.scrollLeft<2)
 }
 dock.addEventListener('scroll',edges,{passive:true})
 new ResizeObserver(edges).observe(dock)
 // Trackpads scroll sideways already. A conventional wheel should also
 // reach the last room on a narrow desktop window.
 dock.addEventListener('wheel',e=>{
   if(e.ctrlKey||!e.deltaY||e.deltaX||dock.scrollWidth<=dock.clientWidth)return
   e.preventDefault()
   dock.scrollLeft+=e.deltaY*(e.deltaMode?24:1)
 },{passive:false})
 return active=>{
   dock.hidden=!active
   document.body.classList.toggle('inAtrium',active)
   mic.title=active?'Speak to Monosapiens':micTitle
 }
}
