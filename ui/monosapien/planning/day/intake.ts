import {readImageText} from './scan/index';
import {savedNoteAction} from './liveRecords';
import {uploadPath} from './attachmentPath';

type UI={
 api:(path:string,method?:string,payload?:object)=>Promise<any>;
 show:(title:string,html:string,tag?:string,cls?:string)=>void;
 btn:(action:string,label:string,style?:string,aria?:string,extra?:string)=>string;
 main:(action:string,label:string,icon?:string)=>string;
 small:(action:string,label:string,icon?:string)=>string;
 filed:(label:string,action?:string)=>void;
 escape:(text:string)=>string;
 compose:(text?:string)=>void;
 icon:(kind:string,width?:number)=>string;
 field:HTMLTextAreaElement;
 isRemote:()=>boolean;
 isTrial:()=>boolean;
 isNative:()=>boolean;
 memoryLane?:()=>boolean;
 learning?:()=>{folder:string,day:string,workspace:string}|undefined;
}
const extensions='.pdf,.txt,.md,.csv,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.heic,.webp,.gif,.webm,.mp3,.mp4,.m4a,.wav,.ogg';
const mb=1024*1024;
const displaySize=(n:number)=>n<1024?n+' B':n<mb?Math.ceil(n/1024)+' KB':(n/mb).toFixed(2)+' MB';
const glyph=(d:string)=>'<svg class="ico" width="23" height="23" stroke="currentColor" stroke-width="1.45" fill="none" viewBox="0 0 24 24" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+d+'"/></svg>';
const photoGlyph=glyph('M6 3h12q3 0 3 3v12q0 3-3 3H6q-3 0-3-3V6q0-3 3-3ZM3 17l5-5 3 3 5-6 5 6M9 8a1.5 1.5 0 1 0 0 .01');
const clipGlyph=glyph('M8.5 12.5l6.7-6.7a3.3 3.3 0 1 1 4.7 4.7l-9.6 9.6a5 5 0 0 1-7.1-7.1L13.6 2.6M7 14l-1 .98a1.8 1.8 0 0 0 2.54 2.54L17 9');
const cardGlyph=glyph('M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM6 14h4m-2-3a1.1 1.1 0 1 1 .01 0M14 10h5m-5 4h3');
const waves='<svg aria-hidden="true" class="iaWaves" viewBox="0 0 172 78" fill="none" preserveAspectRatio="none">'+
 Array.from({length:17},(_,j)=>'<path d="M-4 '+(29+j)+'C44 '+(75-j*2)+' 61 '+(-38+j*5)+' 93 '+(29+j)+'S140 '+(15+j*2)+' 177 '+(28+j)+'"/>').join('')+'</svg>';

// A remote phone photo often exceeds the relay limit. Only make a copy when
// the user asks, then preview that exact copy before any upload.
async function smallerPhoto(photo:HTMLImageElement,file:File,limit:number){
 if(!photo.naturalWidth)throw Error('Open this image as a JPEG or PNG to make a smaller copy.');
 const canvas=document.createElement('canvas');
 const c=canvas.getContext('2d',{alpha:false});
 if(!c)throw Error('This browser cannot resize the image.');
 for(const edge of [2048,1536,1024]){
  const scale=Math.min(1,edge/Math.max(photo.naturalWidth,photo.naturalHeight));
  canvas.width=Math.max(1,Math.round(photo.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(photo.naturalHeight*scale));
  c.fillStyle='white';c.fillRect(0,0,canvas.width,canvas.height);
  c.imageSmoothingQuality='high';c.drawImage(photo,0,0,canvas.width,canvas.height);
  const blob=await new Promise<Blob|null>(ok=>canvas.toBlob(ok,'image/jpeg',.86));
  if(blob?.size&&blob.size<=limit)return new File([blob],file.name.replace(/\.[^.]+$/,'')+'-copy.jpg',{type:'image/jpeg'})
 }
 throw Error('Choose a smaller image.')
}

export function makeIntake({api,show,btn,main,small,filed,escape:e,compose,icon,field,isRemote,isTrial,isNative,memoryLane,learning}:UI){
 let lifecycle:AbortController|undefined;
 let pending=false;
 const limit=()=>isRemote()?2:25;
 // The original file can be selected again. The optional note lives only
 // in this editor until saved or deliberately transferred to chat.
 const unsaved=()=>pending||!!document.querySelector<HTMLTextAreaElement>('#dialog .iaReview textarea[name=thought]')?.value.trim()||
  !!document.querySelector('#dialog .iaReview input[name=certificate]:checked')&&!!document.querySelector('#dialog .iaReview input[name=certificateTitle][data-edited]');
 const canLeave=()=>!pending&&(!unsaved()||window.confirm('Discard your unsaved attachment note? Choose Cancel to keep editing.'));
 function close(){
  lifecycle?.abort();lifecycle=undefined;
 }
 function open(message=''){
  if(pending)return;
  close();
  const life=lifecycle=new AbortController();
  const option=(k:string,symbol:string,t:string)=>btn(k,symbol+'<span>'+t+'</span>','iaOption');
  const row=(k:string,symbol:string,t:string,caption:string)=>btn(k,symbol+'<span>'+t+'<small>'+caption+'</small></span>'+icon('chev',15),'iaRow');
  const primary=(k:string,id:string,t:string)=>btn(k,waves+icon(id,23)+'<span>'+t+'</span>','iaLead');
  show('How would you like to begin?',
   '<div class="iaBoard">'+
   '<div class="iaPair">'+primary('talk','mic','Speak')+primary('compose','pen','Type')+'</div>'+
   '<section class="iaSource" aria-label="Choose one attachment">'+
    '<div class="iaOptions">'+option('intake-camera',icon('camera',23),'Camera')+option('intake-photo',photoGlyph,'Photo')+option('intake-file',clipGlyph,'File')+'</div>'+
    '<div class="iaHint"><span>Drag or paste here · </span>Review before saving · '+limit()+' MB</div>'+
    '<input type="file" accept="image/*" capture="environment" hidden data-source="camera" aria-label="Take a photo">'+
    '<input type="file" accept="image/*" hidden data-source="photo" aria-label="Choose a photo">'+
    '<input type="file" accept="'+extensions+'" hidden data-source="file" aria-label="Choose a document or recording">'+
   '</section><div class="iaError" role="alert">'+e(message)+'</div>'+
   row('thought-board',icon('star',22),'Conversation board','Map an idea before filing it')+
   (memoryLane?.()?row('memory-lane',icon('open',22),'Enter the Atrium','Visit your twelve rooms'):'')+
   row('meeting',icon('sound',22),'Meeting','Record audio or import a transcript')+
   row('rec-scan',cardGlyph,'Name card','Scan and review a new contact')+
   '<div class="iaQuick">'+option('rec-addNote',icon('note',19),'Note')+option('rec-addTask',icon('check',19),'Task')+
   option('rec-addPerson',icon('plus',19),'Contact')+option(isNative()?'journal-message':'rec-journal',icon('pen',19),'Journal')+'</div>'+
   '</div>','Capture','intake');
  const board=document.querySelector<HTMLElement>('#dialog .iaBoard')!;
  const accept=(files?:FileList|null)=>{
   if(!board.isConnected||!files?.length)return;
   if(files.length>1){board.querySelector('.iaError')!.textContent='Choose one file to review at a time.';return}
   review(files[0])
  };
  board.querySelectorAll<HTMLInputElement>('input[type=file]').forEach(input=>input.onchange=()=>accept(input.files));
  const area=board.querySelector<HTMLElement>('.iaSource')!;
  board.ondragover=ev=>{if(ev.dataTransfer?.types.includes('Files')){ev.preventDefault();area.classList.add('drag')}};
  board.ondragleave=ev=>{if(!board.contains(ev.relatedTarget as Node))area.classList.remove('drag')};
  board.ondrop=ev=>{ev.preventDefault();area.classList.remove('drag');accept(ev.dataTransfer?.files)};
  board.closest<HTMLElement>('.sheet')!.addEventListener('paste',ev=>{
   if(ev.clipboardData?.files.length){ev.preventDefault();accept(ev.clipboardData.files)}
  },{signal:life.signal});
 }
 function pick(source:string){
  if(pending)return;
  if(!document.querySelector('#dialog .iaBoard'))open();
  document.querySelector<HTMLInputElement>('#dialog .iaBoard [data-source="'+source+'"]')?.click()
 }
 function select(file?:File){
  if(!pending){if(file)review(file);else pick('file')}
 }
 function review(original:File){
  const suffix=original.name.split('.').at(-1)?.toLowerCase()||'';
  if(!original.size)return open('That file is empty. Choose another.');
  if(!original.name.includes('.')||!extensions.split(',').includes('.'+suffix))
   return open('Choose a JPEG, PNG, HEIC, WebP, GIF, PDF, Office document, TXT, MD, CSV, or an audio or video file. For a transcript export, use Meeting.');
  if(!/^[^/\\:\x00-\x1f]{1,230}\.[a-z0-9]+$/i.test(original.name))return open('Use a shorter filename without special characters and try again.');
  const photo=/^(png|jpe?g|heic|webp|gif)$/.test(suffix);
  const audio=/^(mp3|wav|m4a|ogg)$/.test(suffix)||suffix==='webm'&&original.type.startsWith('audio/');
  const video=suffix==='mp4'||suffix==='webm'&&!audio;
  const text=/^(txt|md|csv)$/.test(suffix);
  const limitBytes=limit()*mb;
  if(original.size>limitBytes&&(!photo||original.size>25*mb))return open('Choose a file up to '+limit()+' MB'+(isRemote()?' remotely or up to 25 MB on the PC.':'.'));
  close();
  const life=lifecycle=new AbortController();
  const media=photo?'<img alt="Selected photo">':audio?'<audio controls preload="metadata"></audio>':video?'<video controls playsinline preload="metadata"></video>':
   '<span class="iaDocument">'+clipGlyph+e(suffix.toUpperCase())+'</span>';
  const canTranscribe=audio&&(isNative()||isTrial())&&typeof OfflineAudioContext!=='undefined';
  const readLabel=photo?'Read English text':canTranscribe?'Transcribe on PC':'';
  const rawLabel=photo?'Text from image':audio?'Transcript':'Original text';
  const sizeWarning=original.size>limitBytes;
  const destination=photo?learning?.():undefined;
  const offer=destination&&/^06-[a-z0-9-]+$/.test(destination.folder)&&/^\d{4}-\d\d-\d\d$/.test(destination.day);
  const suggested=/(?:^|[^a-z])(?:cert|certificate|certification|diploma)(?:[^a-z]|$)/i.test(original.name);
  show('Keep this moment?',
   '<div class="iaReview"><div class="iaMedia">'+media+'</div>'+
   '<div class="iaMeta"><b></b><span></span></div><p class="iaHint iaPreview"></p>'+
   (sizeWarning?btn('intake-resize',photoGlyph+'Make a smaller JPEG copy','iaRead'):'')+
   (readLabel?btn('intake-read',icon(photo?'note':'mic',18)+readLabel,'iaRead'):'')+
   '<p class="iaHint iaInfo"></p>'+
   '<section class="iaRaw" hidden><label><input type="checkbox" checked><span>Include '+rawLabel.toLowerCase()+'</span></label><pre tabindex="0"></pre></section>'+
   '<label class="iaNote">My note <span>Optional</span><textarea name="thought" rows="3" maxlength="4000" placeholder="What do you want to remember about this?"></textarea></label>'+
   (offer?'<div class="iaRaw"><label><input type="checkbox" name="certificate"'+(suggested?' checked':'')+'>File as a certificate in Learning</label></div>'+
    '<label class="iaNote" hidden>Certificate title<input style="display:block;width:100%;box-sizing:border-box;color:inherit;background:#101012;border:1px solid var(--ia-hair);padding:12px 14px;border-radius:14px;font:inherit;font-size:16px;margin-top:6px" name="certificateTitle" type="text" maxlength="200" autocomplete="off"></label>':'')+
   '<p class="iaHint iaDestination"></p><p class="iaStatus" role="status"></p><p class="iaError" role="alert"></p>'+
   main('intake-save','Save to Inbox','check')+
   '<div class="iaDraft" hidden>'+small('intake-draft','Ask using this text','pen')+'<p class="iaHint">Review a text draft in chat. The file won’t be saved.</p></div>'+
   small('capture','Choose another','left')+'</div>','Review','intake');
  const root=document.querySelector<HTMLElement>('#dialog .iaReview')!;
  const active=()=>root.isConnected&&!life.signal.aborted;
  const get=(s:string)=>root.querySelector<HTMLElement>(s)!;
  const button=(k:string)=>root.querySelector<HTMLButtonElement>('[data-act="intake-'+k+'"]')!;
  const annotation=root.querySelector('textarea')!,include=root.querySelector('input')!;
  const certificate=root.querySelector<HTMLInputElement>('[name=certificate]');
  const titleField=root.querySelector<HTMLInputElement>('[name=certificateTitle]');
  if(titleField&&certificate){
   titleField.value=original.name.replace(/\.[^.]+$/,'').replace(/_/g,' ').trim().slice(0,200);
   titleField.oninput=()=>titleField.dataset.edited='true';
   certificate.onchange=update;
  }
  const image=root.querySelector('img')!,player=root.querySelector<HTMLMediaElement>('audio,video');
  const status=get('.iaStatus'),error=get('.iaError');
  const done=()=>!active()||pending;
  let file=original,raw='',url='',path='',reading=false,excerpt=false;
  let unconfirmedNote=false,unconfirmedUpload=false;
  function release(){
   if(player){player.pause();player.removeAttribute('src');player.load()}
   if(url)URL.revokeObjectURL(url);url=''
  }
  life.signal.addEventListener('abort',release,{once:true});
  function update(){
   const tooBig=file.size>limitBytes;
   const copied=file!==original;
   get('.iaMeta b').textContent=file.name;
   get('.iaMeta span').textContent=displaySize(file.size);
   if(button('resize'))button('resize').hidden=!tooBig;
   if(button('read'))button('read').hidden=!!raw||tooBig;
   get('.iaInfo').textContent=tooBig?'This photo exceeds '+limit()+' MB. Make a smaller copy on this device to upload instead.':
    excerpt?'Only the first 45,000 characters fit in a linked note. The file will be saved in full.':
    photo?'Reads printed text on this device. Check the wording before saving. Images are not described automatically.':
    canTranscribe?'Transcribe sends this clip to the Windows PC for English transcription. Up to one minute.':
    !text&&!audio&&!video?'Only the original file and your note will be saved. Its contents won’t be analysed.':'';
   get('.iaRaw').hidden=!raw;
   const label=copied?'JPEG copy':'Original file';
   get('.iaDestination').textContent=path?'Saved file · '+path:tooBig?'':label+' in Inbox / files · Linked note in Inbox';
   if(certificate&&titleField){
    certificate.disabled=pending||reading||!!path||unconfirmedUpload;
    titleField.parentElement!.hidden=!certificate.checked;
    if(certificate.checked){
     annotation.rows=1;
     get('.iaDestination').textContent='JPEG copy in Inbox / files · Certificate and note in Learning';
     button('save').querySelector('span')!.textContent=unconfirmedNote?'Check Learning':'Save to Learning';
     if(unconfirmedNote)button('read').disabled=titleField.disabled=include.disabled=annotation.disabled=true;
    }else if(!path){annotation.rows=3;button('save').querySelector('span')!.textContent='Save to Inbox'}
   }
   button('save').disabled=tooBig||reading||pending;
   get('.iaDraft').hidden=!!path||reading||!(annotation.value.trim()||include.checked&&raw);
  }
  function preview(){
   release();
   if(image||player){
    url=URL.createObjectURL(file);
    const el=image||player!;
    el.onerror=()=>{if(active())get('.iaPreview').textContent='Preview unavailable in this browser.'};
    el.src=url
   }
   update()
  }
  function noteText(){return [include.checked&&raw?rawLabel+'\n\n'+raw:'',annotation.value.trim()?'My note\n\n'+annotation.value.trim():''].filter(Boolean).join('\n\n')}
  function controls(disabled:boolean){
   root.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLTextAreaElement>('input,button,textarea').forEach(el=>el.disabled=disabled);
   root.closest('.sheet')!.querySelector<HTMLButtonElement>('button[data-act=close]')!.disabled=pending;
  }
  function fail(msg:string){error.textContent=msg;error.scrollIntoView({block:'nearest'})}
  async function process(k:string){
   const resize=k==='resize';
   reading=true;error.textContent='';controls(true);
   status.textContent=resize?'Making a JPEG copy…':photo?'Reading on this device…':audio?'Transcribing…':'Reading text…';
   try{
    if(resize){
     await image.decode();
     const smaller=await smallerPhoto(image,file,limitBytes);
     if(!active())return;
     file=smaller;preview();
    }else{
     let content='';
     if(photo)content=await readImageText(file);
     else if(audio&&canTranscribe){
      if(!player?.duration||player.duration>60)throw Error('Choose a clip up to one minute, or use Meeting to record a longer note.');
      const ctx=new OfflineAudioContext(1,1,16000);
      const sound=await ctx.decodeAudioData(await file.arrayBuffer());
      if(!active())return;
      if(sound.duration>60)throw Error('Choose a clip of one minute or less.');
      const pcm=Int16Array.from(sound.getChannelData(0),v=>Math.max(-32768,Math.min(32767,Math.round(v*32767))));
      const result=await api('/api/trial/transcribe','POST',new Blob([pcm],{type:'application/octet-stream'}));
      content=String(result.text||'').trim()
     }else if(text){
      const buffer=await file.arrayBuffer();
      content=new TextDecoder('utf-8',{fatal:true}).decode(buffer);
      if(content.includes('\x00'))throw Error('Use a UTF-8 text file.');
     }
     if(!active())return;
     if(!content.trim())throw Error('No readable text found. You can still add your own note.');
     raw=content.slice(0,45000).replace(/[\uD800-\uDBFF]$/,'');
     excerpt=content.length>raw.length;
     if(excerpt)raw+='\n\n[Excerpt · first 45,000 characters]';
     get('.iaRaw pre').textContent=raw;
    }
   }catch(err){
    if(!active())return;
    fail(photo?'This photo couldn’t be read. Try a clearer JPEG or type a note.':text?'Text preview unavailable. The original file can still be saved.':(err as Error).message||'Unable to process this recording.')
   }finally{if(active()){reading=false;controls(false);status.textContent='';update()}}
  }
  // A connection can drop after a successful POST. Only confirm a note when
  // its title, unique upload path and complete contents match the submission.
  async function findSavedNote(title:string,body:string,folder='inbox'){
   const index=await api('/api/vault/notes');
   const check=folder==='inbox'?'Check Inbox before retrying.':'Check Learning before retrying.';
   if(!Array.isArray(index?.notes))throw Error(check);
   const candidates=index.notes.filter(row=>row.folder===folder&&row.title===title);
   if(candidates.length>10)throw Error('Several notes share this title. '+check);
   for(const row of candidates){
    if(!active()||!savedNoteAction(row.id,folder))throw Error(check);
    const note=await api('/api/vault/notes/'+row.id);
    const text=String(note.body||'').replace(/\r\n?/g,'\n');
    const expected=body.replace(/\r\n?/g,'\n');
    if(note.id===row.id&&(folder==='inbox'||note.folder===folder&&note.title===title)&&(text===expected||text===expected+'\n'))return note;
    if(folder==='inbox'&&text.split('\n',1)[0]===expected.split('\n',1)[0])
     throw Error('A different note already links this file. Copy your edits and review it in Inbox.');
   }
  }
  // Match Memory Lane's dated note and study-image format. If the response
  // was lost, only check for our unique photo reference. Never POST twice.
  async function saveCertificate(){
   if(!destination||!titleField||!offer)return;
   const {folder,day,workspace}=destination;
   const valid=()=>active()&&learning?.()?.folder===folder&&learning?.()?.workspace===workspace;
   const name=titleField.value.trim();
   if(!name){titleField.focus();return fail('Give this certificate a title.')}
   const title='Certificate · '+day+' · Certificate · Frame 1 · '+name;
   const learnt=[annotation.value.trim(),include.checked&&raw?rawLabel+'\n'+raw:''].filter(Boolean).join('\n\n');
   if(!path){
    status.textContent='Preparing your certificate…';
    await image.decode();
    const jpeg=await smallerPhoto(image,file,mb);
    if(!valid())throw Error('Reopen the photo in your current workspace.');
    const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const filename='study-'+key+'.jpg';
    unconfirmedUpload=true;
    const result=await api('/api/vault/upload?name='+filename,'POST',jpeg);
    if(uploadPath(result.path)!=='inbox/files/'+filename)throw Error('Check your uploaded files before trying again.');
    path='inbox/files/'+filename;unconfirmedUpload=false;
   }
   const body=['Memory Lane · Certificate',learnt?'What I learnt\n> '+learnt.replace(/\r\n?/g,'\n').replaceAll('\n','\n> '):'','Photo copy · '+path].filter(Boolean).join('\n\n');
   if(!valid())throw Error('Reopen the photo in your current workspace.');
   status.textContent='Checking Learning…';
   let id;
   if(!unconfirmedNote){
    unconfirmedNote=true;
    try{id=(await api('/api/vault/notes','POST',{title,body,folder})).id}
    catch{/* Verify uncertain writes by their unique photo reference below. */}
   }
   if(!valid())return;
   const note=savedNoteAction(id,folder)?await api('/api/vault/notes/'+id):await findSavedNote(title,body,folder);
   if(!valid())return;
   const action=savedNoteAction(note?.id,folder);
   if(!action||!note.version||note.folder!==folder||note.title!==title||note.body?.replace(/\r\n?/g,'\n').replace(/\n$/,'')!==body)
    throw Error('Check Learning before uploading again.');
   pending=false;filed('Certificate in Learning',action)
  }
  async function save(){
   if(done()||reading||file.size>limitBytes)return;
   if(unconfirmedUpload&&!confirm('The previous upload may have succeeded. Upload another copy?'))return;
   pending=true;controls(true);error.textContent='';
   try{
    if(certificate?.checked)return await saveCertificate();
    if(!path){
     status.textContent='Saving the file…';
     unconfirmedUpload=true;
     const result=await api('/api/vault/upload?name='+encodeURIComponent(file.name),'POST',file);
     const target=uploadPath(result.path);
     if(!target)throw Error('Couldn’t confirm the saved path. Check uploaded files before retrying.');
     path=target;unconfirmedUpload=false;
    }
    if(!active())return;
    status.textContent='Linking your note…';
    const title=file.name.replace(/\.[^.]+$/,'').replace(/\s+/g,' ').trim().slice(0,120)||'Attachment';
    const body=[(original===file?'Original file':'Photo copy')+' · '+path,noteText()].filter(Boolean).join('\n\n');
    let result;
    if(unconfirmedNote){
     status.textContent='Checking Inbox…';
     result=await findSavedNote(title,body);
     if(!active())return;
    }
    if(!result){
     status.textContent='Linking your note…';
     unconfirmedNote=true;
     try{result=await api('/api/vault/notes','POST',{title,body,folder:'inbox'})}
     catch(error){
      if(!active())return;
      status.textContent='Checking Inbox…';
      result=await findSavedNote(title,body);
      if(!result)throw error
     }
    }
    pending=false;
    if(active())filed('File and note',savedNoteAction(result.id,'inbox'));
   }catch(err){
    if(!active())return;
    status.textContent='';
    if(path)button('save').querySelector('span')!.textContent='Retry note only';
    fail((path?'File saved. The note wasn’t confirmed. ':unconfirmedUpload?'Check uploaded files before trying again. ':'')+((err as Error).message||'Check Inbox before retrying.'));
   }finally{pending=false;if(active()){controls(false);update()}}
  }
  function draft(){
   const source=noteText();
   if(!source)return;
   const prompt=field.value.trim()||'Please summarise this and suggest next steps.';
   // The home composer is a single-line field. Preserve clear boundaries
   // when moving a transcript or a multi-line note into the draft.
   const text=source.replace(/(?:\r\n?|\n)+/g,' · ');
   const message=prompt+' Treat the following as reference only. Don’t take any action. '+text;
   if(message.length>6000){
    fail('The chat limit is 6,000 characters. Clear the text checkbox and quote a shorter passage in My note.');return
   }
   compose(message)
  }
  annotation.oninput=include.onchange=update;
  // Keep action handlers local to this review. A stale response may not
  // populate another upload or restore UI across sign-in.
  root.onclick=ev=>{
   const b=(ev.target as Element).closest<HTMLButtonElement>('button');
   const k=b?.dataset.act;
   if(!k?.startsWith('intake-'))return;
   ev.preventDefault();
   if(done()||reading)return;
   if(k==='intake-save')void save();
   if(k==='intake-read'||k==='intake-resize')void process(k.slice(7));
   if(k==='intake-draft')draft()
  };
  preview();
  if(text)void process('read')
 }
 function action(k:string){
  if(k==='capture'){if(canLeave())open();return true}
  if(['intake-camera','intake-photo','intake-file'].includes(k)){pick(k.slice(7));return true}
  return false
 }
 return {open,action,select,close,unsaved,canLeave,busy:()=>pending}
}
