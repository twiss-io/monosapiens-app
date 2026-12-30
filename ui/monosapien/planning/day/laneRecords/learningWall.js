// The wall is one viewport into the existing archive. No second copy of a
// learning record is written here, and mounted frames keep their record IDs.
const dateLabel=new Intl.DateTimeFormat('en-GB',{month:'short',year:'numeric',timeZone:'UTC'})
const kinds={book:'Book',course:'Course',certificate:'Certificate',practice:'Practice'}
const tags={book:'Book',course:'Course',certificate:'Certificate',practice:'Skill'}
const shortDate=s=>dateLabel.format(new Date(s+'T12:00:00Z'))
const fold=text=>String(text||'').normalize('NFKC').trim().toLowerCase()
const blank=()=>({year:'',quarter:'',query:'',skill:''})
const join=(...parts)=>parts.filter(Boolean).join(' · ')
const $=id=>document.getElementById(id)
const paths={
  back:'M14.5 5 7.5 12l7 7',
  next:'M9.5 5l7 7-7 7',
  search:'M20 20l-5-5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
  plus:'M12 4v16M4 12h16',
  close:'M6 6l12 12M6 18 18 6',
  insights:'M5 19v-5M12 19V5M19 19V9',
  wall:'M3 5h18v14H3zM8 5v14M16 5v14'
}
function element(tag,parent,cls,text){
  const node=document.createElement(tag)
  if(cls)node.className=cls
  if(text)node.textContent=text
  parent.append(node)
  return node
}
function action(parent,name,icon,fn){
  const b=element('button',parent,'lwAction')
  b.type='button'
  b.setAttribute('aria-label',name)
  b.title=name
  if(icon)b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[icon]+'"/></svg>'
  b.onclick=fn
  return b
}
function picker(parent,label){
  const group=element('label',parent,null,label)
  const select=element('select',group)
  select.setAttribute('aria-label',label)
  return select
}
function options(select,all,list,value){
  select.replaceChildren(new Option(all,''))
  for(const [k,v] of list)select.add(new Option(v,k))
  select.value=value
}

// The ID and date are present even in a thin vault index. Read skill and
// source labels only while the finder is open; never pull a photo to filter.
export function onWall(row,filter){
  return (!filter.year||row.date.startsWith(filter.year))&&
    (!filter.quarter||Math.ceil(+row.date.slice(5,7)/3)===+filter.quarter)&&
    (!filter.skill||fold(row.skill)===fold(filter.skill))&&
    (!filter.query||fold(filter.query).split(/\s+/).every(word=>fold(join(row.title,row.kind,row.skill,row.issuer,row.date)).includes(word)))
}

export function learningWall({nav,entries,readText,select,add,change}){
  const body=document.body
  const header=$('expandDesk').closest('header')
  const tools=$('expandDesk').closest('nav')
  const oldTitle=$('expandDesk').title
  const modes=element('div',header,'lwViews')
  modes.setAttribute('role','group');modes.setAttribute('aria-label','Learning view')
  const view=action(modes,'Gallery','wall',()=>insights(false))
  const lens=action(modes,'Insights','insights',()=>insights(true))
  element('span',view,null,'Gallery')
  const dashboardLabel=element('span',lens,null,'Dashboard')
  dashboardLabel.id='learningDashboardLabel'
  lens.setAttribute('aria-labelledby',dashboardLabel.id)
  lens.title='Open the dashboard'
  const back=action(header,'Back to all rooms','back',()=>$('walk').click())
  back.id='lwReturn'
  const find=action(tools,'Find and filter learning','search',openFinder)
  find.id='lwSearch'
  find.setAttribute('aria-haspopup','dialog')
  tools.insertBefore(find,$('expandDesk'))
  const plus=action(tools,'Add learning','plus',add)
  plus.id='lwNew'
  element('span',plus,null,'Add learning')
  tools.insertBefore(plus,$('home'))
  const rail=element('div',body,'lwRail')
  rail.setAttribute('role','group')
  rail.setAttribute('aria-label','Browse the gallery')
  const prev=action(rail,'Previous frame','back',()=>step(-1))
  const title=action(rail,'Open frame',null,()=>select(index))
  title.classList.add('lwLabel')
  const label=element('strong',title)
  const meta=element('span',title)
  const next=action(rail,'Next frame','next',()=>step(1))
  const dots=element('div',rail,'lwTrack')
  dots.setAttribute('aria-hidden','true')
  const badge=element('div',body,'lwBadge')
  const edit=action(badge,'Edit gallery filters',null,openFinder)
  action(badge,'Clear gallery filters','close',()=>apply(blank()))
  const frameOrder=nav.wall.pages.map(page=>page.userData)
    .sort((a,b)=>a.angle-b.angle).map(p=>p.index)
  // Start with the frame opposite the entrance and follow the physical wall.
  const order=frameOrder.slice(frameOrder.indexOf(0)).concat(frameOrder.slice(0,frameOrder.indexOf(0)))
  let active=false,visible=false,busy=false,inspecting=false,state=blank()
  let wall=[],index=0,page=0,pages=1,total=0,version=0
  const summary=new Map()
  let ready=false
  function current(){return wall[index]||null}
  function record(row){
    const info=summary.get(row.id)
    return info?{...row,skill:info.skill,issuer:info.issuer}:row
  }
  function remember(row){
    if(row)summary.set(row.id,{skill:row.skill||'',issuer:row.issuer||''})
  }
  const filtered=()=>Object.values(state).some(Boolean)
  function updateBadge(){
    const text=join(state.quarter&&'Q'+state.quarter,state.year,state.skill,state.query)
    find.setAttribute('aria-label',text?'Filter learning · '+text:'Find and filter learning')
    find.classList.toggle('lwChosen',!!text)
    badge.hidden=!text
    edit.textContent=text
    edit.title='Filter · '+text
  }
  function insights(on){
    inspecting=!!on
    body.classList.toggle('learningInsights',inspecting&&active)
    view.setAttribute('aria-pressed',String(!inspecting))
    lens.setAttribute('aria-pressed',String(inspecting))
    nav.emit()
  }
  function show(on,year='',quarter=''){
    active=on||nav.place==='learning'
    visible=on
    body.classList.toggle('learningWallActive',active)
    body.classList.toggle('learningWallMoving',active&&!on)
    $('expandDesk').title=active?'Open all learning records':oldTitle
    if(!active){
      if(finder.open)finder.close()
      if(inspecting)insights(false)
      return
    }
    state.year=year;state.quarter=quarter
    updateBadge()
    if(!on)return
    if(!view.hasAttribute('aria-pressed'))insights(false)
    if(ready&&!busy)align()
    paint()
  }
  function indices(){
    // On an empty wall one invitation is enough. A free slot is always
    // interactable directly and the + button is available at any time.
    return order.filter(i=>wall[i])
  }
  function align(){
    const near=nav.nearestFrame()
    if(near!==index){index=near;paint()}
  }
  function paint(){
    if(!visible)return
    const r=current(),slots=indices(),pos=slots.indexOf(index)
    const count=slots.length
    const place=pages>1?'Wall '+(page+1)+' / '+pages:''
    const vacant=ready&&!total
    const hasFilter=filtered()
    let name,caption
    if(!ready||busy){
      name='Opening gallery…';caption=''
    }else if(r){
      name=r.title
      caption=join(r.skill||tags[r.kind],shortDate(r.date),place||((pos+1)+' of '+count))
    }else if(vacant&&hasFilter){
      name='No matching pieces';caption='Change filters'
    }else if(vacant){
      name='Hang your first piece';caption='A certificate, book, course or skill'
    }else if(index<0){
      name='Return to your collection';caption=place||total+' pieces'
    }else{
      name='Empty frame';caption='Add a '+kinds[nav.wall.pages[index].userData.kind].toLowerCase()
    }
    label.textContent=name
    meta.textContent=caption
    title.title=join(name,caption)
    title.setAttribute('aria-label',title.title)
    title.disabled=!ready||busy
    title.onclick=()=>vacant?(hasFilter?openFinder():add()):index<0?focus(slots[0]):select(index)
    prev.hidden=next.hidden=total===0||total===1&&!!r
    prev.disabled=next.disabled=busy
    dots.replaceChildren()
    if(count>1)for(const i of slots)element('i',dots,i===index?'lwHere':'')
    rail.setAttribute('aria-busy',String(busy||!ready))
  }
  function sync({wall:slots,pageNumber,pages:n,resolved,focus:target}){
    ready=true
    wall=slots.map((r,i)=>{
      if(!r)return null
      const found=resolved[i]
      if(found&&('skill' in found||'issuer' in found))remember(found)
      return record(r)
    })
    page=pageNumber;pages=n
    const at=target?wall.findIndex(r=>r?.id===target):-1
    if(at>=0)index=at
    else if(active)index=nav.nearestFrame()
    updateBadge();paint()
  }
  function filter(rows,focus){
    if(focus&&rows.some(r=>r.id===focus&&!onWall(record(r),state))){
      state.query=state.skill=''
    }
    const subset=rows.filter(r=>onWall(record(r),state))
    total=subset.length
    return subset
  }
  function focus(i){
    if(!Number.isInteger(i)||i<0||!visible)return
    index=i
    nav.frameSlide(index)
    paint()
  }
  async function load(nextPage,dest){
    const id=++version
    busy=true;paint()
    try{
      await change(state.year,state.quarter,nextPage)
      if(!visible||id!==version)return
      const slots=indices()
      const at=typeof dest==='string'?wall.findIndex(r=>r?.id===dest):dest<0?slots.at(-1):slots[0]
      if(at>=0)focus(at)
      else if(total===0)focus(0)
    }finally{if(id===version){busy=false;paint()}}
  }
  function step(dir){
    if(!visible||!ready||busy||!total||inspecting)return
    const slots=indices()
    const i=slots.indexOf(index)
    if(i<0)return focus(dir<0?slots.at(-1):slots[0])
    if(slots[i+dir]!==undefined)return focus(slots[i+dir])
    if(pages===1)return focus(dir<0?slots.at(-1):slots[0])
    return load((page+dir+pages)%pages,dir)
  }
  function apply(next,dest){
    if(finder.open)finder.close()
    state={...next}
    insights(false);updateBadge()
    const at=dest?entries().filter(r=>onWall(record(r),state)).findIndex(r=>r.id===dest):-1
    return load(at<0?0:Math.floor(at/9),dest||1)
  }
  function goto(id){
    const target=entries().find(r=>r.id===id)
    if(!target)return false
    return apply(onWall(record(target),state)?state:blank(),id)
  }
  const finder=element('dialog',body,'lwFinder')
  finder.id='lwFilter'
  finder.setAttribute('aria-label','Find in Learning')
  const form=element('form',finder)
  const head=element('div',form,'lwHead')
  element('strong',head,null,'Find in Learning')
  action(head,'Close filters','close',()=>finder.close())
  const search=element('input',form)
  search.type='search';search.placeholder='Title, skill or source';search.maxLength=160
  search.setAttribute('aria-label',search.placeholder)
  const row=element('div',form,'lwFields')
  const year=picker(row,'Year'),quarter=picker(row,'Quarter'),skill=picker(row,'Skill')
  const report=element('div',form,'lwCount')
  report.setAttribute('role','status')
  const choices=element('div',form,'lwResults')
  const footer=element('div',form,'lwApply')
  const archive=action(footer,'Open collection',null,()=>{finder.close();$('collection').click()})
  archive.textContent='Collection'
  const submit=element('button',footer,null,'Show on wall')
  submit.type='submit'
  let scan,missing=0,loading=0
  const selection=()=>({query:search.value.trim(),skill:skill.value,year:year.value,quarter:quarter.value})
  function preview(){
    const criteria=selection()
    const matches=entries().map(record).filter(r=>onWall(r,criteria))
    report.textContent=join(matches.length===1?'1 piece':matches.length+' pieces',
      loading?'Reading skills…':missing?'Some skills unavailable':'')
    choices.replaceChildren()
    for(const item of matches.slice(0,5)){
      const b=action(choices,item.title,null,()=>apply(criteria,item.id))
      element('span',b,null,item.title)
      element('small',b,null,join(kinds[item.kind],shortDate(item.date)))
    }
    submit.disabled=!matches.length
  }
  function populate(value){
    const entriesInPeriod=entries().filter(r=>onWall(r,{year:year.value,quarter:quarter.value}))
    const skills=new Map()
    if(value)skills.set(fold(value),value)
    for(const item of entriesInPeriod){
      const name=record(item).skill
      if(name&&!skills.has(fold(name)))skills.set(fold(name),name)
    }
    options(skill,'All skills',[...skills.values()].sort((a,b)=>a.localeCompare(b)).map(v=>[v,v]),value)
    preview()
    return entriesInPeriod
  }
  function update(value=''){
    scan?.abort()
    const controller=scan=new AbortController()
    const signal=controller.signal
    loading=missing=0
    const rows=populate(value).filter(r=>r.skill===undefined&&!summary.has(r.id))
    loading=rows.length
    if(!loading)return
    let cursor=0
    async function read(){
      while(!signal.aborted&&cursor<rows.length){
        const row=rows[cursor++]
        try{
          const doc=await readText(row,signal)
          if(!signal.aborted)remember(doc)
        }catch{missing++}
        if(signal.aborted)return
        if(--loading%16===0)populate(skill.value)
      }
    }
    preview();void read();void read()
  }
  function openFinder(){
    if(finder.open||!visible)return
    const years=[...new Set(entries().map(r=>r.date.slice(0,4)))].sort().reverse()
    options(year,'All years',years.map(y=>[y,y]),state.year)
    options(quarter,'All',[1,2,3,4].map(q=>[String(q),'Q'+q]),state.quarter)
    search.value=state.query
    update(state.skill)
    finder.showModal()
    if(matchMedia('(pointer:fine)').matches)search.focus()
  }
  finder.onclose=()=>scan?.abort()
  finder.onclick=e=>{if(e.target===finder)finder.close()}
  form.onsubmit=e=>{e.preventDefault();if(!submit.disabled)apply(selection())}
  year.onchange=quarter.onchange=()=>update()
  search.oninput=skill.onchange=preview

  function browsing(){
    return visible&&!inspecting&&!body.matches('.looking,.talking,.touring,.writing,.details,.hasWindows,.courtMode')&&!document.querySelector('dialog[open]')
  }
  const target=e=>e.target===$('space')||rail.contains(e.target)
  let motion=0,last=0,rest=0
  window.addEventListener('wheel',e=>{
    if(!target(e)||e.ctrlKey||e.metaKey||e.defaultPrevented||!browsing())return
    e.preventDefault()
    const t=performance.now()
    const d=(Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)*(e.deltaMode?20:1)
    if(t-last>150||Math.sign(d)!==Math.sign(motion))motion=0
    last=t
    if(t<rest)return
    motion+=d
    if(Math.abs(motion)<48)return
    rest=t+330
    step(Math.sign(motion));motion=0
  },{passive:false})
  let press
  window.addEventListener('pointerdown',e=>{
    press=e.isPrimary&&target(e)&&browsing()?{x:e.clientX,y:e.clientY,id:e.pointerId,start:performance.now(),touch:e.pointerType==='touch'}:null
  })
  window.addEventListener('pointerup',e=>{
    const start=press
    press=null
    if(!start||e.pointerId!==start.id||!browsing())return
    const dx=e.clientX-start.x,dy=e.clientY-start.y
    if(Math.abs(dx)+Math.abs(dy)<10)return
    if(start.touch&&Math.abs(dx)>40&&Math.abs(dx)>Math.abs(dy)*1.6&&performance.now()-start.start<550){
      step(dx<0?1:-1)
      if(rail.contains(e.target)){
        const ignore=ev=>{ev.preventDefault();ev.stopPropagation()}
        rail.addEventListener('click',ignore,{once:true,capture:true})
        setTimeout(()=>rail.removeEventListener('click',ignore,true),240)
      }
    }else align()
  })
  window.addEventListener('pointercancel',()=>press=null)
  window.addEventListener('keyup',e=>{
    if(browsing()&&/^(?:Key[WASD]|ArrowUp|ArrowDown)$/.test(e.code))align()
  })
  window.addEventListener('keydown',e=>{
    if(!browsing()||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select,[contenteditable]'))return
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return
    e.preventDefault()
    if(!e.repeat)step(e.key==='ArrowRight'?1:-1)
  },true)
  return {show,sync,filter,current,goto,insights,period:()=>({...state}),
    reset(){state=blank();updateBadge()},
    matches:row=>onWall(row,state)}
}
