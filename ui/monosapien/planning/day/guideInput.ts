import {guideMic} from './guideMic';
import {icon} from './craft';
import {spokenReplies} from './feedback';
import {deviceReply,guideVoice,hasGuideVoice} from './guideVoice';

// One visible composer owns the mic for the whole exchange. A typed edit,
// cancellation or a new panel always cancels further voice turns.
export function guideInput(root:HTMLElement,receive:(text:string,voice:boolean)=>void,
 {api,fig,native,available,speech,interrupt=()=>{},aloud=()=>true}){
 const surface=root.closest<HTMLElement>('#glide,.sheet')!;
 root.innerHTML='<form class="guideEntry"><input type="text" aria-label="Your answer" placeholder="Tell me what’s on your mind…" maxlength="460" autocomplete="off" enterkeyhint="send">'+
 '<button type="button" class="geStop" aria-label="Stop listening" hidden>'+icon('close',16)+'</button>'+
 '<button type="button" class="geMic" aria-label="Answer by voice">'+icon('mic',19)+'</button>'+
 '<button type="submit" aria-label="Send answer" hidden>'+icon('send',19)+'</button></form><small class="geHint" role="status"></small>';
 const form=root.querySelector('form')!,input=form.querySelector('input')!,hint=root.querySelector('small')!;
 const [stop,mic,send]=Array.from(form.querySelectorAll('button'));
 let state='idle',timer=0,closed=false,following=false,placing=false;
 let cycle=0,stopPlayback:(()=>void)|undefined;
 const valid=()=>form.isConnected&&!closed&&!document.hidden&&!form.closest('[hidden],[inert],[aria-hidden="true"]');
 const editing=()=>!!document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')&&surface.contains(document.activeElement);
 function update(){
  const busy=state!=='idle';
  const typed=!!input.value.trim();
  send.hidden=busy||!typed;
  stop.hidden=!busy&&!following;
  stop.setAttribute('aria-label',following?'Stop voice guidance':'Stop listening');
  mic.hidden=typed||!available();
  mic.disabled=busy&&state!=='recording';
  input.readOnly=busy;
  form.dataset.phase=state;
  if(state!=='idle')hint.textContent=state==='opening'?'Opening your microphone…':state==='processing'?'Turning your words into text…':'Listening · Pause to send';
  else if(!typed&&following)hint.textContent='';
  input.placeholder=state==='recording'?'Listening… pause when you’re done':state==='processing'?'Writing that down…':state==='opening'?'Opening the mic…':'Tell me what’s on your mind…';
  mic.setAttribute('aria-label',state==='recording'?'Finish speaking':'Answer by voice');
  mic.innerHTML=icon(state==='recording'?'tick':'mic',19);
 }
 function attention(name:string){
  surface.dataset.attention=name;
  if(name==='typing')fig.typing();else fig.react(name||'idle')
 }
 function reply(line:string,voice:boolean){
  if(!valid()||!line.trim())return;
  cancel();input.value='';input.blur();update();attention('confirm');
  receive(line.trim(),voice)
 }
 const recorder=guideMic({api,native,
  phase(p){if(p===state)return;state=p;if(p==='idle')hint.textContent='';update();attention(p==='idle'?'':p==='processing'?'think':'listen')},
  level(v){fig.presence(v);mic.style.setProperty('--pulse',String(v))},
  error(message){if(valid()){following=false;hint.textContent=message;update()}},
  result(line){
   if(!valid())return;
   if(/^(?:stop listening|stop recording|stop)[.!?]*$/i.test(line.trim())){cancel();return}
   if(!line.trim()||line.length>460){hint.textContent='Try one short sentence, or type your answer.';return}
   reply(line,true)
  }
 });
 function cancel(){
  cycle++;clearTimeout(timer);following=false;
  const stop=stopPlayback;stopPlayback=undefined;stop?.();
  recorder.cancel();fig.presence(0);
  hint.textContent='';attention('');update()
 }
 function listen(){
  if(!valid()||!available()||state!=='idle'||input.value.trim())return;
  input.blur();cancel();interrupt();recorder.start()
 }
 function read(text:string){
  cancel();
  const canFollow=()=>valid()&&available()&&spokenReplies()&&aloud()&&!input.value.trim()&&!editing();
  if(!text.trim()||!canFollow())return;
  const turn=cycle;
  following=true;update();
  function failed(){
   if(turn!==cycle)return;
   cancel();
   if(valid())hint.textContent='Voice playback is unavailable. Tap the microphone or type your answer.'
  }
  function after(){
   if(turn!==cycle)return;
   clearTimeout(timer);stopPlayback=undefined;
   if(!canFollow()){cancel();return}
   timer=window.setTimeout(()=>{
    if(turn!==cycle)return;
    if(canFollow())listen();else cancel()
   },300)
  }
  // Only a completed prompt can resume an existing guided voice session.
  // Playback errors, interruptions and text-only replies never open the mic.
  timer=window.setTimeout(failed,Math.min(90000,12000+text.length*140));
  if(hasGuideVoice()){
   const player=guideVoice(text,{
    start(){
     if(!canFollow()){cancel();return}
     surface.dataset.attention='speak';fig.speak(Math.max(2,text.length/14),text)
    },
    end(){fig.stop();surface.dataset.attention='';after()},
    failed
   });
   if(!player){failed();return}
   stopPlayback=()=>{player.cancel();fig.stop()};
   return
  }
  if(native===true){
   const play=document.createElement('button');play.type='button';play.hidden=true;root.append(play);
   stopPlayback=()=>{play.remove();speech.stop()};
   void speech.read(play,text,undefined,()=>{play.remove();after()}).then(()=>{
    if(turn===cycle&&play.isConnected&&!speech.playing())failed()
   }).catch(failed);
   return
  }
  try{
   const local=deviceReply(text);
   if(!local){failed();return}
   const {line,synth}=local;
   let started=false;
   stopPlayback=()=>{
    line.onstart=line.onend=line.onerror=null;
    synth.cancel();if(started)fig.stop()
   };
   line.onstart=()=>{
    if(turn!==cycle)return;
    if(!canFollow()){cancel();return}
    started=true;surface.dataset.attention='speak';fig.speak(Math.max(2,text.length/14),text)
   };
   line.onerror=failed;
   line.onend=()=>{
    if(turn!==cycle)return;
    if(!started){failed();return}
    fig.stop();surface.dataset.attention='';after()
   };
   synth.speak(line)
  }catch{failed()}
 }
 stop.onclick=cancel;
 mic.onclick=()=>state==='recording'?recorder.finish():listen();
 function typing(){interrupt();cancel();attention('typing')}
 // Desktop autofocus must never count as an interruption or as consent to listen.
 function ready(){
  if(!valid()||following||state!=='idle'||matchMedia('(pointer:coarse)').matches)return;
  placing=true;
  try{input.focus({preventScroll:true})}finally{placing=false}
 }
 input.onfocus=()=>{if(!placing)typing()};
 input.oninput=typing;
 input.onblur=()=>{if(!input.value&&state==='idle')attention('')};
 form.onsubmit=e=>{e.preventDefault();if(state==='idle')reply(input.value,false)};
 const lifetime=new AbortController(),{signal}=lifetime;
 surface.addEventListener('focusin',e=>{
  if(e.target!==input&&(following||state!=='idle')&&editing())cancel()
 },{signal});
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()},{signal});
 for(const event of ['pagehide','hashchange','popstate'])window.addEventListener(event,cancel,{signal});
 function dispose(){
  if(closed)return;
  closed=true;lifetime.abort();watch.disconnect();cancel()
 }
 // A replacement panel can remove the composer while a local voice is
 // speaking. Stop immediately, even if the owner has not yet torn down.
 const watch=new MutationObserver(()=>{
  if(!form.isConnected)dispose();
  else if((following||state!=='idle')&&!valid())cancel()
 });
 // Observe the panel ancestors only, never the animated gallery subtree.
 for(let node:HTMLElement|null=root;node;node=node.parentElement)
  watch.observe(node,{childList:true,attributes:true,attributeFilter:['hidden','inert','aria-hidden']});
 update();
 return {cancel,listen,read,ready,stop:dispose}
}
