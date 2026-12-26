import {preferences,guideSpeaker} from './voiceOptions';
import {deviceReply} from './guideVoice';
import style from './tourVoice.css?inline';

// The caller suspends its guide before opening this dialog. Samples are
// local utterances only. No microphone, provider request or saved preview.
export function openTourVoice({muted,signal,onDone}:{
 muted:boolean,signal:AbortSignal,onDone:(muted:boolean,changed:boolean)=>void
}):void{
 if(signal.aborted||document.getElementById('tourVoice'))return;
 if(!document.getElementById('tourVoiceStyle')){
  const sheet=document.createElement('style');
  sheet.id='tourVoiceStyle';sheet.textContent=style;document.head.append(sheet)
 }
 const prior=document.activeElement as HTMLElement|null;
 const dialog=document.createElement('dialog');
 dialog.id='tourVoice';dialog.setAttribute('aria-labelledby','tvTitle');
 dialog.innerHTML='<header><h2 id="tvTitle">Tour voice</h2><button type="button" data-tv="cancel">Cancel</button></header>'+
  '<label for="tvList">Choose a voice</label><select id="tvList" data-voice aria-describedby="tvHint" autofocus></select>'+
  '<p id="tvHint"></p><button type="button" data-tv="preview">Preview voice</button>'+
  '<p role="status" aria-live="polite"></p><footer><button type="button" data-tv="mute">Mute tour</button>'+
  '<button type="button" data-tv="use">'+(muted?'Turn sound on':'Use voice')+'</button></footer>';
 const select=dialog.querySelector('select')!;
 const hint=dialog.querySelector<HTMLElement>('#tvHint')!;
 const status=dialog.querySelector<HTMLElement>('[role=status]')!;
 const button=(id:string)=>dialog.querySelector<HTMLButtonElement>('[data-tv="'+id+'"]')!;
 const preview=button('preview');
 const initial=preferences().output;
 const synth=window.speechSynthesis;
 let sample:SpeechSynthesisUtterance|undefined,timeout=0,closed=false;

 function stopSample(cancel=true){
  if(!sample)return;
  clearTimeout(timeout);
  sample.onend=sample.onerror=null;sample=undefined;
  if(cancel)try{synth.cancel()}catch{}
  preview.textContent='Preview voice'
 }
 function describe(){
  const voice=guideSpeaker(select.value);
  preview.disabled=!voice;
  hint.textContent=voice?voice.name+' will read the tour and your replies in this browser.':
   'The tour uses recorded narration. Pick an installed voice to hear it in both the tour and chat.'
 }
 function populate(){
  if(closed)return;
  const wanted=select.value||initial;
  const automatic=guideSpeaker('auto');
  select.replaceChildren(new Option('Automatic · '+(automatic?.name||'Recorded guide'),'auto'));
  if(initial==='mac')select.add(new Option('Mac system voice','mac'));
  let voices:SpeechSynthesisVoice[]=[];
  try{
   voices=(synth?.getVoices()||[]).filter(v=>v.localService&&/^en([_-]|$)/i.test(v.lang))
  }catch{}
  voices.sort((a,b)=>Number(/^en[-_]SG/i.test(b.lang))-Number(/^en[-_]SG/i.test(a.lang))||a.name.localeCompare(b.name));
  for(const v of voices)select.add(new Option(v.name+' · '+v.lang,'device:'+v.voiceURI));
  if(wanted.startsWith('device:')&&!voices.some(v=>'device:'+v.voiceURI===wanted)){
   select.add(new Option('Device voice unavailable',wanted))
  }
  select.value=wanted;
  if(!select.value)select.value='auto';
  describe()
 }
 select.onchange=()=>{stopSample();status.textContent='';describe()};
 preview.onclick=()=>{
  if(sample){stopSample();return}
  status.textContent='';
  const failed=()=>{stopSample();status.textContent='Couldn’t preview this voice. Try a different one.'};
  try{
   const voice=guideSpeaker(select.value);
   if(!voice){describe();return}
   const request=deviceReply('What would you like to make time for this week?',select.value,voice);
   if(!request){failed();return}
   const line=sample=request.line;
   preview.textContent='Stop preview';
   line.onend=()=>{if(sample===line)stopSample(false)};
   line.onerror=()=>{if(sample===line)failed()};
   timeout=window.setTimeout(failed,12000);
   request.synth.speak(line)
  }catch{failed()}
 };
 function close(next=muted,changed=false){
  if(closed)return;
  closed=true;
  signal.removeEventListener('abort',cancel);
  synth?.removeEventListener?.('voiceschanged',populate);
  document.removeEventListener('visibilitychange',hide);
  stopSample();
  if(dialog.open)dialog.close();
  dialog.remove();
  if(signal.aborted)return;
  if(prior?.isConnected)prior.focus({preventScroll:true});
  onDone(next,changed)
 }
 function cancel(){close()}
 function hide(){if(document.hidden)stopSample()}
 button('cancel').onclick=cancel;
 button('mute').onclick=()=>close(true);
 button('use').onclick=()=>{
  const output=select.value;
  if(output===initial){close(false);return}
  if(output.startsWith('device:')&&'device:'+guideSpeaker(output)?.voiceURI!==output){
   status.textContent='That voice is unavailable. Choose another voice or Automatic.';return
  }
  try{
   // Merge at commit time, preserving local words, model and future settings.
   const key='ms.voice.options.v1';
   const saved=JSON.parse(localStorage.getItem(key)||'{}');
   localStorage.setItem(key,JSON.stringify({...saved,output}))
  }catch{status.textContent='This browser couldn’t save your voice. Check site storage.';return}
  close(false,true)
 };
 dialog.oncancel=e=>{e.preventDefault();cancel()};
 dialog.onclose=cancel;
 dialog.onkeydown=e=>{
  e.stopPropagation();
  if(e.key!=='Tab')return;
  const first=button('cancel'),last=button('use');
  if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}
  if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}
 };
 signal.addEventListener('abort',cancel,{once:true});
 synth?.addEventListener?.('voiceschanged',populate);
 document.addEventListener('visibilitychange',hide);
 populate();document.body.append(dialog);dialog.showModal()
}
