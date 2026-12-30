// Room shortcuts surround the live courtyard tree.
import {names} from './roomData.js'

const css=`
 body:has(#mindOverview[open])>:is(header,footer,#host,#stick,#aim,#receipt){visibility:hidden}
 #mindOverview::backdrop{background:transparent}
 #mindOverview{
   inset:0;margin:0;padding:0;width:100%;height:100%;max-width:none;max-height:none;
   border:none;background:radial-gradient(circle at center,#0b090800 9vmin,#0b0a09df 32vmin,#0a0908f2 72vmin);
   color:#fff9ed;overflow:auto;overscroll-behavior:contain;text-align:center;
 }
 #mindOverview[open]{display:grid;grid-template-rows:1fr auto 1fr;justify-items:center;align-items:center}
 #mindOverview h2{font:300 clamp(30px,5.2vmin,52px)/1.1 Fraunces,Georgia;letter-spacing:-.04em;margin:0 0 9px}
 #mindHeading{padding:20px 48px 8px;align-self:end}
 #mindSub{font:400 13px/1.5 Inter,system-ui;color:#dfd3c4;margin:0}
 #mindDismiss{position:absolute;top:max(14px,env(safe-area-inset-top));right:2.4%;background:none;border:0;font-size:24px;font-weight:300;color:#e5d6c5}
 #mindAsk{padding:0 20px;align-self:start;margin:20px 0 max(20px,env(safe-area-inset-bottom));color:#ffedd3;border-color:#edc88d6b}
 #mindMap{position:relative;width:min(96vw,1080px);height:clamp(390px,63dvh,600px);--stretch:1}
 #mindMap svg{position:absolute;inset:0;pointer-events:none;fill:none;stroke-width:1;transform:scaleX(var(--stretch))}
 #mindMap ellipse{stroke:#e7c48f3d}
 #mindMap path{stroke:#efcc942e}
 #mindMap .lit{stroke:#efcc94a6}
 #mindMap button{
   position:absolute;top:var(--y);left:calc(50% + var(--x)*var(--stretch));transform:translate(0,-50%);
   padding:0 15px 0 0;background:none;backdrop-filter:none;border:0;color:#ded7ce;
   display:flex;gap:14px;justify-content:flex-start;text-align:left;line-height:1.1;
 }
 #mindMap button.west{transform:translate(-100%,-50%);text-align:right;flex-direction:row-reverse;padding:0 0 0 15px}
 #mindMap i{display:block;width:8px;height:8px;border-radius:100%;margin-left:-4px;background:#6f6556;box-shadow:0 0 0 4px #15120f;flex:none}
 #mindMap button.west i{margin:0 -4px 0 0}
 #mindMap strong{font:400 clamp(15px,2.25vmin,22px)/1.1 Inter,system-ui;letter-spacing:-.025em}
 #mindMap time{display:block;margin-top:5px;font-size:12px;color:#edd1aa}
 #mindMap time{white-space:nowrap}
 #mindMap time:empty{display:none}
 #mindMap button.recent,#mindMap button:is(:focus-visible,:hover){color:#fff4e5}
 #mindMap button.recent i,#mindMap button:is(:focus-visible,:hover) i{background:#ffe4b9;box-shadow:0 0 0 4px #b38a503d,0 0 20px 3px #eeb16a91}
 #mindMap button:is(:focus-visible,:hover) strong{text-decoration:underline;text-underline-offset:5px;text-decoration-color:#e7c48f9d}
 @media(max-width:740px){#mindMap{--stretch:.8}#mindMap button{gap:10px}#mindHeading{padding:26px 48px 6px}}
 @media(max-width:490px){
   #mindMap{--stretch:.56;width:100%;height:clamp(390px,60dvh,486px)}
   #mindMap button,#mindMap button.west{gap:8px;padding:0}
   #mindMap strong{font-size:14px}#mindMap time{font-size:11px}
   #mindSub{font-size:12px}#mindDismiss{top:max(8px,env(safe-area-inset-top))}
 }
 @media(max-height:630px),(max-width:365px){
   #mindHeading{padding:10px 40px}
   #mindOverview h2{font-size:23px;margin-bottom:4px}
   #mindAsk{margin:7px auto}
 }
 @media(prefers-reduced-motion:no-preference){
   #mindOverview[open] #mindMap{animation:openMind .42s ease-out both}
   @keyframes openMind{from{opacity:0;transform:scale(.92)}}
 }
`

export function mindOverview({go,ask,emit}){
 const el=(tag,host,text)=>{
   const node=document.createElement(tag)
   if(text)node.textContent=text
   host.append(node)
   return node
 }
 const style=el('style',document.head,css)
 style.id='mindStyle'
 const panel=el('dialog',document.body)
 panel.id='mindOverview'
 panel.setAttribute('aria-labelledby','mindTitle')
 panel.setAttribute('aria-describedby','mindSub')
 const heading=el('div',panel);heading.id='mindHeading'
 el('h2',heading,'Your week').id='mindTitle'
 const subtitle=el('p',heading);subtitle.id='mindSub'
 const close=el('button',panel,'×')
 close.id='mindDismiss';close.setAttribute('aria-label','Close room overview')
 close.onclick=()=>panel.close()
 panel.onclose=emit
 const map=el('div',panel);map.id='mindMap'
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 svg.setAttribute('viewBox','0 0 1000 600');svg.setAttribute('preserveAspectRatio','none')
 svg.setAttribute('width','100%');svg.setAttribute('height','100%')
 svg.setAttribute('aria-hidden','true')
 svg.innerHTML='<ellipse cx="500" cy="300" rx="308" ry="270"/>'
 map.append(svg)
 const nodes=names.map((name,i)=>{
   const sign=i<6?-1:1,angle=(i%6-2.5)*Math.PI/6
   const x=sign*308*Math.cos(angle),y=270*Math.sin(angle)
   const line=document.createElementNS(svg.namespaceURI,'path')
   line.setAttribute('d','M'+(500+x)+' '+(300+y)+' l'+(-.27*x)+' '+(-.27*y))
   svg.append(line)
   const button=el('button',map)
   button.dataset.destination=name.toLowerCase()
   if(sign<0)button.classList.add('west')
   button.style.setProperty('--x',x/10+'%')
   button.style.setProperty('--y',(50+y/6)+'%')
   el('i',button)
   const caption=el('span',button)
   el('strong',caption,name)
   const when=el('time',caption)
   button.onclick=()=>{panel.close();go(button.dataset.destination)}
   return {name,button,when,line}
 })
 const chat=el('button',panel,'Ask Monosapiens')
 chat.id='mindAsk'
 chat.onclick=()=>{panel.close();ask()}
 function update(records,day){
   const today=Date.parse(day),recent=new Map(),counts=new Map()
   for(const row of records){
     const age=(today-Date.parse(row.date))/86400000
     if(!(age>=0&&age<7)||row.fields?.filedAway==='yes')continue
     const name=row.pillar||(row.kind==='reflection'?'Faith':'Learning')
     if(name!=='Finance')counts.set(name,(counts.get(name)||0)+1)
     if(names.includes(name)&&(!recent.has(name)||row.date>recent.get(name)))recent.set(name,row.date)
   }
   subtitle.textContent=recent.size?recent.size+' of 12 rooms active over the last 7 days':'Choose a room to explore.'
   for(const {name,button,when,line} of nodes){
     const date=recent.get(name)
     button.classList.toggle('recent',!!date)
     line.classList.toggle('lit',!!date)
     when.textContent=''
     if(!date){when.removeAttribute('datetime');continue}
     const age=(today-Date.parse(date))/86400000
     when.dateTime=date
     const stamp=age===0?'Today':age===1?'Yesterday':new Date(date+'T12:00').toLocaleDateString('en-GB',{day:'numeric',month:'short'})
     const n=counts.get(name)
     when.textContent=n?(n>1?n+' · ':'')+stamp:'Private'
   }
 }
 update([])
 return {
   update,
   get open(){return panel.open},
   show(){
     chat.textContent=document.querySelector('#host span')?.textContent||'Ask Monosapiens'
     panel.showModal();emit()
   }
 }
}
