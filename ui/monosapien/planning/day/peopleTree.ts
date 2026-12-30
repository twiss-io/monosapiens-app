import {icon} from './craft';
import style from './peopleTree.css?inline';

type Ledger={hours?:number,target?:number,spent?:number,budget?:number};
type Link={birthday?:string,dish?:string,by?:string,reminder?:string,archived?:boolean,years?:Record<string,Ledger>};
type Person={id:string,name:string,circle?:string,role?:string,last_met?:string,connection?:string,version?:string};
type Brief={name:string,birthday?:string,dish?:string,category?:string,introducedBy?:string,budget?:number,hoursTarget?:number,year?:number};
const path='/api/vault/people';
const normal=(s:string)=>s.trim().replace(/\s+/g,' ').normalize('NFKC').toLowerCase();
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const today=(ctx:any)=>ctx.life?.()?.today||new Date().toISOString().slice(0,10);
const money=(n:number)=>'S$'+n.toLocaleString('en-SG',{maximumFractionDigits:2});
const months='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
function birthday(raw:string){
 const value=normal(raw).replace(/,/g,'').replace(/(\d)(st|nd|rd|th)\b/,'$1');
 if(!value)return '';
 const iso=value.match(/^(?:(\d{4})-)?(\d\d)-(\d\d)$/);
 const dmy=value.match(/^(\d{1,2})[ ./\-]([a-z]+|\d\d?)(?:[ ./\-](\d{4}))?$/);
 const mdy=value.match(/^([a-z]+) (\d{1,2})(?: (\d{4}))?$/);
 const part=dmy?.[2]||mdy?.[1]||'';
 const m=Number(iso?.[2]||part)||months.findIndex(x=>x.toLowerCase()===part.slice(0,3))+1;
 const d=Number(iso?.[3]||dmy?.[1]||mdy?.[2]),year=iso?.[1]||dmy?.[3]||mdy?.[3];
 const md=String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0');
 const date=(year||'2000')+'-'+md;
 if(!Number.isFinite(Date.parse(date))||!new Date(date).toISOString().startsWith(date))throw Error('Use a valid birthday, such as 18 May or 1992-05-18.');
 return year?date:md
}
function displayDate(value?:string){
 if(!value)return '';
 const [m,d]=value.slice(-5).split('-').map(Number);
 return d+' '+months[m-1]+(value.length===10?' '+value.slice(0,4):'')
}
function decode(p:Person):Link{
 if(!p.connection)return {};
 try{
  const data=JSON.parse(p.connection);
  if(data&&typeof data==='object'&&!Array.isArray(data))return data
 }catch{}
 throw Error('This contact has unreadable details. Check the original before editing.')
}
async function contacts(ctx:any,writing=false):Promise<Person[]>{
 const {people,connectionSupported}=await ctx.api(path);
 if(writing&&connectionSupported!==true)throw Error('Reopen the updated Monosapiens app on your computer before saving People.');
 if(!Array.isArray(people))throw Error('Could not load contacts.');
 return people.filter(p=>typeof p.name==='string'&&/^[a-z0-9-]{1,80}$/.test(p.id))
}
function match(rows:Person[],name:string){
 const key=normal(name),found=rows.filter(p=>normal(p.name)===key);
 if(found.length>1)throw Error('Several people have that name. Choose the right profile in People.');
 return found[0]
}
function introducer(rows:Person[],value:string,id?:string){
 if(!value.trim())return '';
 const source=match(rows,value);
 if(!source)throw Error('Choose an existing introducer, or save that person first.');
 const visited=new Set([id]);
 let next:Person|undefined=source;
 while(next){
  if(visited.has(next.id))throw Error('Choose a different introducer. This would create a loop.');
  visited.add(next.id);
  const key:string|undefined=decode(next).by;
  next=key?rows.find(p=>p.id===key):undefined
 }
 return source.id
}
async function persist(ctx:any,p:Person|undefined,name:string,circle:string,info:Link,lastMet?:string){
 if(!name.trim()||/[\r\n]/.test(name+circle))throw Error('Enter a name and a single category.');
 const body={name:name.trim(),circle:circle.trim(),connection:JSON.stringify(info),...(lastMet!==undefined?{last_met:lastMet}:{})};
 if(p&&!p.version)throw Error('Reload the contact before saving.');
 const result=await ctx.api(p?path+'/'+p.id:path,p?'PUT':'POST',p?{...body,version:p.version}:body);
 if(p?!result.version:!result.id)throw Error('Save not confirmed. Check People before retrying.');
 return {id:p?.id||result.id,name:body.name,created:!p}
}
// Only invoked after a user has approved this contact on the board.
export async function storePerson(ctx:any,data:Brief){
 const rows=await contacts(ctx,true),name=data.name.trim();
 const p=match(rows,name);
 if(!p&&rows.some(v=>normal(v.name).startsWith(normal(name)+' ')))throw Error('Give the full name to distinguish this contact.');
 const info=p?decode(p):{};
 if(info.archived)throw Error('Restore this person in People first.');
 if(data.birthday!==undefined)info.birthday=birthday(data.birthday);
 if(data.dish!==undefined)info.dish=data.dish.trim();
 if(data.introducedBy!==undefined)info.by=introducer(rows,data.introducedBy,p?.id);
 if(data.budget!==undefined||data.hoursTarget!==undefined){
  const year=data.year??Number(today(ctx).slice(0,4));
  if(!Number.isInteger(year)||year<1900||year>9999)throw Error('Choose a valid year.');
  const book=((info.years??={})[year]??={});
  for(const [k,v] of [['budget',data.budget],['target',data.hoursTarget]] as const){
   if(v===undefined)continue;
   if(!Number.isFinite(v)||v<0)throw Error('Choose a nonnegative amount.');
   book[k]=v
  }
 }
 return persist(ctx,p,p?.name||name,data.category??p?.circle??'',info)
}

function nextDate(info:Link,now:string){
 const dates=[];
 if(info.reminder)dates.push({day:info.reminder,label:'Catch up'});
 if(info.birthday){
  const md=info.birthday.slice(-5);
  let year=Number(now.slice(0,4))+(md<now.slice(-5)?1:0);
  while(md==='02-29'&&new Date(year+'-02-29').getUTCDate()!==29)year++;
  dates.push({day:year+'-'+md,label:'Birthday'})
 }
 return dates.sort((a,b)=>a.day.localeCompare(b.day))[0]
}

// Surface at most one explicit date. A quiet contact alone isn't evidence.
export function circleReminder(people:Person[],day:string){
 const now=Date.parse(day);
 if(!Number.isFinite(now))return '';
 let best=8,label='';
 for(const p of people){
  if(!p?.connection||typeof p.name!=='string'||!p.name.trim())continue;
  try{
   const info=decode(p);
   if(info.archived)continue;
   const date=nextDate(info,day);
   if(!date)continue;
   const ahead=(Date.parse(date.day)-now)/86400000;
   if(!Number.isInteger(ahead)||ahead<0||ahead>=best)continue;
   best=ahead;
   const when=ahead===0?'today':ahead===1?'tomorrow':'in '+ahead+' days';
   label=(date.label==='Birthday'?p.name.split(' ')[0]+'’s birthday':'Catch up with '+p.name.split(' ')[0])+' · '+when
  }catch{continue}
 }
 return label
}

export function mountPeopleTree(host:HTMLElement,ctx:any){
 if(!document.getElementById('ptStyle')){
  const s=document.createElement('style');s.id='ptStyle';s.textContent=style;document.head.append(s)
 }
 const now=today(ctx),current=Number(now.slice(0,4));
 const pane=document.createElement('section');pane.className='ptTree';host.replaceChildren(pane);
 pane.innerHTML=`<div class="ptHead"><strong>Your circle</strong><button type="button" class="ptAdd">${icon('plus',15)}Add person</button></div>
  <div class="ptSearch"><input type="search" placeholder="Name, circle or dish" aria-label="Find people"><select aria-label="Filter people"><option value="">Active</option><option value="dates">Reminders</option><option value="archive">Archived</option></select></div>
  <p class="ptStatus" role="status">Opening your contacts…</p><div class="ptView"></div><div class="ptList"></div>
  <div class="ptLinks"><button type="button" data-act="rec-scan">${icon('camera',15)}Scan card</button><button type="button" data-act="rec-people">All contacts ${icon('chev',14)}</button></div>`;
 const get=<E extends HTMLElement=HTMLElement>(s:string)=>pane.querySelector<E>(s)!;
 const search=get<HTMLInputElement>('input'),filter=get<HTMLSelectElement>('select');
 const panel=get('.ptView'),list=get('.ptList'),status=get('.ptStatus'),plus=get<HTMLButtonElement>('.ptAdd');
 const initials=(p:Person)=>esc(p.name.trim().split(/\s+/).slice(0,2).map(w=>[...w][0]).join('').toUpperCase());
 const byId=new Map<string,Person>(),info=new Map<Person,Link>(),broken=new Set<Person>();
 let people:Person[]=[],matches:Person[]=[],focus='',start=0,year=current;
 const size=5;
 function due(p:Person){
  const event=nextDate(info.get(p)!,now);
  return event?event.label+' · '+(event.day===now?'Today':displayDate(event.day)):''
 }
 async function reload(message=''){
  plus.disabled=true;
  try{
   const rows=await contacts(ctx);
   if(!pane.isConnected)return;
   people=rows;byId.clear();info.clear();broken.clear();
   for(const p of people){
    byId.set(p.id,p);
    try{info.set(p,decode(p))}catch{info.set(p,{});broken.add(p)}
   }
   status.textContent=message;plus.disabled=false;draw()
  }catch{
   status.textContent=message+' Could not refresh your contacts.';
   const retry=document.createElement('button');retry.textContent='Retry';retry.onclick=()=>void reload();status.append(retry)
  }
 }
 function yearOptions(data:Link){
  const set=new Set([year,...Array.from({length:12},(_,i)=>current+2-i),...Object.keys(data.years||{}).map(Number).filter(Number.isInteger)]);
  return [...set].sort((a,b)=>b-a).map(n=>`<option ${year===n?'selected':''}>${n}</option>`).join('')
 }
 function profile(){
  const p=byId.get(focus);
  if(!p){panel.replaceChildren();return}
  const data=info.get(p)!,parent=byId.get(data.by||'');
  const linked=people.filter(v=>info.get(v)?.by===p.id&&!info.get(v)?.archived);
  const ledger=data.years?.[year]||{};
  const node=(v:Person)=>`<button type="button" class="ptNode" data-pt="${v.id}"><i>${initials(v)}</i><span>${esc(v.name)}</span></button>`;
  function progress(title:string,value?:number,limit?:number,cash=false){
   const number=(n?:number)=>n===undefined?'—':cash?money(n):n+' h';
   const pct=limit?Math.min(100,(value||0)/limit*100):0;
   return `<div class="ptMeasure"><small>${title}</small><b>${esc(number(value))}<span> / ${esc(number(limit))}</span></b>
    <meter min="0" max="100" value="${pct}" aria-label="${title}"></meter>
    ${cash&&limit!==undefined&&(value||0)>limit?'<em>'+money((value||0)-limit)+' over</em>':''}</div>`
  }
  panel.innerHTML=`<div class="ptMap" role="group" aria-label="Connections">
    ${parent?'<small>Introduced by</small>'+node(parent)+'<div class="ptStem"></div>':''}
    <button class="ptPerson" type="button"><i>${initials(p)}</i><strong>${esc(p.name)}</strong><small>${esc([p.circle,p.role].filter(Boolean).join(' · ')||'Personal contact')}</small></button>
    ${linked.length?'<div class="ptStem"></div><small>Introduced you to</small><div class="ptChildren">'+linked.slice(0,3).map(node).join('')+'</div>':''}
    ${linked.length>3?'<details><summary>All '+linked.length+' introductions</summary><div class="ptChildren">'+linked.map(node).join('')+'</div></details>':''}
    </div><div class="ptFacts">${esc([data.birthday&&'Birthday · '+displayDate(data.birthday),data.dish&&'Favourite · '+data.dish,data.reminder&&'Catch up · '+displayDate(data.reminder)].filter(Boolean).join('\n'))}</div>
    <div class="ptAnnual"><strong>Year in review</strong><select aria-label="Review year">${yearOptions(data)}</select></div>
    <div class="ptGrid">${progress('Together / goal',ledger.hours,ledger.target)}${progress('Spent / budget',ledger.spent,ledger.budget,true)}</div>
    <div class="ptLinks"><button type="button" data-act="rec-person-${p.id}">Contact notes</button><button type="button" class="ptEdit">Edit profile ${icon('edit',15)}</button></div>`;
  get<HTMLSelectElement>('.ptAnnual select').onchange=function(){year=Number((this as HTMLSelectElement).value);profile()};
  get('.ptEdit').onclick=get('.ptPerson').onclick=()=>edit(p);
  panel.querySelectorAll<HTMLButtonElement>('[data-pt]').forEach(b=>b.onclick=()=>{
   focus=b.dataset.pt!;filter.value=info.get(byId.get(focus)!)?.archived?'archive':'';search.value='';draw()
  })
 }
 function draw(){
  const term=normal(search.value);
  matches=people.filter(p=>{
   const data=info.get(p)!;
   return !!data.archived===(filter.value==='archive')&&(filter.value!=='dates'||nextDate(data,now))&&
    normal([p.name,p.circle,p.role,data.dish].join(' ')).includes(term)
  });
  matches.sort((a,b)=>(nextDate(info.get(a)!,now)?.day||'z').localeCompare(nextDate(info.get(b)!,now)?.day||'z')||a.name.localeCompare(b.name));
  const selected=matches.findIndex(p=>p.id===focus);
  if(selected<0)focus=matches[0]?.id||'';
  start=selected<0?0:Math.floor(selected/size)*size;
  profile();directory()
 }
 function directory(){
  const page=matches.slice(start,start+size),total=matches.length;
  list.innerHTML=page.map(p=>`<button type="button" aria-pressed="${focus===p.id}" class="ptRow"><i>${initials(p)}</i><span>${esc(p.name)}<small>${esc(due(p)||p.circle||'')}</small></span>${icon('chev',14)}</button>`).join('')+
   (total?`<div class="ptPager"><button type="button" aria-label="Previous people" ${start?'':'disabled'}>${icon('left',16)}</button>${start+1}–${start+page.length} of ${total}<button type="button" aria-label="Next people" ${start+size>=total?'disabled':''}>${icon('chev',16)}</button></div>`:
    '<p>'+(people.length?'No matching people.':'Add someone you’d like to stay close to.')+'</p>');
  list.querySelectorAll<HTMLElement>('.ptRow').forEach((b,i)=>b.onclick=()=>{
   focus=page[i].id;profile();directory();panel.scrollIntoView({block:'center'});get('.ptPerson').focus({preventScroll:true})
  });
  list.querySelectorAll<HTMLElement>('.ptPager button').forEach((b,i)=>b.onclick=()=>{start+=i?size:-size;directory()})
 }
 function edit(p?:Person){
  if(p&&broken.has(p)){status.textContent='Open Contact notes to check this record before editing.';return}
  const data=p?decode(p):{},initialYear=year;
  const modal=document.createElement('dialog');modal.className='ptModal';
  const field=(key:string,label:string,value='',attrs='')=>`<label>${label}<input name="${key}" value="${esc(value)}" ${attrs}></label>`;
  modal.innerHTML=`<form><div class="ptHead"><strong>${p?'Edit profile':'Add a person'}</strong><button type="button" aria-label="Close">${icon('close',18)}</button></div>
   ${field('name','Name',p?.name,'required maxlength="90"')}
   <div class="ptGrid">${field('category','Circle',p?.circle,'placeholder="Friend, Family…" maxlength="48"')}
   ${field('birthday','Birthday',displayDate(data.birthday),'placeholder="18 May" maxlength="30"')}</div>
   ${field('dish','Favourite dish',data.dish,'maxlength="120"')}
   ${field('source','Introduced by',byId.get(data.by||'')?.name,'list="ptSources" placeholder="Search by name" autocomplete="off"')}
   <datalist id="ptSources"></datalist>
   <div class="ptGrid">${field('last','Last met',p?.last_met,'type="date" max="'+now+'"')}
   ${field('reminder','Next reminder',data.reminder,'type="date"')}</div>
   <small>Reminders appear in People. No message is sent.</small>
   <div class="ptAnnual"><strong>Annual totals</strong><select name="year" aria-label="Edit year">${yearOptions(data)}</select></div>
   <div class="ptGrid">${[['hours','Hours together'],['target','Hours planned'],['spent','Spent (S$)'],['budget','Budget (S$)']].map(([k,label])=>field(k,label,'','type="number" step="0.01" min="0" max="999999999"')).join('')}</div>
   <p role="alert"></p><button class="ptSave" type="submit">Save to People</button>
   ${p?'<button class="ptArchive" type="button">'+(data.archived?'Restore to circle':'Archive in People')+'</button>':''}</form>`;
  pane.append(modal);
  const form=modal.querySelector('form')!,message=form.querySelector('p')!;
  const control=(name:string)=>form.elements.namedItem(name) as HTMLInputElement;
  let editing=initialYear,dirty=false,busy=false;
  const keys=['hours','target','spent','budget'] as const;
  function loadYear(){for(const k of keys)control(k).value=String(data.years?.[editing]?.[k]??'')}
  function saveYear(){
   const ledger:Ledger={};
   for(const key of keys){
    const f=control(key);
    if(!f.reportValidity())return false;
    if(f.value!=='')ledger[key]=f.valueAsNumber
   }
   if(Object.keys(ledger).length)(data.years??={})[editing]=ledger;
   else if(data.years)delete data.years[editing];
   return true
  }
  loadYear();
  control('year').onchange=()=>{
   if(!saveYear()){control('year').value=String(editing);return}
   editing=Number(control('year').value);loadYear()
  };
  const suggest=()=>{
   const value=normal(control('source').value);
   form.querySelector('datalist')!.replaceChildren(...people.filter(v=>v.id!==p?.id&&!info.get(v)?.archived&&normal(v.name).includes(value)).slice(0,18).map(v=>new Option(v.name,v.name)))
  };
  suggest();control('source').oninput=suggest;
  form.oninput=e=>{if(e.target!==control('year'))dirty=true};
  modal.onkeydown=e=>e.stopPropagation();
  const close=()=>{if(!busy&&(!dirty||confirm('Discard your changes?'))){modal.close();modal.remove()}};
  modal.oncancel=e=>{e.preventDefault();close()};form.querySelector('button')!.onclick=close;
  async function save(archive=false){
   if(busy||!form.reportValidity()||!saveYear())return;
   if(archive&&!confirm(data.archived?'Restore this person?':'Move this person to Archived? Their contact and history will be kept.'))return;
   try{
    const name=control('name').value.trim(),source=control('source').value;
    if(!name)throw Error('Enter a name.');
    if((!p||name!==p.name)&&people.some(v=>v.id!==p?.id&&normal(v.name)===normal(name)))throw Error('Someone with this name is already in People.');
    data.birthday=birthday(control('birthday').value);data.dish=control('dish').value.trim();
    if(source!==(byId.get(data.by||'')?.name||''))data.by=introducer(people,source,p?.id);
    data.reminder=control('reminder').value;
    const outgoing=archive?{...data,archived:!data.archived}:data;
    busy=true;form.inert=true;message.textContent='Saving…';
    await contacts(ctx,true);
    const saved=await persist(ctx,p,name,control('category').value,outgoing,control('last').value);
    busy=dirty=false;close();focus=saved.id;year=editing;search.value='';filter.value=outgoing.archived?'archive':'';
    await reload(archive?(outgoing.archived?'Archived.':'Restored.'):'Saved to People.');void ctx.refresh?.()
   }catch(err){
    busy=false;form.inert=false;message.textContent=err instanceof Error?err.message:'Check your contact and try again.'
   }
  }
  form.onsubmit=e=>{e.preventDefault();void save()};
  const archive=form.querySelector<HTMLButtonElement>('.ptArchive');
  if(archive)archive.onclick=()=>void save(true);
  modal.showModal()
 }
 search.oninput=filter.onchange=()=>{focus='';draw()};
 plus.onclick=()=>edit();void reload()
}
