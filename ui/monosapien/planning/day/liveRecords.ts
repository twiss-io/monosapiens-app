import {resultPages} from './resultPages';
import {release} from './release';
import {reflectionEditor,type ReflectionEditor} from './journalAdapter';
export type {ReflectionEditor} from './journalAdapter';
import {gem,icon,names} from './craft';
import {parseCard,scanCard} from './scan/index';

type Task={id:number,text:string,star:boolean,done:boolean,project:string,tags:string[]};
type Person={id:string,name:string,circle:string,last_met:string,role:string,orgs:string[],notes:string,version:string};
type Note={id:string,title:string,folder:string,updated:string,body:string,version:string};
type Pillar={id:string,title:string,pct:number};
type Entry={dir:boolean,name:string,path:string,size:number|null};
type Field=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement;
type Write={path:string,method:'POST'|'PUT'|'PATCH'|'DELETE',payload?:object,label:string};
type Bucket={title:string,matches:(index:number)=>boolean};
const vault='/api/vault/';
const dayId=/^\d{4}-\d\d-\d\d$/;
const personId=/^[a-z0-9-]{1,80}$/;
const noteId=/^(?:\d\d-[a-z0-9-]+|inbox)\/(?:[a-z0-9-]{1,80}|_overview)$/;
// Creates and moves can mint a new slug. Only link to the server's returned
// ID in the intended folder. Updates keep their original ID.
export function savedNoteAction(id:unknown,folder?:string){
 if(typeof id!=='string'||!noteId.test(id)||folder&&id.split('/')[0]!==folder)return;
 return 'rec-note-'+id
}
function savedAction({path,method,payload}:Write,result:{id?:unknown}|undefined){
 if(method==='PUT'){
  if(path.startsWith('notes/'))return savedNoteAction(path.slice(6));
  if(path.startsWith('people/')&&personId.test(path.slice(7)))return 'rec-person-'+path.slice(7);
 }
 if(method!=='POST')return;
 const id=result?.id;
 if(path==='people'&&typeof id==='string'&&personId.test(id))return 'rec-person-'+id;
 if(path==='notes'||path.startsWith('notes/')&&path.endsWith('/move')){
  const destination=payload as {folder?:string,to?:string};
  return savedNoteAction(id,destination?.to||destination?.folder||'inbox')
 }
}
const byName=(values:string[])=>Array.from(new Set(values.filter(Boolean))).sort((a,b)=>a.localeCompare(b));
const ymd=(d:Date)=>d.toISOString().slice(0,10);
const shifted=(day:string,n:number)=>ymd(new Date(Date.parse(day+'T12:00:00Z')+n*86400000));
const localDay=()=>ymd(new Date(Date.now()-new Date().getTimezoneOffset()*60000));
const entryDate=new Intl.DateTimeFormat('en-SG',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
const dayLabel=(day:string)=>{
 const stamp=dayId.test(day)?Date.parse(day+'T12:00:00Z'):NaN;
 return Number.isFinite(stamp)?entryDate.format(stamp):day
};
const taskDate=(t:Task)=>t.tags.find(x=>/^on-\d{4}-\d\d-\d\d$/.test(x))?.slice(3)||'';
const join=(...parts:string[])=>parts.filter(Boolean).join(' · ');
const version=(data:{version:string})=>{
 if(!data.version)throw Error('Missing record version. Reopen this record before saving.');
 return data.version
};
const orgNames=(p:Person)=>(p.orgs||[]).join(', ');
const personCaption=(p:Person)=>join(p.role,orgNames(p),p.circle);
// Task IDs are line numbers. The same title can recur in another project
// or on another day, so compare the entire row the user selected.
const taskSnapshot=(t:Task)=>JSON.stringify([t.text,t.done,t.star,t.project,t.tags]);
const taskCaption=(t:Task)=>join(t.done?'Completed':t.star?'Priority':'Open',dayLabel(taskDate(t)),t.project,...t.tags.filter(v=>v!=='on-'+taskDate(t)).map(v=>'#'+v));
const folderName=(name:string)=>name==='inbox'?'Inbox':name.replace(/^\d\d-/,'').replaceAll('-',' ').replace(/^./,c=>c.toUpperCase());

export function makeRecords({api,show,escape,btn,item,main,small,tone,filed,refresh,isRemote=()=>false,isTrial=()=>false,isNative=()=>false,compose=(_text:string)=>{},
 onReflectionReady=undefined as ((editor:ReflectionEditor)=>void)|undefined}){
 const e=(value:unknown)=>escape(String(value??''));
 const get=(path:string)=>api(vault+path);
 const field=(key:string,label:string,value='',type='text')=>'<label class="recField">'+label+
  '<input autocomplete="off" type="'+type+'" name="'+key+'" value="'+e(value)+'"></label>';
 const area=(key:string,label:string,value='',rows=6)=>'<label class="recField">'+label+
  // The HTML parser consumes the first newline after <textarea>.
  '<textarea rows="'+rows+'" name="'+key+'">\n'+e(value)+'</textarea></label>';
 const prose=(text:string)=>'<div class="recProse">'+e(text)+'</div>';
 const help=(text:string)=>'<p class="recHelp">'+e(text)+'</p>';
 const pair=(...parts:string[])=>'<div class="recActions">'+parts.join('')+'</div>';
 const allTasks=small('rec-tasks','All tasks','back'),allNotes=small('rec-notes','All notes','back');
 const library=small('rec-knowledge','Knowledge','back');
 const dataSource=(name:string,options:string[])=>'<datalist id="rec-'+name+'">'+options.map(v=>'<option value="'+e(v)+'"></option>').join('')+'</datalist>';
 const today=async()=>{const d=(await api('/api/life').catch(()=>null))?.today;return dayId.test(d)?d:localDay()};
 const initials=(name:string)=>'<span class="recAvatar">'+e(name.trim().split(/\s+/).slice(0,2).map(n=>Array.from(n)[0]||'').join('').toUpperCase())+'</span>';
 const active=(el:HTMLElement)=>el.isConnected&&!el.closest('[hidden]');
 let commit:(()=>void)|undefined;
 let pick:(()=>void)|undefined;
 let listed:Map<number,string>|undefined;
 // Keep the draft in the editor. A detached or replaced drawer must never
 // keep prompting about a previous record.
 const forms=new WeakMap<HTMLElement,{changed:()=>boolean,saving:()=>boolean,holdJournal?:()=>()=>void,reflection?:ReflectionEditor}>();
 function currentForm(){
  const view=document.querySelector<HTMLElement>('.liveRecords .recHost');
  return view&&active(view)?forms.get(view):undefined
 }
 function unsaved(){
  const form=currentForm();
  return !!form&&(form.saving()||form.changed())
 }
 function canLeave(){
  const form=currentForm();
  if(!form)return true;
  if(form.saving())return false;
  return !form.changed()||window.confirm('Discard your unsaved changes? Choose Cancel to keep editing.')
 }

 // A request belongs to one drawer element. Never paint its response over
 // another drawer, even when the same contact has been re-opened.
 function load(action:string,title:string,tag:string,render:(view:HTMLElement)=>Promise<void>,reflect=false){
  commit=pick=undefined;
  const slot=reflect?'<div class="reflectionTalk"></div>':'';
  show(title,slot+'<div class="recHost" aria-busy="true">'+tone('Loading…')+'</div>',tag,reflect?'liveRecords isReflection':'liveRecords');
  const view=document.querySelector<HTMLElement>('.liveRecords .recHost')!;
  void render(view).catch(error=>{
   if(active(view))view.innerHTML=tone(e(error.message||'Unable to load the record.'))+small(action,'Try again','reset')
  }).finally(()=>view.setAttribute('aria-busy','false'))
 }
 function headline(view:HTMLElement,text:string){
  const title=view.closest('.sheet')?.querySelector('h2');
  if(title)title.textContent=text;
 }
 function list(view:HTMLElement,tools:string,rows:{label:string,render:()=>string}[],empty:string,what:string,buckets:Bucket[]=[],filter?:{label:string,values:string[],matches:(i:number,v:string)=>boolean}){
  const groups=buckets.length?[{title:'All',matches:()=>true},...buckets]:[];
  const options=filter?.values.length?'<select aria-label="'+filter.label+'" class="recSelect"><option value="">'+filter.label+'</option>'+
   filter.values.map(v=>'<option value="'+e(v)+'">'+e(v)+'</option>').join('')+'</select>':'';
  const switches=groups.length?'<div class="recTabs">'+groups.map((b,i)=>'<button type="button" aria-pressed="'+(!i)+'">'+b.title+
   '<span>'+rows.filter((_,j)=>b.matches(j)).length+'</span></button>').join('')+'</div>':'';
  view.innerHTML=tools+(rows.length?
   switches+'<div class="recFind"><input type="search" aria-label="Search '+what+'" placeholder="Search '+what+'" class="recSearch">'+options+'</div>'+
   '<div class="recList"></div><div class="recEmpty" hidden>'+tone('No matches.')+'</div>':tone(empty));
  const search=view.querySelector<HTMLInputElement>('.recSearch');
  if(!search)return;
  const select=view.querySelector<HTMLSelectElement>('.recSelect');
  const update=resultPages(view.querySelector<HTMLElement>('.recList')!,rows.map(row=>row.label),i=>rows[i].render());
  let group=0;
  function refine(){
   const count=update(search!.value,i=>(!groups.length||groups[group].matches(i))&&
    (!select?.value||!filter||filter.matches(i,select.value)));
   view.querySelector<HTMLElement>('.recEmpty')!.hidden=count>0
  }
  refine();
  search.addEventListener('input',refine);
  select?.addEventListener('change',refine);
  const tabs=view.querySelectorAll('button[aria-pressed]');
  tabs.forEach((tab,i)=>tab.addEventListener('click',()=>{
   group=i;tabs.forEach((t,j)=>t.setAttribute('aria-pressed',String(i===j)));refine()
  }))
 }
 function registerDraft(view:HTMLElement,saving:()=>boolean){
  // Check the actual values, including programmatic card scans, and ignore
  // the journal date selector. Changing it is navigation, not an edit.
  const fields=Array.from(view.querySelectorAll<Field>('input[name]:not([name=day]),textarea[name],select[name]'));
  const read=(field:Field)=>field instanceof HTMLInputElement&&field.type==='checkbox'?field.checked:field.value;
  let initial=fields.map(read);
  forms.set(view,{changed:()=>fields.some((field,n)=>read(field)!==initial[n]),saving});
  return ()=>{initial=fields.map(read)}
 }
 function form(view:HTMLElement,action:string,contents:string,submit:string,back:string,build:(value:(key:string)=>string)=>Write,remove?:{request:Write,warning:string,after:string}){
  const danger=remove?'<details class="recDanger"><summary>'+remove.request.label+'</summary>'+help(remove.warning)+
   '<button class="recConfirm" type="button">Confirm · '+remove.request.label+'</button></details>':'';
  view.innerHTML=contents+'<div class="recMsg" role="alert"></div>'+main('rec-save',submit,'check')+back+danger;
  const msg=view.querySelector<HTMLElement>('.recMsg')!;
  const value=(key:string)=>view.querySelector<Field>('[name="'+key+'"]')!.value;
  let busy=false,uncertainNote=false;
  const markSaved=registerDraft(view,()=>busy);
  const send=async(deleting=false,keepOpen=false)=>{
   if(!active(view)||busy||view.hasAttribute('data-scanning'))return;
   let request:Write;
   try{request=deleting?remove!.request:build(value)}
   catch(error){msg.textContent=(error as Error).message;msg.scrollIntoView({block:'nearest'});return}
   // A second create can produce a different filename on Mac. The first
   // request may already have reached the vault, even on a network error.
   const creatingNote=request.path==='notes'&&request.method==='POST';
   if(creatingNote&&uncertainNote&&!window.confirm('This note may already be saved. Save again and risk a duplicate?'))return;
   busy=true;msg.textContent=deleting?'Removing…':'Saving…';
   const controls=view.closest('.sheet')!.querySelectorAll<Field|HTMLButtonElement>('button:enabled,input:enabled,select:enabled,textarea:enabled');
   controls.forEach(el=>el.disabled=true);
   let saved:{id?:unknown,version?:string}|undefined;
   try{
    saved=await api(request.path.startsWith('/api/')?request.path:vault+request.path,request.method,request.payload);
    if(keepOpen&&(typeof saved?.version!=='string'||!saved.version.trim()))throw Error('Save unconfirmed. Your draft is still here.');
   }catch(error){
    busy=false;
    if(!active(view))return;
    controls.forEach(el=>el.disabled=false);
    const err=error as Error&{status?:number};
    if(err.status===409||/409|conflict|elsewhere|version mismatch/i.test(err.message)){
     msg.innerHTML='This record changed elsewhere. Copy your edits before reloading.'+small(action,'Load current version','reset');
     view.querySelector<HTMLButtonElement>('[data-act="rec-save"]')!.disabled=true;
     view.querySelector<HTMLButtonElement>('.recConfirm')?.setAttribute('disabled','');
     commit=undefined
    }else if(creatingNote){
     uncertainNote=true;
     msg.textContent='Save unconfirmed. Check your notes before trying again. Your draft is still here. '+(err.message||'')
    }else msg.textContent=err.message||'Save failed. Your edits are still here.';
    msg.scrollIntoView({block:'nearest'});
    return
   }
   if(!active(view)){refresh();return}
   if(keepOpen){
    busy=false;markSaved();msg.textContent='';
    controls.forEach(el=>el.disabled=false);
    return saved!.version
   }
   forms.delete(view);
   if(!deleting){filed(request.label,savedAction(request,saved));return}
   view.closest('.sheet')!.querySelector<HTMLButtonElement>('[data-act=close]')!.disabled=false;
   commit=undefined;
   headline(view,'Removed');
   view.innerHTML='<div class="recReceipt" role="status">'+icon('check',34)+tone('The record was removed.')+'</div>'+remove!.after;
   view.closest('.sheet')?.scrollTo(0,0);
   refresh()
  };
  commit=()=>send();
  view.querySelector('.recConfirm')?.addEventListener('click',()=>send(true));
  // The conversation stays open after saving. It must use the same
  // validation, optimistic version and conflict handling as the button.
  return ()=>send(false,true)
 }
 function cardPicker(view:HTMLElement){
  const photo=view.querySelector<HTMLInputElement>('input[type=file]')!;
  const status=view.querySelector<HTMLElement>('.recScanStatus')!;
  pick=()=>{if(active(view)&&!view.hasAttribute('data-scanning'))photo.click()};
  photo.addEventListener('change',async()=>{
   const file=photo.files?.[0];photo.value='';
   if(!file||!active(view))return;
   if(file.size>20*1024*1024){status.textContent='Choose a photo under 20 MB.';return}
   const controls=view.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLButtonElement>('input,textarea,button');
   controls.forEach(el=>el.disabled=true);
   view.setAttribute('data-scanning','');
   status.textContent='Reading the card on this device…';
   try{
    const card=await scanCard(file);
    if(!active(view))return;
    // Keep any existing typing. Phone and email use dedicated inputs on
    // capture and are stored as editable lines in the contact notes.
    const lines:string[]=[];
    for(const key of ['name','role','company','phone','email','website'] as const){
     const val=card[key].trim();
     if(!val)continue;
     const input=view.querySelector<HTMLInputElement>('[name="'+key+'"]');
     if(input&&!input.value)input.value=val;
     else if(input?.value!==val)lines.push(key[0].toUpperCase()+key.slice(1)+' · '+val)
    }
    const notes=view.querySelector<HTMLTextAreaElement>('[name="notes"]')!;
    notes.value=[notes.value,...lines.filter(l=>!notes.value.includes(l))].filter(Boolean).join('\n');
    status.textContent='Review the details and notes before saving. The photo stays on this device.';
    view.querySelector<HTMLElement>('.recRaw')!.innerHTML='<details><summary>Text from the card</summary>'+prose(card.raw)+'</details>';
   }catch{status.textContent='Try a clearer photo of one English-language card or enter the details below.'}
   finally{controls.forEach(el=>el.disabled=false);view.removeAttribute('data-scanning')}
  })
 }
 async function personForm(view:HTMLElement,action:string,id?:string){
  const source=await get(id?'people/'+id:'people');
  if(!active(view))return;
  const p:Person|undefined=id?source:undefined;
  const scan=p?'':btn('rec-pick',icon('camera',21)+'Scan a name card','recScan')+
   '<input type="file" accept="image/*" hidden><div class="recScanStatus" role="status">Review the scan before saving. Only the fields below go to People.</div><div class="recRaw"></div>';
  const date=p?.last_met||'';
  const fields=field('name','Full name',p?.name)+field('role','Role',p?.role)+field('company','Organisations · separate with commas',p&&orgNames(p))+
    '<div class="recPair">'+field('circle','Circle',p?.circle)+field('last_met','Last met',date,!date||dayId.test(date)?'date':'text')+'</div>'+
    (p?'':field('phone','Phone · with country code','','tel')+field('email','Email','','email'))+
    area('notes','Notes and contact details',p?.notes,5)+
    (p?'':help('Phone and email will appear in the contact notes.'));
  form(view,action,scan+fields,id?'Save changes':'Save contact',id?small('rec-person-'+id,'Back to contact','back'):small('rec-people','All contacts','back'),value=>{
   const name=value('name').trim(),company=value('company').trim();
   if(!name)throw Error('Enter a name before saving.');
   const details=p?[]:['phone','email'].filter(k=>value(k).trim()).map(k=>(k==='email'?'Email':'Phone')+' · '+value(k).trim());
   const data={name,role:value('role'),circle:value('circle'),last_met:value('last_met'),notes:[...details,value('notes')].filter(Boolean).join('\n'),
    ...(!p||company!==orgNames(p)?{orgs:company.split(',').map(org=>org.trim()).filter(Boolean)}:{})};
   if(!p){
    const similar=source.people.find((v:Person)=>v.name.trim().toLocaleLowerCase()===name.toLocaleLowerCase());
    if(similar&&view.querySelector<HTMLInputElement>('.recDuplicate input:checked')?.value!==similar.id){
     const warning=view.querySelector<HTMLElement>('.recDuplicate')||document.createElement('label');
     warning.className='recDuplicate';
     warning.innerHTML='<input type="checkbox" value="'+e(similar.id)+'">Save a separate contact named '+e(name);
     view.querySelector('.recMsg')!.before(warning);
     throw Error('Someone with this name already exists.')
    }
    return {path:'people',method:'POST',payload:data,label:'Contact'}
   }
   return {path:'people/'+id,method:'PUT',payload:{...data,version:version(p)},label:'Contact'}
  },p?{request:{path:'people/'+id+'?version='+encodeURIComponent(version(p)),method:'DELETE',label:'Delete contact'},
   warning:'Move '+p.name+' and their contact notes to the People trash?',after:small('rec-people','All contacts','back')}:undefined);
  if(!p)cardPicker(view)
 }
 async function people(view:HTMLElement){
  const [{people:rows},day]:[{people:Person[]},string]=await Promise.all([get('people'),today()]);
  if(!active(view))return;
  const month=shifted(day,-30);
  rows.sort((a,b)=>(b.last_met||'').localeCompare(a.last_met||'')||a.name.localeCompare(b.name));
  list(view,pair(small('rec-addPerson','New contact','plus'),small('rec-scan','Scan a card','camera')),
   rows.map(p=>{
    const caption=join(personCaption(p),dayLabel(p.last_met));
    return {label:join(p.name,caption),render:()=>item('rec-person-'+e(p.id),e(p.name),e(caption),'chev',initials(p.name))}
   }),
   'No contacts yet. Add someone you met or scan a name card.','people',[
    {title:'Last 30 days',matches:i=>rows[i].last_met>=month&&rows[i].last_met<=day},
    {title:'Catch up',matches:i=>!!rows[i].last_met&&rows[i].last_met<month}
   ],{label:'All circles',values:byName(rows.map(p=>p.circle)),matches:(i,v)=>rows[i].circle===v});
 }
 async function contact(view:HTMLElement,id:string){
  const p:Person=await get('people/'+id);
  if(!active(view))return;
  headline(view,p.name||id);
  const card=parseCard((p.notes||'').replace(/\b\d{4}-\d\d-\d\d\b/g,''));
  const first=p.name.trim().split(/\s+/)[0];
  const notes=(p.notes||'').replace(/^## Notes from meetings\s*$/,'').trim();
  view.innerHTML='<div class="recIdentity">'+initials(p.name||id)+'<div><b>'+e(personCaption(p)||'Personal contact')+'</b>'+
   help(p.last_met?'Last met '+dayLabel(p.last_met):'No meeting date yet')+'</div></div>'+
   pair(small('rec-follow-'+id,'Follow up','calendar'),small('rec-editPerson-'+id,'Edit contact','edit'))+
   '<details class="recDisclosure"><summary>Draft a message '+icon('mail',18)+'</summary>'+
   area('message','For '+e(p.name),'Hi '+first+', it was great catching up. When would be a good time to continue our conversation?',4)+
   (!release&&isTrial()?help('Copy the text to use it outside this trial.'):
    field('mobile','WhatsApp · start with + and the country code',card.phone,'tel')+
    '<div class="recPhoneHint recMsg" role="status"></div>'+field('address','Email address',card.email,'email')+
    help('Review the recipient and message. You choose when to send in WhatsApp or your email app.')+
    '<div class="recActions"><a class="recWA" target="_blank" rel="noopener noreferrer">WhatsApp '+icon('open',15)+'</a><a class="recMail">Email '+icon('open',15)+'</a></div>')+
   '<button class="link recCopy" type="button">Copy draft</button><div role="status" class="recMsg"></div></details>'+
   (notes?prose(notes):help('You can add meeting notes in Edit contact.'))+
   '<button type="button" class="link recAsk">Ask about this person '+icon('next',16)+'</button>'+small('rec-people','All contacts','back');
  const draft=view.querySelector<HTMLTextAreaElement>('[name=message]')!;
  const status=view.querySelector<HTMLElement>('.recCopy + .recMsg')!;
  // Only changed values count. The suggested text is safe to dismiss.
  registerDraft(view,()=>false);
  view.querySelector('.recAsk')!.addEventListener('click',()=>{if(canLeave())compose('What do I know about '+p.name+'?')});
  view.querySelector('.recCopy')!.addEventListener('click',async()=>{
   try{await navigator.clipboard.writeText(draft.value);status.textContent='Copied.'}
   catch{draft.select();status.textContent='Select Copy to keep this draft.'}
  });
  if(isTrial())return;
  const update=()=>{
   const mobile=view.querySelector<HTMLInputElement>('[name=mobile]')!.value.replace(/[\s().-]/g,'');
   const address=view.querySelector<HTMLInputElement>('[name=address]')!.value.trim();
   const message=encodeURIComponent(draft.value.trim());
   const link=(key:string,url:string)=>{
    const a=view.querySelector<HTMLAnchorElement>(key)!;
    if(message&&url)a.href=url;else a.removeAttribute('href')
   };
   // Never treat a local number from OCR as an international recipient.
   const international=/^\+[1-9]\d{7,14}$/.test(mobile);
   view.querySelector<HTMLElement>('.recPhoneHint')!.textContent=mobile&&!international
    ?'Check the number and add the country code, for example +65 for Singapore.':'';
   link('.recWA',international?'https://wa.me/'+mobile.slice(1)+'?text='+message:'');
   link('.recMail',/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(address)?'mailto:'+address+'?body='+message:'');
   status.textContent=''
  };
  view.addEventListener('input',update);update()
 }
 async function tasks(view:HTMLElement){
  const [{tasks:rows},day]:[{tasks:Task[]},string]=await Promise.all([get('tasks'),today()]);
  if(!active(view))return;
  listed=new Map(rows.map(t=>[t.id,taskSnapshot(t)]));
  rows.sort((a,b)=>Number(a.done)-Number(b.done)||Number(b.star)-Number(a.star)||(taskDate(a)||'z').localeCompare(taskDate(b)||'z'));
  const focus=(t:Task)=>!t.done&&(t.star||taskDate(t)===day||t.tags.some(x=>x.toLowerCase()==='today'));
  const choices=byName(rows.flatMap(t=>[...t.tags.map(v=>'#'+v),t.project?'+'+t.project:'']));
  list(view,main('rec-addTask','New task','plus'),rows.map(t=>{
    const caption=taskCaption(t);
    return {label:join(t.text,caption),render:()=>item('rec-task-'+e(t.id),e(t.text),e(caption),'chev',icon(t.done?'check':t.star?'star':'time',21))}
   }),'No tasks yet.','tasks',[
    {title:'Open',matches:i=>!rows[i].done},{title:'Today',matches:i=>focus(rows[i])},
    {title:'Priority',matches:i=>!rows[i].done&&rows[i].star},{title:'Done',matches:i=>rows[i].done}
   ],{label:'Tag or project',values:choices,matches:(i,v)=>v[0]==='#'?rows[i].tags.includes(v.slice(1)):rows[i].project===v.slice(1)})
 }
 async function task(view:HTMLElement,action:string,previous?:Map<number,string>,contactId?:string){
  const data=await get('tasks');
  if(!active(view))return;
  const editing=action.startsWith('rec-editTask-'),existing=editing||action.startsWith('rec-task-');
  const id=Number(action.split('-').at(-1)),t:Task|undefined=existing?data.tasks.find((row:Task)=>row.id===id):undefined;
  if(existing&&(!t||previous?.has(id)&&previous.get(id)!==taskSnapshot(t))){
   view.innerHTML=tone('The list has changed. Open the latest tasks to check the right one.')+allTasks;return
  }
  const path='tasks/'+id,v=version(data);
  if(t&&!editing){
   listed=new Map([[id,taskSnapshot(t)]]);
   form(view,action,prose(t.text)+tone(e(taskCaption(t))),t.done?'Reopen task':'Mark complete',
    pair(small('rec-editTask-'+id,'Edit task','edit'),allTasks),()=>({
     path,method:'PATCH',payload:{done:!t.done,expect:t.text,version:v},label:t.done?'Task reopened':'Task completed'
    }),{request:{path:path+'?'+new URLSearchParams({version:v,expect:t.text}),method:'DELETE',label:'Delete task'},
     warning:'Permanently delete “'+t.text+'”?',after:allTasks});
   return
  }
  const [projects,p,day]=await Promise.all([get('projects').catch(()=>null),contactId?get('people/'+contactId):null,today()]);
  if(!active(view))return;
  const options=byName([...(projects?.projects||[]).map(v=>v.name),...data.tasks.map((t:Task)=>t.project)]);
  const tags=t?t.tags.filter(x=>x!=='on-'+taskDate(t)).join(', '):p?'follow-up':'';
  const formFields=field('title','What needs doing?',t?.text||(p?'Follow up with '+p.name:''))+
   field('project','Project · optional',t?.project)+dataSource('project',options)+field('tags','Tags · separate with commas',tags)+
   field('date','Plan for',t?taskDate(t):p?shifted(day,1):'','date')+
   help('The date is saved as a tag. Your Today list shows tasks for that date, priorities and #Today. No alert is scheduled.')+
   '<label class="recPriority"><input type="checkbox" name="star" '+(t?.star?'checked':'')+'>Mark as a priority</label>';
  form(view,action,formFields,t?'Save changes':p?'Save follow-up':'Save task',p?small('rec-person-'+contactId,'Back to contact','back'):allTasks,value=>{
   const title=value('title').trim(),date=value('date');
   if(!title)throw Error('Enter a task.');
   const tags=Array.from(new Set(value('tags').split(',').map(x=>x.trim().replace(/^#/,'').replace(/\s+/g,'-')).filter(Boolean)));
   if(tags.some(tag=>!/^[a-zA-Z][\p{L}\p{N}_-]*$/u.test(tag)))throw Error('Start tags with a letter. Use letters, numbers, underscores or dashes.');
   if(tags.some(tag=>/^on-\d{4}-\d\d-\d\d$/.test(tag)))throw Error('Use the date picker to choose a day for this task.');
   if(date)tags.push('on-'+date);
   const star=view.querySelector<HTMLInputElement>('[name=star]')!.checked;
   return {path:t?path:'tasks',method:t?'PATCH':'POST',payload:{title,project:value('project').trim(),tags,star,version:v,...(t?{expect:t.text}:{})},label:p?'Follow-up task':'Task'}
  });
  view.querySelector('[name=project]')!.setAttribute('list','rec-project')
 }
 async function notes(view:HTMLElement,inbox:boolean){
  const {notes}: {notes:Note[]}=await get('notes');
  if(!active(view))return;
  const rows=notes.filter(n=>!inbox||n.folder==='inbox').sort((a,b)=>(b.updated||'').localeCompare(a.updated||''));
  list(view,pair(small('rec-addNote','New note','plus'),small('rec-journal','Journal','pen')),
   rows.map(n=>{
    const caption=join(folderName(n.folder),dayLabel(n.updated));
    return {label:join(n.title,caption),render:()=>item('rec-note-'+e(n.id),e(n.title),e(caption),'chev',icon('note',20))}
   }),
   inbox?'Your inbox is clear.':'No notes yet.','notes',[],inbox?undefined:{
    label:'All folders',values:byName(rows.map(n=>folderName(n.folder))),matches:(i,v)=>folderName(rows[i].folder)===v});
  view.insertAdjacentHTML('beforeend',pair(inbox?allNotes:small('rec-inbox','Inbox','mail'),library))
 }
 async function destination(selected='inbox',exclude=''){
  const {pillars=[]}:{pillars:Pillar[]}=await get('pillars');
  const choices=[{id:'inbox',title:'Inbox'},...pillars.filter(p=>/^\d\d-[a-z0-9-]+$/.test(p.id)&&!p.id.startsWith('00-'))];
  return '<label class="recField">'+(exclude?'Move to':'Save in')+'<select name="folder">'+choices.filter(p=>p.id!==exclude)
   .map(p=>'<option value="'+e(p.id)+'" '+(p.id===selected?'selected':'')+'>'+e(p.title)+'</option>').join('')+'</select></label>'
 }
 async function note(view:HTMLElement,action:string,id?:string){
  const path='notes/'+id;
  const n:Note|undefined=id?await get(path):undefined;
  if(!active(view))return;
  if(n&&action.startsWith('rec-note-')){
   headline(view,n.title);
   view.innerHTML=tone(e(folderName(n.folder)))+prose(n.body||'No text in this note.')+
    pair(small('rec-editNote-'+id,'Edit note','edit'),small('rec-moveNote-'+id,'Move','next'))+allNotes;return
  }
  const back=n?small('rec-note-'+id,'Back to note','back'):allNotes;
  if(n&&action.startsWith('rec-moveNote-')){
   const dest=await destination('',n.folder);
   if(!active(view))return;
   form(view,action,prose(n.title)+help('Currently in '+folderName(n.folder))+dest,'Move note',back,value=>{
    if(!value('folder'))throw Error('Choose a destination.');
    return {path:path+'/move',method:'POST',payload:{to:value('folder'),version:version(n)},label:'Note · '+folderName(value('folder'))}
   });return
  }
  const dest=n?'':await destination();
  if(!active(view))return;
  form(view,action,field('title','Title',n?.title)+area('body','Note',n?.body,8)+dest,n?'Save changes':'Save note',back,value=>{
   const title=value('title').trim();if(!title)throw Error('Give this note a title.');
   return {path:n?path:'notes',method:n?'PUT':'POST',payload:{title,body:value('body'),...(n?{version:version(n)}:{folder:value('folder')})},label:'Note'}
  },n?{request:{path:path+'?version='+encodeURIComponent(version(n)),method:'DELETE',label:'Delete note'},
   warning:'Move “'+n.title+'” to the trash?',after:allNotes}:undefined)
 }
 async function journal(view:HTMLElement,action:string,selected?:string,fromChat=false,reflect=false){
  const [day,index]=await Promise.all([today(),get('journal').catch(()=>null)]);
  const date=selected||day,path='journal/'+date;
  const data=await get(path);
  if(!active(view))return;
  if(typeof data?.body!=='string'||data.day!==undefined&&data.day!==date)throw Error('Couldn’t load this journal entry.');
  const days:string[]=index?.days?.filter((value:string)=>dayId.test(value)&&Number.isFinite(Date.parse(value)))||[];
  const save=journalEditor(view,date,days,data,date===day,undefined,fromChat);
  if(reflect&&date===day){
   const body=view.querySelector<HTMLTextAreaElement>('textarea[name=body]')!;
   body.placeholder='What stood out today?';
   const hint=view.querySelector<HTMLElement>('.recMsg')!;
   hint.textContent=onReflectionReady?'':'What stood out today? Write here and save when you’re ready.';
   if(!document.hidden&&!matchMedia('(pointer:coarse)').matches){
    body.setSelectionRange(body.value.length,body.value.length);body.focus({preventScroll:true});
    body.scrollTop=body.scrollHeight
   }
   const draft=forms.get(view)!;
   const mount=view.closest('.sheet')!.querySelector<HTMLElement>('.reflectionTalk')!;
   const editor=reflectionEditor({mount,text:body,active:()=>active(view)&&currentForm()===draft,
    busy:draft.saving,changed:draft.changed,conflicted:()=>!commit,save});
   draft.reflection=editor;
   onReflectionReady?.(editor)
  }
 }
 function journalEditor(view:HTMLElement,date:string,days:string[],data:any,isToday:boolean,draft?:string,fromChat=false){
  const path='journal/'+date,action='rec-day-'+date;
  const archive=days.length?'<details class="recDisclosure"><summary>Saved entries · '+days.length+icon('down',16)+'</summary>'+
   (days.length>31?'<select class="recSelect recMonth" aria-label="Month of saved entries"></select>':'')+
   '<div class="recArchive"></div></details>':'';
  const dateTools='<div class="recCalendar">'+small('rec-day-'+shifted(date,-1),'Previous','left')+small('rec-journal','Today','calendar')+
   small('rec-day-'+shifted(date,1),'Next','chev')+'</div>'+field('day','Journal date',date,'date')+archive;
  const saveInPlace=form(view,action,dateTools+area('body',isToday?'What would you like to remember about today?':dayLabel(date),data.body,9),
   'Save journal entry',fromChat?small('chat-main','Back to chat','left'):allNotes,value=>{
    const body=value('body');if(!body.trim())throw Error('Write a thought to keep.');
    return {path,method:'PUT',payload:{body,version:version(data)},label:'Journal entry · '+dayLabel(date)}
   });
  const text=view.querySelector<HTMLTextAreaElement>('textarea[name=body]')!;
  const entries=view.querySelector<HTMLElement>('.recArchive');
  if(entries){
   const month=view.querySelector<HTMLSelectElement>('.recMonth');
   const months=[...new Set(days.map(d=>d.slice(0,7)))].sort().reverse();
   if(month){
    const formatter=new Intl.DateTimeFormat('en-SG',{month:'long',year:'numeric',timeZone:'UTC'});
    for(const ym of months)month.add(new Option(formatter.format(new Date(ym+'-01T00:00:00Z')),ym));
    if(months.includes(date.slice(0,7)))month.value=date.slice(0,7)
   }
   const draw=()=>{
    entries.innerHTML=days.filter(d=>!month||d.startsWith(month.value)).map(d=>small('rec-day-'+d,e(dayLabel(d)))).join('');
    entries.scrollTop=0
   };
   if(month)month.onchange=draw;
   draw()
  }
  let original=text.value;
  if(draft!==undefined){
   text.value=draft;
   view.querySelector<HTMLElement>('.recMsg')!.textContent='Your draft was recovered. Review it before saving.'
  }
  const save=view.querySelector<HTMLButtonElement>('[data-act=rec-save]')!;
  const updateSave=()=>{
   // A version conflict permanently disables this copy of the form.
   if(!active(view)||!commit||forms.get(view)?.saving())return;
   const same=original===text.value;
   const saved=same&&!!original.trim();
   save.disabled=same||!text.value.trim();
   save.classList.toggle('recSaved',saved);
   save.querySelector('span')!.textContent=saved?'Saved':original.trim()?'Save changes':'Save journal entry'
  };
  text.addEventListener('input',updateSave);updateSave();
  // Retain the original version across timeout so a later edit is never
  // overwritten on reconnect. Resume is local only, with no automatic write.
  forms.get(view)!.holdJournal=()=>{
   const copy=text.value;
   return ()=>load(action,'Journal','Daily reflection',async target=>{
    journalEditor(target,date,days,data,false,copy,fromChat)
   })
  };
  const picker=view.querySelector<HTMLInputElement>('[name=day]')!;
  picker.addEventListener('change',()=>{
   const next=picker.value;
   picker.value=date;
   if(next!==date&&dayId.test(next))handle('rec-day-'+next);
  });
  return async()=>{
   if(save.disabled||!commit)return false;
   const next=await saveInPlace();
   if(!next)return false;
   original=text.value;
   data={...data,body:original,version:next};
   updateSave();
   return true
  }
 }
 const memoryTitles={user:'About you',memory:'Notes for Monosapiens'};
 type Target=keyof typeof memoryTitles;
 async function memory(view:HTMLElement){
  const data:Record<Target,string[]>=await api('/api/memory');
  if(!active(view))return;
  const rows=(['user','memory'] as const).flatMap(target=>data[target].map(content=>({content,target})));
  list(view,help(!release&&isTrial()?'These entries are stored in this PC’s trial vault.':'Keep personal context and instructions for Monosapiens here.')+
   pair(small('rec-about','About you','plus'),small('rec-instruction','Agent note','plus')),
   rows.map(({target,content},j)=>({label:join(content,memoryTitles[target]),
    render:()=>item('rec-memoryEdit-'+j,e(content),memoryTitles[target],'chev',icon(target==='user'?'star':'note',19))})),
   'Add a preference or a note to get started.','memory',[
    {title:'About you',matches:i=>rows[i].target==='user'},{title:'Agent notes',matches:i=>rows[i].target==='memory'}
   ]);
  // Edit the exact text shown at selection time. A changed list must never
  // rebind an old row number to someone else's memory.
  view.querySelector('.recList')?.addEventListener('click',event=>{
   const button=(event.target as Element).closest<HTMLButtonElement>('[data-act^="rec-memoryEdit-"]');
   if(!button)return;
   event.preventDefault();
   const {target,content}=rows[Number(button.dataset.act!.slice('rec-memoryEdit-'.length))];
   load('rec-memory','Edit memory','Memory',next=>memoryForm(next,target,content))
  });
  view.insertAdjacentHTML('beforeend',library)
 }
 async function memoryForm(view:HTMLElement,target:Target,old?:string){
  const editing=old!==undefined,path='/api/memory';
  const back=small('rec-memory','All memories','back');
  form(view,'rec-memory',area('content',memoryTitles[target],old,7)+help(target==='user'?'Keep details such as how you like to be addressed.':'Describe how you prefer Monosapiens to work with you.'),
   editing?'Save changes':'Remember this',back,value=>{
    const content=value('content').trim();
    if(!content)throw Error('Write something to remember.');
    if(isTrial()&&content.length>2000)throw Error('Keep each entry within 2,000 characters.');
    return {path,method:editing?'PUT':'POST',payload:{target,...(editing?{old}:{}),content},label:'Memory'}
   },editing?{request:{path,method:'DELETE',label:'Forget this entry',payload:{target,old}},
    warning:'Remove this entry from memory? This cannot be undone here.',after:back}:undefined)
 }
 function openDir(dir:string){
  const clean=dir.replaceAll('\\','/');
  if(clean&&clean.split('/').some(part=>!part||part.startsWith('.')))return;
  load('rec-files','Files','Vault',view=>files(view,clean))
 }
 async function files(view:HTMLElement,dir:string){
  const {files:rows}:{files:Entry[]}=await get('files?dir='+encodeURIComponent(dir));
  if(!active(view))return;
  const parts=dir?dir.split('/'):[];
  const limit=isRemote()?2:25;
  const crumbs=['Vault',...parts].map((part,i)=>'<button type="button" class="recCrumb" data-depth="'+i+'">'+e(part)+'</button>').join(icon('chev',13));
  const allowed=isRemote()?' accept=".pdf,.txt,.md,.csv,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.heic,.webp,.gif,.webm,.mp3,.mp4,.m4a,.wav,.ogg"':'';
  const upload=main('rec-pick','Upload files','plus')+'<input type="file" multiple hidden'+allowed+'>'+
   help('Saved to Inbox / files · '+limit+' MB per file.'+(isTrial()?' Choose documents, photos or audio.':''))+
   '<div class="recTransfer" role="status" aria-live="polite"></div>';
  const size=(n:number|null)=>n==null?'':n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
  const folder='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 5h7l2 3h9v11H3zM3 10h18" stroke-linejoin="round"/></svg>';
  list(view,upload+'<nav class="recCrumbs" aria-label="Folders">'+crumbs+'</nav>',
   rows.map((f,i)=>({label:join(f.name,f.path,f.dir?'Folder':size(f.size)),render:()=>f.dir?item('rec-folder-'+i,e(f.name),'Folder','chev',folder):
    '<details class="item recFile"><summary>'+icon('note',20)+'<span><b>'+e(f.name)+'</b><small>'+size(f.size)+' · Show location</small></span>'+icon('down',15)+'</summary>'+
    '<div>Open this location in the vault on your computer.<code>'+e(f.path)+'</code>'+
    '<button type="button" class="link recCopyLocation">Copy file path</button><span class="recMsg" role="status"></span></div></details>'})),
   'This folder is empty.','this folder');
  view.insertAdjacentHTML('beforeend',library);
  view.querySelector('.recList')?.addEventListener('click',async event=>{
   const target=event.target as Element;
   const folder=target.closest<HTMLButtonElement>('[data-act^="rec-folder-"]');
   if(folder){
    event.preventDefault();
    openDir(rows[Number(folder.dataset.act!.slice(11))].path);
    return
   }
   const button=target.closest('.recCopyLocation');
   if(!button)return;
   const parent=button.parentElement!,status=parent.querySelector<HTMLElement>('.recMsg')!;
   try{await navigator.clipboard.writeText(parent.querySelector('code')!.textContent!);status.textContent='Copied.'}
   catch{status.textContent='Select the path above to copy it.'}
  });
  view.querySelectorAll<HTMLButtonElement>('.recCrumb').forEach(b=>b.addEventListener('click',()=>openDir(parts.slice(0,Number(b.dataset.depth)).join('/'))));
  const input=view.querySelector<HTMLInputElement>('[type=file]')!;
  const button=view.querySelector<HTMLButtonElement>('[data-act=rec-pick]')!;
  const status=view.querySelector<HTMLElement>('.recTransfer')!;
  pick=()=>{if(active(view)&&!button.disabled)input.click()};
  input.addEventListener('change',async()=>{
   const selection=Array.from(input.files||[]);
   input.value='';
   if(!selection.length||button.disabled||!active(view))return;
   button.disabled=true;
   status.replaceChildren();
   let count=0;
   for(const file of selection){
    if(!active(view))break;
    const line=status.appendChild(document.createElement('div'));
    line.textContent='Uploading '+file.name+'…';
    try{
     if(!file.size)throw Error('This file is empty.');
     if(file.size>limit*1048576)throw Error('Choose a file up to '+limit+' MB.');
     const result=await api(vault+'upload?name='+encodeURIComponent(file.name),'POST',file);
     line.textContent='Saved · '+String(result.path).replaceAll('\\','/');
     count++
    }catch(error){line.textContent=file.name+' · '+((error as Error).message||'Upload failed.');line.className='recMsg'}
   }
   button.disabled=false;
   if(count){
    if(active(view))status.insertAdjacentHTML('beforeend',small('rec-uploads','Show uploaded files','chev'));
    refresh()
   }
  })
 }
 async function sources(view:HTMLElement){
  const s=await api('/api/sources');
  if(!active(view))return;
  const services=[
   ['vault','Vault','Private records and files','note'],
   ['calendar','Calendar','Schedule sync','calendar'],
   ['hermes','Hermes','Agent connection','star'],
   ['voice','Voice',isNative()?'Windows transcription and voice':s.local?'Local voice service':'Dashboard voice session','mic']
  ];
  view.innerHTML=(isNative()?help('Your records live in the Windows vault. Voice is idle between conversations.'):!release&&(isTrial()||s.local)?help('This PC hosts a trial vault. Local capture works separately from Hermes and calendar sync.'):help('Connection status at the time you opened this screen.'))+
   '<div class="recServices">'+services.map(([k,label,caption,g])=>'<div class="item">'+icon(g,20)+'<span><b>'+label+'</b><small>'+caption+'</small></span>'+
    '<strong class="recState '+(s[k]?'isOn':'')+'">'+(s[k]?(k==='calendar'?'Synced':'Connected'):(k==='voice'?'Idle':k==='calendar'?'No sync':'Offline'))+'</strong></div>').join('')+'</div>'+
   pair(small('rec-sources','Refresh','reset'),library)
 }
 async function inventory(view:HTMLElement){
  const [notes,people,files,journal,plugins,jobs]=await Promise.all([
   get('notes').catch(()=>null),get('people').catch(()=>null),get('files?dir=inbox%2Ffiles').catch(()=>null),get('journal').catch(()=>null),
   isNative()?null:api('/api/plugins').catch(()=>null),api('/api/automations').catch(()=>null)
  ]);
  if(!active(view))return;
  const counts=[
   ['rec-notes','Notes',notes?.notes.length],['rec-people','People',people?.people.length],
   [files?'rec-uploads':'rec-files','Files in Inbox',files?.files.filter(f=>!f.dir).length],['rec-journal','Journal days',journal?.days.length],
   ['tools-plugins','Tools enabled',plugins?.tools?.filter(t=>t.enabled).length],['tools-plugins','Skills enabled',plugins?.skills?.filter(t=>t.enabled).length],
   ['tools-automations',jobs?.local?'Automation drafts':'Automations',jobs?.automations.length],
   ['rec-inbox','Inbox notes',notes?.notes.filter(n=>n.folder==='inbox').length]
  ];
  const latest:Note|undefined=notes?.notes.sort((a:Note,b:Note)=>(b.updated||'').localeCompare(a.updated||''))[0];
  view.innerHTML='<div class="recTiles">'+counts.filter(([k])=>!isNative()||k!=='tools-plugins').map(([k,label,n])=>btn(k,'<b>'+e(n??'—')+'</b><span>'+label+icon('chev',15)+'</span>','recTile')).join('')+'</div>'+
   (counts.some(c=>c[2]==null)?help('A dash means this count is unavailable.'):'')+
   (latest?'<h3 class="recSection">Recently updated</h3>'+item('rec-note-'+e(latest.id),e(latest.title),e(join(folderName(latest.folder),dayLabel(latest.updated)))):'')+library
 }
 async function knowledge(view:HTMLElement){
  const [p,n]=await Promise.all([get('pillars').catch(()=>null),get('notes').catch(()=>null)]);
  if(!active(view))return;
  const coverage:Pillar[]=(p?.pillars||[]).filter((p:Pillar)=>/^(0[1-9]|1[0-2])-[a-z0-9-]+$/.test(p.id));
  const percent=(p:Pillar)=>Math.max(0,Math.min(100,Math.round(Number(p.pct)||0)));
  const average=coverage.length?Math.round(coverage.reduce((sum,x)=>sum+percent(x),0)/coverage.length):0;
  const lowest=[...coverage].sort((a,b)=>percent(a)-percent(b))[0];
  const links=[['rec-notes','Notes','note'],['rec-inbox','Inbox','mail'],['rec-memory','Memory','star'],['rec-files','Files','open'],
   ['rec-inventory','Inventory','check'],['rec-sources','Sources','reset']];
  const ring=coverage.length?'<div class="recCover"><div class="recRing" style="--arc:'+average+'%"><b>'+average+'%</b></div>'+
   '<div><b>Knowledge coverage</b>'+help(coverage.filter(p=>percent(p)>=50).length+' of '+coverage.length+' pillars at 50% or more'+(n?' · '+n.notes.length+(n.notes.length===1?' note':' notes'):''))+'</div></div>':'';
  view.innerHTML=ring+'<nav class="recLinks" aria-label="Knowledge tools">'+links.map(([k,label,g])=>btn(k,icon(g,19)+label,'recTile')).join('')+'</nav>'+
   (lowest?'<h3 class="recSection">Your pillars</h3>'+help('Open a pillar to review your answers.'+(percent(lowest)<50?' Start with '+names[Number(lowest.id.slice(0,2))-1]+' to fill the biggest gap.':''))+
    '<div class="recCoverGrid">'+coverage.map(p=>{
     const id=p.id.slice(0,2),i=Number(id)-1,pc=percent(p);
     return btn('guide-'+id,gem(i,30)+'<span><b>'+names[i]+'</b><span class="recTrack"><i style="width:'+pc+'%"></i></span></span><small>'+pc+'%</small>','recMeter')
    }).join('')+'</div>':tone(p?'Your pillars have no coverage data yet.':'Pillar coverage unavailable.')+small('rec-knowledge','Refresh','reset'))+small('tools-all','All tools','back')
 }
 function handle(action:string,reflect=false):boolean{
  if(!action.startsWith('rec-'))return false;
  if(action==='rec-save'){commit?.();return true}
  if(action==='rec-pick'){pick?.();return true}
  if(!canLeave())return true;
  const previous=listed;listed=undefined;
  const open=(title:string,tag:string,render:(view:HTMLElement)=>Promise<void>)=>load(action,title,tag,render);
  const id=action.slice(action.indexOf('-',4)+1);
  if(action==='rec-people')open('People','Contacts',people);
  else if(action==='rec-addPerson'||action==='rec-scan')open(action==='rec-scan'?'Scan a card':'New contact','People',view=>personForm(view,action));
  else if(action.startsWith('rec-editPerson-')&&personId.test(id))open('Edit contact','People',view=>personForm(view,action,id));
  else if(action.startsWith('rec-person-')&&personId.test(id))open('Contact','People',view=>contact(view,id));
  else if(action.startsWith('rec-follow-')&&personId.test(id))open('Follow up','People',view=>task(view,action,previous,id));
  else if(action==='rec-tasks')open('Tasks','Today and beyond',tasks);
  else if(action==='rec-addTask'||/^rec-(task|editTask)-\d+$/.test(action))open(action==='rec-addTask'?'New task':action.startsWith('rec-task-')?'Task':'Edit task','Tasks',view=>task(view,action,previous));
  else if(action==='rec-notes'||action==='rec-inbox')open(action==='rec-notes'?'Notes':'Inbox','Your library',view=>notes(view,action==='rec-inbox'));
  else if(action==='rec-addNote')open('New note','Your library',view=>note(view,action));
  else if(/^rec-(note|editNote|moveNote)-/.test(action)&&noteId.test(id))open(action.startsWith('rec-note-')?'Note':action.startsWith('rec-edit')?'Edit note':'Move note','Your library',view=>note(view,action,id));
  else if(action==='rec-journal'||action.startsWith('rec-day-')&&dayId.test(id)){
   const fromChat=!!document.querySelector('#dialog .mainComposer,#dialog .recHost [data-act=chat-main]');
   const live=reflect&&action==='rec-journal';
   load(action,'Journal','Daily reflection',view=>journal(view,action,action==='rec-journal'?undefined:id,fromChat,live),live)
  }
  else if(action==='rec-memory')open('Memory','Knowledge',memory);
  else if(action==='rec-about'||action==='rec-instruction')open('New memory','Memory',view=>memoryForm(view,action==='rec-about'?'user':'memory'));
  else if(action==='rec-files'||action==='rec-uploads')openDir(action==='rec-files'?'':'inbox/files');
  else if(action==='rec-sources')open('Sources','Connections',sources);
  else if(action==='rec-knowledge')open('Knowledge','Your library',knowledge);
  else if(action==='rec-inventory')open('Inventory','Knowledge',inventory);
  else show('Record unavailable',tone('Reopen the list to choose a current record.'),'Library','liveRecords');
  return true
 }
 return {handle,canLeave,unsaved,reflection:()=>currentForm()?.reflection,holdJournal:()=>unsaved()?currentForm()?.holdJournal?.():undefined}
}
