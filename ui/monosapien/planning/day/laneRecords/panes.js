// Floating work areas stay in viewport coordinates, independent of the 3D camera.
// Remember geometry, never record names or message text.
export function windows({el,btn,change}){
 const desk=el('div',document.body)
 desk.id='floatingDesk';desk.hidden=true
 const cards=new Map(),gap=14
 let room='',resizeTimer,active,full='',order=[],selected='',render
 const small=()=>desk.clientWidth<750||desk.clientHeight<332
 const visible=()=>!desk.hidden
 const storageKey=()=> 'ms.desk.2.'+room+'.'+order.slice().sort().join('.')
 const clamp=(v,a,b)=>Math.max(a,Math.min(v,b))
 const place=(box,r)=>{
   box.style.left=r.x+'px';box.style.top=r.y+'px'
   box.style.width=r.w+'px';box.style.height=r.h+'px'
 }
 const overlap=(a,b)=>a.x<b.x+b.w+10&&a.x+a.w+10>b.x&&a.y<b.y+b.h+10&&a.y+a.h+10>b.y
 function fits(id,r,items=cards){
   return ![...items].some(([k,v])=>k!==id&&v.rect&&overlap(r,v.rect))
 }
 function limits(r){
   const W=desk.clientWidth,H=desk.clientHeight
   const w=clamp(r.w,276,W),h=clamp(r.h,148,H)
   return {w,h,x:clamp(r.x,0,W-w),y:clamp(r.y,0,H-h)}
 }
 function save(){
   if(!visible()||small()||full)return
   try{
     const W=desk.clientWidth,H=desk.clientHeight
     const layout={}
     for(const [k,{rect:r}] of cards)layout[k]=[r.x/W,r.y/H,r.w/W,r.h/H]
     localStorage.setItem(storageKey(),JSON.stringify(layout))
   }catch{}
 }
 function layout(){
   if(!visible()||!desk.clientWidth||!desk.clientHeight)return
   active=null
   const W=desk.clientWidth,H=desk.clientHeight
   const compact=small()
   desk.classList.toggle('compact',compact)
   const one=order.length===1
   let sizes
   try{sizes=JSON.parse(localStorage.getItem(storageKey()))}catch{}
   const first=Math.min(one?500:530,Math.max(332,W*(one?.35:.37))),side=Math.min(394,Math.max(279,W*.264))
   const mainH=one?Math.min(H,Math.max(458,H*.84)):H
   const auxH=order.length===2?H:(H-gap)/2
   const defaults=[
     {x:W-first-(one?0:side+gap),y:(H-mainH)/2,w:first,h:mainH},
     {x:W-side,y:0,w:side,h:auxH},
     {x:W-side,y:auxH+gap,w:side,h:auxH}
   ]
   const saved=new Map()
   for(const id of order){
     const coords=sizes?.[id]
     if(!Array.isArray(coords)||coords.length!==4||!coords.every(Number.isFinite))break
     const [x,y,w,h]=coords
     const rect=limits({x:x*W,y:y*H,w:w*W,h:h*H})
     if(!fits(id,rect,saved))break
     saved.set(id,{rect})
   }
   order.forEach((id,i)=>{
     const item=cards.get(id)
     if(!item)return
     item.box.classList.remove('moving')
     item.box.hidden=compact?id!==selected:!!full&&id!==full
     item.expand.hidden=compact
     item.expand.textContent=full?'↙':'↗'
     item.expand.setAttribute('aria-label',(full?'Restore ':'Expand ')+item.name)
     item.rect=compact||full?{x:0,y:0,w:W,h:H}:saved.size===order.length?saved.get(id).rect:defaults[i]
     place(item.box,item.rect)
   })
 }
 function end(cancel=false){
   if(!active)return
   const {item,rect,id}=active
   active=null;item.box.classList.remove('moving')
   if(!cancel&&fits(id,rect)){item.rect=rect;save()}
   place(item.box,item.rect)
 }
 function handle(node,id,item,resizing){
   node.onpointerdown=e=>{
     if(e.button!==0||e.target.closest('button')||active||full||small())return
     e.preventDefault();node.setPointerCapture(e.pointerId)
     active={id,item,x:e.clientX,y:e.clientY,rect:item.rect,pointer:e.pointerId}
     item.box.classList.add('moving')
   }
   node.onpointermove=e=>{
     if(active?.item!==item||active.pointer!==e.pointerId)return
     const dx=e.clientX-active.x,dy=e.clientY-active.y
     const {x,y,w,h}=item.rect
     let next=limits(resizing?{x,y,w:Math.min(w+dx,desk.clientWidth-x),h:Math.min(h+dy,desk.clientHeight-y)}:{x:x+dx,y:y+dy,w,h})
     if(!resizing){
       const xs=[0,desk.clientWidth-w],ys=[0,desk.clientHeight-h]
       for(const [k,{rect:r}] of cards){
         if(k===id)continue
         xs.push(r.x+r.w+gap,r.x-w-gap,r.x)
         ys.push(r.y+r.h+gap,r.y-h-gap,r.y)
       }
       next=limits({...next,x:xs.find(n=>Math.abs(next.x-n)<12)??next.x,y:ys.find(n=>Math.abs(next.y-n)<12)??next.y})
     }
     active.rect=next
     place(item.box,next)
   }
   node.onpointerup=()=>end()
   node.onlostpointercapture=node.onpointercancel=()=>end(true)
   node.onkeydown=e=>{
     if(!/^Arrow/.test(e.key)||small()||full)return
     e.preventDefault();e.stopPropagation()
     const d=e.shiftKey?40:10,{x,y,w,h}=item.rect
     const dx=e.key==='ArrowLeft'?-d:e.key==='ArrowRight'?d:0,dy=e.key==='ArrowUp'?-d:e.key==='ArrowDown'?d:0
     const next=limits(resizing?{x,y,w:w+dx,h:h+dy}:{x:x+dx,y:y+dy,w,h})
     if(fits(id,next)){item.rect=next;place(item.box,next);save()}
   }
 }
 function hide(){
   end(true);cards.clear();desk.replaceChildren()
   desk.hidden=true;order=[];full=selected=''
   document.body.classList.remove('hasWindows');change()
 }
 function close(id){
   if(order.length===1){hide();return}
   full='';order=order.filter(k=>k!==id)
   cards.get(id)?.box.remove();cards.delete(id);selected=order[0];refresh()
 }
 function open(id='primary'){
   if(!render)return
   if(!order.includes(id))order.push(id)
   selected=id;full='';desk.hidden=false
   document.body.classList.add('hasWindows')
   refresh();change()
 }
 function refresh(){
   if(!visible())return
   for(const id of order){
     if(!cards.has(id)){
       const box=el('section',desk,null,'floatingPane');box.dataset.window=id
       const bar=el('div',box,null,'paneGrip')
       const dots=el('span',bar,null,'gripDots');dots.setAttribute('aria-hidden','true')
       bar.tabIndex=0;bar.title='Drag or use arrow keys to move'
       const title=el('span',bar,null,'paneTitle')
       const expand=btn(bar,'↗',()=>{full=full?'':id;layout()})
       const remove=btn(bar,'×',()=>close(id))
       const body=el('div',box,null,'paneBody')
       const size=el('div',box,null,'paneSize');size.tabIndex=0
       size.setAttribute('aria-label','Resize with arrow keys')
       const item={box,bar,title,expand,body,remove}
       cards.set(id,item)
       handle(bar,id,item,false);handle(size,id,item,true)
     }
     const item=cards.get(id)
     const top=item.body.scrollTop
     item.body.replaceChildren()
     item.name=render(id,item.body,open)
     item.title.textContent=item.name
     item.box.setAttribute('aria-label',item.name)
     item.remove.setAttribute('aria-label','Close '+item.name)
     item.body.scrollTop=top
   }
   layout()
 }
 // Editing and compact chat can temporarily conceal the desk without a window resize.
 if(window.ResizeObserver)new ResizeObserver(layout).observe(desk)
 else window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(layout,75)})
 return {hide,open,visible,refresh,configure(key,draw){if(room!==key)hide();room=key;render=draw}}
}
