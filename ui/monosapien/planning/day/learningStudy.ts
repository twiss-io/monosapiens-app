import {icon} from './craft';
import {cover,mountGallery,type DisplayItem} from './collectionGallery';
import {savedNoteAction} from './liveRecords';
import {uploadPath} from './attachmentPath';
import style from './learningStudy.css?inline';

type Note={title:string,id:string,milestone_date?:string};
type Kind='Certificate'|'Photo'|'Reflection'|'Lesson'|'Milestone'|'Skill'|'Resource'|'Note';
type Piece={title:string,date:string,kind:Kind,note?:Note,record?:any};
const marker=/^(Certificate|Photo|Reflection|Lesson|Milestone) · (\d{4}-\d\d-\d\d) · (.+)$/i;
const photoPath=/^Photo copy · inbox\/files\/(study-[a-f0-9]{32}\.jpg)\s*$/m;
function validDate(value:unknown){
 const s=String(value||'');
 return /^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().startsWith(s)?s:''
}
function notePiece(note:Note):Piece{
 const raw=String(note.title||'Untitled note'),parts=raw.match(marker);
 const label=parts?.[1]||raw.match(/^(Lesson|Reflection) · /i)?.[1]||'Note';
 return {note,title:parts?.[3]||raw.replace(/^(Lesson|Reflection) · /i,''),kind:(label[0].toUpperCase()+label.slice(1).toLowerCase()) as Kind,date:validDate(parts?.[2]||note.milestone_date)}
}
const fileName=()=> 'study-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')+'.jpg';
// Store a resized copy through the existing vault attachment flow, never in the note or browser storage.
async function photoCopy(file:File){
 if(!/^image\/(jpeg|png|webp)$/.test(file.type)||file.size>20*1024*1024)throw Error('Choose a JPEG, PNG or WebP under 20 MB.');
 const img=new Image(),url=URL.createObjectURL(file);
 try{
  img.src=url;await img.decode();
  const ratio=Math.min(1,1440/Math.max(img.naturalWidth,img.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
  const g=canvas.getContext('2d')!;g.fillStyle='#fff';g.fillRect(0,0,canvas.width,canvas.height);g.drawImage(img,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.7,.5]){
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));
   if(blob&&blob.size<=1024*1024)return new File([blob],fileName(),{type:'image/jpeg'})
  }
  throw Error('Try a smaller photo.')
 }finally{URL.revokeObjectURL(url)}
}
export function mountStudy(host:HTMLElement,ctx:any,folder:string,entries:any[],notes:Note[],onNote:(note:Note)=>void,arrive=false){
 if(!document.getElementById('studyStyle')){
  const s=document.createElement('style');s.id='studyStyle';s.textContent=style;document.head.append(s)
 }
 const {api,escape:e}=ctx;
 const today=validDate(ctx.life()?.today)||new Date().toISOString().slice(0,10);
 const kindMap=new Map<string,Kind>([['credential','Certificate'],['resource','Resource'],['skill','Skill'],['milestone','Milestone']]);
 const pieces:Piece[]=entries.filter(v=>kindMap.has(v.type)&&v.name&&!v.unconfirmed&&!v.hidden)
  .map(record=>({title:record.name,record,kind:kindMap.get(record.type)!,date:validDate(record.milestone_date||record.fields?.date)}));
 pieces.push(...notes.map(notePiece));
 let start=0,year='',term='',kind='';
 const shell=document.createElement('div');shell.className='stShell';
 shell.innerHTML='<div class="stTop"><button type="button" class="stEnter">'+icon('open',16)+'View in 3D</button><button type="button" class="stAdd">'+icon('plus',16)+'Add milestone</button></div>'+
  '<div class="stFilters"><input type="search" placeholder="Find a title" aria-label="Search study titles"><select aria-label="Collection"></select></div>'+
  '<div class="stShelf"></div><div class="stBar"><select aria-label="Year"></select><div class="stNav"><button type="button" aria-label="Previous shelf">'+icon('left',16)+'</button><span aria-live="polite"></span><button type="button" aria-label="Next shelf">'+icon('chev',16)+'</button></div></div>';
 host.append(shell);
 const get=<T extends HTMLElement=HTMLElement>(s:string)=>shell.querySelector<T>(s)!;
 const shelf=get('.stShelf'),years=get<HTMLSelectElement>('.stBar select'),kinds=get<HTMLSelectElement>('.stFilters select');
 const search=get<HTMLInputElement>('.stFilters input'),enter=get<HTMLButtonElement>('.stEnter');

 const [previous,next]=shell.querySelectorAll<HTMLButtonElement>('.stNav button');
 const sheet=host.closest<HTMLElement>('.psSheet')!;
 const stage=document.createElement('section');stage.className='stWalk';stage.tabIndex=0;stage.setAttribute('aria-label','Learning gallery. Drag to turn. Left and right arrows rotate. W and S move forward and back.');
 let walker:ReturnType<typeof mountGallery>=null;
 function leave(){
  walker?.cleanup();walker=null;stage.remove();sheet.scrollTop=0;
  if(enter.isConnected&&!enter.hidden)enter.focus({preventScroll:true})
 }
 // Bound peak JPEG memory on fast turns and skip offscreen artwork before
 // fetching the note or its attachment. Opening the detail always has priority.
 let inFlight=0;
 const queue:{alive:()=>boolean;run:()=>Promise<void>}[]=[];
 function pump(){
  while(inFlight<2&&queue.length){
   const job=queue.shift()!;
   if(!job.alive())continue;
   inFlight++;void job.run().finally(()=>{inFlight--;pump()})
  }
 }
 function preview(p:Piece,alive:()=>boolean){
  return new Promise<HTMLImageElement|null>(resolve=>{
   const run=async()=>{
    try{
     const data=await read(p);
     resolve(alive()?await photo(String(data.body||'')):null)
    }catch{resolve(null)}
   };
   queue.push({alive,run});pump()
  })
 }
 function exhibit(piece:Piece):DisplayItem{
  return {kind:piece.kind,title:piece.title,date:piece.date,empty:false,open:()=>show(piece),
   image:piece.note&&['Photo','Certificate','Reflection','Milestone'].includes(piece.kind)?alive=>preview(piece,alive):undefined}
 }
 function filtered(){
  return pieces.filter(p=>(!year||(year==='none'?!p.date:p.date.startsWith(year)))&&(!kind||p.kind===kind)&&p.title.toLowerCase().includes(term))
 }
 function fillGallery(index=start){
  if(!walker)return;
  const lineup=filtered().map(exhibit);
  if(!lineup.length&&pieces.length){leave();return}
  if(!year&&!kind&&!term)for(const k of ['Certificate','Photo','Reflection','Milestone']){
   if(lineup.length>=4)break;
   if(!lineup.some(p=>p.kind===k))lineup.push({kind:k,title:k,empty:true,date:'',open:()=>add(k)})
  }
  walker.update(lineup,index)
 }
 const life=new MutationObserver(()=>{
  if(host.isConnected)return;
  life.disconnect();walker?.cleanup();walker=null;stage.remove()
 });
 life.observe(document.body,{childList:true,subtree:true});
 function walk(){
  if(walker){fillGallery();sheet.scrollTop=0;stage.focus({preventScroll:true});return}
  const head=sheet.querySelector<HTMLElement>('.sheetTop');
  if(!head)return;
  head.before(stage);
  walker=mountGallery(stage,leave,()=>{leave();sheet.querySelector<HTMLButtonElement>('.sheetTop .eyebrow button,.sheetTop button[data-act=brief-back]')?.click()});
  if(!walker){enter.hidden=true;stage.remove();return}
  fillGallery();sheet.scrollTop=0;stage.focus({preventScroll:true})
 }
 const card=document.createElement('dialog');card.className='stOverlay stCard';host.append(card);
 let owner:HTMLElement|null=null,dirty=false,saving=false;
 const loaded=new Map<string,Promise<any>>();
 function read(p:Piece){
  if(p.note&&!savedNoteAction(p.note.id,folder))return Promise.reject(Error('Invalid note'));
  const endpoint=p.note?'/api/vault/notes/'+p.note.id:'/api/entities/'+encodeURIComponent(p.title)+'?type='+encodeURIComponent(p.record.type);
  const key=p.note?endpoint:endpoint+'#'+p.record.id;
  if(!loaded.has(key)){
   loaded.set(key,Promise.resolve().then(()=>api(endpoint)).then(data=>{
    if(p.note?data.id!==p.note.id:data.entity?.id!==p.record.id||data.entity?.type!==p.record.type)throw Error('Different item');
    return data
   }).catch(error=>{loaded.delete(key);throw error}));
   if(loaded.size>12)loaded.delete(loaded.keys().next().value!)
  }
  return loaded.get(key)!
 }
 const photos=new Map<string,Promise<HTMLImageElement|null>>();
 async function photo(body:string){
  const name=body.match(photoPath)?.[1];
  if(!name||!host.isConnected)return null;
  if(!photos.has(name)){
   const pending=Promise.resolve().then(()=>api('/api/vault/study-image?name='+name)).then(async data=>{
    if(!host.isConnected||typeof data.image!=='string'||!/^data:image\/jpeg;base64,\/9j\//.test(data.image))throw Error('Invalid image');
    const img=new Image();img.alt='Saved photo';img.src=data.image;await img.decode();return img
   }).catch(()=>{photos.delete(name);return null});
   photos.set(name,pending);if(photos.size>6)photos.delete(photos.keys().next().value!)
  }
  return photos.get(name)!
 }
 async function picture(target:HTMLElement,body:string){
  const img=await photo(body);
  if(!img||!target.isConnected)return false;
  target.replaceChildren(img);return true
 }
 function dismiss(){
  if(saving)return;
  if(dirty){
   const box=card.querySelector<HTMLElement>('.stDiscard')!;box.hidden=false;box.querySelector('button')!.focus();return
  }
  card.close();card.replaceChildren();if(owner?.isConnected)owner.focus({preventScroll:true})
 }
 card.oncancel=evt=>{evt.preventDefault();dismiss()};
 function open(title:string){
  owner=document.activeElement as HTMLElement;dirty=saving=false;
  walker?.stop();host.append(card);
  card.setAttribute('aria-label',title);
  card.innerHTML='<div class="stCardTop"><span>'+e(title)+'</span><button type="button" aria-label="Close details">'+icon('close',20)+'</button></div>';
  card.querySelector('button')!.onclick=dismiss;
 }
 async function show(p:Piece){
  open(p.kind+(p.date?' · '+p.date:''));
  const area=document.createElement('div');area.className='stDetail';
  area.innerHTML='<h2>'+e(p.title)+'</h2><div class="stPhoto"></div><p role="status">Opening…</p>';
  const art=area.querySelector<HTMLElement>('.stPhoto')!;
  if(p.kind==='Certificate')art.append(cover(exhibit(p)));
  card.append(area);card.showModal();
  const body=area.querySelector('p')!;
  try{
   const data=await read(p);
   if(!area.isConnected)return;
   if(p.note){
    const value=String(data.body||'');
    body.textContent=value.replace(photoPath,'').trim()||'Saved in Learning.';
    if(photoPath.test(value)&&!await picture(area.querySelector('.stPhoto')!,value)){
     body.textContent+='\n\nPhoto saved in Inbox files. Preview unavailable on this device.\n'+value.match(photoPath)![1]
    }
   }else{
    const fields=data.entity.fields||{};
    body.textContent=Object.entries(fields).filter(([key,v])=>/^(issuer|date|by|skill|kind|description|level|status|notes|author|source|topic|summary|reflection|url)$/.test(key)&&typeof v==='string'&&v.trim())
     .map(([key,v])=>key[0].toUpperCase()+key.slice(1)+' · '+v).join('\n')||'Saved in Learning.'
   }
  }catch{body.textContent='I couldn’t open this item. Close it and try again, or check your records.'}
 }
 function add(initial='Milestone'){
  open('Add to my collection');
  const form=document.createElement('form');
  form.innerHTML='<label>What are you keeping?<select name="kind">'+['Milestone','Certificate','Photo','Reflection'].map(v=>'<option>'+v+'</option>').join('')+'</select></label>'+
   '<label>Title<input name="title" placeholder="A class, an idea, a breakthrough…" maxlength="80" required></label>'+
   '<label>When did it happen?<input type="date" name="date" required max="'+today+'" value="'+today+'"></label>'+
   '<label>What changed for you?<textarea name="reflection" maxlength="4000" rows="3" placeholder="One thing I’ll use again…"></textarea></label>'+
   '<label>Photo <small>JPEG, PNG or WebP · saved as a smaller copy in Inbox files</small><input type="file" name="photo" accept="image/jpeg,image/png,image/webp"></label>'+
   '<p role="status"></p><button class="stSave">Save to Learning</button>'+
   '<div class="stDiscard" hidden>Discard this draft? <button type="button">Keep editing</button><button type="button">Discard</button></div>';
  card.append(form);
  const control=(key:string)=>form.elements.namedItem(key) as HTMLInputElement;
  const type=control('kind'),file=control('photo'),title=control('title'),date=control('date'),reflection=control('reflection');
  const save=form.querySelector('button')!,status=form.querySelector('p')!;
  const [keep,discard]=form.querySelectorAll<HTMLButtonElement>('.stDiscard button');
  keep.onclick=()=>{keep.parentElement!.hidden=true;title.focus()};
  discard.onclick=()=>{dirty=false;dismiss()};
  type.value=initial;
  type.onchange=()=>{file.required=type.value==='Photo';reflection.required=type.value==='Reflection'};
  type.dispatchEvent(new Event('change'));
  form.oninput=()=>{dirty=true;status.textContent=''};
  let attached='',uploaded:File|undefined;
  form.onsubmit=async evt=>{
   evt.preventDefault();
   if(saving)return;
   if(!title.value.trim()||!validDate(date.value)||date.value>today){status.textContent='Give it a title and a date up to today.';return}
   if(reflection.required&&!reflection.value.trim()){status.textContent='Add a reflection.';return}
   const chosen=file.files?.[0];
   const text=reflection.value.trim(),prefix=type.value+' · '+date.value+' · '+title.value.trim();
   const fields=Array.from(form.querySelectorAll('input,select,textarea,button')) as HTMLInputElement[];
   saving=true;fields.forEach(el=>el.disabled=true);status.textContent='Saving…';
   try{
    if(chosen&&chosen!==uploaded){
     const copy=await photoCopy(chosen);
     if(!form.isConnected)return;
     const result=await api('/api/vault/upload?name='+copy.name,'POST',copy);
     const path=uploadPath(result.path);
     if(path!=='inbox/files/'+copy.name)throw Error('Image name changed');
     uploaded=chosen;attached=path
    }
    if(!form.isConnected)return;
    const content=[text,chosen?'Photo copy · '+attached:''].filter(Boolean).join('\n\n')||prefix;
    const result=await api('/api/vault/notes','POST',{title:prefix,body:content,folder});
    if(!form.isConnected)return;
    if(!savedNoteAction(result.id,folder))throw Error('Missing note');
    const note={title:prefix,id:result.id};
    loaded.set('/api/vault/notes/'+note.id,Promise.resolve({...note,body:content}));
    dirty=false;saving=false;dismiss();onNote(note);added(note);void ctx.refresh?.()
   }catch(err){
    status.textContent=err instanceof Error&&/^(Choose a|Try a smaller)/.test(err.message)?err.message:
     (attached?'Photo saved in Inbox files. ':'')+'I couldn’t confirm the milestone. Check Learning before you retry.'
   }finally{saving=false;fields.forEach(el=>el.disabled=false)}
  };
  card.showModal();title.focus()
 }
 function options(){
  const dated=[...new Set(pieces.map(p=>p.date.slice(0,4)).filter(Boolean))].sort().reverse();
  years.replaceChildren(new Option('All years',''),...dated.map(y=>new Option(y,y)));
  if(pieces.some(p=>!p.date))years.add(new Option('Undated','none'));
  years.value=year;
  kinds.replaceChildren(new Option('All items',''),...[...new Set(pieces.map(p=>p.kind))].sort().map(k=>new Option(k,k)));
  kinds.value=kind
 }
 function paint(){
  const matches=filtered();
  enter.disabled=!!pieces.length&&!matches.length;
  const page=matches.slice(start,start+3);
  shelf.replaceChildren();
  const empty=!pieces.length;
  const count=matches.length;
  get('.stNav span').textContent=empty?'Choose your first piece':!count?'No matches':(start+1)+'–'+(start+page.length)+' of '+count;
  previous.disabled=!start;next.disabled=start+3>=count;
  previous.hidden=next.hidden=count<=3;
  years.hidden=empty;get('.stFilters').hidden=empty;
  const stands:Piece[]=empty?(['Certificate','Photo','Reflection'] as Kind[]).map(kind=>({title:kind,kind,date:''})):page;
  stands.forEach(p=>{
   const element=document.createElement('button');element.type='button';
   const medal=p.kind==='Certificate',isPrint=p.kind==='Photo';
   element.className='stPiece '+(medal?'stFrame':isPrint?'stPrint':'stBook');
   element.setAttribute('aria-label',(empty?'Add ':'Open ')+p.title+(p.date?' · '+p.date:''));
   element.title=element.getAttribute('aria-label')!;
   element.dataset.item=String(pieces.indexOf(p));
   element.innerHTML='<span class="stFace" aria-hidden="true"></span><span class="stName"><small>'+e(empty?'+ Add':p.kind)+(p.date?'<span> · '+e(p.date.slice(0,4))+'</span>':'')+'</small><b>'+e(p.title)+'</b></span>';
   element.onclick=()=>empty?add(p.kind):show(p);
   shelf.append(element);
   const front=element.querySelector<HTMLElement>('.stFace')!;
   const metadata=empty?{...p,empty:true}:exhibit(p);
   front.append(cover(metadata));
   if(!empty&&p.note&&['Photo','Certificate','Reflection','Milestone'].includes(p.kind)){
    void preview(p,()=>element.isConnected).then(img=>{
     if(img&&element.isConnected){front.replaceChildren(cover(metadata,img));element.dataset.photo='ready'}
    }).catch(()=>{})
   }
  })
 }
 function reset(){start=0;paint()}
 function sort(){pieces.sort((a,b)=>b.date.localeCompare(a.date)||Number(a.kind==='Note')-Number(b.kind==='Note'))}
 function added(note:Note){
  const piece=notePiece(note);pieces.unshift(piece);sort();
  year=kind=term=search.value='';options();start=Math.floor(pieces.indexOf(piece)/3)*3;paint();
  const slot=shelf.querySelectorAll<HTMLElement>('.stPiece')[pieces.indexOf(piece)%3];
  slot?.classList.add('stNew');
  get('.stNav span').textContent='Added to Learning';fillGallery(pieces.indexOf(piece))
 }
 years.onchange=()=>{year=years.value;reset()};
 search.oninput=()=>{term=search.value.trim().toLowerCase();reset()};
 kinds.onchange=()=>{kind=kinds.value;reset()};
 previous.onclick=()=>{start=Math.max(start-3,0);paint()};
 next.onclick=()=>{start+=3;paint()};
 get('button.stAdd').onclick=()=>add();
 enter.onclick=walk;
 sort();options();paint();
 if(arrive&&!sheet.querySelector('.workLane')&&host.closest('.psView')?.getAttribute('data-layout')==='default')walk();
 return {added}
}
