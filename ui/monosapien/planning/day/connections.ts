// Read-only Overview. The map is a projection of the room stores. It does
// not infer personal relationships from the words in a note or journal.
export const connectionMark='<svg width="26" height="26" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width=".8" aria-hidden="true"><circle cx="16" cy="16" r="13.1" fill="#c2c9d014" stroke-opacity=".65"/><g class="cnSpin"><ellipse cx="16" cy="16" rx="12.8" ry="5.4" transform="rotate(-39 16 16)"/><ellipse cx="16" cy="16" rx="12.7" ry="8.6" transform="rotate(34 16 16)" opacity=".7"/><path d="M7 24 14 10 22 20 26 8" opacity=".8"/><g fill="#ecf3fa"><circle cx="7" cy="24" r="1.55"/><circle cx="14" cy="10" r="1.35"/><circle cx="22" cy="20" r="1.65"/><circle cx="26" cy="8" r="1.4"/></g></g></svg>'
export const connectionsCommand=(input:string)=>/^(?:(?:can you |could you )?(?:please )?(?:show(?: me)?|see|open|display|view|bring up|pull up) )?(?:all )?(?:my |the )?(?:connections(?: map)?|connection map|second brain(?: map)?|memory map|knowledge graph|pillar connections|map of (?:all )?(?:my )?(?:12 |twelve )?pillars|how (?:all )?(?:my |the )?(?:12 |twelve )?pillars (?:are connected|connect))(?: please)?[.?!]*$/i.test(input.trim())

type Source={id:string,title:string,date:string,pillar?:string,kind?:string,skill?:string,issuer?:string,fields?:Record<string,string>}
type Fact={id:string,title:string,date:string,key:string,category:string,terms:string}
type Room={key:string,name:string,rows:Fact[],available:boolean}
type Pair={a:string,b:string,reason:string}
type MapOptions={
 initial?:string
 keys:readonly string[],rooms:()=>Promise<Source[]>,archive:()=>Promise<Source[]>,
 visit:(key:string,id?:string)=>void,valid:()=>boolean,closed:()=>void
}
const searchable=(s?:string)=>(s||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase()
const label=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1)
const kinds:Record<string,string>={reflection:'Reflection',book:'Book',certificate:'Certificate',course:'Course',practice:'Practice'}
const fields:Record<string,string>={identity:'chapter',health:'training',time:'status',people:'group',career:'stage',brand:'channel',work:'kind',finance:'currency',lifestyle:'activity',legacy:'kind'}
const roomHints:Record<string,string>={
 faith:'Daily reflections',identity:'Values and personal principles',health:'Health checks and training',
 time:'Time blocks and plans',people:'Contacts and relationships',learning:'Certificates, books and skills',
 career:'Career milestones',brand:'Publications and drafts',work:'Companies, projects and decisions',
 finance:'Accounts and goals',lifestyle:'Outings and favourites',legacy:'Letters and stories'
}
const count=(n:number)=>n.toLocaleString()+(n===1?' record':' records')
const briefDate=(date:string)=>/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))
 ?new Date(date+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):''

// Returned data deliberately contains neither note bodies nor attachments.
// A shared field is a link only when both sides have the same saved value.
export function connectionIndex(keys:readonly string[],notes?:Source[],archive?:Source[]){
 const rooms:Room[]=keys.map(key=>({key,name:label(key),rows:[],available:!!(['faith','learning'].includes(key)?archive:notes)}))
 const byKey=new Map(rooms.map(r=>[r.key,r]))
 const people=new Map<string,number>(),groups=new Map<string,{keys:Set<string>,reason:string}>()
 for(const row of notes||[]){
  if(searchable(row.pillar)!=='people')continue
  const name=searchable(row.title)
  people.set(name,(people.get(name)||0)+1)
 }
 function group(type:string,value:string|undefined,key:string){
  const v=searchable(value)
  if(!v||['none','unknown','n/a','-','—','not set','unassigned'].includes(v))return
  const id=type+'|'+v
  if(!groups.has(id))groups.set(id,{keys:new Set(),reason:type+' · '+value!.trim()})
  groups.get(id)!.keys.add(key)
 }
 function add(row:Source,key:string){
  const room=byKey.get(key)
  if(!room||!row.id)return
  const f=row.fields||{}
  const category=(kinds[row.kind||'']||f[fields[key]]||'').trim()
  const terms=searchable([key,row.title,row.date,category,row.issuer,row.skill,f.company,f.owner,f.with,f.to,f.introducedBy].join(' '))
  room.rows.push({id:row.id,title:row.title,date:row.date,key,category,terms})
  group('Company',f.company,key)
  if(key==='learning'&&groups.has('Company|'+searchable(row.issuer)))group('Company',row.issuer,key)
  group('Skill',row.skill||f.skill,key)
  for(const who of [f.owner,f.with,f.to,f.introducedBy]){
   if(people.get(searchable(who))!==1)continue
   group('Contact',who,'people')
   group('Contact',who,key)
  }
 }
 for(const row of notes||[])add(row,searchable(row.pillar))
 for(const row of archive||[])add(row,row.kind==='reflection'?'faith':'learning')
 for(const room of rooms)room.rows.sort((a,b)=>b.date.localeCompare(a.date))
 const pairs:Pair[]=[]
 for(const {keys:set,reason} of groups.values()){
  const ordered=Array.from(set).sort()
  for(let i=0;i<ordered.length;i++)for(let j=i+1;j<ordered.length;j++)pairs.push({a:ordered[i],b:ordered[j],reason})
 }
 return {rooms,pairs}
}

function create<K extends keyof HTMLElementTagNameMap>(tag:K,parent:HTMLElement,cls:string,text=''){
 const n=document.createElement(tag)
 n.className=cls
 n.textContent=text
 parent.append(n)
 return n
}
function button(parent:HTMLElement,cls:string,text:string,act:()=>void,name?:string){
 const el=create('button',parent,cls,text)
 el.type='button'
 el.onclick=act
 if(name){el.setAttribute('aria-label',name);el.title=name}
 return el
}

// Positions live in a unit sphere. A selection rotates the point to face the
// camera before the dolly completes. The same projection drives hit targets,
// labels and light trails, including while the camera is moving.
type V=[number,number,number]
type Camera={yaw:number,tilt:number,zoom:number}
const tau=2*Math.PI
const {sin,cos,sqrt,abs,min,max}=Math
const clamp=(x:number,low=0,high=1)=>max(low,min(high,x))
function unit(x:number,y:number,z:number):V{
 const d=Math.hypot(x,y,z)||1
 return [x/d,y/d,z/d]
}
// Compose the default view on the near hemisphere, then rotate in 3D.
const roots:V[]=[
 [-.17,-.68],[-.66,-.37],[-.36,-.13],[-.70,.15],[-.39,.52],[.025,.73],
 [.38,-.57],[.739,-.115],[.097,-.26],[.604,.352],[.321,.096],[-.079,.294]
].map(([x,y]):V=>[x,y,sqrt(1-x*x-y*y)])
const colors=['255,207,148','204,192,237','148,217,206','254,224,181','246,176,155','207,212,251',
 '247,202,146','238,181,159','247,220,178','170,213,210','203,194,239','255,218,175']
function trail(c:CanvasRenderingContext2D,x:number,y:number,r:number,color:string,alpha:number){
 const g=c.createRadialGradient(x,y,0,x,y,r)
 g.addColorStop(0,'rgba('+color+','+alpha+')')
 g.addColorStop(.27,'rgba('+color+','+(.33*alpha)+')')
 g.addColorStop(1,'rgba('+color+',0)')
 c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
function skin(){
 // Curl the latitude ribbons in object space. Perspective separates the
 // warm front threads from the cooler light passing through the far side.
 const lines:V[][]=[]
 for(let j=0;j<148;j++){
  const lat=(j/147-.5)*Math.PI
  const path:V[]=[]
  for(let i=0;i<=148;i++){
   const a=tau*i/148
   const b=lat+cos(lat)*(.18*sin(3*a+lat*3)+.08*cos(2*a-lat*6)+.034*sin(7*a+lat*4))
   const q=a+.38*sin(lat*3)+.22*cos(b*5-a*2)
   const r=1+.027*sin(q*5+3*b)*cos(b)+.019*cos(b*7-2*a)+.013*sin(7*a+lat*18)*cos(b)
   path.push([r*cos(b)*cos(q),r*sin(b),r*cos(b)*sin(q)])
  }
  lines.push(path)
 }
 return lines
}
function stars(n:number){
 let seed=45977
 const rand=()=>((seed=seed*16807%2147483647)/2147483647)
 return Array.from({length:n},()=>[rand(),rand(),rand(),rand()])
}
const icons={
 close:'M5 5l14 14M19 5L5 19',back:'M14 5l-7 7 7 7',next:'M10 5l7 7-7 7',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
 home:'M6 3h-3v4m18 0V3h-4M3 17v4h4m10 0h4v-4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14'
}
function symbol(name:keyof typeof icons){
 return '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
}
export function openConnections(options:MapOptions){
 const wrap=create('dialog',document.body,'cnMap')
 create('style',wrap,'',styles)
 wrap.setAttribute('aria-label','Connections')
 const sky=create('div',wrap,'cnSky')
 const canvas=create('canvas',sky,'cnField')
 canvas.setAttribute('aria-hidden','true')
 const c=canvas.getContext('2d')!
 const top=create('div',wrap,'cnTop')
 const brand=create('div',top,'cnBrand')
 const logo=document.querySelector('.dcBrand svg')?.cloneNode(true)
 if(logo)brand.append(logo)
 create('span',brand,'','Monosapiens')
 const back=button(top,'cnBack','',()=>select(''),'All pillars')
 back.innerHTML=symbol('back')+'<span>All pillars</span>';back.hidden=true
 const heading=create('div',top,'cnHeading')
 const title=create('h1',heading,'','Connections')
 const status=create('small',heading,'','Reading your rooms…')
 status.setAttribute('role','status')
 const controls=create('div',top,'cnBtns')
 const find=button(controls,'cnIcon','',()=>toggleSearch(true),'Find across all rooms')
 find.innerHTML=symbol('search')
 const close=button(controls,'cnIcon','',dismiss,'Close connections')
 close.innerHTML=symbol('close')
 const foot=create('div',wrap,'cnFoot')
 const hint=create('div',foot,'cnHint')
 const pager=create('div',foot,'cnPager')
 const nav=create('div',foot,'cnNav')
 for(const [name,text,fn] of [['minus','Zoom out',()=>zoom(.82)],['home','Reset view',home],['plus','Zoom in',()=>zoom(1.22)]] as const){
  button(nav,'cnIcon','',fn,text).innerHTML=symbol(name)
 }
 const aside=create('div',wrap,'cnFind')
 aside.hidden=true
 const form=create('div',aside,'cnInput')
 const search=create('input',form,'cnSearch')
 search.type='search';search.placeholder='Find a record, company or person';search.maxLength=130
 search.setAttribute('aria-label','Find across all rooms')
 button(form,'cnIcon','',()=>toggleSearch(false),'Close search').innerHTML=symbol('close')
 const results=create('div',aside,'cnResults')
 const spotlight=button(sky,'cnSpot','',()=>visit(active))
 const art=create('img',spotlight,'')
 art.alt=''
 const enter=create('span',spotlight,'')
 spotlight.hidden=true
 const links=create('div',wrap,'cnLinks')
 const fine=matchMedia('(pointer:fine)')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let w=0,h=0,R=0,diameter=0,CX=0,CY=0,small=false,low=false,dpr=1
 // Rotate the outer shell separately from its contents. A user's cursor
 // stills the constellation without stopping the light through the threads.
 let phase=0,prior=0,stillUntil=0
 const still=()=>{stillUntil=performance.now()+1350}
 let active='',page=0,per=8,done=false,hover=-1,last=0,frame=0,drag=false,started=0
 let rooms:Room[]=[],pairs:Pair[]=[],allText=''
 let camera:Camera={yaw:0,tilt:0,zoom:1},dest={...camera},from={...camera}
 let reveal=0,initialReveal=0,progress=1
 let selected=-1,lastSelected=-1
 const source=(window as any).pictures.signatures
 const mesh=skin(),dust=stars(2300)
 const nodes:HTMLButtonElement[]=[],records:HTMLButtonElement[]=[]
 type Target={at:V,button:HTMLButtonElement,row?:Fact}
 let detail:Fact|undefined
 let targets:Target[]=[]
 function hit(x:number,y:number){
  let distance=small?22:19,best:Target|undefined
  for(const item of targets){
   const d=Math.hypot(x-item.at[0],y-item.at[1])
   if(d<distance&&(!item.row||d<9)){distance=d;best=item}
  }
  return best
 }
 canvas.onpointermove=e=>{
  if(drag&&fingers.size)return
  const found=hit(e.clientX,e.clientY)
  canvas.style.cursor=found?'pointer':''
  const next=found?nodes.indexOf(found.button):-1
  if(hover!==next||detail!==found?.row){hover=next;detail=found?.row;redraw()}
 }
 canvas.onclick=e=>{
  const target=hit(e.clientX,e.clientY)
  if(target?.row)visit(target.row.key,target.row.id)
  else target?.button.click()
 }
 canvas.onpointerleave=()=>{hover=-1;detail=undefined;redraw()}
 function dismiss(){
  if(done)return
  done=true;cancelAnimationFrame(frame);observer.disconnect()
  wrap.close();wrap.remove();options.closed()
 }
 function visit(key:string,id?:string){
  if(!key||done)return
  dismiss()
  if(options.valid())options.visit(key,id)
 }
 function toggleSearch(on:boolean){
  aside.hidden=!on
  sky.inert=foot.inert=links.inert=on
  if(on){search.value='';lookup();search.focus()}
  else find.focus({preventScroll:true})
 }
 function lookup(){
  results.replaceChildren()
  const query=searchable(search.value)
  if(!query){
   for(const r of rooms){
    const b=button(results,'cnRow','',()=>{toggleSearch(false);select(r.key)})
    create('span',b,'',r.name+' · '+(r.available?r.rows.length:'—'))
    create('small',b,'',r.rows[0]?.title||roomHints[r.key])
   }
   return
  }
  const terms=query.split(' ')
  const found=rooms.flatMap(r=>r.rows.filter(a=>terms.every(t=>a.terms.includes(t)))).sort((a,b)=>b.date.localeCompare(a.date))
  create('small',results,'',found.length?count(found.length):'No matching records')
  let position=0
  function more(){
   results.querySelector('.cnMore')?.remove()
   for(const a of found.slice(position,position+16)){
    const b=button(results,'cnRow','',()=>visit(a.key,a.id))
    create('span',b,'',a.title)
    create('small',b,'',[label(a.key),briefDate(a.date),a.category].filter(Boolean).join(' · '))
   }
   position+=16
   if(position<found.length)button(results,'cnMore','Show more',more)
  }
  more()
 }
 search.oninput=lookup
 function move(next:Camera){
  from={...camera};dest=next;started=performance.now();initialReveal=reveal
  progress=reduced.matches?1:0
  if(progress===1)camera={...next}
  redraw()
 }
 function home(){
  if(active)select(active)
  else move({yaw:0,tilt:0,zoom:1})
 }
 function zoom(s:number){
  if(progress<1)return
  move({...camera,zoom:clamp(camera.zoom*s,active?1.4:.7,active?3.8:2.2)})
 }
 function select(key:string){
  const index=rooms.findIndex(r=>r.key===key)
  if(index<0&&key)return
  if(index>=0)lastSelected=index
  page=0;active=key;selected=index;hover=-1;detail=undefined
  wrap.classList.toggle('cnIn',!!active)
  const r=rooms[index]
  title.textContent=r?.name||'Connections'
  status.textContent=r?(r.available?count(r.rows.length)+'  ·  '+roomHints[key]:'Unavailable'):allText
  back.hidden=!active;brand.hidden=!!active
  links.replaceChildren()
  const group=new Map<string,Set<string>>()
  for(const p of pairs){
   if(key!==p.a&&key!==p.b)continue
   const other=p.a===key?p.b:p.a
   if(!group.has(other))group.set(other,new Set())
   group.get(other)!.add(p.reason)
  }
  for(const [other,why] of group){
   const reasons=[...why]
   const b=button(links,'cnBridge','',()=>select(other),label(other)+' · '+reasons.join(' · '))
   create('span',b,'',label(other)+' ↗')
   create('small',b,'',reasons[0]+(reasons.length>1?' +'+(reasons.length-1):''))
  }
  if(active){
   const [x,y,z]=roots[index]
   const spin=phase*.064
   const angle=Math.atan2(x*cos(spin)-y*sin(spin),z)
   const shortest=Math.atan2(sin(angle-camera.yaw),cos(angle-camera.yaw))
   art.src=source[index];enter.textContent='Open '+r.name+' ↗'
   spotlight.setAttribute('aria-label','Open '+r.name+' room')
   move({yaw:camera.yaw+shortest,tilt:Math.asin(x*sin(spin)+y*cos(spin)),zoom:2.42})
  }else move({yaw:camera.yaw+Math.atan2(-sin(camera.yaw),cos(camera.yaw)),tilt:0,zoom:1})
  nodes.forEach(b=>b.inert=!!active)
  populate()
  if(active)back.focus({preventScroll:true})
  else if(lastSelected>=0)nodes[lastSelected]?.focus({preventScroll:true})
 }
 function populate(){
  records.splice(0).forEach(b=>b.remove());pager.replaceChildren()
  const r=rooms[selected]
  hint.textContent=active?(r.rows.length?'Select a record to open it':'No records here yet'):'Select a pillar to explore'
  if(!r)return
  const pages=Math.ceil(r.rows.length/per)
  page=min(page,max(0,pages-1))
  const batch=r.rows.slice(page*per,(page+1)*per)
  for(const a of batch){
   const b=button(sky,'cnRecord','',()=>visit(a.key,a.id))
   b.classList.toggle('cnLeft',records.length<Math.ceil(batch.length/2))
   create('strong',b,'',a.title)
   create('small',b,'',[briefDate(a.date),a.category].filter(Boolean).join(' · '))
   b.title=[a.title,a.category,briefDate(a.date)].filter(Boolean).join(' · ')
   records.push(b)
  }
  if(pages>1){
   const flip=(direction:number)=>{page=(page+direction+pages)%pages;populate();redraw()}
   button(pager,'cnIcon','',()=>flip(-1),'Previous records').innerHTML=symbol('back')
   create('span',pager,'',(page+1)+' / '+pages)
   button(pager,'cnIcon','',()=>flip(1),'Next records').innerHTML=symbol('next')
  }
 }
 function resize(){
  w=sky.clientWidth;h=sky.clientHeight;small=w<760;low=h<540
  dpr=min(1.55,devicePixelRatio||1)
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr)
  c.setTransform(dpr,0,0,dpr,0,0)
  CX=w*.5;CY=h*.496
  R=min(w*.449,h*(low?.342:.385))
  diameter=clamp(R*.24,35,86)
  sky.style.setProperty('--orb-size',diameter+'px')
  const batch=low?4:small?6:8
  if(batch!==per){per=batch;populate()}
  redraw()
 }
 const observer=new ResizeObserver(resize)
 const fingers=new Map<number,[number,number]>()
 let pinch=0
 const gap=()=>{const [a,b]=Array.from(fingers.values());return Math.hypot(a[0]-b[0],a[1]-b[1])}
 sky.onpointerdown=e=>{
  still()
  if(e.button!==0)return
  fingers.set(e.pointerId,[e.clientX,e.clientY])
  if(fingers.size===1)drag=false
  if(fingers.size===2){drag=true;pinch=gap()}
 }
 sky.onpointermove=e=>{
  const p=fingers.get(e.pointerId)
  if(!p||progress<1)return
  const dx=e.clientX-p[0],dy=e.clientY-p[1]
  if(!drag&&Math.hypot(dx,dy)<5)return
  drag=true;sky.setPointerCapture(e.pointerId)
  fingers.set(e.pointerId,[e.clientX,e.clientY])
  if(fingers.size===2){
   const d=gap()
   if(pinch)camera.zoom=clamp(camera.zoom*d/pinch,active?1.4:.7,active?3.8:2.2)
   pinch=d
  }else{
   camera.yaw-=dx/(R*camera.zoom)
   camera.tilt=clamp(camera.tilt-dy/(R*camera.zoom),-1.49,1.49)
  }
  dest={...camera};redraw()
 }
 sky.onpointerup=sky.onpointercancel=sky.onpointerleave=e=>fingers.delete(e.pointerId)
 sky.addEventListener('click',e=>{if(drag&&e.detail){e.preventDefault();e.stopPropagation()}},true)
 sky.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey)return
  e.preventDefault()
  if(progress<1)return
  camera.zoom=clamp(camera.zoom*Math.exp(-clamp(e.deltaY,-80,80)*.003),active?1.4:.7,active?3.8:2.2)
  dest={...camera};redraw()
 },{passive:false})
 const escape=()=>!aside.hidden?toggleSearch(false):active?select(''):dismiss()
 wrap.addEventListener('cancel',e=>{e.preventDefault();escape()})
 wrap.addEventListener('keydown',e=>{
  e.stopPropagation()
  if(e.key==='Escape'&&!e.isComposing){e.preventDefault();if(!e.repeat)escape()}
  else if(e.target!==search){
   if(e.key==='/'){e.preventDefault();toggleSearch(true)}
   if(e.key==='ArrowLeft'||e.key==='ArrowRight')move({...dest,yaw:dest.yaw+(e.key==='ArrowRight'?1:-1)*.32})
   if(e.key==='+'||e.key==='-')zoom(e.key==='+'?1.2:.82)
  }
 })
 wrap.addEventListener('close',dismiss)
 wrap.showModal();close.focus({preventScroll:true})
 const entry=Array.from(document.querySelectorAll<HTMLElement>('.cnLaunch')).find(el=>el.getClientRects().length)
 if(entry&&!reduced.matches&&!options.initial){
  const {x,y,width,height}=entry.querySelector('svg')!.getBoundingClientRect()
  const origin='translate3d('+(x+width/2-innerWidth/2)+'px,'+(y+height/2-innerHeight/2)+'px,0)'
  sky.animate([{transform:origin+' scale(.035)',opacity:.12},{transform:'translate3d(0,0,0) scale(1)',opacity:1}],{duration:800,easing:'cubic-bezier(.18,.75,.19,1)'})
  wrap.animate([{opacity:0},{opacity:1}],{duration:420})
 }
 observer.observe(sky)
 void Promise.allSettled([options.rooms(),options.archive()]).then(([notes,archive])=>{
  if(done)return
  if(!options.valid()){dismiss();return}
  const index=connectionIndex(options.keys,notes.status==='fulfilled'?notes.value:undefined,archive.status==='fulfilled'?archive.value:undefined)
  rooms=index.rooms;pairs=index.pairs
  const total=rooms.reduce((s,r)=>s+r.rows.length,0)
  allText=(rooms.some(r=>!r.available)?'Some rooms unavailable':count(total))+'  ·  12 pillars'
  rooms.forEach((r,i)=>{
   const b=button(sky,'cnNode','',()=>select(r.key),r.name+' · '+(r.available?count(r.rows.length):'Unavailable'))
   const img=create('img',b,'')
   b.dataset.key=r.key;img.alt='';img.src=source[i];img.draggable=false
   const text=create('span',b,'')
   create('strong',text,'',r.name)
   create('small',text,'',r.available?count(r.rows.length):'Unavailable')
   b.onpointerenter=()=>{hover=i;detail=undefined;redraw()}
   b.onpointerleave=()=>{hover=-1;redraw()}
   b.onfocus=()=>{if(b.matches(':focus-visible')){hover=i;redraw()}}
   b.onblur=()=>{hover=-1;redraw()}
   nodes.push(b)
  })
  select(options.initial&&options.keys.includes(options.initial)?options.initial:'')
  if(!aside.hidden)lookup()
 })
 function redraw(){
  if(!frame&&!done)frame=requestAnimationFrame(paint)
 }
 function paint(ms:number){
  frame=0
  if(done||!w||!h)return
  if(!reduced.matches||progress<1)redraw()
  if(!reduced.matches&&progress===1&&ms-last<38)return
  last=ms
  if(!reduced.matches&&!active&&hover<0&&!fingers.size&&ms>stillUntil&&progress===1&&aside.hidden)phase+=min(ms-prior,60)*.001
  prior=ms
  if(progress<1){
   progress=clamp((ms-started)/(abs(dest.zoom-from.zoom)>.66?990:490))
   const ease=progress*progress*(3-2*progress)
   camera.yaw=from.yaw+(dest.yaw-from.yaw)*ease
   camera.tilt=from.tilt+(dest.tilt-from.tilt)*ease
   camera.zoom=from.zoom+(dest.zoom-from.zoom)*(ease*ease)
  }
  const eased=progress*progress*(3-2*progress)
  reveal=initialReveal+((active?1:0)-initialReveal)*eased
  const time=reduced.matches?0:ms*.00035
  const size=R*camera.zoom
  const yaw=camera.yaw+.105*sin(phase*.26)*(1-reveal)
  const tilt=camera.tilt+.064*sin(phase*.37)*(1-reveal)
  const ca=cos(yaw),sa=sin(yaw),cb=cos(tilt),sb=sin(tilt)
  function project(v:V,r=1):V{
   const x=v[0]*ca-v[2]*sa,z1=v[0]*sa+v[2]*ca,y=v[1]*cb-z1*sb,z=z1*cb+v[1]*sb
   const scale=size*r/(1-z*.17)
   return [CX+x*scale,CY+y*scale,z]
  }
  c.clearRect(0,0,w,h)
  c.globalCompositeOperation='lighter'
  c.fillStyle='#e2e9f0'
  for(const [u,v,k,f] of dust){
   const x=(u-.5)*w*1.2+CX+25*cos(f*7+time*.2)-sin(yaw)*50*k
   const y=(v-.5)*h*1.1+CY+14*sin(u*11+time*.14)-sin(tilt)*33*k
   c.globalAlpha=.05+.22*f*f*(.6+.4*sin(k*9+time))
   c.fillRect(x,y,.35+k,.35+k)
  }
  c.globalAlpha=1
  // Low-contrast atmospheric scattering, a pearl rim and separate cool and
  // warm lobes are rendered behind the finely sampled moving threads.
  const glow=c.createRadialGradient(CX,CY,0,CX,CY,size*1.29)
  for(const [p,col] of [[0,'#363c4122'],[.48,'#5f666d13'],[.716,'#afb6bd33'],[.78,'#e5ecf324'],[.88,'#c1c8cf08'],[1,'#0d0e1000']] as const)glow.addColorStop(p,col)
  c.fillStyle=glow;c.fillRect(0,0,w,h)
  trail(c,CX-size*.60,CY-size*.49,size*.86,'112,153,211',.21)
  trail(c,CX+size*.60,CY+size*.49,size*.92,'242,170,106',.19)
  // Thin overlapping veils catch the rim light at grazing angles.
  for(let n=0;n<3;n++){
   c.strokeStyle=['#c9d0d7','#99c9dd','#d9b4ac'][n]
   const start=time*.18+tau*n/3
   for(let k=0;k<30;k++){
    c.globalAlpha=(.013+.022*sin(Math.PI*k/30))*(1-.75*reveal)
    c.beginPath()
    for(let j=0;j<=95;j++){
     const a=start+j*.03
     const r=size*(.938+.042*sin(a*5+k*.024+time)+.046*sin(a*3-time-k*.045)+.0025*k)
     c.lineTo(CX+r*cos(a),CY+r*sin(a))
    }
    c.lineWidth=.9;c.stroke()
   }
  }
  const cc=cos(time*.24),ss=sin(time*.24)
  for(let j=0;j<mesh.length;j++){
   const path=mesh[j]
   c.strokeStyle=j<65?'#e5ddeb':'#e4ebf2'
   c.lineWidth=.62
   c.beginPath()
   const drift=.0075*sin(time+j*.15)
   for(let i=0;i<path.length;i++){
    const v=path[i]
    const [x,y,z]=project([v[0]*cc-v[2]*ss,v[1],v[0]*ss+v[2]*cc],1+drift+.009*sin(i*.13+time+j*.09))
    if(i)c.lineTo(x,y);else c.moveTo(x,y)
    if(j%2===0||i%2===0){
     const bright=sin(j*237.78+i*93.92)
     c.fillStyle=j<65?'#e2e6ff':'#dde4eb'
     c.globalAlpha=(.035+.22*bright*bright)*(.85+.32*z)*(1-reveal*.7)
     const r=.45+bright*bright*(1+.3*z)
     c.fillRect(x,y,r,r)
    }
   }
   c.globalAlpha=(.043+.032*cos(.34*j+time))*(1-.79*reveal)
   c.stroke()
  }
  c.globalAlpha=1
  const points=roots.map((v,i)=>{
   const a=(1-reveal),d=phase*.064
   const x=v[0]+a*.064*sin(i*7.39+phase*.49),y=v[1]+a*.07*cos(i*3.866-phase*.39)
   const spin=d+.047*sin(i*3.58+phase*.74)*a
   return project([x*cos(spin)-y*sin(spin),x*sin(spin)+y*cos(spin),
     v[2]+a*.085*sin(phase*.52+i*2.19)])
  })
  targets=[]
  // Projected positions can coincide on a rotating sphere. Separate just
  // the hit areas and use those same endpoints for every connecting arc.
  if(!active||reveal<1){
   const margin=diameter*.52
   const bound=min(size*.99-margin,CY-(low?52:h<640?58:84)-margin,CX-margin)
   const sep=min(diameter+6,bound*.52)
   for(let n=0;n<26;n++){
    for(let i=0;i<points.length;i++){
     const a=points[i]
     for(const b of points.slice(i+1)){
      const dx=b[0]-a[0],dy=b[1]-a[1]
      const d=max(abs(dx),abs(dy))
      if(d>=sep)continue
      const push=(sep-d)*.54
      const u=d?dx/d:1,v=d?dy/d:0
      a[0]-=u*push;a[1]-=v*push;b[0]+=u*push;b[1]+=v*push
     }
     const x=a[0]-CX,y=a[1]-CY,d=Math.hypot(x,y)
     if(d>bound&&d>0){a[0]=CX+x*bound/d;a[1]=CY+y*bound/d}
    }
   }
  }
  if(!active){
   const caption=detail?label(detail.key)+' · '+detail.title: hover<0?allText:nodes[hover]?.getAttribute('aria-label')||allText
   if(caption&&status.textContent!==caption)status.textContent=caption
  }
  function beam(a:V,b:V,col:string,alpha:number,curve:number){
   const [x,y]=a,[u,v]=b,dx=u-x,dy=v-y
   c.beginPath();c.moveTo(x,y)
   c.quadraticCurveTo(x+.5*dx-dy*curve,y+.5*dy+dx*curve,u,v)
   c.lineWidth=.85;c.strokeStyle='rgba('+col+','+alpha+')';c.stroke()
  }
  function spark(x:number,y:number,color:string,r:number){
   trail(c,x,y,r*9,color,.58);trail(c,x,y,r*3.6,color,.86)
   c.lineWidth=.78;c.strokeStyle='rgba('+color+',.54)'
   c.beginPath();c.arc(x,y,r*1.95,0,tau);c.stroke()
   c.fillStyle='#f1f7fc';c.beginPath();c.arc(x,y,r,0,tau);c.fill()
  }
  function position(b:HTMLElement,x:number,y:number,alpha:number,scale=1){
   b.style.transform='translate3d('+x+'px,'+y+'px,0) translate(-50%,-50%) scale('+scale+')'
   b.style.opacity=String(alpha)
  }
  const fade=clamp(1-reveal*1.65)
  // The distant core organises the pillar clusters. Its soft threads mean
  // membership, while the stronger gold arcs below require a shared fact.
  if(fade>0){
   const pearl='252,215,170'
   const x=CX+size*.048*sin(time*.8),y=CY+size*.031*cos(time*1.3)
   const scale=size*(.109+.008*sin(time*2.3))
   c.globalAlpha=fade
   trail(c,x,y,scale*2.8,pearl,.20)
   for(let j=0;j<42;j++){
    const a=j*tau/42+time*.62, r=scale*(.67+.23*sin(3*a+time))
    c.beginPath()
    c.ellipse(x+scale*.35*cos(a),y+scale*.35*sin(a),r,scale*.51,a+time*.72,0,tau)
    c.lineWidth=.74
    c.strokeStyle='rgba('+pearl+','+(.14+.07*cos(a*2-time))+')';c.stroke()
   }
   for(const [i,r] of rooms.entries()){
    if(!r.rows.length)continue
    const p=points[i],angle=1.3*sin(1.7*i+.44*time),amp=.12+.05*sin(i+time)
    const d=Math.hypot(p[0]-x,p[1]-y),theta=Math.atan2(p[1]-y,p[0]-x)
    const power=hover===i?1:hover<0?.62:.2
    c.lineWidth=.67
    c.strokeStyle='rgba('+colors[i]+','+(power*.24)+')'
    c.beginPath()
    for(let j=0;j<7;j++){
     const u=theta+angle+.15*j, v=theta+.14*cos(i+time)+amp*(j-3)
     c.moveTo(x+scale*.75*cos(u),y+scale*.75*sin(u))
     c.bezierCurveTo(x+d*.55*cos(u),y+d*.55*sin(u),p[0]-d*.44*cos(v),p[1]-d*.44*sin(v),p[0],p[1])
    }
    c.stroke()
   }
  }
  const lit=new Set<number>()
  if(fade>0){
   c.globalAlpha=fade
   const seen=new Set<string>()
   for(const {a,b} of pairs){
    const i=options.keys.indexOf(a),j=options.keys.indexOf(b)
    if(seen.has(a+b))continue
    seen.add(a+b)
    const focused=i===hover||j===hover
    if(focused){lit.add(i);lit.add(j)}
    const depth=.4+(points[i][2]+points[j][2])*.13
    const power=focused?.99:hover>=0?.058:depth*1.22
    const p=points[i],q=points[j]
    for(let k=-1;k<=1;k++)beam(p,q,'252,208,146',k?power*.31:power,.21+k*.018)
    const t=(i*.3602+j*.473+time*.49)%1
    const x=p[0]+t*(q[0]-p[0])-.42*(q[1]-p[1])*t*(1-t)
    const y=p[1]+t*(q[1]-p[1])+.42*(q[0]-p[0])*t*(1-t)
    if(focused||hover<0){trail(c,x,y,7,'255,195,130',.87);c.fillStyle='white';c.fillRect(x-1,y-1,2,2)}
   }
  }
  // A cluster has exactly one light per stored item up to the display
  // limit. Paged records remain individually addressable beyond that.
  for(let i=0;i<rooms.length;i++){
   const p=points[i],hot=hover===i
   const [x,y,z]=p,col=colors[i],magnitude=(small?2.6:3.9)*(1+.23*z)
   const strength=hover<0||hot||lit.has(i)?1:.72
   const alpha=fade*strength
   position(nodes[i],x,y,alpha,(.87+z*.12)*(1-.6*reveal))
   if(alpha>0){
    if(!active)targets.push({at:p,button:nodes[i]})
    c.globalAlpha=alpha
    trail(c,x,y,diameter*1.25,col,hot?.29:.083)
    // Branch nodes use the actual, newest room entries. Keep the light
    // count bounded. Search and the paged view expose the whole archive.
    const n=min(rooms[i].rows.length,small?14:32)
    const anchors:V[]=[]
    for(let j=0;j<n;j++){
     const record=rooms[i].rows[j]
     const theta=j*2.39996+sin(j*429.139+i)*.24+phase*.092*(i%2?-1:1)+i
     const extent=diameter*(.585+.488*sqrt((j+.53)/n))*(1+z*.045)
     const t:V=[x+cos(theta)*extent,y+sin(theta)*extent*.93,0]
     for(const [k,pillar] of points.entries()){
      if(k===i)continue
      const dx=t[0]-pillar[0],dy=t[1]-pillar[1],len=Math.hypot(dx,dy)
      if(len<diameter*.6&&len>0){
       t[0]=pillar[0]+diameter*.6*dx/len;t[1]=pillar[1]+diameter*.6*dy/len
      }
     }
     const radiusFromCore=Math.hypot(t[0]-CX,t[1]-CY)
     if(radiusFromCore>size*.977){
      t[0]=CX+(t[0]-CX)*size*.977/radiusFromCore;t[1]=CY+(t[1]-CY)*size*.977/radiusFromCore
     }
     if(Math.hypot(t[0]-x,t[1]-y)<diameter*.54||t[0]<5||t[0]>w-5||t[1]<(low?42:69)||t[1]>h-(low?42:68))continue
     const focus=detail===record
     let origin=p,dist=extent*.63
     for(const sparse of anchors){
      const d=Math.hypot(sparse[0]-t[0],sparse[1]-t[1])
      if(d<dist){origin=sparse;dist=d}
     }
     c.globalAlpha=alpha*(hot||hover<0?1:.48)
     beam(origin,t,col,hot?.82:.47,.16*sin(i+j*4.3))
     if(origin!==p)beam(p,t,col,.18,.21)
     const radius=(small?.93:1.48)+.49*sin(i+j*1.29)+.29*cos(time*2.9+j*3.2+i)
     if(focus||j===0||j%6===2)spark(t[0],t[1],col,focus?3.8:radius*1.21)
     else{
      trail(c,t[0],t[1],radius*5.6,col,.46)
      c.fillStyle='rgba('+col+',.94)';c.beginPath();c.arc(t[0],t[1],radius,0,tau);c.fill()
     }
     if(!active&&!small&&fine.matches)targets.push({at:t,button:nodes[i],row:record})
     anchors.push(t)
    }
   }
   if(i===lastSelected&&reveal>0){
    c.globalAlpha=sin(reveal*Math.PI)
    spark(x,y,col,magnitude*(2+3*reveal))
   }
  }
  c.globalAlpha=1
  spotlight.hidden=reveal<.28
  if(selected>=0&&reveal>.28){
   const alpha=clamp((reveal-.28)/.72)
   const col=colors[selected],p=points[selected]
   const ox=CX+(p[0]-CX)*(1-alpha),oy=CY+(p[1]-CY)*(1-alpha)
   c.globalAlpha=alpha
   trail(c,ox,oy,R*.88,col,.2)
   position(spotlight,ox,oy,alpha,.26+.74*alpha)
   const split=Math.ceil(records.length/2)
   for(const [i,b] of records.entries()){
    const side=i<split?-1:1
    const group=i<split?split:records.length-split
    const t=(i%split+.5)/group-.5
    const gap=small?w*(low?.307:.29):min(w*.314,490)
    const dx=side*gap*(1-(small?0:.36)*abs(t))
    const dy=t*min(h*(small?.68:.79),720)
    const x=ox+dx*alpha,y=oy+dy*alpha
    const a:V=[x-side*(small?w*.18:min(w*.095,124)),y,1]
    targets.push({at:a,button:b})
    const active=b.matches(':hover,:focus-visible')
    beam([ox,oy,1],a,col,active?.94:.53,side*.18)
    for(let k=-2;k<=2;k++)beam([ox,oy,1],a,col,.10,side*(.18+k*.028+.03*sin(time+k)))
    spark(a[0],a[1],col,active?3.9:2.4)
    position(b,x,y,alpha,.62+.38*alpha)
   }
  }
  c.globalAlpha=1;c.globalCompositeOperation='source-over'
 }
 return dismiss
}
const styles=`
dialog.cnMap{
 --metal:#ccd3da;--paper:#eef2f5;--dim:#bcc0c5;--glass:#302a285c;--rule:1px solid #e6edf436;
 position:fixed;inset:0;border:0;max-width:none;max-height:none;width:100vw;height:100vh;height:100dvh;
 background:radial-gradient(ellipse 65% 84% at 50% 47%,#211e1d 0%,#111114 57%,#09090b 95%);
 padding:0;margin:0;color:var(--paper);overflow:hidden;color-scheme:dark;
 font:430 14px/1.4 Geist,Inter,-apple-system,sans-serif;letter-spacing:-.01em
}
dialog.cnMap::backdrop{background:#08080a}
.cnMap *{box-sizing:border-box;min-width:0}
.cnMap [hidden]{display:none!important}
.cnMap button{cursor:pointer;appearance:none;border:none;background:none;padding:0;color:inherit;font:inherit;letter-spacing:inherit;display:flex;align-items:center;justify-content:center;text-align:center}
.cnMap button:focus-visible{outline:1px solid var(--metal);outline-offset:3px;border-radius:14px}
.cnSky,.cnField{position:absolute;inset:0;width:100%;height:100%;user-select:none;touch-action:none;overflow:hidden}
.cnSky{cursor:grab}
.cnSky:active{cursor:grabbing}
.cnMap .cnTop,.cnMap .cnFoot{
 position:absolute;left:max(env(safe-area-inset-left),3.2vw);right:max(env(safe-area-inset-right),3.2vw);
 display:flex;align-items:center;justify-content:space-between;pointer-events:none;gap:12px
}
.cnMap .cnTop{top:max(env(safe-area-inset-top),24px)}
.cnMap .cnFoot{bottom:max(env(safe-area-inset-bottom),24px)}
.cnMap .cnBrand,.cnMap .cnBack,.cnBtns,.cnNav,.cnPager,.cnLinks{display:flex;align-items:center;gap:12px}
.cnMap .cnBack{gap:7px;min-height:42px}
.cnMap .cnBrand{font-size:12px;letter-spacing:.32em;text-transform:uppercase}
.cnBrand svg{width:34px;height:34px}
.cnMap .cnHeading{position:absolute;left:50%;transform:translateX(-50%);text-align:center;width:46%;pointer-events:none}
.cnMap .cnHeading small{display:block;max-width:100%;white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
.cnMap .cnHeading h1{font:300 clamp(28px,4.2vh,54px)/1.15 Fraunces,Georgia,serif;letter-spacing:-.044em;color:var(--paper);margin:0 0 4px}
.cnMap small{color:var(--dim);font-weight:400;font-size:13px}
.cnMap .cnHint{font-size:13px;color:var(--dim);max-width:28vw}
.cnMap .cnNav,.cnMap .cnPager{pointer-events:auto;gap:2px}
.cnMap .cnPager:empty,.cnMap .cnLinks:empty{display:none}
.cnMap .cnPager:not(:empty),.cnMap .cnNav,.cnMap .cnBtns .cnIcon,.cnMap .cnBridge,.cnMap .cnSpot span,.cnMap .cnFind{
 background:linear-gradient(130deg,#fff1,transparent 60%),var(--glass);border:var(--rule);border-radius:30px;
 box-shadow:inset 1px 1px 1px #e9f0f718,0 10px 35px #07060644;-webkit-backdrop-filter:blur(30px);backdrop-filter:blur(30px)
}
.cnMap .cnIcon{flex:none;width:42px;height:42px;pointer-events:auto;border-radius:50%}
.cnMap .cnIcon:hover,.cnMap .cnBtns .cnIcon:hover,.cnMap .cnSpot:hover span,.cnMap .cnBridge:hover{background:#fff2;color:var(--metal)}
.cnMap .cnBack{pointer-events:auto;color:var(--metal)}
.cnMap .cnNode,.cnMap .cnSpot,.cnMap .cnRecord{position:absolute;top:0;left:0;touch-action:none;opacity:0;will-change:transform;text-shadow:0 1px 8px #000,0 0 20px #070606}
.cnMap button.cnNode{
 width:var(--orb-size);height:var(--orb-size);border-radius:50%;isolation:isolate;
 background:radial-gradient(ellipse 64% 48% at 29% 6%,#f0f6fc63,transparent 92%),
 radial-gradient(ellipse 70% 55% at 70% 97%,#d9e0e746,transparent 85%),
 radial-gradient(circle at 52% 46%,#161515db 22%,#292c2fae 72%,#8a9198);
 border:1px solid #e2e9f073;box-shadow:inset 0 1px 2px #edf4fba3,inset 0 -2px 4px #e1e8ef3d,0 8px 15px #06050a4d;
 transition:border-color .24s,box-shadow .24s
}
.cnMap .cnNode span{display:none}
.cnMap .cnNode img{width:122%;height:110%;max-width:none;flex:none;object-fit:contain;pointer-events:none;transition:transform .32s;filter:url(#orbitInk) brightness(1.22) drop-shadow(0 0 4px #ffe7ac40)}
.cnMap button.cnNode:is(:focus-visible,:hover){border-color:var(--metal);box-shadow:0 0 20px #c7ced569,inset 0 0 12px #e5ecf352}
.cnMap .cnNode[data-key=time] img{filter:url(#orbitInk) brightness(2.2) drop-shadow(0 0 5px #ffe7ac66)}
.cnMap .cnNode:is(:focus-visible,:hover) img{transform:scale(1.09)}
.cnMap button.cnRecord{
 background:linear-gradient(140deg,#ecf3f913,transparent 56%,#d9e0e713),#17171989;
 border:1px solid #e7eef532;box-shadow:inset 0 1px #e8eff616,0 8px 24px #0002;
 border-radius:24px;text-align:center;align-items:center;padding-block:11px;
}
.cnMap button.cnRecord.cnLeft{align-items:center;text-align:center}
.cnMap .cnRecord:hover strong{color:var(--metal)}
.cnMap button.cnRecord:is(:hover,:focus-visible){border-color:#c4cbd288;background-color:#332a25bb}
.cnMap .cnSpot{width:min(27vw,390px);flex-direction:column;gap:12px}
.cnMap .cnSpot img{width:100%;filter:url(#orbitInk) drop-shadow(0 0 14px #ffd59944);pointer-events:none}
.cnMap .cnSpot span{padding:11px 18px;color:var(--metal);font-size:14px}
.cnMap .cnRecord{width:min(19vw,248px);min-height:45px;flex-direction:column;gap:4px;text-align:left;align-items:flex-start;color:#f4f8fc;padding:6px 8px;border-radius:14px}
.cnMap .cnRecord strong{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-weight:480;font-size:clamp(15px,1.25vw,22px);letter-spacing:-.028em}
.cnMap .cnRecord.cnLeft{align-items:flex-end;text-align:right}
.cnMap .cnRecord small{font-size:12px;color:#ced4db;white-space:nowrap;max-width:100%;text-overflow:ellipsis;overflow:hidden}
.cnMap .cnLinks{position:absolute;left:50%;transform:translateX(-50%);bottom:max(13px,env(safe-area-inset-bottom));max-width:calc(100% - 520px);overflow:auto;scrollbar-width:none;gap:10px;padding:5px}
.cnMap .cnBridge{flex:none;flex-direction:column;align-items:start;gap:1px;padding:8px 18px;max-width:208px;text-align:left;border-radius:21px}
.cnMap .cnBridge small{font-size:11px;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cnMap .cnFoot:has(.cnPager:not(:empty)) .cnHint{display:none}
.cnMap .cnFind{position:absolute;top:max(88px,12vh);left:50%;transform:translateX(-50%);padding:8px 15px 12px 18px;width:min(490px,93vw);max-height:75%;display:flex;flex-direction:column;background-color:#191819ec;border-radius:23px}
.cnMap .cnInput{display:flex;align-items:center;gap:8px;flex:none}
.cnMap .cnSearch{flex:1;min-height:46px;font:inherit;font-size:16px;border:none;background:none;color:inherit;outline:none}
.cnMap .cnResults{overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
.cnMap .cnRow{gap:8px;width:100%;text-align:left;padding:13px 5px;border-top:var(--rule);justify-content:space-between;flex-wrap:wrap}
.cnMap .cnRow:hover,.cnMap .cnMore{color:var(--metal)}
.cnMap .cnMore{min-height:44px}
.cnMap :is(.cnRecord,.cnRow){overflow-wrap:anywhere}
@media(max-width:1020px){
 .cnMap .cnBrand span{display:none}

 .cnMap .cnLinks{max-width:calc(100% - 350px)}
 .cnMap.cnIn .cnHint{display:none}

}
@media(max-width:759px){
 .cnMap .cnHeading{width:52%;left:45%}
 .cnMap .cnHeading h1{font-size:26px}
 .cnMap .cnHeading small{display:block;font-size:11px;line-height:1.3}
 .cnMap .cnTop{top:max(16px,env(safe-area-inset-top))}
 .cnMap .cnBack span{display:none}
 .cnMap .cnBack,.cnMap .cnIcon{width:36px;height:36px}
 .cnMap .cnBtns{gap:4px}

 .cnMap button.cnRecord,.cnMap .cnRecord.cnLeft{padding-block:7px;width:34vw;max-width:225px;gap:1px;text-align:center;align-items:center}
 .cnMap .cnRecord strong{font-size:14px}
 .cnMap .cnRecord small{font-size:10px}
 .cnMap .cnSpot{width:21vw}
 .cnMap .cnSpot span{font-size:12px;padding:7px 8px;line-height:1.18;white-space:normal}
 .cnMap .cnHeading small{white-space:normal}
 .cnMap .cnSpot span{width:100%}
 .cnMap .cnFoot{bottom:max(13px,env(safe-area-inset-bottom))}
 .cnMap.cnIn .cnLinks{bottom:max(59px,calc(env(safe-area-inset-bottom) + 45px));max-width:96%}
 .cnMap .cnBridge{padding:7px 12px;font-size:12px;max-width:43vw}
 .cnMap .cnNav{margin-left:auto}
 .cnMap .cnHint{max-width:46vw}

}
@media(min-width:1021px){
 .cnMap .cnHeading{width:34%}
 .cnMap .cnRecord{padding:6px 15px}
}
@media(max-height:640px){

 .cnMap .cnHeading h1{font-size:23px}
 .cnMap .cnTop{top:9px}
 .cnMap .cnFoot{bottom:9px}
 .cnMap .cnLinks{bottom:4px}
 .cnMap .cnBrand span{display:none}
}
@media(max-height:540px){
 .cnMap .cnHeading small,.cnMap .cnHint,.cnMap .cnLinks{display:none}
 .cnMap .cnBtns,.cnMap .cnNav{gap:2px;margin-left:auto}
 .cnMap .cnIcon{height:32px;width:32px}
 .cnMap button.cnRecord{max-width:25vw;padding-block:4px}

}
@media(prefers-reduced-motion:reduce){.cnMap *{transition:none!important}}
`
