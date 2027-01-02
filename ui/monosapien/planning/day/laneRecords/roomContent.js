import {scene} from './roomScene.js'
import {studio,isPortfolio} from './studio.js'
import {photoCopy} from './capture.js'
import {loadPhoto} from './archive.js'
import {dashboard,prefill,relevant,lensLabel} from './dashboard.js'
import {personPanel,personIndex,personMatches,personQuery} from './peopleProfile.js'
import {openRecords} from './records.js'
import {rememberSave} from './roomReview.js'
import {catalog,names,seed} from './roomData.js'
import {embedded,post} from './companion.js'
import {transition,planFrom,entryYear,inPeriod,reminders,nextBirthday,birthdayLabel,validDay,timedBlock,reached} from './roomUtilities.js'

const keyOf=row=>row.pillar.toLowerCase()
const values=row=>[row.title,row.date,row.text,...Object.values(row.fields||{})].join(' ').toLowerCase()
const sort=(a,b)=>b.date.localeCompare(a.date)||b.updated-a.updated
const when=(s,fmt)=>validDay(s)?fmt(s):s
const dateLabel=(date,fmt)=>validDay(date)?fmt(date):'No date'
function summary(row,fmt){
 const f=row.fields||{},key=keyOf(row)
 const hours=f.hours&&f.hours+' h sleep',energy=f.energy&&'Energy '+f.energy+'/10'
 const money=[f.currency,f.amount,f.target&&'of '+f.target].filter(Boolean).join(' ')
 const pairs={
   health:[hours,energy,f.training,f.duration&&f.duration+' min',f.milestone],time:[f.start,f.minutes&&f.minutes+' min',f.status,f.from],career:[f.company,f.year,f.stage,f.step,f.review&&'Review '+when(f.review,fmt)],
   identity:[f.chapter,f.example],people:[f.group,f.birthday&&'Birthday '+birthdayLabel(f.birthday),f.next&&'Reach out '+when(f.next,fmt)],brand:[f.channel,f.status],
   finance:[f.kind,f.account,money],work:[f.company,f.location,f.year,f.owner,f.status,f.review&&when(f.review,fmt)],lifestyle:[f.activity,f.trip,f.place,f.with],
   legacy:[f.to&&'For '+f.to,f.revisit&&'Revisit '+when(f.revisit,fmt)]
 }
 return pairs[key].filter(Boolean).join('  ·  ')
}
function calendar(row){
 const escape=s=>s.replace(/\\/g,'\\\\').replace(/[,;]/g,c=>'\\'+c).replace(/\r\n?|\n/g,'\\n')
 const start=row.date.replaceAll('-','')+'T'+row.fields.start.replace(':','')+'00'
 const text=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Monosapiens//The Atrium//EN','BEGIN:VEVENT',
 'UID:'+encodeURIComponent(row.id)+'@monosapiens.local','DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',
 'DTSTART:'+start,'DURATION:PT'+Number(row.fields.minutes)+'M','SUMMARY:'+escape(row.title),'END:VEVENT','END:VCALENDAR',''].join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([text],{type:'text/calendar;charset=utf-8'}));a.download='Focus-'+row.date+'.ics';a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),10000)
}

export function createRooms(ui){
 const {nav,today,openPage,closePage,btn,el,field,selectBox,bind,warn,fmt,notify,dictation,backup,storage}=ui
 const card=el('section',document.body,null,'stack')
 card.id='compass';card.hidden=true;card.setAttribute('aria-label','Inside this room')
 const cache=new Map(),filed=new Map(),errors=new Map(),pending=new Map()
 const photos=new WeakMap()
 function readPhoto(row){
   if(!photos.has(row))photos.set(row,loadPhoto(row.attachment).then(photo=>{
     row.photo=photo
     delete row.imageUnavailable
     return photo
   }).catch(()=>{row.imageUnavailable=true;return null}).finally(()=>photos.delete(row)))
   return photos.get(row)
 }
 // The room can display four recent pieces. Keep the rest of the archive
 // text-only until a person actually opens a record or its editor.
 function showPhotos(key,rows){
   if(!embedded)return
   const todo=rows.filter(r=>r.attachment&&!r.photo&&!r.imageUnavailable&&!photos.has(r))
   if(todo.length)Promise.all(todo.map(readPhoto)).then(done=>{
     if(current===key&&done.some(Boolean))paint()
   })
 }
 let tools=false,current='',store,privacy=true,lens='',shown=[],command
 const office=studio({...ui,edit,detail,browse,complete:async row=>{
   const data=await (await db()).save({...row,fields:{...row.fields,...(row.pillar==='Career'?{stage:'Achieved',year:row.fields.year||today().slice(0,4)}:{status:'Decided'})}})
   commit(keyOf(row),row,data)
   notify(row.pillar==='Career'?'Milestone achieved.':'Decision recorded.','Undo',()=>undo(keyOf(data),data,row))
 }})
 const toggle=btn(document.querySelector('nav'),'Summary',()=>{tools=false;fold(false);paint()})
 toggle.id='openDesk';toggle.hidden=true
 function fold(off){
   if(isPortfolio(current))off=true
   toggle.hidden=!off||!current||isPortfolio(current)
   document.body.classList.toggle('dashboard',!!current&&!off)
   card.hidden=off||!current
   document.body.classList.toggle('spatial',!card.hidden&&!tools)
 }
 try{
   if(!embedded&&location.hash.includes('via=overview'))command=JSON.parse(sessionStorage.getItem('lane.command'))
   sessionStorage.removeItem('lane.command')
 }catch{}
 const db=()=>store||(store=nav.host.then(openRecords).catch(e=>{store=null;throw e}))
 const entries=()=>Array.from(cache.values()).flat()
 const changes=()=>{ui.bloom(entries().filter(r=>!r.readOnly));nav.emit()}
 async function load(key){
   // A connected visit reads only the selected folder. Local IndexedDB
   // needs just one scan to supply all ten rooms and the olive tree.
   const id=embedded?(isPortfolio(key)?'companies':key):'local'
   if(pending.has(id))return pending.get(id)
   const group=embedded?(isPortfolio(key)?['career','work']:[key]):Object.keys(catalog)
   const promise=(async()=>{
     try{
       const records=await db()
       const opts={includeFiled:true}
       const rows=embedded?(await Promise.all(group.map(k=>records.list(catalog[k].name,opts)))).flat():await records.list(undefined,opts)
       for(const k of group){
         const own=rows.filter(r=>keyOf(r)===k)
         cache.set(k,own.filter(r=>r.fields.filedAway!=='yes'))
         filed.set(k,own.filter(r=>r.fields.filedAway==='yes'))
         errors.delete(k)
       }
       changes()
     }catch(e){for(const k of group)errors.set(k,e.message)}
     finally{
       pending.delete(id)
       if(group.includes(current))paint()
     }
   })()
   pending.set(id,promise)
   return promise
 }
 function paint(focus=''){
   if(!current)return
   const key=current,c=catalog[key],rows=cache.get(key)||[]
   if(isPortfolio(key)){
     showPhotos(key,rows.slice(0,4))
     office.update(entries(),focus,errors.get(key))
     if(cache.has(key)&&command?.key===key){
       const {cmd,company,place}=command;command=null
       office.openCommand(cmd,company,place)
     }
     return
   }
   if(errors.has(key))tools=true
   document.body.classList.toggle('spatial',!card.hidden&&!tools)
   const masked=key==='finance'&&privacy
   const scroll=card.scrollTop
   card.replaceChildren()
   card.dataset.pillar=key
   const top=el('div',card,null,'bar')
   el('small',top,c.name+'   /   '+fmt(today()))
   btn(top,'Room view',()=>{tools=false;lens='';fold(false);paint()},'unfold')
   el('h2',card,c.place)
   if(errors.has(key)){
     el('p',card,errors.get(key));btn(card,'Try again',()=>load(key))
     return
   }
   if(!cache.has(key)){el('p',card,'Opening '+c.name+'…');return}
   const selected=lens||(key==='time'?today():'')
   const items=selected?rows.filter(r=>relevant(key,r,selected)):rows
   const sought=items.find(r=>r.id===focus)
   shown=(sought?[sought,...items.filter(r=>r.id!==focus)]:items).slice(0,4)
   if(!masked)showPhotos(key,shown)
   nav.show(key,masked?shown.map(r=>({date:r.date,title:'Private goal',fields:{}})):shown,sought&&!masked?0:-1)
   const activity=key==='lifestyle'&&lens?'Add to '+lensLabel(lens):key==='health'&&lens==='training'?'Log training':key==='health'&&lens==='metrics'?'Add milestone':c.action
   const create=()=>edit(key)
   const reveal=()=>{privacy=!privacy;paint()}
   if(!tools){
     top.remove()
     card.querySelector('h2')?.remove()
     scene({key,container:card,day:today(),rows,el,btn,open:detail,action:activity,create,
       tools:()=>{tools=true;fold(false);paint()},privacy,toggle:reveal,expand:ui.expand})
   }else{
     const bar=el('div',card,null,'commands')
     btn(bar,activity,create,'recordNow')
     btn(bar,'All entries · '+rows.length+'  ↗',ui.expand,'roomIndex')
     dashboard({key,meta:c,body:card,rows,lens,day:today(),el,btn,select:choose,open:detail,add:create,fmt,summary,privacy,toggle:reveal})
   }
   card.scrollTop=scroll
 }
 function choose(which){
   tools=true;lens=which;fold(false);paint();card.scrollTop=0
 }
 function show(next){
   const key=Object.hasOwn(catalog,next)?next:''
   if(current===key)return
   tools=false;current=key;office.enter(key);privacy=true;lens='';shown=[];fold(false)
   if(!key||isPortfolio(key))card.replaceChildren()
   if(!key)return
   paint();card.scrollTop=0
   if(!cache.has(key)||embedded)load(key)
 }
 async function visit(key,id){
   if(current!==key)return
   if(!cache.has(key))await load(key)
   if(current!==key||document.querySelector('dialog[open]'))return
   // Only use the active records in this room. An old chat receipt can outlive
   // its entry, and a title alone need not be unique.
   const row=cache.get(key)?.find(x=>x.id===id)
   if(!row||errors.has(key))return notify(errors.get(key)||'This entry is no longer available.')
   const reveal=()=>{
     if(key==='finance')privacy=false
     if(key==='time'&&validDay(row.date))lens=row.date
     paint(row.id)
     detail(row)
   }
   if(key==='finance'&&privacy){
     const body=openPage('The Atrium  /  Finance','Private entry')
     el('p',body,'Financial details are hidden in this room.')
     btn(body,'Reveal figures',reveal,'primary')
   }else reveal()
 }
 function directory(){
   const body=openPage('The Atrium','All rooms')
   const grid=el('div',body,null,'roomGrid')
   names.forEach(name=>{
     const key=name.toLowerCase()
     const tile=btn(grid,'',()=>{closePage();if(nav.place!==key)nav.jump(key)},'roomLink')
     const image=el('img',tile);image.alt='';image.src=nav.mark(name)
     el('span',tile,name);tile.dataset.room=key
     if(nav.place===key)tile.setAttribute('aria-current','location')
   })
   if(nav.place!=='lane')btn(body,'Return to the tree',()=>{closePage();nav.jump('lane')})
   if(ui.available())backup(body)
   nav.directory?.(body)
 }
 function commit(key,old,saved){
   const needsLoad=!cache.has(key)
   for(const target of [cache,filed]){
     const next=(target.get(key)||[]).filter(x=>x.id!==old?.id&&x.id!==saved?.id)
     if(saved&&(saved.fields.filedAway==='yes')===(target===filed))next.push(saved)
     target.set(key,next.sort(sort))
   }
   post({type:'ms-lane:changed',room:key})
   if(key===current||isPortfolio(key)&&isPortfolio(current)){
     if(saved&&key==='time')lens=saved.date
     else if(saved&&lens&&!relevant(key,saved,lens))lens=''
     paint(isPortfolio(key)?saved?.id:'')
   }
   changes()
   if(needsLoad)load(key)
 }
 async function undo(key,saved,old,onUndone){
   try{
     const restored=await (await db()).undo(saved,old)
     commit(key,saved,restored)
     if(typeof onUndone==='function')onUndone()
     ui.refreshDashboard()
     notify(restored?'Previous version restored.':'Save undone.','View '+saved.pillar,()=>browse(key))
   }catch(e){notify(e.message,'Reload',()=>load(key))}
 }
 // The entry can be filed from a different room or from the full records
 // dialog. Opening the receipt never changes the camera or the active room.
 function filedReceipt(key,saved,old){
   const receipt=document.getElementById('receipt')
   const rollback=rememberSave(key,saved)
   const f=saved.fields
   const shelf={
     identity:'Principles',health:f.training?'Training':f.milestone?'Milestones':'Check-ins',
     time:f.start?'Day plan':'Flexible plans',people:'Contacts',career:'Milestones',
     work:f.kind||'Boardroom',brand:f.status||'Ideas',finance:'Private entry',
     lifestyle:f.activity||'Experiences',legacy:f.kind||'Family archive'
   }[key]
   const open=()=>{
     const row=cache.get(key)?.find(r=>r.id===saved.id)
     if(!row||row.version!==saved.version||errors.has(key)){
       notify('This entry has changed.','Reload',()=>load(key))
       return
     }
     if(key==='finance'){
       const body=openPage('The Atrium  /  Finance','Private entry')
       el('p',body,'Financial details are hidden in this room.')
       btn(body,'Reveal figures',()=>detail(row),'primary')
     }else detail(row)
   }
   notify('Saved in '+saved.pillar,'Undo',()=>{
     for(const action of receipt.querySelectorAll('button'))action.disabled=true
     return undo(key,saved,old,rollback)
   },13000)
   el('small',receipt.querySelector('span'),key==='finance'?shelf:shelf+' · '+fmt(saved.date))
   const view=btn(receipt,'View',open,'rvFiled')
   view.setAttribute('aria-label','View saved '+saved.pillar+' entry')
   if(current===key&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
     document.querySelector('.rvName')?.animate?.([
       {textShadow:'0 2px 10px #110e0dcc'},
       {textShadow:'0 0 7px #e4ebf2, 0 0 24px #c4cbd2, 0 1px 5px #0c0d0e',offset:.28},
       {textShadow:'0 2px 10px #110e0dcc'}
     ],{duration:1450,easing:'ease-out'})
   }
 }
 function edit(key,text='',old,proposal){
   const c=catalog[key],data=old||proposal||{...seed(key,text,today()),...prefill(key,current===key?lens:'')}
   let photo=data.photo,attachment=data.attachment
   const body=openPage(c.name+'  /  '+c.place,old?'Edit entry':c.action)
   const form=el('form',body,null,'stack')
   const title=field(form,c.label,'title',data.title,'text',c.prompt)
   title.required=true;title.maxLength=320
   if(['identity','people','lifestyle','legacy','career','work','brand','health'].includes(key)){
     const picker=el('div',form,null,'row imagePicker')
     const file=el('input',picker);file.type='file';file.accept='image/*';file.hidden=true
     const preview=el('img',picker);preview.alt='Photo preview'
     const pick=btn(picker,'Add photo',()=>file.click())
     const remove=btn(picker,'Remove',()=>{attachment=photo=undefined;file.value='';ui.draft();update()})
     const hint=el('small',picker,null,'fine')
     function update(){
       pick.textContent=photo||attachment?'Replace photo':'Add photo'
       remove.hidden=!photo&&!attachment
       preview.hidden=!photo
       hint.hidden=!!photo||!attachment
       hint.textContent=data.imageUnavailable?'Photo unavailable. Your saved link will be kept.':'Loading photo…'
       if(photo)preview.src=photo
     }
     update()
     if(attachment&&!photo)readPhoto(data).then(value=>{
       if(attachment&&picker.isConnected){photo=value||undefined;update()}
     })
     file.onchange=async()=>{
       if(!file.files[0])return
       picker.inert=true;save.disabled=true;ui.draft()
       try{photo=await photoCopy(file.files[0]);attachment=undefined;update()}
       catch(e){file.value='';warn(form,e)}
       finally{picker.inert=false;save.disabled=false}
     }
   }
   const area=field(form,c.description,'text',data.text,'area','Optional')
   area.rows=key==='legacy'?6:2
   dictation(form,area)
   const date=field(form,key==='time'?'Day':'Entry date','date',data.date,'date')
   date.required=true
   if(!['time','lifestyle','career'].includes(key))date.max=today()
   const optional=el('details',form,null,'tile')
   el('summary',optional,({career:'Company, year & next step',work:'Company, location & review',health:'Sleep, energy & training',lifestyle:'Collection & details',legacy:'Collection & family',people:'Birthday, plans & personal details',finance:'Type, amount & review date',brand:'Audience, channel & review',identity:'Chapter & next step'})[key]||c.fields.map(x=>x[1].split(' ·')[0]).join('  ·  '))
   optional.open=['career','work','health','time','finance','lifestyle','legacy'].includes(key)||!!old||!!proposal
   const fields={},initial={}
   const groups={}
   function personGroup(id){
     const group=['family','occupation','recreation','dreams'].includes(id)?'FORM HD · Personal context':
       ['hoursTogether','budget','cadence','promise','promiseDue','promiseFrom','next','lastContact'].includes(id)?'Promises & staying in touch':
       ['company','region','introducedBy','metAt','aliases','tags'].includes(id)?'Work, places & introductions':''
     if(!group)return optional
     if(!groups[group]){
       const d=groups[group]=el('details',form,null,'tile')
       el('summary',d,group)
       if(group.startsWith('FORM'))el('small',d,'Money and Health are kept separately. Open a connected profile to manage them.','fine')
     }
     if(data.fields[id])groups[group].open=true
     return groups[group]
   }
   for(const [id,label,type,lo,hi] of c.fields){
     const section=key==='people'?personGroup(id):optional
     const original=data.fields[id]||''
     if(Array.isArray(type)){
       const wrap=el('label',section,label)
       const options=original&&!type.includes(original)?[original,...type]:type
       fields[id]=selectBox(wrap,label,Object.fromEntries([['','Choose…'],...options.map(x=>[x,x])]),original)
       fields[id].name=id
     }else{
       const input=fields[id]=field(section,label,id,original,type)
       if(type==='number'){
         input.min=lo;if(hi!=null)input.max=hi
         input.step=['hours','hoursTogether','amount','target'].includes(id)?'any':'1'
       }
       if(id==='lastContact')input.max=today()
       // Browsers silently clear unsupported date/number strings. Show the
       // original instead of losing it on an unrelated edit.
       if(original&&(input.value!==original||!input.validity.valid)){
         input.type='text';input.value=original
       }
       if(id==='birthday')input.placeholder='3 May or May 3'
     }
     initial[id]=fields[id].value
   }
   if(key==='finance'){
     const updateType=()=>{
       const goal=!fields.kind.value||fields.kind.value==='Goal'
       fields.target.disabled=!goal
       fields.target.closest('label').hidden=!goal
       if(!goal)fields.target.value=''
       else if(!fields.target.value)fields.target.value=data.fields.target||''
       fields.amount.required=fields.currency.required=!goal
     }
     fields.kind.addEventListener('change',updateType);updateType()
   }
   const privateNote={time:data.fields?.checkIn?'I’ll check back in Overview from this date. Your calendar stays unchanged.':'Only a plan. Export a calendar file after saving a start and length.',legacy:'Only saved here. This letter won’t be sent.',brand:'Nothing will be published.',finance:'No accounts are linked or changed.'}
   el('p',form,'Saved in '+storage+' · '+c.name+'. '+(privateNote[key]||'')+
     (embedded&&form.querySelector('.imagePicker')?' Photos are stored as copies in Inbox files.':' '),'fine')
   const save=el('button',form,old?'Save changes':'Save in '+c.name,'primary')
   bind(form,save,async()=>{
     if(!title.value.trim())throw Error('Start with one line.')
     const f={...data.fields}
     for(const [id,input] of Object.entries(fields)){
       if(input.value===initial[id])continue
       const value=input.value.trim()
       if(value)f[id]=value
       else delete f[id]
     }
     if(key==='finance'&&f.kind&&f.kind!=='Goal'){
       delete f.target
       if(!f.currency?.trim()||!String(f.amount??'').trim()||!Number.isFinite(+f.amount)||+f.amount<0)throw Error('Include a currency and a non-negative amount.')
       f.currency=f.currency.trim().toUpperCase()
     }
     if(key==='career'&&!f.kind)f.kind='Milestone'
     if(key==='time'&&data.fields?.checkIn)f.checkIn=date.value
     if(key==='time'&&(f.start||f.minutes)&&!timedBlock(f)&&(!old||old.fields.start!==f.start||old.fields.minutes!==f.minutes))throw Error('Add a start and a length in minutes, or leave both blank for a flexible plan.')
     if(key==='people'&&!old)f.profileKind='person'
     if(key==='people'&&f.birthday&&f.birthday!==old?.fields.birthday&&!nextBirthday(f.birthday,today())){
       optional.open=true;fields.birthday.focus()
       throw Error('Enter a birthday like 3 May, so I can show it each year.')
     }
     if(!old&&current===key&&key==='health'&&lens==='training'&&!f.training)f.training=title.value.trim()
     if(!old&&current===key&&key==='health'&&lens==='metrics'&&!f.milestone)f.milestone=title.value.trim()
     const saved=await (await db()).save({...data,photo,attachment,title:title.value.trim(),text:area.value.trim(),date:date.value,fields:f})
     commit(key,old,saved)
     if(current===key)ui.saved(saved.id)
     closePage()
     filedReceipt(key,saved,old)
   })
   if(text||proposal?.title)ui.draft()
   if(matchMedia('(pointer:fine)').matches)title.focus()
 }
 function detail(row,back,backLabel){
   const key=keyOf(row),c=catalog[key]
   ui.remember(key,row.id)
   const body=openPage(c.name+'  /  '+dateLabel(row.date,fmt),row.title)
   body.roomRecord=row
   const fields=row.fields,archived=fields.filedAway==='yes'
   const action=transition(row,today()),plan=planFrom(row,today())
   function change(parent,label,patch,style=''){
     const form=el('form',parent,null,'roomEdit')
     const button=el('button',form,label,style)
     bind(form,button,async()=>{
       const updated={...fields,...patch}
       for(const [k,v] of Object.entries(patch))if(!v)delete updated[k]
       body.inert=true
       try{
         const saved=await (await db()).save({...row,fields:updated})
         commit(key,row,saved);closePage()
         const message=archived?'Restored to '+c.name:updated.filedAway?'Archived in '+c.name:'Updated in '+c.name
         notify(message,'Undo',()=>undo(key,saved,row),10000)
       }finally{body.inert=false}
     })
   }
   if(archived)el('p',body,'Archived · Hidden from your dashboard','fine')
   if(row.photo||row.attachment){
     const im=el('img',body);im.className='print';im.alt=row.title
     if(row.photo)im.src=row.photo
     else{
       im.hidden=true
       const hint=el('p',body,'Loading photo…','fine')
       readPhoto(row).then(photo=>{
         if(!im.isConnected)return
         if(photo){im.src=photo;im.hidden=false;hint.remove()}
         else hint.textContent='Photo unavailable. Check Inbox files.'
       })
     }
     im.onclick=()=>im.classList.toggle('large')
   }
   if(key==='people')personPanel(body,row)
   if(row.text&&!(key==='people'&&row.text===fields.promise))el('p',body,row.text,'written')
   const info=el('dl',body,null,'roomFacts')
   const readLabels={group:'Relationship',birthday:'Birthday',budget:'Yearly budget',hoursTogether:'Hours together per year',currency:'Currency'}
   for(const [id,label] of [...c.fields,['lastRead','Last revisited'],['from','Planned from']]){
     const value=fields[id]
     if(key==='people'&&['family','occupation','recreation','dreams','metAt','introducedBy','company','region','promise','promiseFrom','promiseDue'].includes(id))continue
     if(!value||value===row.text&&['promise','favourite','example','step'].includes(id))continue
     el('dt',info,readLabels[id]||label)
     el('dd',info,id==='birthday'?birthdayLabel(value):when(value,fmt))
   }
   if(archived){
     if(!row.readOnly)change(body,'Restore entry',{filedAway:''},'primary')
     btn(body,'Back to archive',back||(()=>browse(key,{archived:true})),'link')
     return
   }
   if(!row.readOnly){
     if(action)change(body,action.label,action.changes,key==='time'&&timedBlock(fields)?'':'primary')
     if(key==='health'&&fields.training){
       btn(body,'Log another session',()=>edit(key,'',null,{pillar:c.name,date:today(),title:fields.training,text:'',fields:{training:fields.training}}),'primary')
     }
     if(plan)btn(body,'Plan a time block',()=>edit('time','',null,plan))
   }
   if(key==='time'&&timedBlock(fields)){
     btn(body,'Download calendar file',()=>calendar(row),'primary')
     el('p',body,'Import the file into your calendar to add this block in local time.','fine')
   }
   if(key==='time'&&fields.sourceId&&fields.from){
     const origin=fields.from.toLowerCase()
     if(Object.hasOwn(catalog,origin)&&!['finance','time'].includes(origin)){
       btn(body,'Open '+catalog[origin].name+' entry',async e=>{
         const button=e.currentTarget
         button.disabled=true
         if(!cache.has(origin)||errors.has(origin))await load(origin)
         if(!body.isConnected)return
         button.disabled=false
         const record=cache.get(origin)?.find(x=>x.id===fields.sourceId)
         if(!record||errors.has(origin))return warn(body,Error(errors.get(origin)||'The original entry is unavailable or archived.'))
         detail(record,()=>detail(row,back),'Back to time block')
       })
     }
   }
   if(key==='finance'&&+fields.target>0&&Number.isFinite(+fields.target)&&Number.isFinite(+(fields.amount||0))){
     const remaining=+fields.target-Number(fields.amount||0)
     el('p',body,reached(fields)?'Target reached':[fields.currency,remaining.toLocaleString('en-GB',{maximumFractionDigits:8}),'to go'].filter(Boolean).join(' '))
   }
   if(!row.readOnly)btn(body,key==='finance'?'Edit financial entry':'Edit entry',()=>edit(key,'',row))
   btn(body,'Show in '+c.place,()=>{
     closePage();ui.collapse();if(nav.place!==key)nav.jump(key)
     lens=key==='time'&&validDay(row.date)?row.date:'';if(key==='finance')privacy=false
     paint(row.id)
     if(isPortfolio(key))office.look(row)
   })
   btn(body,backLabel||'All '+c.name+' entries',back||(()=>browse(key)),'link')
   if(!row.readOnly)change(body,'Archive entry',{filedAway:'yes'},'link')
 }
 async function browse(key,initial={}){
   const c=catalog[key],body=openPage('The Atrium  /  '+c.place,c.name+' entries')
   if(!cache.has(key)||errors.has(key)){
     const loading=el('p',body,'Opening…')
     await load(key)
     if(!body.isConnected)return
     loading.remove()
     if(errors.has(key)){warn(body,Error(errors.get(key)));btn(body,'Try again',()=>browse(key));return}
   }
   if(key==='finance'&&privacy){
     el('p',body,'Financial details are hidden in this room.')
     btn(body,'Reveal figures',()=>{privacy=false;paint();browse(key)},'primary')
     return
   }
   const active=cache.get(key),stored=filed.get(key)||[]
   const rows=initial.archived?stored:active
   const actions=el('div',body,null,'row')
   if(!initial.archived)btn(actions,c.action,()=>edit(key),'primary')
   if(stored.length||initial.archived)btn(actions,initial.archived?'Back to active entries':'Archived · '+stored.length,()=>browse(key,{archived:!initial.archived}))
   if(initial.archived)el('small',body,'Archived entries · '+stored.length)
   const search=el('input',body);search.type='search';search.placeholder='Find words, names or a date';search.value=initial.search||'';search.setAttribute('aria-label','Search '+c.name)
   const filters=el('div',body,null,'row filters')
   const year=selectBox(filters,'Year',{'':'All years'},'')
   const q=selectBox(filters,'Quarter',{'':'All quarters'},'')
   for(let i=1;i<=4;i++)q.add(new Option('Q'+i,i))
   q.value=initial.q||''
   if(isPortfolio(key)&&rows.some(r=>!r.date.startsWith(entryYear(r))))el('span',body,'Entries with only a year appear under All quarters.','fine')
   const fieldName=({identity:'chapter',time:'status',people:'group',career:'company',work:'company',brand:'status',finance:'currency',lifestyle:'activity',legacy:'kind'})[key]
   const fieldLabel=c.fields.find(f=>f[0]===fieldName)?.[1].split(' ·')[0]
   const facets=new Set(rows.map(r=>r.fields[fieldName]).filter(Boolean))
   const upcoming=reminders(rows,today())
   let scope
   if(facets.size||upcoming.length||key==='health'){
     scope=selectBox(body,fieldLabel||'Filter entries',{'':'All entries'},'')
     if(upcoming.length)scope.add(new Option('By reminder date','upcoming'))
     if(key==='health')for(const name of ['training','recovery','metrics'])scope.add(new Option(lensLabel(name),name))
     for(const v of [...facets].sort())scope.add(new Option(fieldLabel+' · '+v,'field:'+v))
     scope.value=initial.scope||''
   }
   const results=el('div',body,null,'stack results')
   results.setAttribute('aria-live','polite')
   let offset=initial.offset||0,byReminder
   function draw(){
     results.replaceChildren()
     const query=search.value.trim().toLowerCase(),mode=scope?.value||''
     if(byReminder!==(mode==='upcoming')){
       const previous=byReminder==null?initial.year:year.value
       byReminder=mode==='upcoming'
       year.length=1
       const years=byReminder?upcoming.map(e=>e.date.slice(0,4)):rows.map(entryYear)
       for(const y of [...new Set(years.filter(Boolean))].sort().reverse())year.add(new Option(y,y))
       year.value=years.includes(previous)?previous:''
     }
     const filtered=mode==='upcoming'?upcoming:rows.filter(r=>!mode||(mode.startsWith('field:')?r.fields[fieldName]===mode.slice(6):relevant(key,r,mode))).map(row=>({row}))
     const matches=filtered.filter(({row,date})=>inPeriod(date?{date}:row,year.value,q.value)&&(!query||(key==='people'?personMatches(personIndex(row,values(row)),personQuery(query)):values(row).includes(query))||date?.includes(query)))
     if(offset>=matches.length)offset=0
     const list=el('div',results,null,'list')
     if(!matches.length)el('p',list,rows.length?'No matches for those filters.':c.prompt)
     for(const {row,date,label} of matches.slice(offset,offset+10)){
       const item=btn(list,'',()=>detail(row,()=>browse(key,{search:search.value,year:year.value,q:q.value,offset,archived:initial.archived,scope:mode})),'record')
       el('span',item,row.title)
       el('span',item,date?label+' · '+fmt(date):[dateLabel(row.date,fmt),summary(row,fmt)].filter(Boolean).join('  ·  '),'fine')
     }
     if(matches.length>10){
       const bar=el('div',results,null,'row')
       btn(bar,'Previous',()=>{offset-=10;draw()}).disabled=!offset
       el('span',bar,offset/10+1+' / '+Math.ceil(matches.length/10))
       btn(bar,'Next',()=>{offset+=10;draw()}).disabled=offset+10>=matches.length
     }
   }
   search.oninput=q.onchange=year.onchange=()=>{offset=0;draw()}
   if(scope)scope.onchange=search.oninput
   draw()
   btn(body,'All rooms',directory,'link')
 }
 function touch(action,index){
   const key=current
   if(!key)return
   if(isPortfolio(key)&&office.action(action,index))return
   if(['cycling','dining','film','globe','training','metrics','recovery'].includes(action)){
     choose(action);return
   }
   if(key==='finance'&&privacy&&action!=='add'){browse(key);return}
   const row=shown[index]
   if(row)detail(row)
   else if(action==='add'||action==='plan')edit(key)
   else browse(key)
 }
 function showDashboard(visible=true){
   if(!current)return
   if(isPortfolio(current))office.openCommand(visible?'primary':'hide')
   else fold(!visible)
 }
 const count=()=>errors.has(current)?null:cache.get(current)?.length??null
 async function dashboardRows(key,retry){
   if(retry||!cache.has(key)||pending.size)await load(key)
   if(errors.has(key))throw new Error(errors.get(key))
   return [...cache.get(key),...filed.get(key)]
 }
 return {show,showDashboard,count,visit,touch,browse,directory,edit,detail,dashboardRows,db,entries,load,office,
   mask(){if(current==='finance'){privacy=true;paint()}},
   refreshPortfolio:async()=>{
   await load('career');post({type:'ms-lane:changed',room:'career'})
 }}
}
