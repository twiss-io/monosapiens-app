import {portraitImage} from './laneRecords/portraitImage.js'
import {roomArrivals} from './roomArrivals'

// Only the empty room camera route is pre-rendered. Title, destination and
// acknowledgement always come from the current proposal or storage receipt.
export function roomWindow(parent:HTMLElement,room:string,phase:'draft'|'saved'|'filing',title=''){
 const media=Object.hasOwn(roomArrivals,room)&&roomArrivals[room]
 if(!media)return
 const panel=document.createElement('div')
 panel.className='roomWindow'
 panel.dataset.phase=phase
 const video=document.createElement('video')
 video.muted=true;video.playsInline=true;video.disablePictureInPicture=true
 video.setAttribute('aria-hidden','true')
 video.poster=media[1]
 const bust=portraitImage(document.createElement('img'))
 bust.src=(window as any).pictures?.['F-home.png']||''
 bust.alt=''
 const location=document.createElement('span')
 location.textContent='Atrium  ›  '+room
 const tag=document.createElement('strong')
 tag.textContent=title||room
 panel.append(video,bust,location,tag)
 parent.append(panel)
 if(phase!=='saved'&&!matchMedia('(prefers-reduced-motion:reduce)').matches&&!(navigator as any).connection?.saveData){
   // Chat and Overview can both reconcile a draft during the same frame.
   // Decode only the surviving preview, after layout has chosen the surface.
   requestAnimationFrame(()=>{
     if(!video.isConnected||!video.getClientRects().length)return
     const bytes=atob(media[0].slice(media[0].indexOf(',')+1))
     const clip=new Blob([Uint8Array.from(bytes,c=>c.charCodeAt(0))],{type:'video/mp4'})
     const url=URL.createObjectURL(clip)
     const release=()=>URL.revokeObjectURL(url)
     video.addEventListener('ended',release,{once:true})
     video.addEventListener('error',release,{once:true})
     video.addEventListener('abort',release,{once:true})
     video.src=url
     void video.play().catch(()=>{release();video.removeAttribute('src');video.load()})
     // Detached media can pause without an ended event.
     window.setTimeout(release,15000)
   })
 }
 return panel
}
