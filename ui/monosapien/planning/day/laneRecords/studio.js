import {scene} from './roomScene.js'
import {windows} from './panes.js'
import {locateWork} from './workLocations.js'
import {roomInsights} from './roomInsights.js'
const colours=['#efc389','#a9c5a2','#adc8dc','#e3aaa0','#c6b595','#cbadba']
export const isPortfolio=k=>k==='career'||k==='work'
const norm=s=>s?.trim().toLowerCase()||''
const byYear=r=>r.fields.year||r.date?.slice(0,4)||''
const inactive=r=>['Decided','Closed'].includes(r.fields.status)
const idOf=r=>norm(r.fields.company)
const dated=(a,b)=>byYear(a).localeCompare(byYear(b))||a.date.localeCompare(b.date)||a.updated-b.updated
const openAction=r=>!inactive(r)&&r.pillar==='Work'&&r.fields.kind!=='Company'
const titleOf=r=>[r.fields.company,r.fields.location,r.fields.role].filter(Boolean).join('  ·  ')

export function studio({expand,nav,el,btn,today,fmt,notify,edit,detail,browse,complete}){
 const body=document.body,header=document.querySelector('header')
 const overview=el('div',body,null,'studioScene')
 const firms=el('div',header,null,'companies')
 const options=el('div',body,null,'galleryControls')
 const tools=btn(header.querySelector('nav'),'Workspace',()=>action('workspace'),'toggleWindows')
 const invitation=btn(body,'',()=>document.getElementById('host').click(),'firstChapter')
 invitation.hidden=true
 const cross=btn(options,'',()=>nav.jump(key==='work'?'career':'work'),'crossRoom')
 const walk=btn(options,'',()=>action('section'),'tourRoom')
 const pages=el('div',options,null,'galleryPages')
 const desk=windows({el,btn,change(){
   tools.setAttribute('aria-expanded',String(desk.visible()))
   tools.textContent=desk.visible()?'Full room':'Workspace'
 }})
 let key='',rows=[],companies=new Map(),selected='',page=0,exhibits=[],local=[],place='',reason='',initial=true,anchor=''
 const all=()=>rows.filter(r=>!selected||idOf(r)===selected)
 const active=()=>selected?companies.get(selected)?.name||'':''
 const label=(r)=>r.fields.year||(r.fields.stage==='Planned'?'Planned':r.fields.kind==='Company'?'Company':r.date?fmt(r.date):'')
 const cycle=()=>{
   const section=body.classList.contains('sectional')
   walk.textContent=section?'Walk inside':'Section view'
   walk.title=walk.textContent;walk.setAttribute('aria-label',walk.textContent)
   const mark=document.createElementNS('http://www.w3.org/2000/svg','svg')
   mark.setAttribute('viewBox','0 0 24 24');mark.setAttribute('aria-hidden','true')
   mark.innerHTML=section?'<path d="M4 21V3h14v18M3 21h17M9 12h12m-4-4 4 4-4 4"/>':'<path d="M3 21h18M3 17h5v-5h5V7h5V3h3"/>'
   walk.append(mark)
 }
 new MutationObserver(cycle).observe(body,{attributes:true,attributeFilter:['class']})
 function enter(next){
   if(key===next)return
   if(!isPortfolio(next)||!key)selected=''
   key=isPortfolio(next)?next:''
   desk.hide();place='';page=0;rows=[];exhibits=[];local=[];initial=true;reason='';anchor=''
   overview.replaceChildren();firms.replaceChildren();pages.replaceChildren()
   body.classList.toggle('portfolio',!!key)
   body.dataset.studio=key
   invitation.hidden=true
   tools.hidden=firms.hidden=options.hidden=!key
   if(!key)return
   cross.textContent=key==='career'?'Work  ↗':'Career  ↗';walk.hidden=key!=='career'
   cycle();desk.configure(key,draw)
 }
 enter('lane')
 function setCompany(value){
   selected=value;page=0;place='';anchor=''
   update(rows)
 }
 function filters(){
   firms.replaceChildren()
   if(!companies.size)return
   const wanted=[...companies.values()].reduce((w,c)=>w+45+8*c.name.length,122)
   if(companies.size>3||wanted>Math.min(452,innerWidth*.38)||innerWidth<1140){
     const pick=el('select',firms)
     pick.setAttribute('aria-label','Filter company')
     pick.title=active()||'All companies'
     pick.add(new Option(innerWidth<465?'All':'All companies',''))
     for(const [id,c] of companies)pick.add(new Option(c.name,id))
     pick.value=selected;pick.onchange=()=>setCompany(pick.value)
     return
   }
   for(const [id,c] of [['',{name:'All companies'}],...companies]){
     const option=btn(firms,c.name,()=>setCompany(id))
     if(c.tint)option.style.setProperty('--dot',c.tint)
     option.setAttribute('aria-pressed',String(selected===id))
   }
 }
 window.addEventListener('resize',()=>{if(key)filters()})
 function update(data,id='',problem=''){
   if(!key)return
   reason=problem
   rows=data.filter(r=>isPortfolio(r.pillar.toLowerCase()))
   companies=new Map()
   for(const r of [...rows].sort(dated)){
     const k=idOf(r)
     if(k&&!companies.has(k))companies.set(k,{name:r.fields.company,tint:colours[companies.size%colours.length]})
   }
   const focus=rows.find(r=>r.id===id)
   if(selected&&!companies.has(selected)&&!problem)selected=''
   if(focus&&selected&&selected!==idOf(focus))selected=''
   if(focus)anchor=id
   filters()
   local=all()
   const timeline=local.filter(r=>r.pillar==='Career'||r.fields.kind==='Company').sort(dated)
   invitation.hidden=!!(problem||selected||(key==='career'?timeline.length:rows.length))
   invitation.textContent=key==='career'?'Tell me where your career began.':'Tell me your companies and their cities.'
   pages.replaceChildren();pages.hidden=true
   if(key==='career'){
     const count=Math.ceil(timeline.length/4)
     if(focus)page=Math.max(0,Math.floor(timeline.indexOf(focus)/4))
     else if(initial&&timeline.length)page=count-1
     page=Math.max(0,Math.min(count-1,page))
     exhibits=timeline.slice(page*4,page*4+4)
     if(count>1){
       pages.hidden=false
       const first=btn(pages,'‹',()=>{page--;update(rows)})
       first.disabled=!page;first.setAttribute('aria-label','Earlier milestones')
       el('span',pages,(page+1)+' / '+count)
       const last=btn(pages,'›',()=>{page++;update(rows)})
       last.disabled=page===count-1;last.setAttribute('aria-label','Later milestones')
     }
   }else exhibits=local
   overview.replaceChildren()
   if(!problem)scene({key,container:overview,day:today(),rows:local.filter(r=>r.pillar.toLowerCase()===key),
     el,btn,expand,open:detail,action:key==='career'?'Add milestone':'Add decision',create:()=>add()})
   if(rows.length)initial=false
   nav.show(key,exhibits.map(r=>({...r,tint:companies.get(idOf(r))?.tint||colours[0]})),exhibits.indexOf(focus))
   desk.refresh()
 }
 function look(r){
   if(!r)return
   update(rows,r.id)
   const i=exhibits.findIndex(x=>x.id===r.id)
   if(i>=0)nav.view(false,i)
   desk.hide()
 }
 function action(name,index){
   if(!key)return false
   if(name==='section'){desk.hide();nav.view(!body.classList.contains('sectional'));return true}
   if(name==='workspace'){desk.visible()?desk.hide():desk.open();return true}
   if(name==='add'){add();return true}
   if(name==='archive'&&exhibits[index]){
     const row=exhibits[index]
     if(key==='work'&&row.fields.location){
       place=row.fields.location;anchor=row.id;desk.open('places')
     }else detail(row)
     return true
   }
   return false
 }
 function add(kind){
   const career=key==='career'
   edit(key,'',null,{pillar:career?'Career':'Work',title:'',text:'',date:today(),fields:{
     company:active(),location:place,kind:kind||(career?'Milestone':'Decision')
   }})
 }
 function openCommand(cmd,company,location){
   if(!key)return
   if(company!==undefined&&(!company||companies.has(norm(company))))setCompany(norm(company))
   if(location)place=location
   if(cmd==='hide')desk.hide()
   else if(cmd==='walk'||cmd==='section'){desk.hide();nav.view(cmd==='section')}
   else desk.open(cmd||'primary')
 }
 function draw(id,pane,open){
   const career=key==='career'
   const records=local.filter(r=>!place||norm(r.fields.location)===norm(place))
   const where=new Map()
   for(const r of local){
     if(r.fields.location&&!where.has(norm(r.fields.location)))where.set(norm(r.fields.location),r.fields.location)
   }
   const subtitle=(parent,text)=>el('small',parent,text,'paneKicker')
   function row(r,context){
     const b=btn(pane,'',()=>detail(r),'deskEntry')
     if(r.photo){const img=el('img',b);img.src=r.photo;img.alt=''}
     const t=el('span',b)
     el('span',t,r.title)
     el('small',t,[context,titleOf(r)].filter(Boolean).join(' · '))
     return b
   }
   function toolbar(){
     const line=el('div',pane,null,'deskLinks')
     const items=[['primary',career?'Milestones':'Decisions'],['places','Locations'],['files','Records']]
     for(const [k,name] of items)if(k!==id)btn(line,name,()=>open(k))
   }
   if(reason){el('p',pane,reason);return 'Connection'}
   if(id==='places'){
     if(place){
       btn(pane,'‹  All locations',()=>{place='';desk.refresh()},'flat')
       el('h2',pane,place)
       if(!locateWork(place))el('p',pane,'Saved by name. I don’t have reliable map coordinates for this location.')
       for(const r of records)row(r,r.fields.review?'Review '+fmt(r.fields.review):r.fields.kind)
       if(!records.length)el('p',pane,'No entries here for this company.')
       btn(pane,'Add here',()=>add(career?'Milestone':'Decision'),'deskAction')
     }else{
       if(!where.size)el('p',pane,'Mention a city or region alongside a company to start your map.')
       for(const [id,label] of where){
         const b=btn(pane,'',()=>{
           place=label
           const r=local.find(r=>norm(r.fields.location)===id)
           if(!career&&r){update(rows,r.id);if(locateWork(place))nav.view(false,exhibits.indexOf(r))}
           desk.refresh()
         },'deskEntry')
         const t=el('span',b);el('span',t,label)
         const list=[...new Set(local.filter(r=>norm(r.fields.location)===id).map(r=>r.fields.company).filter(Boolean))]
         el('small',t,(list.join(' • ')||'Open entries')+(locateWork(label)?'':' · Saved by name'))
       }
       btn(pane,'Add a location',()=>add(career?'Milestone':'Company'),'deskAction')
     }
     toolbar();return 'Locations'
   }
   if(id==='files'){
     const input=el('input',pane);input.type='search';input.placeholder='Company, region, year or keyword';input.setAttribute('aria-label','Search company records')
     const list=el('div',pane)
     function search(){
       list.replaceChildren()
       const visible=local.filter(r=>[r.title,r.text,r.date,...Object.values(r.fields)].some(v=>norm(v).includes(norm(input.value))))
       if(!visible.length)el('p',list,local.length?'No matching records.':'Save a milestone or decision to find it here.')
       for(const r of visible.sort((a,b)=>b.updated-a.updated)){
         const item=row(r,[r.pillar,label(r)].filter(Boolean).join(' · '));list.append(item)
       }
     }
     input.oninput=search;search();toolbar()
     return 'Company records'
   }
   const items=career?local.filter(r=>r.pillar==='Career'||r.fields.kind==='Company').sort(dated).reverse():
     local.filter(openAction).sort((a,b)=>(a.fields.review||'9999').localeCompare(b.fields.review||'9999')||b.updated-a.updated)
   const progress=local.filter(r=>r.pillar===(career?'Career':'Work'))
   if(progress.length)roomInsights({key,body:pane,rows:progress,day:today(),el,btn,fmt,open:detail})
   const first=items.find(r=>r.id===anchor)||items.find(r=>r.fields.stage!=='Achieved'&&r.fields.kind!=='Company')||items[0]
   if(first){
     const f=first.fields
     const lead=el('div',pane,null,'deskLead')
     const tag=subtitle(lead,titleOf(first)||(career?label(first):f.kind||'Work'))
     tag.style.setProperty('--dot',companies.get(idOf(first))?.tint||colours[0])
     btn(lead,first.title,()=>detail(first),'deskHeading')
     if(f.step)el('p',lead,f.step)
     const status=career?[f.year,f.stage].filter(Boolean).join(' · '):f.status
     if(status||f.review||f.owner)el('p',lead,[status,f.owner,f.review&&(f.review===today()?'Review today':(f.review<today()?'Review overdue · ':'Review ')+fmt(f.review))].filter(Boolean).join(' · '),'sub')
     const commands=el('div',lead,null,'deskLinks')
     if(!first.readOnly&&(career?f.kind!=='Company'&&f.stage!=='Achieved':f.kind==='Decision'&&!['Decided','Closed'].includes(f.status))){
       btn(commands,career?'Mark achieved':'Mark decided',async e=>{
         e.currentTarget.disabled=true
         try{await complete(first)}catch(err){notify(err.message);desk.refresh()}
       },'deskAction')
     }
     if(career)btn(commands,'Visit exhibit',()=>look(first))
     else btn(commands,'Review details',()=>detail(first))
     if(items.length>1){
       subtitle(pane,career?'Timeline':'More to review')
       for(const r of items.filter(x=>x!==first).slice(0,5))row(r,career?label(r):r.fields.review?fmt(r.fields.review):r.fields.status)
     }
   }else{
     el('h2',pane,career?'Your first chapter':local.length?'No pending decisions':'Your companies')
     el('p',pane,career?'Tell me about a turning point, the company and the year. I’ll place it in your gallery.':local.length?'Open a location to see its history, or tell me what needs a decision.':'Tell me which companies you work with and where. I’ll place them on the map.')
     if(!career)btn(pane,'Add company',()=>add('Company'),'deskAction')
   }
   const bar=el('div',pane,null,'deskLinks')
   btn(bar,career?'+ Milestone':'+ Decision',()=>add(),'recordNow')
   btn(bar,'All '+(career?'Career':'Work')+' entries',()=>browse(key),'roomIndex')
   toolbar()
   return career?'Career milestones':'Decisions'
 }
 return {enter,update,action,openCommand,active,look,exhibit:index=>exhibits[index],visible:desk.visible}
}
