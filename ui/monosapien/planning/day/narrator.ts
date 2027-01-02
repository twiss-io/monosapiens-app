import {cadenceState,enableCadence,resetCadence} from './cadence';
import {icon} from './craft';
import {motionAllowed} from './visualMotion';
import {pulse} from './feedback';
import {guideVoice,type GuidePlayer} from './guideVoice';

// A greeting is a playback request. It never enters chat or the recorder.
export function narrator({api,fig,show,btn,escape:e,first,macSpeech=()=>false}){
 let local:GuidePlayer|undefined;
 let active:AudioContext|undefined,restore:(()=>void)|undefined,frame=0;
 // Keep just one generated line in this view for instant A/B playback.
 // Never persist it or reuse it once the page is in the background.
 let recent:{prompt:string,buffer:AudioBuffer}|undefined;
 function clear(){recent=undefined;stop()}
 function stop(){
  if(!active&&!local)return;
  if(local){local.cancel();local=undefined;fig.stop()}
  const c=active;active=undefined;
  cancelAnimationFrame(frame);fig.output(0);
  if(c)void c.close().catch(()=>{});
  restore?.();restore=undefined
 }
 async function read(button:HTMLElement,line:string,rate=cadenceState().rate,finished?:()=>void){
  const notice=button.closest('.dbHero')?.querySelector<HTMLElement>('.dbAudio')||button.closest('.jr')?.querySelector<HTMLElement>('.jrAlert')||button.closest('.voiceTuning')?.querySelector<HTMLElement>('#tuneStatus')||document.getElementById('daySpeechStatus');
  if(active||local){stop();return}
  const saved=button.innerHTML,original=button.getAttribute('aria-label');
  const set=(s:string)=>{if(notice)notice.textContent=s};
  const wave=button.closest('.voiceTuning')?.querySelector<HTMLElement>('.voiceTrace');
  let c:AudioContext|undefined;
  try{
   const hasText=button.matches('.tunePlay,.dbListen');
   restore=()=>{
    button.innerHTML=saved;button.classList.remove('isReading');
    if(original)button.setAttribute('aria-label',original);else button.removeAttribute('aria-label');
    wave?.classList.remove('lit');wave?.style.removeProperty('--amplitude');set('')
   };
   button.innerHTML=icon('stop',15)+(hasText?'Stop':'');
   button.setAttribute('aria-label','Stop playback');button.classList.add('isReading');
   set('Preparing voice…');
   const prompt=line.replace(/\s+/g,' ').trim().slice(0,180);
   local=guideVoice(prompt,{
    start(){
     if(!button.isConnected||document.hidden){stop();return}
     set('');wave?.classList.add('lit');fig.speak(Math.max(2,prompt.length/14),prompt)
    },
    end(){stop();if(button.isConnected&&!document.hidden)finished?.()},
    failed(){stop();set('The selected voice is unavailable. Try a different voice.')}
   },rate);
   if(local){
    const check=()=>{
     if(!button.isConnected||document.hidden){stop();return}
     frame=requestAnimationFrame(check)
    };
    check();return
   }
   if(!window.AudioContext){stop();set('Audio is unavailable in this browser.');return}
   c=active=new AudioContext();
   let buffer=recent?.prompt===prompt?recent.buffer:undefined;
   if(!buffer){
    const wav=macSpeech();
    const [,result]=await Promise.all([c.resume(),api(wav?'/api/learning/say':'/api/native/narrate','POST',{text:prompt},AbortSignal.timeout(24000))]);
    if(active!==c)return;
    if(!button.isConnected||document.hidden){stop();return}
    if(wav){
     buffer=await c.decodeAudioData(result.wav);
     if(active!==c)return
    }else{
     if(!result.sound||result.rate!==16000)throw Error('Audio unavailable');
     const bytes=Uint8Array.from(atob(result.sound),x=>x.charCodeAt(0));
     const pcm=new DataView(bytes.buffer);
     buffer=c.createBuffer(1,Math.floor(bytes.length/2),16000);
     const out=buffer.getChannelData(0);
     for(let i=0;i<out.length;i++)out[i]=pcm.getInt16(i*2,true)/32768;
    }
    recent={prompt,buffer}
   }else await c.resume();
   if(active!==c)return;
   if(!button.isConnected||document.hidden){stop();return}
   const src=c.createBufferSource(),meter=c.createAnalyser();meter.fftSize=256;
   const samples=new Float32Array(meter.fftSize);
   src.buffer=buffer;src.playbackRate.value=rate;src.connect(meter);meter.connect(c.destination);
   src.onended=()=>{if(active===c){stop();finished?.()}};
   set('');wave?.classList.add('lit');
   const animate=()=>{
    if(active!==c)return;
    if(!button.isConnected||document.hidden){stop();return}
    meter.getFloatTimeDomainData(samples);let rms=0;for(const v of samples)rms+=v*v;
    const level=Math.min(1,Math.sqrt(rms/samples.length)*6);
    fig.output(level);
    if(wave&&motionAllowed())wave.style.setProperty('--amplitude',String(.49+level));
    frame=requestAnimationFrame(animate)
   };
   src.start();animate()
  }catch{
   if(c&&active!==c)return;
   stop();set('Couldn’t play audio. Check the connection and try again.')
  }
 }
 function panel(){
  const greeting=first()?'Hello, '+first()+'. It’s good to hear from you. What’s on your mind?':'It’s good to hear from you. What’s on your mind?';
  const strands=Array.from({length:55},(_,n)=>{
   const x=(n-27)/27;
   return '<i style="height:'+Math.round(3+58*Math.exp(-2.5*x*x)*(.19+.81*Math.sin(n*.38+.52*Math.sin(n*5))**2))+'px"></i>'
  }).join('');
  show('Voice <em>& rhythm</em>',
   '<div class="voiceTrace" aria-hidden="true">'+strands+'</div>'+
   '<p class="tuneLine">“'+e(greeting)+'”</p>'+
   '<div class="tunePlayers">'+btn('tune-original',icon('play',14)+'Original voice','tunePlay')+
    btn('tune-personal',icon('play',14)+'My rhythm','tunePlay')+'</div>'+
   '<div role="status" id="tuneStatus"></div>'+
   '<button type="button" data-act="tune-switch" class="personalSwitch" role="switch"><span><b>Follow my rhythm</b><small>Adapt to the pace and pitch of voice chats I send.</small></span><i></i></button>'+
   '<p id="tuneProgress"></p><p class="tuneConsent">Use only with your own voice. This browser keeps one setting and a count. It saves no extra audio and makes no voice copy. Meetings and dictation are excluded.</p>'+
   '<div class="tuneActions">'+btn('personal',icon('left',14)+'Profile','link')+btn('tune-reset','Forget my rhythm','link')+'</div>',
   'On this device','voiceTuning');
  refresh()
 }
 function refresh(){
  const s=cadenceState(),panel=document.querySelector('.voiceTuning');if(!panel)return;
  panel.querySelector('[data-act="tune-switch"]')!.setAttribute('aria-checked',String(s.enabled));
  (panel.querySelector('[data-act="tune-reset"]') as HTMLElement).hidden=!s.count;
  (panel.querySelector('[data-act="tune-personal"]') as HTMLElement).hidden=!s.count||!s.enabled;
  const count=s.count?s.count+' recent voice '+(s.count===1?'message':'messages')+' · ':'';
  panel.querySelector('#tuneProgress')!.textContent=count+s.summary;
 }
 function action(k:string){
  if(k==='voice-personal'){stop();panel();return true}
  if(!k.startsWith('tune-')){stop();return false}
  const node=document.querySelector<HTMLElement>('.voiceTuning [data-act="'+k+'"]');
  if(!node)return true;
  if(k==='tune-original'||k==='tune-personal'){
   const line=document.querySelector('.voiceTuning .tuneLine')!.textContent!.slice(1,-1);
   if((active||local)&&!node.classList.contains('isReading'))stop();
   void read(node,line,k==='tune-original'?1:cadenceState().rate);return true
  }
  stop();
  const ok=k==='tune-reset'?resetCadence():enableCadence(!cadenceState().enabled);
  if(ok){pulse('step');refresh()}
  document.getElementById('tuneStatus')!.textContent=!ok?'This browser couldn’t update the setting.':k==='tune-reset'?'Rhythm forgotten and learning turned off.':'';
  return true
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 window.addEventListener('pagehide',clear);
 return {action,stop,clear,read,playing:()=>!!active||!!local}
}
