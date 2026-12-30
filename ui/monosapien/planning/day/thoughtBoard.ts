import {gem,icon,mark,names} from './craft';
import {storePerson} from './peopleTree';
import styles from './thoughtBoard.css?inline';

type Person={name:string,birthday?:string,category?:string,dish?:string,introducedBy?:string};
type Thought={key:string,source:string,n:number,text:string,person?:Person,custom?:boolean,removed?:boolean,saved?:string,error?:string};
const escape=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const compact=(s:string)=>s.replace(/\s+/g,' ').trim();
const shorten=(s:string,n=68)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;
const folder=(n:number)=>names[n]||'Inbox';
const categoryRules:[number,RegExp][]=[
 [9,/\$|\b(budget|spent|costs?|cash|money|savings?|invest\w*|sgd|usd|paid|finance|debt|salary|revenue)\b/i],
 [2,/\b(workouts?|gym|run|ran|swim|sleep|slept|doctor|health|exercise|weight|calories|sick|steps|training)\b/i],
 [0,/\b(faith|pray\w*|spiritual|god|meditat\w*|gratitude|grateful|church)\b/i],
 [11,/\b(legacy|inheritance|next generation|estate|charity|philanthropy|grandchildren)\b/i],
 [7,/\b(brand|linkedin|followers|audience|social media|publish|content|podcast)\b/i],
 [6,/\b(career|job|interview|résumé|promotion|mentor|profession|resign)\b/i],
 [8,/\b(work|client\w*|proposal|project|launch|business|startup|company|contract|prospect|deal|product|team)\b/i],
 [5,/\b(learn\w*|study|course|books?|read\w*|practice|lessons?|class|skills?)\b/i],
 [3,/\b(time|deadline|schedule|focus|calendar|remind\w*|tomorrow|appointment|blocked?|hours?|minutes?)\b/i],
 [1,/\b(identity|purpose|values|vision|dream|become|myself|who I am)\b/i],
 [10,/\b(travel|trip|vacation|holiday|hotel|dinner|lunch|restaurant|food|hobby|concert|hobbies)\b/i],
 [4,/\b(friend\w*|birthday|anniversary|family|meet|met|introduced|contact|partner|wife|husband|children|parents|brother|sister)\b/i]
];
const clean=(s:string)=>s.trim().replace(/[.?!。]+$/u,'').trim();
const human=(s:string)=>/^[\p{L}][\p{L}'’.-]*(?: [\p{L}][\p{L}'’.-]*){0,3}$/u.test(s)&&!/^(I|we|she|he|they|this|her|his|my|our|them|it|my friend)$/i.test(s);
function parse(input:string):Thought[]{
 const nodes:Thought[]=[];
 let focus:Thought|undefined;
 function find(name:string){
  const key=name.toLowerCase(),matches=nodes.filter(t=>t.person?.name.toLowerCase().startsWith(key+' '));
  return nodes.find(t=>t.person?.name.toLowerCase()===key)||(matches.length===1?matches[0]:undefined)
 }
 function person(name:string,source:string){
  let t=find(name);
  if(!t){t={n:4,key:'person-'+name.toLowerCase(),person:{name},source:'',text:''};nodes.push(t)}
  if(!t.source.includes(source))t.source+=(t.source?' ':'')+source;
  return t
 }
 for(const raw of input.split(/(?:\r?\n|[;；]|(?<=[。!?])\s*|(?<=\.)\s+|,\s+(?=(?:her|his|their|she|he|they|budget)\b))/i)){
  const quote=raw.trim(),s=clean(compact(quote));
  if(!s)continue;
  let m=s.match(/^(.+?)\s+introduced me to\s+(.+)$/i);
  if(m&&human(m[2])){
   const via=/^(she|he|they)$/i.test(m[1])?focus?.person?.name:find(m[1])?.person?.name||m[1];
   if(via&&human(via)&&via.toLowerCase()!==m[2].toLowerCase()){
    const who=person(m[2],quote);who.person!.introducedBy=via;focus=who;continue
   }
  }
  m=s.match(/^(.+?) (?:is|was) (?:my|a|an) (?:new |old |good |close |longtime )?(friend|client|colleague|mentor|prospect|partner|sister|brother|wife|husband|mother|father|cousin|neighbour|neighbor)$/i);
  if(m&&human(m[1])){
   focus=person(m[1],quote);focus.person!.category=m[2][0].toUpperCase()+m[2].slice(1).toLowerCase();continue
  }
  m=s.match(/^(?:today )?(?:I (?:just )?)?(?:met|meet|caught up with|had (?:coffee|lunch|dinner) with) (?:my friend )?(.+?)(?: today)?$/i);
  if(m&&human(m[1])&&!/\b(?:at|to|and|from|in|for|with)\b/i.test(m[1])){
   focus=person(m[1],quote);if(/my friend/i.test(s))focus.person!.category='Friend';continue
  }
  const date=s.match(/^(?:(.+?)['’]s |(?:her|his|their) )?birthday(?: is| falls)?(?: on)?\s+(.{1,48})$/i);
  const dish=s.match(/^(?:(?:she|he|they) |(.+?) )?(?:loves?|likes?) (.{1,100})$/i)||
    s.match(/^(?:(.+?)['’]s |(?:her|his|their) )?favou?rite (?:food|dish) is (.{1,100})$/i);
  const fact=date||dish;
  if(fact){
   const who=fact[1]?(human(fact[1])?fact[1]:''):focus?.person?.name;
   if(who){
    const p=person(who,quote);
    if(date)p.person!.birthday=fact[2];else p.person!.dish=fact[2];
    focus=p;continue
   }
  }
  const n=categoryRules.find(([,pattern])=>pattern.test(s))?.[0]??-1;
  if(!nodes.some(t=>t.key==='note-'+s))nodes.push({key:'note-'+s,n,text:quote,source:quote})
 }
 return nodes
}
const summary=(t:Thought)=>t.person?[t.person.name,t.person.category,t.person.birthday,t.person.dish,
 t.person.introducedBy?'Introduced by '+t.person.introducedBy:''].filter(Boolean).join(' · '):t.text.trim();
const title=(t:Thought)=>t.person?.name||shorten(compact(t.text),82);
const personFields:[keyof Person,string][]=[['name','Name'],['category','Relationship'],['birthday','Birthday'],['dish','Favourite dish'],['introducedBy','Introduced by']];

export function mountThoughtBoard(host:HTMLElement,ctx:any,initial=''){
 const tag=document.createElement('style');tag.textContent=styles;
 host.innerHTML='<div class="tbBoard">'+
 '<div class="tbWriter"><label for="tbWords">In your words</label><span class="tbCount"></span>'+
 '<textarea id="tbWords" class="tbSource" rows="3" placeholder="Tell me what happened. Mention people, plans or things you want to remember."></textarea></div>'+
 '<div class="tbTools"><strong>Your connections</strong><button type="button" data-tb="add">'+icon('plus',15)+'Add item</button><button type="button" data-tb="undo" hidden>Undo remove</button></div>'+
 '<div class="tbGrid"><div class="tbMap"></div><section class="tbEdit" aria-label="Edit item"></section></div>'+
 '<div class="tbFoot"><span class="tbStatus" role="status"></span><button type="button" data-tb="save"></button></div></div>';
 host.prepend(tag);
 const q=<T extends HTMLElement=HTMLElement>(s:string)=>host.querySelector<T>(s)!;
 const source=q<HTMLTextAreaElement>('.tbSource'),map=q('.tbMap'),edit=q('.tbEdit'),status=q('.tbStatus');
 const save=q<HTMLButtonElement>('[data-tb=save]'),undo=q<HTMLButtonElement>('[data-tb=undo]'),add=q<HTMLButtonElement>('[data-tb=add]');
 let all:Thought[]=[],selection=0,serial=0,working=false,complete='',lastSource=initial;
 const hidden:Thought[]=[];
 const active=()=>all.filter(t=>!t.removed);
 const date=String(ctx.life?.()?.today||new Date().toLocaleDateString('en-CA'));
 const current=()=>all[selection];
 function showStatus(message=''){
  host.dataset.saving=working?'1':'0';host.dataset.dirty=!complete&&(lastSource.trim()||active().length)?'1':'0';
  const list=active(),todo=list.filter(t=>!t.saved);
  const invalid=todo.some(t=>!(t.person?t.person.name:t.text).trim()||summary(t).length>15500);
  const destinations=new Set(list.map(t=>t.n)).size;
  q('.tbCount').textContent=list.length?list.length+' item'+(list.length===1?'':'s')+' · '+destinations+' destination'+(destinations===1?'':'s'):'Draft';
  save.disabled=working||!!complete||!list.length||invalid;
  save.textContent=working?'Saving…':complete?'Saved':todo.length?'Save '+todo.length+' item'+(todo.length===1?'':'s'):'Save index';
  undo.hidden=!hidden.length||!!complete;add.disabled=working||!!complete;undo.disabled=working;
  source.readOnly=working||!!complete||list.some(t=>t.saved);
  status.textContent=message||(invalid?'Complete each name or note before saving.':list.length?'Save the reviewed items and a dated index in Inbox. No calendar changes.':'Only items you keep will be saved.');
 }
 function links(){
  const top=map.getBoundingClientRect(),svg=map.querySelector('svg.tbLines');
  if(!top.width||!svg)return;
  let paths='';
  for(const node of map.querySelectorAll<HTMLElement>('[data-node]')){
   const t=all[Number(node.dataset.node)],via=t.person?.introducedBy?.trim().toLowerCase();
   const owner=via?all.findIndex(p=>!p.removed&&p.person?.name?.trim().toLowerCase()===via):-1;
   const parent=owner>=0&&owner<Number(node.dataset.node)?map.querySelector<HTMLElement>('[data-node="'+owner+'"]'):null;
   const anchor=parent||q('.tbOrigin');
   const r=anchor.getBoundingClientRect(),d=node.getBoundingClientRect();
   const x=r.left-top.left+r.width/2,y=r.bottom-top.top-1,b=d.left-top.left+d.width/2,z=d.top-top.top;
   if(parent||z-y>68){
    const side=d.left-top.left-11;
    paths+='<path d="M'+(r.left-top.left)+' '+(y-r.height/2)+' Q'+side+' '+(y-r.height/2)+' '+side+' '+y+' V'+(z+d.height/2-8)+' q0 8 11 8"/>';
   }else paths+='<path d="M'+x+' '+y+' C'+x+' '+(y+20)+' '+b+' '+(z-20)+' '+b+' '+z+'"/>';
  }
  svg.innerHTML=paths
 }
 function draw(){
  const list=active();
  map.innerHTML='<svg class="tbLines" aria-hidden="true"></svg><div class="tbOrigin">'+mark+'<span>'+(list.length?'My thought':'Start with a thought')+'</span></div>'+
   (list.length?'<div class="tbBranches">'+list.map(t=>{
    const n=all.indexOf(t);
    return '<button type="button" data-node="'+n+'" aria-pressed="'+(n===selection)+'">'+
     '<span class="tbLabel">'+(t.n<0?icon('note',20):gem(t.n,24))+folder(t.n)+(t.saved?icon('check',16):'')+'</span>'+
     '<b dir="auto"></b><small dir="auto"></small></button>'
   }).join('')+'</div>':'<p>As you type or speak, I’ll group the details here. Choose an item to refine it.</p>');
  for(const t of list)updateNode(t);
  links()
 }
 function updateNode(t:Thought){
  const b=q('[data-node="'+all.indexOf(t)+'"]');if(!b)return;
  b.querySelector('b')!.textContent=title(t)||'Untitled';
  b.querySelector('small')!.textContent=t.saved?'Saved':t.error?'Check before retrying':t.person?shorten(summary(t).slice(t.person.name.length).replace(/^ · /,''),62)||'Person':'Note';
 }
 function editor(){
  const t=current();
  edit.hidden=!t||!!t.removed;
  if(edit.hidden){edit.replaceChildren();return}
  const options=[...names,'Inbox'].map((name,i)=>{
   const n=i===names.length?-1:i;
   return '<option value="'+n+'" '+(n===t.n?'selected':'')+'>'+name+'</option>'
  }).join('');
  edit.innerHTML='<div class="tbTools"><strong>'+(t.saved?'Saved item':'Review item')+'</strong>'+
   (t.saved?'':'<button type="button" data-tb="remove">Remove</button>')+'</div>'+
   '<fieldset><label>Save to<select data-key="folder">'+options+'</select></label>'+
   (t.n===4?'<label>Record type<select data-key="type"><option value="note">Note</option><option value="contact" '+(t.person?'selected':'')+'>Person</option></select></label>':'')+
   (t.person?personFields.map(([k,label])=>'<label>'+label+'<input autocomplete="off" data-key="'+k+'" value="'+escape(t.person![k]||'')+'"></label>').join(''):
    '<label class="tbWide">Note<textarea rows="4" maxlength="15500" data-key="text">'+escape(t.text)+'</textarea></label>')+
   '</fieldset>'+(t.source?'<details><summary>Original words</summary><p dir="auto">'+escape(t.source)+'</p></details>':'')+
   (t.error?'<p role="alert">'+escape(t.error)+'</p>':'');
  q<HTMLFieldSetElement>('.tbEdit fieldset').disabled=working||!!t.saved;
 }
 function render(message=''){
  draw();editor();showStatus(message)
 }
 function read(){
  if(source.readOnly){source.value=lastSource;return}
  lastSource=source.value;
  const old=all,focus=current();
  const next=parse(lastSource);
  all=next.map(t=>old.find(o=>o.key===t.key&&(o.custom||o.removed))||t);
  for(const t of old)if(t.custom&&!t.removed&&!all.includes(t))all.push(t);
  selection=all.indexOf(focus);
  if(selection<0||current()?.removed)selection=all.findIndex(t=>!t.removed);
  render()
 }
 function select(n:number){
  selection=n;editor();
  for(const b of map.querySelectorAll<HTMLElement>('[data-node]'))b.setAttribute('aria-pressed',String(Number(b.dataset.node)===selection));
  if(edit.getBoundingClientRect().top>window.innerHeight-165)edit.scrollIntoView({block:'nearest'})
 }
 function destination(n:number){
  if(n<0)return 'inbox';
  const id=String(n+1).padStart(2,'0');
  const folder=ctx.life?.()?.pillars?.find((p:any)=>Number(p.id)===n+1)?.folder;
  return typeof folder==='string'&&folder.startsWith(id+'-')&&/^\d\d-[a-z0-9-]+$/.test(folder)?folder:id+'-'+names[n].toLowerCase()
 }
 async function note(folder:string,title:string,body:string){
  const result=await ctx.api('/api/vault/notes','POST',{folder,title,body});
  if(typeof result?.id!=='string'||!result.id.startsWith(folder+'/')||!/^[a-z0-9-]{1,80}$/.test(result.id.slice(folder.length+1)))throw Error('Check '+folder+' before retrying. The save could not be confirmed.');
  return result.id as string
 }
 async function submit(){
  if(working||complete||save.disabled)return;
  working=true;render('Saving the items you reviewed…');
  let row:Thought|undefined;
  try{
   const list=active();
   for(const t of list){
    if(t.saved)continue;
    row=t;t.error='';
    if(t.person){
     const fields=Object.fromEntries(Object.entries(t.person).map(([k,v])=>[k,v.trim()]).filter(([,v])=>v));
     const result=await storePerson(ctx,{...fields,name:t.person.name.trim()});
     t.saved='people/'+result.id
    }else{
     t.saved=await note(destination(t.n),shorten(compact(t.text),88),t.text.trim()+'\n\nFrom my thought board · '+date)
    }
    updateNode(t)
   }
   row=undefined;
   const body=list.map(t=>folder(t.n)+' · '+shorten(compact(summary(t)),240)+'\n'+t.saved).join('\n\n');
   if(body.length>15950)throw Error('The items are saved. The index exceeds the note limit.');
   complete=await note('inbox',shorten('Thought board · '+date+' · '+title(list[0]),116),body);
   working=false;render('Saved '+list.length+' item'+(list.length===1?'':'s')+' and the index in Inbox.');
   if(ctx.openSavedNote){save.disabled=false;save.textContent='Open index'}
   if(ctx.refresh)void Promise.resolve().then(()=>ctx.refresh()).catch(()=>{})
  }catch(error){
   working=false;
   const message=error instanceof Error?error.message:'Save could not be confirmed. Check your records before retrying.';
   if(row){row.error=message;selection=all.indexOf(row)}
   render((row?'Stopped at '+shorten(title(row),32)+'. ':'Your items are saved. Check Inbox before retrying the index. ')+message)
  }
 }
 source.value=initial;
 source.addEventListener('input',read);
 edit.addEventListener('input',event=>{
  const input=event.target as HTMLInputElement,t=current(),k=input.dataset.key;
  if(working||!k||!t||t.saved)return;
  t.custom=true;
  if(k==='folder'||k==='type'){
   if(k==='folder')t.n=Number(input.value);
   if(t.person&&(t.n!==4||k==='type'&&input.value==='note')){t.text=summary(t);delete t.person}
   if(!t.person&&k==='type'&&input.value==='contact')t.person={name:''};
   render();q('[data-key="'+k+'"]')?.focus({preventScroll:true});return
  }
  if(k==='text')t.text=input.value;
  else if(t.person)t.person[k as keyof Person]=input.value;
  updateNode(t);links();showStatus()
 });
 host.querySelector('.tbBoard')!.addEventListener('click',e=>{
  const button=(e.target as Element).closest<HTMLButtonElement>('button');
  if(!button||button.disabled||working)return;
  if(button.dataset.node!==undefined){select(Number(button.dataset.node));return}
  switch(button.dataset.tb){
   case 'save':if(complete)ctx.openSavedNote?.(complete);else void submit();break;
   case 'add':
    all.push({key:'custom-'+ ++serial,n:-1,custom:true,text:'',source:''});
    selection=all.length-1;render();q('[data-key=text]').focus();break;
   case 'remove':{
    const t=current();if(!t||t.saved)return;
    t.removed=true;hidden.push(t);selection=all.findIndex(t=>!t.removed&&!t.saved);render();break
   }
   case 'undo':{
    const t=hidden.pop();if(!t)return;t.removed=false;
    if(!all.includes(t))all.push(t);selection=all.indexOf(t);render();break
   }
  }
 });
 const observer=new ResizeObserver(()=>{if(map.isConnected)links();else observer.disconnect()});
 observer.observe(map);read();
 return ()=>observer.disconnect()
}
