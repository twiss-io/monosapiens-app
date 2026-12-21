import {icon} from './craft';
import {replyText} from './replyText';
import {motionAllowed,onVisualMotion} from './visualMotion';
import {pulse} from './feedback';
import style from './replyPanel.css?inline';

// A shallow fold of platinum and gold threads. Draw only the small signature
// above the words and pause it when the reply leaves the visible overview.
function wovenSignature(canvas:HTMLCanvasElement){
 const ctx=canvas.getContext('2d');
 if(!ctx)return ()=>{};
 let frame=0,last=0,visible=false,phaseTime=0;
 const fade=ctx.createLinearGradient(0,0,192,0);
 for(const [pos,color] of [[0,'#d8b67900'],[.32,'#ffe4bd'],[.53,'#fffaf1'],[.73,'#deb980'],[1,'#f7dcad00']] as const)fade.addColorStop(pos,color);
 function draw(ms:number){
  if(!ctx)return;
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,192,36);
  ctx.strokeStyle=fade;
  const t=ms*.001;
  for(let i=0;i<20;i++){
   ctx.beginPath();
   const depth=i/19,phase=t*1.15+depth*2.9;
   for(let x=0;x<=192;x+=2){
    const u=(x-96)/96,envelope=Math.exp(-u*u*5.8);
    const twist=Math.sin(10*u+phase)*(.6+.4*Math.sin(5*u-phase*.76));
    const y=18+16*Math.tanh((twist*20+Math.sin(u*9-t*.87)*5+(depth-.5)*10)*envelope/16);
    ctx.lineTo(x,y)
   }
   ctx.lineWidth=(i===0||i===19) ? .95 : .58;
   ctx.globalAlpha=.26+.38*Math.pow(Math.sin(phase),6);ctx.stroke()
  }
  ctx.globalAlpha=1
 }
 function tick(ms:number){
  if(ms-last>=32){
   phaseTime+=Math.min(66,ms-last)*(canvas.closest('.answerWaiting')?1.9:1);
   draw(phaseTime);last=ms
  }
  frame=requestAnimationFrame(tick)
 }
 function update(){
  cancelAnimationFrame(frame);frame=0;
  if(!visible||document.hidden||canvas.closest('[inert], [hidden], .withCue, .inBrief, .inArrival, .dcFull'))return;
  draw(phaseTime);
  if(motionAllowed())frame=requestAnimationFrame(tick)
 }
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;update()});
 observer.observe(canvas);
 document.addEventListener('visibilitychange',update);
 onVisualMotion(update);
 return update
}

// Keep prompts, approvals and the daily shortcut separate from the answer.
// Only the visible surface owns the live message, including after a voice turn.
export function makeReplyPanel(host:HTMLElement){
 const sheet=document.createElement('style');
 sheet.textContent=style;document.head.append(sheet);
 const panel=host.querySelector<HTMLElement>('.dcReply')!;
 const line=panel.querySelector<HTMLButtonElement>('.dcLine')!;
 const shortcut=line.querySelector<HTMLElement>('#sentence')!;
 const close=panel.querySelector<HTMLButtonElement>('.returnToday')!;
 const changes=panel.querySelector<HTMLButtonElement>('#checkChanges')!;
 const wrap=document.createElement('section');
 wrap.className='answerWrap';wrap.hidden=true;
 wrap.setAttribute('aria-label','Reply from Monosapien');
 wrap.innerHTML='<div class="answerHead"><div class="answerCrest" aria-hidden="true"><canvas width="384" height="72"></canvas></div>'+
  '<button type="button" class="answerCopy" aria-label="Copy reply" title="Copy reply"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4a1 1 0 0 0-1-1H6a3 3 0 0 0-3 3v8a1 1 0 0 0 1 1h1"/></svg></button></div>'+
  '<div class="answerReading replyProse" aria-live="polite" aria-atomic="true" role="region" aria-label="Reply"></div>'+
  '<div class="answerFoot"><button type="button" class="answerMore" hidden></button>'+
  '<button type="button" class="answerChat" data-act="chat-main">Open chat'+icon('next',16)+'</button></div>'+
  '<span class="answerNotice" role="status"></span>';
 panel.append(wrap);
 const at=<T extends HTMLElement=HTMLElement>(sel:string)=>wrap.querySelector<T>(sel)!;
 const head=at('.answerHead'),body=at('.answerReading'),crest=at('.answerCrest');
 const more=at<HTMLButtonElement>('.answerMore'),copy=at<HTMLButtonElement>('.answerCopy');
 const notice=at('.answerNotice'),copyIcon=copy.innerHTML;
 const updateCrest=wovenSignature(at<HTMLCanvasElement>('canvas'));
 const observer=new MutationObserver(updateCrest);
 observer.observe(host,{attributes:true,attributeFilter:['inert']});
 observer.observe(host.parentElement!,{attributes:true,attributeFilter:['class']});
 let text='',expanded=false,reset=0;
 const measure=()=>{
  if(wrap.hidden||!body.clientHeight)return;
  const overflow=body.scrollHeight>body.clientHeight+2;
  more.hidden=!expanded&&!overflow;
  wrap.classList.toggle('hasMore',overflow&&!expanded);
  body.tabIndex=expanded&&overflow?0:-1
 };
 const resize=new ResizeObserver(measure);
 resize.observe(body);
 function expand(value:boolean){
  const before=wrap.getBoundingClientRect();
  const changed=expanded!==value;
  expanded=value;host.classList.toggle('readingReply',value);
  more.setAttribute('aria-expanded',String(value));
  more.innerHTML=(value?'Show less':'Read full reply')+icon('chev',15);
  body.scrollTop=0;measure();
  if(changed&&motionAllowed()){
   const after=wrap.getBoundingClientRect();
   const delta=Math.min(after.height-36,Math.max(0,before.top-after.top));
   const easing='cubic-bezier(.2,.76,.22,1)';
   if(delta>0)wrap.animate([{clipPath:'inset('+delta+'px 0 0 round 22px)'},{clipPath:'inset(0 0 0 round 22px)'}],{duration:430,easing});
   body.animate([{opacity:.08,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:value?380:220,delay:value?135:0,fill:'backwards',easing})
  }
 }
 more.onclick=()=>{
  pulse('open');
  expand(!expanded);
  if(expanded)body.focus({preventScroll:true});
  else (more.hidden?close:more).focus({preventScroll:true})
 };
 function resetCopy(){
  clearTimeout(reset);notice.textContent='';copy.innerHTML=copyIcon
 }
 copy.hidden=!navigator.clipboard?.writeText;
 copy.onclick=async()=>{
  const original=text;
  try{
   await navigator.clipboard.writeText(original);
   if(text!==original)return;
   copy.innerHTML=icon('tick',18);notice.textContent='Copied'
  }catch{
   if(text!==original)return;
   notice.textContent='Select text to copy'
  }
  clearTimeout(reset);reset=window.setTimeout(resetCopy,1800)
 };
 function clear(){
  if(wrap.hidden)return;
  text='';resetCopy();wrap.hidden=true;updateCrest();
  panel.append(changes,close);body.replaceChildren();body.removeAttribute('id');
  shortcut.id='sentence';line.hidden=false;
  expanded=false;host.classList.remove('readingReply','hasReply')
 }
 function show(value:string){
  if(!wrap.hidden&&value===text)return;
  text=value;resetCopy();line.hidden=true;shortcut.removeAttribute('id');
  shortcut.textContent='';line.removeAttribute('title');
  line.classList.remove('answerWaiting');
  head.prepend(changes,crest);head.append(close);host.classList.add('hasReply');
  body.id='sentence';wrap.hidden=false;
  body.innerHTML=replyText(value);
  wrap.classList.toggle('compactAnswer',value.length<=110&&body.childElementCount===1&&body.firstElementChild?.tagName==='P'&&!body.querySelector('br'));
  expand(false);updateCrest();
  document.fonts.ready.then(measure)
 }
 function status(message:string,key:string,pending=false){
  clear();
  const waiting=pending&&key==='thread';
  if(waiting!==line.classList.contains('answerWaiting')){
   line.classList.toggle('answerWaiting',waiting);
   if(waiting)line.prepend(crest);else head.prepend(crest);
   updateCrest()
  }
  if(shortcut.textContent!==message)shortcut.textContent=message;
  line.dataset.act=key;line.title=message
 }
 return {show,clear,status,collapse(){if(expanded){expand(false);(more.hidden?close:more).focus({preventScroll:true})}}}
}
