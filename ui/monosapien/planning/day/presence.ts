import {assistant} from './assistantIdentity';
import {release} from './release';
import {$,icon,names} from './craft';
import {requestFor} from './briefing';
import {pulse} from './feedback';
import {motionAllowed} from './visualMotion';

// Draw a transverse section of the same fabric as the horizon. The history
// consists only of recent volume samples. No audio is retained here.
function waveform(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d');
 const levels=new Float32Array(56);
 let frame=0,last=0,sample=0,level=0,state='',width=0,height=0;
 const resize=new ResizeObserver(([entry])=>{
  width=entry.contentRect.width;height=entry.contentRect.height;
  const scale=Math.min(2,devicePixelRatio||1);
  canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale);
  ctx?.setTransform(scale,0,0,scale,0,0)
 });
 resize.observe(canvas);
 function draw(t:number){
  frame=0;
  if(!state||document.hidden||!ctx)return;
  if(!motionAllowed()){ctx.clearRect(0,0,width,height);return}
  frame=requestAnimationFrame(draw);
  if(!width||!height||t-last<29)return;
  last=t;
  const out=state==='speak',pending=state==='prepare'||state==='think';
  const k=out?.34:.43;
  level+=(Math.sqrt(sample)-level)*k;sample*=.45;
  levels.copyWithin(1,0,55);levels[0]=level;
  const c=ctx,mid=height/2;
  c.clearRect(0,0,width,height);
  const grad=c.createLinearGradient(0,0,width,0);
  grad.addColorStop(0,'#e5c99a00');grad.addColorStop(.24,'#f3d8b1');
  grad.addColorStop(.5,'#fffdfa');grad.addColorStop(.76,'#f0d5b0');grad.addColorStop(1,'#e5c99a00');
  c.strokeStyle=grad;
  const phase=t*(out?.0072:.005);
  for(let j=0;j<12;j++){
   const z=j/11-.5;
   c.globalAlpha=(j===6?.94:.19+.16*Math.cos(z*5));
   c.lineWidth=j===6?1.2:.72;
   c.beginPath();
   for(let i=0;i<=144;i++){
    const x=i/72-1,u=Math.abs(x),q=out?u*27:(1-u)*10;
    const age=q|0;
    const energy=levels[age]+(levels[age+1]-levels[age])*(q-age);
    const strength=energy*(out?1:.53)+level*(out?.18:.54);
    const wave=pending?.23:.072+strength*.84;
    const a=wave*(1-x*x)*mid;
    const cycle=(out?-1:1)*Math.sqrt(.025+x*x)*18+phase+z*3;
    const y=mid+a*(.76*Math.sin(cycle)+.23*Math.sin(1.3*phase-16*x+3*z))+z*3.5;
    c.lineTo(i*width/144,y)
   }
   c.stroke()
  }
 }
 const start=()=>{if(!frame&&state&&!document.hidden)frame=requestAnimationFrame(draw)};
 document.addEventListener('visibilitychange',start);
 return {
  mode(s:string){
   cancelAnimationFrame(frame);frame=0;state=s;levels.fill(0);level=sample=0;
   ctx?.clearRect(0,0,width,height);start()
  },
  feed(v:number){if(state==='listen'||state==='speak')sample=Math.max(sample,Math.min(1,v))}
 }
}

const time=(n:number)=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(Math.floor(n%60)).padStart(2,'0');
export function presence({host,phone,fig,btn,preview,first}){
 const cue=$('micCue'),intro=host.querySelector('.dcIntro');
 const head=document.createElement('div');
 head.id='voiceHeadline';head.hidden=true;
 head.innerHTML='<span id="voiceDetail"></span><strong id="voiceHeading"></strong>';
 intro.append(head);
 cue.innerHTML='<div class="vLine"><span class="vLeft"></span><canvas aria-hidden="true"></canvas><span class="vRight"></span></div>'+
  '<div id="voiceCopy"><b role="status"></b><small id="voiceWords"></small></div>';
 const trace=waveform(cue.querySelector('canvas')!);
 const title=$('voiceHeading'),detail=$('voiceDetail'),status=cue.querySelector('b')!,words=$('voiceWords');
 const left=cue.querySelector<HTMLElement>('.vLeft')!,right=cue.querySelector<HTMLElement>('.vRight')!;
 let current='idle',silentMode=false,transcript='',response='',page=-1,caption:string[]=[],total=0;
 // Only the controls of the current voice turn should be focusable. Leave
 // the gallery, approval sheet and host's own inert state under their owners.
 const quiet=host.querySelectorAll('.dcHeader,.dcLeft,.dcRight,#dcActivity,#cmPeek,.liveDock,#orbit,#dcComposer,.dcReply');
 const show=(s:string)=>{if(s!==words.textContent)words.textContent=s};
 function recording(elapsed:number,limit:number,full:boolean){
  if(current!=='listen')return;
  detail.textContent=(full?'Microphone off':'Mic on')+'  ·  '+time(elapsed)+' / '+time(limit);
  if(full){
   title.textContent='Ready to send?';status.textContent='Recording complete';
   show('Send your recording or discard it.');
   fig.react('idle');trace.mode('');phone.dataset.voice='hold'
  }else if(!transcript&&limit-elapsed<=10)show((limit-elapsed)+' seconds left · Tap ↑ to send')
 }
 function split(){
  caption=[];total=0;page=-1;
  const size=words.clientWidth||260,style=getComputedStyle(words);
  const c=document.createElement('canvas').getContext('2d')!;
  c.font=style.fontSize+' '+style.fontFamily;
  // Segment whole phrases into readable two-line cards. Progress is based
  // on audio duration, never presented as word-level timing.
  let line='',part='',lines=0;
  for(const s of response.replace(/\*\*/g,'').split(/\s+/)){
   if(line&&c.measureText(line+' '+s).width>Math.min(335,size-18)){lines++;line=''}
   if(lines===2||part.length>28&&/[.!?][”"]? $/.test(part)){caption.push(part.trim());part='';line='';lines=0}
   line+=s+' ';part+=s+' ';
  }
  if(part)caption.push(part.trim());
  total=caption.reduce((n,s)=>n+s.length,0)
 }
 function progress(f:number){
  if(current!=='speak'||!total)return;
  let cut=0,now=0;
  while(now<caption.length-1&&(cut+=caption[now].length)<=total*f)now++;
  if(now===page)return;
  page=now;show(caption[page]);
  if(page&&motionAllowed())words.animate([{opacity:.34,transform:'translateY(3px)'},{opacity:1,transform:'none'}],{duration:240});
 }
 function mode(state:string,handsFree=false,silent=false){
  if(current===state)return;
  const entering=current==='idle',focused=cue.contains(document.activeElement);
  current=state;silentMode=silent;
  const active=state!=='idle',listen=state==='listen',wait=state==='think',speak=state==='speak';
  quiet.forEach(el=>el.inert=active);
  phone.classList.toggle('withCue',active);head.hidden=cue.hidden=!active;
  phone.dataset.voice=state;trace.mode(active?state:'');
  if(!active){
   left.replaceChildren();right.replaceChildren();
   show('');title.textContent=detail.textContent=status.textContent='';
   response=transcript='';caption=[];total=0;
   if(focused&&!host.inert&&!document.hidden)$('dcSpeak').focus({preventScroll:true});
   return
  }
  const stop=preview?(listen?'Discard':'Cancel'):'Back to chat';
  left.innerHTML=btn('cancel',icon(preview?'close':'note',20)+'<span>'+stop+'</span>','vKey',stop);
  right.innerHTML=listen?btn('finish',icon('send',23)+'<span>Send</span>','vKey voiceFinish','Send voice message'):
   wait&&!preview?btn('text-only',icon('quiet',20)+'<span>Text only</span>','vKey','Read this reply silently'):
   speak?btn('read-reply',icon('note',20)+'<span>Read</span>','vKey','Read conversation'):'';
  if(entering||focused)left.querySelector('button')!.focus({preventScroll:true});
  status.textContent=listen?'Listening':wait?'Transcribing':speak?'Speaking':'Opening microphone…';
  const name=first();
  const req=speak&&transcript?requestFor(transcript,{people:[]}):null;
  const headline=req?.overview?'Your day.':req?.gallery?'Twelve pillars.':req?.ids.length===1?'Your '+names[req.ids[0]].toLowerCase()+'.':assistant();
  title.textContent=listen?('I’m listening'+(name&&name.length<=14?', '+name:'')+'.'):wait?(preview?'One moment.':transcript?'I heard you.':'I’m listening back.'):speak?headline:'One moment.';
  detail.textContent=wait?'Microphone off':speak?'Speaking  ·  Mic off':'Voice';
  if(listen){
   recording(0,preview?60:90,false);
   show(handsFree?(silent?'Pause to send · Text only is on':'Pause to send · I’ll listen again after replying'):!release&&preview?'Ask about the sample day · Tap ↑ to send':'Tap the arrow to send');
   pulse('ready');
  }else if(wait){
   show(response||transcript||'You can switch back to chat at any time.');
  }else if(speak){
   right.hidden=!response;
   if(response){split();progress(0)}else show('Playing your reply…');
  }else show(handsFree?'Allow mic access if asked. Pause to send.':'Allow microphone access in your browser.');
  if(!speak)right.hidden=false;
  if(motionAllowed())title.animate([{opacity:.1,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:420,easing:'cubic-bezier(.18,.72,.21,1)'});
 }
 return {
  mode,recording,progress,
  offer(label:string){
   if(current==='listen'&&!transcript){
    title.textContent=label+'?';
    show('Say “show me” or “not now”, or tell me what to change.')
   }
  },
  status(message:string){
   if(current!=='think')return;
   const label=message.split(' · ')[0];
   if(status.textContent!==label)status.textContent=label;
   if(!silentMode)detail.textContent=message.includes(' · ')?'Mic off  ·  '+message.split(' · ')[1]:'Microphone off';
   title.textContent=label==='Checking details'?'Checking details.':response?assistant():transcript?'I heard you.':'Transcribing…'
  },
  preview(text:string){
   response=text.trim();
   if(current==='speak'||current==='think'){
    split();show(caption.at(-1)||response);title.textContent=assistant();
    if(current==='think')status.textContent='Writing'
   }
  },
  silence(){
   if(current!=='think')return;
   silentMode=true;detail.textContent='Text reply  ·  Mic off';
   right.innerHTML='<span class="vQuiet">'+icon('quiet',19)+'Reply muted</span>';
   left.querySelector('button')?.focus({preventScroll:true});
  },
  level(v:number){
   trace.feed(v);
   if(motionAllowed())host.dispatchEvent(new CustomEvent('voicelevel',{detail:v}))
  },
  transcript(text:string){transcript=text;if(current==='listen'||current==='think')show(text)},
  reply(text:string){response=text.trim();if(current==='speak'&&response){right.hidden=false;split();progress(0)}}
 }
}
