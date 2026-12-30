import {names} from './roomData.js'
import {boards,saveLayout,restoreLayout,parseCards,summary,cardData,saveCard,linkedCard} from './boardData.js'
import {stopVoice} from './companion.js'
import {symbol,voiceSession,words} from './contentControls.js'

const make=(parent,tag,cls='',text)=>{
 const el=document.createElement(tag)
 if(cls)el.className=cls
 if(text!=null)el.textContent=text
 parent.append(el)
 return el
}
const press=(parent,label,fn,cls='')=>{
 const b=make(parent,'button',cls,label);b.type='button';b.onclick=fn;return b
}
const short=(s,n=54)=>s.length>n?s.slice(0,n-1)+'…':s
const pillar=t=>names[t.n]||'Choose pillar'
const caption=t=>t.person?t.person.name:t.text
const compactWords=text=>text.toLowerCase().match(/[\p{L}\p{N}]+/gu)||[]
const time=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})
const xGap=254,yGap=148
export function ideaBoard(ctx,initial='',consumed=false){
 if(document.querySelector('#ideaBoard[open]'))return
 stopVoice()
 const modal=make(document.body,'dialog','boardDesk')
 modal.id='ideaBoard';modal.setAttribute('aria-label','Conversation board')
 const marks=window.pictures?.signatures||JSON.parse(document.getElementById('marks')?.content.textContent||'[]')
 const atmosphere=make(modal,'div','ibAtmosphere')
 atmosphere.setAttribute('aria-hidden','true')
 // Stationary at the horizon as the board pans. Keep the SVG out of the
 // draggable canvas so it never intercepts input or scales with the text.
 atmosphere.innerHTML='<svg viewBox="0 0 1200 420" preserveAspectRatio="none" fill="none" stroke="currentColor" stroke-width=".85">'+
   Array.from({length:34},(_,i)=>'<path d="M -20 '+(162+i*4)+' C 250 '+(298+i*6)+' 271 '+(44+i*4)+' 545 '+(151+i*4)+' S 900 '+(275-i*6)+' 1220 '+(52+i*7)+'"/>').join('')+'</svg>'
 const top=make(modal,'div','ibHead')
 symbol(press(top,'',()=>leave(),'ibClose'),'close','Close board')
 const heading=make(top,'div','ibName')
 make(heading,'h2','','Conversation board')
 const history=make(heading,'select','ibHistory')
 history.setAttribute('aria-label','Open a saved board')
 const grid=make(modal,'div','ibGrid')
 const viewport=make(grid,'div','ibViewport')
 const sourceBox=make(grid,'div','ibSource')
 const source=make(sourceBox,'textarea','tbSource')
 source.setAttribute('aria-label','In your words')
 source.placeholder='Tell me what’s on your mind…'
 source.rows=2;source.maxLength=18000
 const mic=symbol(press(sourceBox,'',null,'ibSpeak voiceInput'),'mic','Speak to the board')
 const tools=make(top,'div','ibTools')
 const count=make(tools,'span','ibCount')
 const undo=press(tools,'Undo remove',undoRemove)
 const plus=press(tools,'＋ Card',()=>{
   if(restored){restored=false;source.value='';status('Add another thought to this board.');source.focus();return}
   add()
 })
 const fit=symbol(press(tools,'Arrange',arrange),'layout','Arrange cards')
 const zooms=make(tools,'div','ibZoom')
 const minus=press(tools,'−',()=>zoom(.85))
 const scale=press(tools,'100%',()=>zoom(1/factor))
 const more=press(tools,'＋',()=>zoom(1.18))
 minus.setAttribute('aria-label','Zoom out');more.setAttribute('aria-label','Zoom in');scale.setAttribute('aria-label','Reset zoom')
 zooms.append(minus,scale,more)
 symbol(press(zooms,'',()=>fitAll()),'fit','Fit all cards')
 const stage=make(viewport,'div','ibStage')
 const pad=make(stage,'div','ibPad')
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
 pad.append(svg)
 const origin=make(pad,'div','ibOrigin','My thoughts')
 const seal=document.createElementNS(svg.namespaceURI,'svg')
 seal.setAttribute('viewBox','0 0 48 48');seal.setAttribute('aria-hidden','true')
 seal.innerHTML=Array.from({length:12},(_,i)=>'<ellipse cx="24" cy="24" rx="10" ry="21.4" transform="rotate('+i*15+' 24 24)"/>').join('')
 const side=make(grid,'section','ibEdit')
 const foot=make(grid,'div','ibFoot')
 const msg=make(foot,'div','tbStatus');msg.setAttribute('role','status')
 const save=press(foot,'Save board',()=>submit(),'ibSave');save.dataset.tb='save'
 const day=ctx.today(),phone=matchMedia('(max-width: 740px)')
 const defaultPillar=names.findIndex(n=>n.toLowerCase()===ctx.room)
 let factor=1,cards=[],selected=null,trash=[],serial=0,busy=false,dirty=false,restored=false,loading=false
 let boardId=crypto.randomUUID(),changed=false,gesture,session=0,voiceBase='',recording=false
 let selectedBoard='',modified=false,interim=false,beforeSpeech,voiceNote=''
 const speech=voiceSession(mic,{
   available:()=>live()&&!loading&&!busy&&!restored&&!committed(),
   start(){recording=true;beforeSpeech=selected?.uid;voiceBase=source.value.trim();status(voiceNote);voiceNote=''},
   partial(text){
     if(!live())return
     if(mic.textContent==='Stop'&&!command(text)){interim=true;append(text)}
     status('Listening · '+text)
   },
   accept(text){
     if(interim){interim=false;append('')}
     const action=command(text)
     if(action?.save){
       if(!pool().length){voiceNote='Add a thought before saving.';return}
       const missing=pool().find(t=>t.n<0&&!t.saved)
       if(missing){focusCard(missing);voiceNote='Say “Move this card to” and the pillar name.';return}
       speech.stop();void submit(action.open);return false
     }
     if(action?.target){
       const t=resolveCard(action.target)
       if(!t){voiceNote='Say a card number, like “Select card two”.';return}
       focusCard(t)
       if(action.move){
         const n=names.findIndex(p=>p.toLowerCase()===action.move)
         if(n<0||t.saved){voiceNote=t.saved?'A saved record stays in its room.':'Which pillar should it go to?';return}
         const folder=side.querySelector('[data-key=folder]')
         folder.value=String(n)
         folder.dispatchEvent(new Event('input'))
         voiceNote='Moved to '+pillar(t)+'. Say “Save board” to file it.'
       }
       return
     }
     if(action==='arrange'){arrange();fitAll()}
     else if(action==='fit')fitAll()
     else if(action==='undo')undoRemove()
     else append(text)
   },
   ended(reason){
     recording=false
     if(interim){interim=false;append('')}
     if(live())status(reason)
   }
 })
 const pool=()=>cards.filter(t=>!t.removed)
 const committed=()=>cards.some(t=>t.justSaved)
 const live=()=>modal.open&&modal.isConnected&&(!ctx.valid||ctx.valid())
 const shut=()=>{session++;speech.stop();resize.disconnect();modal.close();modal.remove()}
 function leave(){
   if(busy||loading)return
   if(dirty&&!confirm('Discard your unsaved board changes? Items already saved in rooms will stay there.'))return
   shut()
 }
 modal.oncancel=e=>{e.preventDefault();leave()}
 modal.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation()})
 let layouts=[],revision=0
 async function fillHistory(){
   const request=++revision
   try{
     const entries=await boards(ctx.connected)
     if(!live()||request!==revision)return
     layouts=entries
     history.replaceChildren(new Option('New board',''))
     for(const group of layouts){
       const labels=[...new Set(group.nodes.map(n=>names[n.n]))]
       history.add(new Option(time.format(group.at)+' · '+labels.join(', '),group.id))
     }
   }catch{if(live())msg.textContent='Saved boards are unavailable. Reopen the board to retry.'}
   history.value=selectedBoard
 }
 history.onchange=async()=>{
   const next=history.value
   if(dirty&&!confirm('Leave this board and discard unsaved changes?')){history.value=selectedBoard;return}
   speech.stop()
   loading=true;status('Opening…')
   try{
     const entry=next?layouts.find(b=>b.id===next):null
     if(next&&!entry)throw Error('That board is unavailable.')
     const loaded=entry?await restoreLayout(entry,ctx):[]
     if(!live())return
     cards=loaded;selected=cards[0]||null;trash=[];selectedBoard=next;boardId=next||crypto.randomUUID()
     serial=Math.max(0,...cards.map(c=>c.uid))
     source.value='';dirty=modified=false;restored=!!next
     viewport.scrollTo(0,0)
     loading=false;draw();if(!restored)source.focus()
   }catch(e){loading=false;history.value=selectedBoard;status(e.message)}
 }
 function status(message){
   const list=pool(),pending=list.filter(t=>!t.saved)
   const total=new Set(list.map(t=>t.n).filter(n=>n>=0)).size
   count.textContent=list.length?list.length+' card'+(list.length===1?'':'s')+' · '+total+(total===1?' pillar':' pillars'):'Live map'
   sourceBox.hidden=restored
   source.readOnly=busy||loading||recording||committed()
   undo.hidden=!trash.length||restored||committed()
   undo.disabled=history.disabled=plus.disabled=busy||loading||recording
   plus.hidden=committed()
   plus.textContent=restored?'Add thoughts':'Card'
   symbol(plus,'add',restored?'Add thoughts':'Add card')
   mic.disabled=busy||loading||committed()
   fit.disabled=!list.length||busy||loading||recording
   viewport.inert=side.inert=busy||loading||recording
   save.disabled=busy||loading||interim||!list.length||restored&&!dirty
   save.textContent=busy?'Saving…':restored?dirty?'Save layout':'Saved':pending.length?'Save '+pending.length+' card'+(pending.length===1?'':'s'):'Save board'
   modal.classList.toggle('empty',!list.length)
   msg.textContent=message||(recording?'Listening · Say “Save board” or “Stop listening”.':restored?'Select a card to see its record.':list.length?'Review where each card will go.':'Ideas stay here until you save.')
 }
 function placement(t,index){
   const cols=viewport.clientWidth>=758?3:2
   if(t.x==null){
     let i=index
     const margin=Math.max(22,(viewport.clientWidth/factor-(cols*xGap-24))/2)
     do{t.x=margin+(i%cols)*xGap;t.y=110+Math.floor(i/cols)*yGap;i++}
     while(pool().some(o=>o!==t&&Math.abs(o.x-t.x)<230&&Math.abs(o.y-t.y)<114))
   }
 }
 function arrange(){
   const rows=pool()
   for(const t of rows)t.x=t.y=null
   rows.forEach(placement)
   viewport.scrollTo(0,0);dirty=true;draw()
 }
 function fitAll(){
   const list=pool()
   if(!list.length)return
   factor=Math.max(.25,Math.min(1.15,viewport.clientWidth/Math.max(...list.map(c=>c.x+252)),viewport.clientHeight/Math.max(...list.map(c=>c.y+138))))
   viewport.scrollTo(0,0);layout()
 }
 function zoom(ratio){
   const old=factor
   factor=Math.max(.25,Math.min(1.8,old*ratio))
   layout()
   viewport.scrollLeft=(viewport.scrollLeft+viewport.clientWidth/2)*factor/old-viewport.clientWidth/2
   viewport.scrollTop=(viewport.scrollTop+viewport.clientHeight/2)*factor/old-viewport.clientHeight/2
 }
 function layout(){
   const list=pool()
   const width=Math.max(viewport.clientWidth/factor,520,...list.map(t=>t.x+254))
   const height=Math.max(viewport.clientHeight/factor,...list.map(t=>t.y+142))
   pad.style.width=width+'px';pad.style.height=height+'px';pad.style.transform='scale('+factor+')'
   stage.style.width=width*factor+'px';stage.style.height=height*factor+'px'
   svg.setAttribute('viewBox','0 0 '+width+' '+height)
   const center=Math.min(width/2,Math.max(260,viewport.clientWidth/2/factor))
   origin.style.left=center+'px'
   scale.textContent=Math.round(factor*100)+'%'
   svg.replaceChildren()
   for(const t of list){
     const parent=list.find(c=>c.uid===t.parent)
     const x=parent?parent.x+115:center,y=parent?parent.y+58:54,x2=t.x+115,y2=t.y+56
     const path=document.createElementNS(svg.namespaceURI,'path')
     path.setAttribute('d','M'+x+','+y+' C'+x+','+(y+y2)/2+' '+x2+','+(y+y2)/2+' '+x2+','+y2)
     // Route the longer branches through the gutters between rows.
     if(!parent&&y2>250&&t.x>=22){
       const rail=t.x-12,join=t.y-15
       path.setAttribute('d','M'+x+','+y+' C'+x+',90 '+rail+',65 '+rail+',104 V'+(join-10)+' Q'+rail+','+join+' '+(rail+10)+','+join+' H'+(x2-10)+' Q'+x2+','+join+' '+x2+','+(join+10)+' V'+y2)
     }
     if(t===selected||parent===selected)path.classList.add('active')
     svg.append(path)
   }
 }
 function updateCard(t){
   const b=t.button
   b.style.left=t.x+'px';b.style.top=t.y+'px'
   b.dataset.pillar=t.n
   const badge=b.querySelector('img')
   badge.hidden=!marks[t.n]
   if(!badge.hidden&&badge.getAttribute('src')!==marks[t.n])badge.src=marks[t.n]
   b.setAttribute('aria-pressed',t===selected?'true':'false')
   b.querySelector('span').textContent=pillar(t)
   b.querySelector('span').dataset.index=String(pool().indexOf(t)+1)
   b.querySelector('b').textContent=caption(t)||'Untitled'
   b.querySelector('small').textContent=t.saved?t.record?'Saved  ↗':'Unavailable':t.person?summary(t).slice(t.person.name.length).replace(/^ · /,'')||'Contact':'Draft'
 }
 function choose(t){
   if(!live())return
   selected=t;pool().forEach(updateCard);layout();editor();status()
 }
 function drag(e,t,button){
   if(e.button!==0||busy||loading)return
   const startX=e.clientX,startY=e.clientY
   const left=t?t.x:viewport.scrollLeft,top=t?t.y:viewport.scrollTop
   const original=[left,top]
   gesture={t,button,id:e.pointerId}
   button.setPointerCapture(e.pointerId)
   let moved=false
   button.onpointermove=ev=>{
     if(!gesture||gesture.id!==ev.pointerId)return
     const dx=ev.clientX-startX,dy=ev.clientY-startY
     if(!moved&&Math.hypot(dx,dy)<5)return
     moved=true
     if(!t){viewport.scrollTo(left-dx,top-dy);return}
     t.x=Math.max(6,left+dx/factor);t.y=Math.max(80,top+dy/factor)
     updateCard(t);layout()
   }
   button.onlostpointercapture=()=>{
     button.onpointermove=null;gesture=null
     if(!t||!moved)return
     if(pool().some(o=>o!==t&&Math.abs(o.x-t.x)<234&&Math.abs(o.y-t.y)<118)){
       const [x,y]=original;t.x=x;t.y=y
       status('Choose an open space for this card.')
     }else dirty=true
     choose(t)
   }
 }
 viewport.onpointerdown=e=>{if(!e.target.closest('button'))drag(e,null,viewport)}
 function draw(note){
   for(const el of pad.querySelectorAll('.ibCard'))el.remove()
   const list=pool()
   if(!list.includes(selected))selected=list[0]||null
   list.forEach((t,i)=>{
     placement(t,i)
     const b=t.button=press(pad,'',()=>choose(t),'ibCard')
     make(b,'img','ibMark').alt=''
     make(b,'span');make(b,'b');make(b,'small')
     b.onpointerdown=e=>drag(e,t,b)
     updateCard(t)
   })
   origin.textContent=list.length?'My thoughts':'Speak or type to start'
   origin.prepend(seal)
   origin.hidden=!list.length
   layout();editor();status(note)
 }
 function read(){
   // Grow with the first lines. Keep the canvas visible during longer turns.
   source.style.height='auto'
   const limit=phone.matches?42:84
   source.style.height=Math.min(limit,Math.max(42,source.scrollHeight))+'px'
   const saved=cards.filter(t=>t.saved)
   const previous=cards.filter(t=>!t.saved)
   const next=parseCards(source.value,day,ctx.room)
   cards=next.map((t,i)=>{
     const o=previous.find(c=>c.key===t.key)
     if(o?.edited||o?.removed)return o
     const fallback=o||previous[i]
     const prior=fallback&&!fallback.edited&&!fallback.removed&&!next.some(p=>p!==t&&p.key===fallback.key)?fallback:null
     return {...t,uid:prior?.uid||++serial,x:prior?.x,y:prior?.y,parent:prior?prior.parent:saved[0]?.uid}
   })
   for(const old of previous)if(old.edited&&!old.removed&&!cards.includes(old))cards.push(old)
   cards.unshift(...saved)
   const people=pool().filter(t=>t.n===4&&t.person?.name)
   for(const t of pool()){
     if(t.person||t.saved||t.parent!==undefined)continue
     const words=compactWords(t.text)
     const matches=people.filter(c=>words.includes(compactWords(c.person.name)[0]))
     if(matches.length===1)t.parent=matches[0].uid
   }
   selected=pool().find(t=>t.uid===selected?.uid)||pool().at(-1)
   dirty=!!source.value.trim()||pool().some(c=>!c.saved)
   draw()
 }
 source.oninput=read
 function add(){
   const t={uid:++serial,key:'manual-'+serial,text:'',n:defaultPillar,edited:true,parent:selected?.uid}
   cards.push(t);selected=t;dirty=true;draw()
   t.button.scrollIntoView({block:'nearest',inline:'nearest'});side.querySelector('textarea')?.focus()
 }
 function undoRemove(){
   const t=trash.pop()
   if(!t)return
   t.removed=false;selected=t;if(!cards.includes(t))cards.push(t)
   dirty=true;draw()
 }
 function editor(){
   side.replaceChildren()
   const t=selected
   if(!t){
     make(side,'h3','','Start with a thought')
     make(side,'p','','Speak or type below. I’ll separate your ideas into cards and suggest a room for each one.')
     make(side,'p','','Drag cards to arrange them. Choose a card to edit it or connect it to another.')
     if(ctx.room&&!source.value)make(side,'p','','Unassigned ideas start in '+names[defaultPillar]+'.')
     if(!ctx.connected&&!restored&&!source.value)press(side,'Try an example',()=>{
       source.value='Nina is my friend. Her birthday is 4 April. She loves laksa. I slept 7 hours. I want to learn French.'
       read()
     })
     return
   }
   make(side,'h3','',t.saved?pillar(t):t.person?'Contact details':'Card details')
   const field=(label,k,val,update,options,limit=320)=>{
     const block=make(side,'label','',label)
     const el=make(block,options?'select':k==='text'?'textarea':'input')
     el.dataset.key=k
     if(options)for(const [id,v] of options)el.add(new Option(v,id))
     else el.maxLength=limit
     el.value=val??''
     el.oninput=()=>{dirty=true;update(el.value);updateCard(t);layout();status()}
     return el
   }
   if(t.saved){
     make(side,'p','',caption(t))
     if(t.record)press(side,'Open in '+pillar(t)+'  ↗',()=>{
       if(dirty&&!confirm('Leave your layout changes unsaved?'))return
       shut();ctx.visit(names[t.n].toLowerCase(),t.record)
     })
   }else{
     field('Save to','folder',t.n,value=>{
       t.edited=true;t.n=+value
       if(t.person&&t.n!==4){t.text=summary(t);delete t.person}
       editor()
     },[[-1,'Choose a pillar'],...names.map((v,n)=>[n,v])])
     if(t.n===4)field('Record type','type',t.person?'contact':'note',type=>{
       t.edited=true
       if(type==='note'){t.text=summary(t);delete t.person}
       else t.person={name:t.text}
       editor()
     },[['contact','Person'],['note','Note']])
     if(t.person){
       for(const [k,label] of [['name','Name'],['category','Group'],['birthday','Birthday'],['dish','Favourite dish'],['introducedBy','Introduced by'],['notes','Notes']])
         field(label,k,t.person[k],v=>{t.edited=true;t.person[k]=v})
     }else field('Note','text',t.text,v=>{t.edited=true;t.text=v},null,15500)
   }
   const others=pool().filter(c=>c!==t)
   if(others.length)field('Connect to','parent',t.parent||'',v=>t.parent=Number(v)||null,
     [['','My thoughts'],...others.map(o=>[o.uid,short(caption(o))||'Untitled'])])
   if(!t.saved)press(side,'Remove card',()=>{
     trash.push(t);t.removed=true;dirty=true;draw()
   },'ibRemove')
 }
 function command(text){
   const s=words(text)
   const save=s.match(/^save (?:my |this |the )?board(?: and (?:show|open)(?: me)?(?: my| the)? (\w+))?$/)
   if(save&&(!save[1]||names.some(n=>n.toLowerCase()===save[1])))return {save:true,open:save[1]}
   const move=s.match(/^move (this(?: card)?|it|(?:the )?(?:first|second|third|last) card|card \w+) (?:to|into) (\w+)$/)
   if(move)return {target:move[1],move:move[2]}
   const select=s.match(/^(?:show|select|review) (card \w+|(?:the )?(?:first|second|third|last) card)$/)
   if(select)return {target:select[1]}
   if(/^arrange(?: (?:the )?cards)?$/.test(s))return 'arrange'
   if(/^fit (?:all|all cards|to screen)$/.test(s))return 'fit'
   if(/^undo (?:remove|removal)$/.test(s))return 'undo'
   if(/^(?:stop listening|microphone off|stop dictation)$/.test(s))return 'stop'
 }
 function resolveCard(label){
   const list=pool()
   if(/^(?:this|it)/.test(label))return selected
   if(label.includes('last'))return list.at(-1)
   const number=label.replace(/^(?:the |card )| card$/g,'')
   const ordinal={first:1,second:2,third:3}[number]
   return list[(Number(number)||ordinal||'one two three four five six seven eight nine ten eleven twelve'.split(' ').indexOf(number)+1)-1]
 }
 function focusCard(card){
   if(card!==selected)choose(card)
   card.button.scrollIntoView({block:'nearest',inline:'nearest'})
   side.scrollTop=0
 }
 function append(text){
   source.value=[voiceBase,text].filter(Boolean).join('\n')
   source.scrollTop=source.scrollHeight
   read()
   const target=text?pool().at(-1):pool().find(t=>t.uid===beforeSpeech)
   if(target)focusCard(target)
 }
 async function submit(open){
   if(busy||loading||interim)return
   speech.stop()
   const list=pool()
   let current,destination
   busy=true;status()
   try{
     if(!list.length)return
     const data=new Map()
     for(const card of list)if(!card.saved){
       current=card;data.set(card,cardData(card,day))
     }
     for(const [card,row] of data){
       current=card
       card.record=await saveCard(row,ctx);card.saved=true;card.justSaved=true;changed=true
       if(!live())return
       updateCard(card)
     }
     current=null
     await saveLayout(boardId,list,ctx.connected)
     if(!live())return
     cards=list;trash=[]
     for(const t of cards){
       delete t.justSaved
       Object.assign(t,linkedCard(t.n,t.record));delete t.person
     }
     selectedBoard=boardId;restored=true;dirty=false;fillHistory()
     if(consumed&&!modified)ctx.clearSource?.()
     modified=true
     const candidates=open?list.filter(t=>names[t.n].toLowerCase()===open&&t.record):[]
     if(candidates.length===1&&open!=='finance')destination=candidates[0]
     busy=false;draw('Board saved. Choose a card to open its record.')
   }catch(e){
     busy=false
     if(current)selected=current
     draw((committed()?'Saved cards are kept. ':'')+(e.message||'Couldn’t save. Try again.'))
   }finally{
     busy=false
     if(changed){
       changed=false
       try{await ctx.refresh?.()}catch{if(live())status('Saved. Reopen your room to refresh its records.')}
     }
   }
   if(destination&&live()){shut();ctx.visit(open,destination.record)}
 }
 const resize=new ResizeObserver(()=>{if(live())layout()})
 resize.observe(viewport)
 modal.showModal();fillHistory()
 if(phone.matches)factor=Math.min(.83,viewport.clientWidth/520)
 if(ctx.anchor&&defaultPillar>=0)cards.push({uid:++serial,...linkedCard(defaultPillar,ctx.anchor)})
 source.value=initial;read()
 if(ctx.speaking)speech.toggle()
 else if(!phone.matches)source.focus({preventScroll:true})
 return shut
}
