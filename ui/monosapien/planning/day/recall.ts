import {assistant} from './assistantIdentity';
import {savedNoteAction} from './liveRecords';
import {uploadPath} from './attachmentPath';
import {pulse} from './feedback';
import {replyText} from './replyText';

type Now={question:string;reply:string;changes:boolean;pending?:boolean;via?:string;timezone?:string};
type Options={
 api:(path:string,method?:string,body?:object)=>Promise<any>;
 show:(title:string,content:string,tag?:string,cls?:string)=>void;
 btn:(action:string,html:string,cls?:string,label?:string,extra?:string)=>string;
 escape:(value:string)=>string;
 icon:(name:string,size?:number)=>string;
 mark:string;
 current:()=>Now;
 compose:(s?:string)=>void;
 getDraft?:()=>string;
 refresh?:()=>void|Promise<void>;
 [key:string]:unknown;
};
type Channel='Voice'|'Typed'|'Telegram'|'Message';
type Exchange={
 channel:Channel;date:string;user:string;reply:string;receipts:string[];
 transient?:boolean;pending?:boolean;recent?:boolean;saved?:string;
};
type Note={id:string;title:string;folder:string;updated:string};
type Section={label:string;text:string;response?:boolean};
type Page='history'|'notes'|'latest';

const str=(t:unknown)=>typeof t==='string'?t:'';
const short=(s:string,n=100)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;
const normalize=(s:string)=>s.trim().replace(/\s+/gu,' ');
const channel=(via:string):Channel=>via==='voice'?'Voice':via==='chat'||via==='hud'?'Typed':via==='telegram'?'Telegram':'Message';
const symbol=(ch:Channel)=>ch==='Voice'?'mic':ch==='Typed'?'pen':ch==='Telegram'?'send':'note';
const dateOf=(stamp:unknown,zone?:string)=>{
 const d=typeof stamp==='number'?new Date(stamp<1e12?stamp*1000:stamp):new Date(str(stamp));
 if(!stamp||isNaN(d.getTime()))return '';
 const opt:Intl.DateTimeFormatOptions={day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'};
 try{return d.toLocaleString('en-GB',{...opt,timeZone:zone})}catch{return d.toLocaleString('en-GB',opt)}
};
function noteDate(stamp:string){
 const day=new Date(stamp+'T00:00:00Z');
 return isNaN(day.getTime())?'':day.toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'})
}
const folderLabel=(folder:string)=>folder==='inbox'?'Inbox':folder.replace(/^\d\d-/,'').replaceAll('-',' ').replace(/^./,c=>c.toUpperCase());
const rawn=(row:Exchange)=>row.channel==='Voice'?'Voice transcript':row.channel==='Typed'?'Original text':row.channel==='Telegram'?'Telegram message':'Your message';
const noteBody=(row:Exchange)=>['Conversation · '+row.channel+(row.date?' · '+row.date:''),rawn(row),row.user,'Monosapiens reply',row.reply,
 ...(row.receipts.length?['Filing receipts',row.receipts.join('\n')]:[])].join('\n\n');

// Only split on known section boundaries in our own note formats. Keep an
// exact text view alongside the sections, including hand edits and spacing.
function splitNote(body:string):Section[]{
 const text=body.replace(/\r\n?/g,'\n');
 const capture=/^(?:Original file|Photo copy) · inbox[\\/]files[\\/][^\n]+(?:\n\n|$)/.test(text);
 const exchange=/^Conversation · (Voice|Typed|Telegram|Message)(?: · [^\n]*)?\n\n/.test(text);
 const meeting=/^(?:(?:Transcript|Summary)\n\n|Recording · inbox[\\/]files[\\/])/.test(text);
 if(!capture&&!exchange&&!meeting)return [{label:'Saved note',text:body}];
 const blocks:Section[]=[];
 const accepted=exchange?/^(Voice transcript|Original text|Telegram message|Your message|Monosapiens? reply|Filing receipts)$/:
   capture?/^(Original text|Text from image|Transcript|My note|Summary)$/:/^(Transcript|Summary)$/;
 const parts=text.split('\n\n');
 let label='',value='';
 const done=()=>{
  if(label&&value)blocks.push({label,text:value,response:label==='Monosapiens reply'||label==='Summary'});
  label=value=''
 };
 for(const [i,part] of parts.entries()){
  if(!i&&exchange){blocks.push({label:'Conversation',text:part.slice('Conversation · '.length)});continue}
  // The vault adds a final newline. Strip it from the path only, leaving
  // the original note and the user's transcript untouched.
  const file=part.match(/^(Original file|Photo copy|Recording) · ([^\n]+)\n?$/);
  const path=file&&uploadPath(file[2]);
  if(file&&path&&(!i||meeting&&i===parts.length-1)){
   done();blocks.push({label:file[1],text:path});continue
  }
  if(accepted.test(part)&&(!label||value)){
   done();label=part.replace(/^Monosapiens? reply$/, 'Monosapiens reply');continue
  }
  if(!label)return [{label:'Saved note',text:body}];
  value+=(value?'\n\n':'')+part
 }
 done();
 return blocks.length?blocks:[{label:'Saved note',text:body}]
}

const magnifier='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="6.6"/><path d="m15 15 5 5"/></svg>';
const copyGlyph='<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M14 5V3H4v12h1"/></svg>';

export function makeRecall({api,show,btn,escape:e,icon,mark,current,compose,getDraft,refresh}:Options){
 const block=(k:string,label:string,cls='rrAction',extra='')=>'<button type="button" class="'+cls+'" data-rr="'+k+'" '+extra+'>'+label+'</button>';
 const route=(key:string,label:string,glyph:string)=>btn(key,icon(glyph,16)+label,'rrAction');
 const read=(v:any,timezone?:string):Exchange=>({
  channel:channel(v?.via),date:dateOf(v?.ts,timezone),user:str(v?.user),reply:str(v?.assistant),
  receipts:Array.isArray(v?.filed)?v.filed.filter((s:unknown)=>typeof s==='string'&&s.trim()):[]
 });
 function open(which:Page='history',noteId=''){
  show('Looking back','<div id="rrRoot"></div>','Monosapiens','rrSheet');
  const slot=document.getElementById('rrRoot')!;
  const sheet=slot.closest('.rrSheet') as HTMLElement;
  const title=sheet.querySelector<HTMLElement>('#sheetTitle')!;
  const badge=sheet.querySelector<HTMLElement>('.eyebrow')!;
  let turns:Exchange[]|null=null,notes:Note[]|null=null;
  let page:Page=which,query='',filter='',older=false,pending=0;
  let restoreY=0,copyBlocks:string[]=[],saveRow:Exchange|null=null,context='';
  let loadedCount=0,returnFocus='',pause=false;
  let indices:number[]=[],selected=-1;
  const inside=(id:number)=>slot.isConnected&&pending===id;
  const focus=(node:HTMLElement|null)=>node?.focus({preventScroll:true});
  const error=(message:string,retry:string)=>'<div class="rrEmpty" role="alert"><p>'+e(message)+'</p>'+block(retry,icon('reset',15)+'Try again')+'</div>';
  const wait=(s:string)=>'<div role="status" class="rrLoading">'+mark+e(s)+'</div>';
  function set(titleText:string,kicker:string,html:string){
   if(!slot.isConnected)return;
   title.textContent=titleText;badge.textContent=kicker;
   slot.innerHTML=html;sheet.scrollTop=0
  }
  function noteIndexLabel(v:Note){return [folderLabel(v.folder),v.updated].filter(Boolean).join(' · ')}
  function appendLocal(rows:Exchange[]){
   const c=current();
   if(!c.question)return rows;
   const same=rows.find(row=>row.user===c.question&&row.reply===c.reply);
   if(same){same.recent=true;return rows}
   // An in-flight request, error or unsynced reply is distinct from a saved
   // exchange. Don't offer to archive an error as if it were the answer.
   return [{channel:channel(c.via||''),date:'',user:c.question,reply:c.reply,receipts:[],
     transient:true,pending:!!c.pending,recent:true},...rows] as Exchange[]
  }
  async function load(target:Page,focusId=''){
   const id=++pending;page=target;
   if(page==='notes'){
    if(!notes){
     set('Looking back','Your saved notes',wait('Opening notes…'));
     try{
      const d=await api('/api/vault/notes');
      if(!inside(id))return;
      if(!Array.isArray(d?.notes))throw Error();
      notes=(d.notes as any[]).filter(v=>savedNoteAction(v?.id)).map(v=>({
       id:v.id,title:str(v.title)||'Untitled note',folder:str(v.folder)||v.id.split('/')[0],
       updated:str(v.updated).slice(0,10)
      })).sort((a,b)=>b.updated.localeCompare(a.updated));
      notes.forEach(v=>{v.updated=noteDate(v.updated)});
     }catch{
      if(inside(id))set('Looking back','Your saved notes',tabs()+error('I couldn’t open your notes.','retry')+library());
      return
     }
    }
    list(false);
    if(focusId){
     const n=notes.findIndex(v=>v.id===focusId);
     if(n>=0)void detail(n)
    }
    return
   }
   if(!turns){
    const c=current();
    if(c.question&&target==='latest'){
     set('Our conversation','On this device','<div id="turns">'+renderExchange(appendLocal([])[0])+'</div>'+wait('Checking history…'))
    }else set('Looking back','Your conversations',wait('Opening our conversation…'));
    try{
     const d=await api('/api/thread');
     if(!inside(id))return;
     if(!Array.isArray(d?.rows))throw Error();
     const rows=(d.rows as any[]).map(v=>read(v,c.timezone)).filter(x=>x.user||x.reply).reverse();
     loadedCount=rows.length;
     turns=appendLocal(rows)
    }catch{
     if(!inside(id))return;
     const here=appendLocal([]);
     set('Looking back','Your conversations',tabs()+error('I couldn’t check your conversation history.','retry')+
      '<div id="turns">'+(here.length?renderExchange(here[0]):'')+'</div>'+library());return
    }
   }
   if(target==='latest')query=filter='';
   list(false);
   if(target==='latest'&&turns.length){
    const recent=turns.findIndex(v=>v.recent);
    void detail(Math.max(recent,0))
   }
  }
  async function more(b:HTMLButtonElement){
   if(!turns||older||b.disabled)return;
   const id=++pending;
   b.disabled=true;b.textContent='Checking older conversations…';
   try{
    const {messages}=await api('/api/chats/main/messages');
    if(!inside(id))return;
    if(!Array.isArray(messages))throw Error();
    const extended:Exchange[]=[];
    const zone=current().timezone;
    for(let j=0;j<messages.length-1;j++){
     const q=messages[j],a=messages[j+1];
     if(q?.role!=='user'||a?.role!=='assistant'||q.ts!==a.ts||q.via!==a.via)continue;
     extended.push(read({ts:q.ts,via:q.via,user:q.content,assistant:a.content},zone));j++
    }
    // Do not silently discard recent exchanges if the archive changed.
    const first=turns.at(-1),at=extended.findIndex(v=>first&&v.user===first.user&&v.reply===first.reply&&v.date===first.date&&v.channel===first.channel);
    if(at<0)throw Error();
    turns.push(...extended.slice(0,at).reverse());
    older=true;loadedCount+=at;
    results();focus(slot.querySelector('.rrCount'))
   }catch{
    if(inside(id)&&b.isConnected){b.disabled=false;b.textContent='Older conversations unavailable · Retry'}
   }
  }
  function tabs(){
   return '<div class="rrTabs" role="group" aria-label="History">'+
    block('history','Conversations','rrTab','aria-pressed="'+(page!=='notes')+'"')+
    block('notes','Saved notes','rrTab','aria-pressed="'+(page==='notes')+'"')+'</div>'
  }
  function library(){
   return '<nav class="rrLibrary" aria-label="More records">'+route('rec-uploads','Uploads','open')+route('rec-memory','Memory','star')+route('tools-chat','All chats','note')+'</nav>'
  }
  function list(back=true){
   pending++;saveRow=null;selected=-1;context='';copyBlocks=[];
   const chat=page!=='notes';
   if(chat)page='history';
   const channels=chat?['','Typed','Voice',...((turns||[]).some(x=>x.channel==='Telegram')?['Telegram']:[])]:['','Inbox','Pillars'];
   const hint=chat?'Search your words and replies':'Search titles and folders';
   set('Looking back','Your records',tabs()+
    '<label class="rrSearch">'+magnifier+'<input type="search" autocomplete="off" spellcheck="false" aria-label="'+hint+'" placeholder="'+hint+'" value="'+e(query)+'"></label>'+
    '<div class="rrFilters" role="group" aria-label="Filter by source">'+channels.map(v=>block('filter-'+v,v||'All','rrFilter','aria-pressed="'+(v===filter)+'"')).join('')+'</div>'+
    library()+'<div id="turns"></div>');
   results();
   if(back){
    sheet.scrollTop=restoreY;
    focus(slot.querySelector('[data-rr="'+returnFocus+'"]')||slot.querySelector<HTMLInputElement>('input'))
   }
  }
  function results(){
   const chat=page!=='notes',needle=normalize(query).toLocaleLowerCase();
   const found=(s:string)=>!needle||normalize(s).toLocaleLowerCase().includes(needle);
   const lines:string[]=[];indices=[];
   function row(n:number,glyph:string,meta:string,when:string,main:string,sub:string){
    indices.push(n);
    lines.push(block('view-'+n,
     '<span class="rrEntryIcon">'+icon(glyph,17)+'</span><span class="rrEntryText"><span class="rrMeta">'+
     e(meta)+'<time>'+e(when)+'</time></span><b dir="auto">'+e(short(normalize(main),180))+'</b>'+
     (sub?'<span dir="auto">'+e(short(normalize(sub),160))+'</span>':'')+'</span>'+icon('chev',15),'rrEntry'))
   }
   if(chat)(turns||[]).forEach((v,i)=>{
    if((filter&&filter!==v.channel)||!found([v.user,v.reply,...v.receipts].join(' ')))return;
    row(i,symbol(v.channel),v.channel,v.date||(v.transient?'On this device':''),v.user||'Message',v.reply||(v.pending?'Waiting for a reply…':'No reply recorded'))
   });
   else (notes||[]).forEach((v,i)=>{
    if(filter&&(filter==='Inbox')!==(v.folder==='inbox'))return;
    if(found(v.title+' '+folderLabel(v.folder)))row(i,'note',folderLabel(v.folder),v.updated,v.title,'')
   });
   const empty=!!needle||!!filter?'<p>No matching '+(chat?'conversations':'notes')+'.</p>'+block('clear','Clear filters'):
    chat?'<p>Your first conversation will appear here.</p>'+route('compose','Write a message','pen'):
    '<p>Keep a conversation as a note, or save a meeting transcript here.</p>'+route('meeting','Add a meeting','mic');
   const count=lines.length+' '+(chat?'exchange':'note')+(lines.length===1?'':'s');
   const holder=slot.querySelector<HTMLElement>('#turns');
   if(!holder)return;
   holder.innerHTML='<div class="rrCount" role="status" tabindex="-1">'+count+block('reload',icon('reset',16),'rrReload','aria-label="Refresh history"')+'</div>'+
    (lines.join('')||'<div class="rrEmpty">'+empty+'</div>')+
    (chat&&loadedCount>=60?(older?'<p class="rrHint">Showing the most recent '+loadedCount+' saved exchanges.</p>':block('older','Load older conversations','rrAction rrWide')):'')
  }
  function section({label,text,response}:Section){
   const n=copyBlocks.push(text)-1;
   const copy=typeof navigator.clipboard?.writeText==='function'?block('copy-'+n,copyGlyph,'rrCopy','aria-label="Copy '+e(label)+'"'):'';
   return '<section class="rrSection'+(response?' rrResponse':'')+'"><header>'+(response?mark:'')+'<span>'+e(label)+'</span>'+copy+'</header>'+
    (response?'<div class="replyProse">'+replyText(text)+'</div>':'<p dir="auto">'+e(text)+'</p>')+'</section>'
  }
  function renderExchange(row:Exchange){
   const hint=row.transient?'<p class="rrHint">'+(row.pending?'A reply is still pending.':'This exchange hasn’t been confirmed in history.')+'</p>':'';
   return '<article class="dcSpeech rrTurn">'+hint+
    (row.user?section({label:rawn(row),text:row.user}):'')+
    (row.reply?section({label:row.transient?'On this device':assistant()+' reply',text:row.reply,response:!row.transient}):row.pending?'':'<p class="rrHint">No reply recorded.</p>')+
    (row.receipts.length?section({label:'Filing receipts',text:row.receipts.join('\n')}):'')+
    '</article>'
  }
  function nav(){
   const at=indices.indexOf(selected);
   const arrows=indices.length>1?block('prev',icon('left',18),'rrTurnKey','aria-label="Previous result" '+(at>0?'':'disabled'))+
    '<span>'+(at+1)+' / '+indices.length+'</span>'+block('next',icon('chev',18),'rrTurnKey','aria-label="Next result" '+(at<indices.length-1?'':'disabled')):'';
   return '<nav class="rrNav" aria-label="Browse records">'+block('back',icon('left',16)+(page==='notes'?'Notes':'History'),'rrReturn')+arrows+'</nav>'
  }
  function keepButton(v:Exchange){
   return v.saved?route(v.saved,'Open saved note','check'):block('keep',icon('note',16)+'Keep as note')
  }
  async function detail(n:number,by=''){
   const id=++pending;
   if(selected<0)restoreY=sheet.scrollTop;
   returnFocus='view-'+n;selected=n;saveRow=null;context='';copyBlocks=[];
   const back=nav(),feedback='<div class="rrFeedback" role="status"></div>';
   if(page!=='notes'){
    const v=turns![n];
    saveRow=v;
    const valid=!!(v.user&&v.reply&&!v.transient);
    const changes=v.recent&&current().changes;
    context=valid?noteBody(v):'';
    set('Our conversation',v.date||'Monosapiens',back+
     '<div id="turns">'+renderExchange(v)+'</div>'+
     '<div class="rrActions">'+(valid?keepButton(v):'')+
      (v.transient||!v.reply?block('reload',icon('reset',16)+'Check again'):'')+
      (v.recent?route('compose','Continue','pen'):valid?block('ask',icon('pen',15)+'Ask about this'):'')+
      (changes?route('changes','Check vault changes','chev'):'')+'</div><div class="rrSave"></div>'+feedback+
     (v.channel==='Voice'?'<p class="rrHint">Voice history keeps the transcript. To save audio too, use a meeting recording.</p>':''));
   }else{
    const note=notes![n],action=savedNoteAction(note.id);
    if(!action)return;
    set(note.title,noteIndexLabel(note),back+wait('Opening note…'));
    try{
     const data=await api('/api/vault/notes/'+note.id);
     if(!inside(id))return;
     if(data?.id!==note.id||typeof data.body!=='string')throw Error();
     const parts=splitNote(data.body);
     context=data.body;
     const source=parts.some(p=>['Original file','Photo copy','Recording'].includes(p.label));
     const raw=parts.length>1||parts[0].text!==context?
      '<details class="rrRaw"><summary>Exact note text</summary><p dir="auto">'+e(context)+'</p></details>':'';
     set(str(data.title)||note.title,noteIndexLabel(note),back+
      '<article class="rrTurn">'+(context?parts.map(section).join(''):'<p class="rrHint">This note has no text.</p>')+'</article>'+
      '<div class="rrActions">'+(context?block('ask',icon('pen',15)+'Ask about this'):'')+
      route(action,'Open note','note')+(source?route('rec-uploads','Uploads','open'):'')+'</div>'+feedback+raw)
    }catch{
     if(inside(id))set(note.title,noteIndexLabel(note),back+error('This note may have changed or moved.','reload'))
    }
   }
   if(!inside(id))return;
   const target=by?slot.querySelector<HTMLButtonElement>('[data-rr="'+by+'"]:enabled'):null;
   focus(target||slot.querySelector('.rrReturn'))
  }
  function tell(text:string){
   const line=slot.querySelector('.rrFeedback');
   if(line)line.textContent=text
  }
  function ask(){
   if(!context)return;
   if(getDraft?.()?.trim()){tell('A draft is waiting in the composer. Finish it before starting another.');return}
   const prefix=page==='notes'?'About this note':'About this earlier conversation';
   const draft=prefix+'\n\n'+context+'\n\nMy question is ';
   if(draft.length>5700){tell('This is too long for one message. Copy the section you’d like to discuss.');return}
   compose(draft)
  }
  function keep(){
   if(!saveRow||saveRow.transient||saveRow.saved)return;
   const form=slot.querySelector<HTMLElement>('.rrSave')!;
   if(!form.querySelector('input')){
    const title=short(normalize(saveRow.user),72);
    form.innerHTML='<label>Note title<input type="text" autocomplete="off" maxlength="120" value="'+e(title)+'"></label>'+
     '<p class="rrHint">Save your '+(saveRow.channel==='Voice'?'transcript':'message')+' and the reply together in Inbox.</p>'+
     '<div class="rrActions">'+block('save','Save to Inbox'+icon('check',16),'rrConfirm')+block('dismiss','Cancel')+'</div>';
   }
   const input=form.querySelector('input')!;
   input.focus();input.select();input.scrollIntoView({block:'center'})
  }
  async function save(){
   const row=saveRow,form=slot.querySelector<HTMLElement>('.rrSave');
   if(!row||row.transient||row.saved||!form||pause)return;
   const input=form.querySelector('input');
   if(!input)return;
   const title=normalize(input.value);
   if(!title){tell('Give the note a title.');input.focus();return}
   pause=true;
   const buttons=slot.querySelectorAll<HTMLButtonElement>('button:enabled,input');
   buttons.forEach(b=>b.disabled=true);tell('Saving…');
   try{
    const result=await api('/api/vault/notes','POST',{title,body:noteBody(row),folder:'inbox'});
    notes=null;
    if(refresh)void Promise.resolve().then(refresh).catch(()=>{});
    if(!form.isConnected)return;
    row.saved=savedNoteAction(result?.id,'inbox')||'rec-inbox';
    const target=slot.querySelector<HTMLElement>('[data-rr=keep]');
    if(target)target.outerHTML=keepButton(row);
    form.replaceChildren();tell('Saved in Inbox.');pulse('saved');
    focus(slot.querySelector('[data-act="'+row.saved+'"]'))
   }catch{
    if(form.isConnected)tell('I couldn’t confirm the save. Check Inbox before trying again.')
   }finally{
    pause=false;buttons.forEach(b=>b.disabled=false)
   }
  }
  slot.addEventListener('input',ev=>{
   const input=ev.target as HTMLInputElement;
   if(input.type==='search'){query=input.value;results()}
  });
  slot.addEventListener('keydown',ev=>{
   if(ev.key==='Escape'&&selected>=0){
    ev.preventDefault();ev.stopPropagation();
    if(!pause)list()
   }
   if(ev.key==='Enter'&&(ev.target as Element).matches('.rrSave input')&&!ev.isComposing){
    ev.preventDefault();void save()
   }
  });
  slot.addEventListener('click',ev=>{
   const b=(ev.target as Element).closest<HTMLButtonElement>('button[data-rr]');
   if(!b||b.disabled||pause)return;
   ev.preventDefault();
   const k=b.dataset.rr!;
   if(k==='history'||k==='notes'){query=filter='';void load(k)}
   else if(k==='retry'||k==='reload'){
    if(page==='notes')notes=null;else{turns=null;older=false}
    void load(page==='notes'?'notes':selected>=0?'latest':'history')
   }
   else if(k==='older')void more(b);
   else if(k==='back')list();
   else if(k==='clear'){query=filter='';list(false);focus(slot.querySelector('input'))}
   else if(k.startsWith('filter-')){
    filter=k.slice(7);
    for(const el of slot.querySelectorAll<HTMLButtonElement>('[data-rr^=filter-]'))el.setAttribute('aria-pressed',String(el===b));
    results()
   }
   else if(k.startsWith('view-'))void detail(Number(k.slice(5)));
   else if(k==='prev'||k==='next'){
    const n=indices[indices.indexOf(selected)+(k==='prev'?-1:1)];
    if(n!==undefined)void detail(n,k)
   }
   else if(k==='keep')keep();
   else if(k==='save')void save();
   else if(k==='ask')ask();
   else if(k==='dismiss'){slot.querySelector('.rrSave')?.replaceChildren();tell('');focus(slot.querySelector('[data-rr=keep]'))}
   else if(k.startsWith('copy-')){
    const text=copyBlocks[Number(k.slice(5))];
    if(!text)return;
    void navigator.clipboard.writeText(text).then(()=>{
     if(!b.isConnected)return;
     b.innerHTML=icon('check',16);tell('Copied.');
     setTimeout(()=>{if(b.isConnected)b.innerHTML=copyGlyph},1450)
    }).catch(()=>{if(b.isConnected){b.textContent='Select text';tell('Select and copy the text directly.')}})
   }
  });
  void load(which,noteId)
 }
 function action(k:string){
  if(k==='recall-history')open();
  else if(k==='recall-latest')open('latest');
  else if(k==='recall-notes')open('notes');
  else if(k.startsWith('recall-note-')&&savedNoteAction(k.slice(12)))open('notes',k.slice(12));
  else return false;
  return true
 }
 return {open,action}
}
