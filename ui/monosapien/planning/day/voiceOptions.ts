// The Mac owns service credentials. Only per-device preferences go into this browser.
const prefKey='ms.voice.options.v1';
const listenKey='ms.voice.stream.tab';
export function streamListening(){
 try{return sessionStorage.getItem(listenKey)==='yes'}catch{return false}
}
export function preferences(){
 try{
  const p=JSON.parse(localStorage.getItem(prefKey)||'{}');
  return {
   output:typeof p.output==='string'?p.output:'auto',
   words:typeof p.words==='string'?p.words.slice(0,160).trim():'',
   follow:p.follow===true
  }
 }catch{return {output:'auto',words:'',follow:false}}
}
// A signed-in Mac reports only its output capability. Never send guide scripts
// to a speech service or write a new preference on someone's behalf.
let macDesktop=false,eleven:boolean|undefined,voiceSession=0;
export function setGuideProvider(configured?:boolean,desktop=macDesktop){
 macDesktop=desktop;
 eleven=typeof configured==='boolean'?configured:undefined;
 if(!desktop){
  // The cloud transcription opt-in belongs to this desktop session.
  // Sign-out can leave this tab and its storage open for the next person.
  voiceSession++;
  try{sessionStorage.removeItem(listenKey)}catch{}
 }
 try{window.speechSynthesis?.getVoices()}catch{}
}

// Web Speech often lists a small, legacy system voice as the default.
// Qualify better voices by their advertised local quality, never by gender.
function quality(v:SpeechSynthesisVoice){
 const tag=v.name+' '+v.voiceURI;
 if(/\b(premium|neural|natural|siri)\b/i.test(tag))return 2;
 return /\benhanced\b/i.test(tag)?1:0
}
export function installed(output:string){
 try{
  if(!window.SpeechSynthesisUtterance)return;
  const all=window.speechSynthesis?.getVoices().filter(v=>v.localService);
  if(!all?.length)return;
  const english=all.filter(v=>/^en(?:[-_]|$)/i.test(v.lang));
  const selected=all.find(v=>'device:'+v.voiceURI===output);
  if(selected)return selected;
  if(output==='auto'){
   const priority=(v:SpeechSynthesisVoice)=>quality(v)*4+Number(v.default)*2+Number(/^en[-_]SG$/i.test(v.lang));
   english.sort((a,b)=>priority(b)-priority(a))
  }
  return output==='auto'?english[0]:english.find(v=>v.default)||english[0]
 }catch{return}
}
// Automatic keeps the warm recorded guide when the Mac only has basic
// voices. Live replies then stay on the server's normal streaming route.
export function guideSpeaker(output=preferences().output){
 if(!output.startsWith('device:')&&!(macDesktop&&(output==='mac'||output==='auto'&&eleven===false)))return;
 const voice=installed(output);
 if(output==='auto'&&(!voice||!quality(voice)))return;
 return voice
}
export function hasGuideVoice(){return !!guideSpeaker()}

export function stopOptions(p:ReturnType<typeof preferences>){
 return {
  ...(p.output==='mac'?{output:'mac'}:p.output.startsWith('device:')?{output:'device'}:{}),
  ...(p.follow?{follow_chat:true}:{}),
  ...(p.words?{local_words:p.words}:{})
 }
}

export const voiceOptionsHTML='<details class="voiceOptions" data-audio-options><summary>Voice &amp; listening</summary>'+
 '<div role="status">Checking your Mac…</div></details>';

export function mountVoiceOptions(root:HTMLElement,owner:boolean,api:any){
 const panel=root.querySelector<HTMLDetailsElement>('[data-audio-options]');
 if(!panel)return;
 const content=panel.querySelector<HTMLElement>('div')!;
 let loaded=false;
 panel.ontoggle=async()=>{
  if(!panel.open||loaded)return;
  loaded=true;
  let settings:{
   listening:string,offerStreaming?:boolean,sonioxKey?:boolean,chatModel?:string,
   voiceModel:string,eleven?:boolean,hasKey?:boolean
  };
  try{settings=await api('/api/voice/options')}
  catch{loaded=false;content.textContent='Check the connection and run Update Voice on your Mac, then reopen this section.';return}
  if(!panel.isConnected)return;
  content.removeAttribute('role');
  content.innerHTML='<p data-engine></p>'+
   (owner&&settings.offerStreaming?'<details data-stream><summary>Stream while I speak</summary>'+
    '<p>For this tab only. Voice chat sends audio to Soniox as you speak, including audio you later discard. Usage may cost money. Local Whisper takes over if streaming fails.</p>'+
    '<label>Soniox API key<input type="password" data-soniox spellcheck="false" autocomplete="off"></label>'+
    '<p>The Mac keeps your key. Closing this tab ends streaming here.</p>'+
    '<button type="button" data-stream-switch></button><p role="status" data-stream-status></p></details>':'')+
   '<label>Reply voice<select data-output></select></label><p data-routing></p>'+
   '<label class="voiceFollow"><input type="checkbox" data-follow-chat>Use my chat model for voice replies</label>'+
   '<p data-brain></p>'+
   '<label>Names and local words<input data-words type="text" autocomplete="off" maxlength="160" placeholder="Tampines, kopi, PayNow"></label>'+
   '<p>Separate words with commas. Saved in this browser and sent to your Mac as spelling hints for local Whisper only.</p>'+
   (owner?'<details data-cloud><summary>Set up ElevenLabs on this Mac</summary>'+
    '<p>Optional. Automatic mode sends reply text to ElevenLabs for speech. Usage may cost money. This changes Automatic for all paired devices. Your key stays on the Mac.</p>'+
    '<label>API key<input type="password" data-key spellcheck="false" autocomplete="off"></label>'+
    '<label>Voice ID<input type="text" data-id autocomplete="off" spellcheck="false" placeholder="Leave blank to keep or pick a voice"></label>'+
    '<button type="button" data-connect>Save to Mac</button><p role="status" data-result></p></details>':'')+
   '<small role="status" data-saved></small>';
  const pref=preferences(),output=content.querySelector<HTMLSelectElement>('[data-output]')!;
  const follow=content.querySelector<HTMLInputElement>('[data-follow-chat]')!;
  const words=content.querySelector<HTMLInputElement>('[data-words]')!;
  const note=content.querySelector<HTMLElement>('[data-saved]')!;
  content.querySelector('[data-engine]')!.textContent='Listening with '+settings.listening;
  words.value=pref.words;
  follow.checked=pref.follow;
  follow.parentElement!.hidden=!settings.chatModel||settings.voiceModel===settings.chatModel;
  function describe(){
   const speaker=guideSpeaker(pref.output);
   content.querySelector('[data-routing]')!.textContent=speaker?
    speaker.name+' reads your welcome, tour and completed replies on this device.':
    pref.output==='auto'&&settings.eleven?
    'Uses ElevenLabs for reply text, with Mac speech as a fallback. Provider charges may apply.':
    pref.output.startsWith('device:')?'This device reads the completed reply. If the voice is missing, another local voice may be used.':
    'Your welcome and tour use the recorded guide. Your Mac reads replies as they arrive.';
   const voiceModel=pref.follow&&settings.chatModel||settings.voiceModel;
   content.querySelector('[data-brain]')!.textContent=settings.chatModel&&voiceModel!==settings.chatModel?
    'Voice uses '+voiceModel+'. Typed chat uses '+settings.chatModel+'.':
    'Replies with '+voiceModel;
  }
  function populate(){
   setGuideProvider(settings.eleven);
   const automatic=guideSpeaker('auto');
   output.replaceChildren(new Option('Automatic · '+(settings.eleven?'ElevenLabs first':automatic?.name||'Mac voice'),'auto'),new Option('Mac system voice','mac'));
   const voices=(window.speechSynthesis?.getVoices()||[]).filter(v=>v.localService&&/^en([_-]|$)/i.test(v.lang));
   voices.sort((a,b)=>Number(/^en[-_]SG/i.test(b.lang))-Number(/^en[-_]SG/i.test(a.lang))||a.name.localeCompare(b.name));
   if(voices.length){
    const group=document.createElement('optgroup');group.label='Installed on this device';
    for(const v of voices)group.append(new Option(v.name+' · '+v.lang,'device:'+v.voiceURI));
    output.append(group)
   }
   if(!Array.from(output.options).some(o=>o.value===pref.output)){
    if(pref.output.startsWith('device:'))output.add(new Option('Saved device voice unavailable',pref.output));
    else pref.output='auto'
   }
   output.value=pref.output;describe()
  }
  populate();
  const synth=window.speechSynthesis;
  if(synth?.addEventListener){
   synth.addEventListener('voiceschanged',populate);
   const watcher=new MutationObserver(()=>{if(!panel.isConnected){synth.removeEventListener('voiceschanged',populate);watcher.disconnect()}});
   watcher.observe(document.body,{childList:true,subtree:true})
  }
  function save(){
   pref.output=output.value;pref.follow=follow.checked;pref.words=words.value.trim();
   try{localStorage.setItem(prefKey,JSON.stringify(pref));describe();note.textContent='Saved for your next conversation.'}
   catch{note.textContent='This browser couldn’t save the change.'}
  }
  output.onchange=follow.onchange=words.oninput=save;
  if(!owner)return;
  const stream=content.querySelector<HTMLButtonElement>('[data-stream-switch]');
  if(stream){
   const credential=content.querySelector<HTMLInputElement>('[data-soniox]')!;
   const status=content.querySelector<HTMLElement>('[data-stream-status]')!;
   function refresh(){
    const on=streamListening();
    stream!.textContent=on?'Switch back to local listening':'Use Soniox in this tab';
    credential.placeholder=settings.sonioxKey?'Already saved · leave blank to keep':'Paste your key';
    credential.parentElement!.hidden=on;
    content.querySelector('[data-engine]')!.textContent=on?'Soniox streaming requested · this tab':'Listening with '+settings.listening
   }
   refresh();
   stream.onclick=async()=>{
    const turnOn=!streamListening(),session=voiceSession;
    if(turnOn&&!settings.sonioxKey&&!credential.value.trim()){status.textContent='Enter a Soniox key first.';return}
    stream.disabled=true;status.textContent='';
    try{
     const token=credential.value.trim();credential.value='';
     if(turnOn&&token){
      await api('/api/settings/keys','PUT',{name:'SONIOX_API_KEY',value:token},AbortSignal.timeout(12000));
      settings.sonioxKey=true
     }
     if(session!==voiceSession||!panel.isConnected)return;
     if(turnOn)sessionStorage.setItem(listenKey,'yes');else sessionStorage.removeItem(listenKey);
     refresh();status.textContent='Applies from your next voice turn.'
    }catch{status.textContent='Couldn’t change listening. Check your Mac and browser settings.'}
    finally{stream.disabled=false}
   }
  }
  const key=content.querySelector<HTMLInputElement>('[data-key]')!;
  key.placeholder=settings.hasKey?'Already saved · leave blank to keep':'Paste your key';
  const id=content.querySelector<HTMLInputElement>('[data-id]')!;
  const connect=content.querySelector<HTMLButtonElement>('[data-connect]')!;
  const result=content.querySelector<HTMLElement>('[data-result]')!;
  connect.onclick=async()=>{
   const token=key.value.trim(),voice_id=id.value.trim();
   if(!token&&(!settings.hasKey||!voice_id)){result.textContent=settings.hasKey?'Enter a new key or voice ID.':'Enter an ElevenLabs key first.';return}
   connect.disabled=true;result.textContent='Saving…';key.value='';
   try{
    await api('/api/connections/elevenlabs','POST',{key:token,voice_id},AbortSignal.timeout(40000));
    settings=await api('/api/voice/options');
    if(!panel.isConnected)return;
    key.placeholder=settings.hasKey?'Already saved · leave blank to keep':'Paste your key';
    populate();id.value='';
    result.textContent=settings.eleven?'Settings saved. Choose Automatic to try the voice on your next turn.':'No voice selected yet. Enter a voice ID and try again.'
   }catch{setGuideProvider(undefined);result.textContent='Couldn’t confirm the change. Reopen Voice & listening to check your settings.'}
   finally{connect.disabled=false}
  }
 }
}
