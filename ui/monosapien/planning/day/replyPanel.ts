import {assistant} from './assistantIdentity';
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
   phaseTime+=Math.min(66,ms-last)*(canvas.closest('.isThinking')?1.9:1);
   draw(phaseTime);last=ms
  }
  frame=requestAnimationFrame(tick)
 }
 function update(){
  cancelAnimationFrame(frame);frame=0;
  if(!visible||document.hidden||canvas.closest('[inert], [hidden], .inBrief, .inArrival, .dcFull'))return;
  draw(phaseTime);
  if(motionAllowed())frame=requestAnimationFrame(tick)
 }
 const observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;update()});
 observer.observe(canvas);
 document.addEventListener('visibilitychange',update);
 onVisualMotion(update);
 return update
}

type Save=()=>Promise<'saved'|'exists'|'conflict'|'unknown'|'cancelled'>;
type Entry={day:string,body:string,focus:string,automatic:boolean,save:Save};

// The reply belongs to the trailing column. On a phone the same element
// takes the place of the greeting, keeping the sculpture and input separate.
export function makeReplyPanel(host:HTMLElement,acknowledge:()=>void){
 const sheet=document.createElement('style');
 sheet.textContent=style;document.head.append(sheet);
 const pick=(s:string)=>host.querySelector<HTMLElement>(s)!;
 const panel=pick('.dcReply'),line=pick('.dcLine'),shortcut=pick('#sentence');
 const close=pick('.returnToday') as HTMLButtonElement,changes=pick('#checkChanges');
 const wrap=document.createElement('section');
 wrap.className='answerWrap';wrap.hidden=true;
 wrap.setAttribute('aria-label','Reply from Monosapiens');
 wrap.innerHTML='<div class="answerHead"><h2>Reply</h2>'+
  '<button type="button" class="answerCopy" aria-label="Copy reply" title="Copy reply"><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><rect x="8" y="8" width="13" height="13" rx="3"/><path d="M15 5V4a1 1 0 0 0-1-1H6a3 3 0 0 0-3 3v8a1 1 0 0 0 1 1h1"/></svg></button></div>'+
  '<div class="answerOrigin"><div class="answerTag"></div><div class="answerQuestion"></div>'+
  '<div class="entryState" role="status"></div><button type="button" class="entryLink" hidden></button></div>'+
  '<div class="answerBy"><span>Monosapiens</span><div class="answerCrest" aria-hidden="true"><canvas width="384" height="72"></canvas></div></div>'+
  '<div class="answerReading replyProse" aria-live="polite" aria-atomic="true" role="region" aria-label="Reply"></div>'+
  '<button type="button" class="answerRecent" hidden></button>'+
  '<div class="answerFoot"><button type="button" class="answerMore" hidden></button>'+
  '<button type="button" class="answerChat" data-act="chat-main">Open chat'+icon('next',16)+'</button></div>'+
  '<span class="answerNotice" role="status"></span>';
 const compact=matchMedia('(max-width:980px)');
 function place(){if(compact.matches)pick('.dcCore').prepend(wrap);else pick('.dcGrid').append(wrap)}
 place();compact.addEventListener('change',place);
 const at=<T extends HTMLElement=HTMLElement>(sel:string)=>wrap.querySelector<T>(sel)!;
 const head=at('.answerHead'),body=at('.answerReading');
 const origin=at('.answerOrigin'),question=at('.answerQuestion'),tag=at('.answerTag');
 const state=at('.entryState'),link=at<HTMLButtonElement>('.entryLink');
 const more=at<HTMLButtonElement>('.answerMore'),copy=at<HTMLButtonElement>('.answerCopy');
 const notice=at('.answerNotice'),copyIcon=copy.innerHTML;
 const updateCrest=wovenSignature(at<HTMLCanvasElement>('canvas'));
 const observer=new MutationObserver(updateCrest);
 observer.observe(host,{attributes:true,attributeFilter:['inert']});
 observer.observe(host.parentElement!,{attributes:true,attributeFilter:['class']});
 let text='',expanded=false,reset=0,generation=0,waiting=false;
 const measure=()=>{
  if(wrap.hidden||!body.clientHeight)return;
  const overflow=body.scrollHeight>body.clientHeight+2;
  more.hidden=waiting||(!expanded&&!overflow);
  wrap.classList.toggle('hasMore',overflow&&!expanded);
  body.tabIndex=expanded&&overflow?0:-1
 };
 const resize=new ResizeObserver(measure);resize.observe(body);
 function expand(value:boolean){
  expanded=value;host.classList.toggle('readingReply',value);
  more.setAttribute('aria-expanded',String(value));
  more.innerHTML=(value?'Show less':'Read full reply')+icon('down',13);
  body.scrollTop=0;measure()
 }
 more.onclick=()=>{
  pulse('open');expand(!expanded);
  if(expanded)body.focus({preventScroll:true});
  else (more.hidden?close:more).focus({preventScroll:true})
 };
 function resetCopy(){
  clearTimeout(reset);notice.textContent='';copy.innerHTML=copyIcon
 }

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
 const destination=at<HTMLButtonElement>('.answerRecent');
 function recent(label:string,key:string){
  if(waiting||wrap.hidden||!text)return;
  destination.dataset.act=key;
  destination.innerHTML=icon('tick',15)+'Recently changed · '+label+icon('next',14);
  destination.hidden=false;measure()
 }
 function clear(){
  destination.hidden=true;destination.removeAttribute('data-act');destination.replaceChildren();
  generation++;waiting=false;text='';resetCopy();wrap.hidden=true;
  link.onclick=null;link.removeAttribute('data-act');
  state.textContent=question.textContent=tag.textContent='';
  panel.append(changes,close);close.hidden=false;body.replaceChildren();body.removeAttribute('id');
  shortcut.id='sentence';line.hidden=false;close.disabled=false;
  expanded=false;host.classList.remove('readingReply','hasReply');updateCrest()
 }
 function entryUI(entry:Entry){
  const id=generation;
  const date=new Date(entry.day+'T12:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long'});
  const label=[date,entry.focus].filter(Boolean).join(' · ');
  origin.hidden=false;question.textContent=entry.body;link.hidden=false;
  tag.textContent=label;
  function journal(){
   wrap.classList.add('withJournal');
   at('h2').textContent='Journal';
   wrap.setAttribute('aria-label','Journal and reply from '+assistant())
  }
  async function save(){
   if(id!==generation||link.disabled)return;
   journal();link.disabled=true;link.hidden=true;
   state.textContent='Saving to your journal…';
   let result:Awaited<ReturnType<Save>>;
   try{result=await entry.save()}catch{result='unknown'}
   if(id!==generation||result==='cancelled')return;
   const saved=result==='exists'||result==='saved';
   state.classList.toggle('unconfirmed',!saved);
   state.textContent=result==='exists'?'Already in your journal':result==='saved'?'Saved to your journal':
    result==='conflict'?'This day changed elsewhere. Check the entry before saving.':'I couldn’t verify the save. Check your journal first.';
   link.disabled=false;link.hidden=false;link.onclick=null;
   link.dataset.act='rec-day-'+entry.day;
   link.innerHTML=(saved?'View entry':'Check journal')+icon('chev',12);
   if(saved){pulse('saved');wrap.classList.add('entrySaved');acknowledge()}
   measure()
  }
  if(entry.automatic)void save();
  else{
   wrap.classList.add('canJournal');
   link.innerHTML=icon('pen',15)+'Save to journal';
   link.onclick=e=>{e.stopPropagation();void save()}
  }
 }
 function open(prompt:string,entry?:Entry){
  wrap.querySelector('.answerBy>span')!.textContent=assistant();
  clear();
  line.hidden=true;shortcut.removeAttribute('id');shortcut.textContent='';
  body.id='sentence';wrap.className='answerWrap';wrap.hidden=false;
  wrap.setAttribute('aria-label','Reply from '+assistant());
  at('h2').textContent='Reply';
  head.append(changes,copy,close);
  origin.hidden=!prompt;question.textContent=prompt;tag.textContent='You';
  state.classList.remove('unconfirmed');link.hidden=true;link.disabled=false;
  host.classList.add('hasReply');
  if(entry)entryUI(entry);
  updateCrest()
 }
 function begin(prompt:string,entry?:Entry){
  open(prompt,entry);waiting=true;
  wrap.classList.add('isThinking');copy.hidden=close.hidden=more.hidden=true;
  body.textContent='Thinking…'
 }
 function show(value:string,prompt=''){
  if(!wrap.hidden&&!waiting&&value===text)return;
  if(!waiting)open(prompt);
  waiting=false;close.hidden=false;copy.hidden=!navigator.clipboard?.writeText;
  text=value;wrap.classList.remove('isThinking');
  body.innerHTML=replyText(value);
  wrap.classList.toggle('compactAnswer',value.length<=110&&body.childElementCount===1&&body.firstElementChild?.tagName==='P');
  expand(false);updateCrest();document.fonts.ready.then(measure)
 }
 function status(message:string,key:string,pending=false){
  if(waiting&&pending){
   if(key==='thread')body.textContent=message;
   else {const action=document.createElement('button');action.type='button';action.dataset.act=key;action.textContent=message;body.replaceChildren(action)}
   return
  }
  if(!wrap.hidden)clear();
  if(shortcut.textContent!==message)shortcut.textContent=message;
  line.hidden=!message;line.dataset.act=key;line.title=message
 }
 function progress(message:string,preview=false){
  if(!waiting||!message)return;
  if(preview)wrap.classList.remove('isThinking');
  if(preview||wrap.classList.contains('isThinking'))body.textContent=message
 }
 return {show,clear,status,begin,recent,progress,journaling:()=>!wrap.hidden&&wrap.classList.contains('withJournal'),
  collapse(){if(expanded){expand(false);(more.hidden?close:more).focus({preventScroll:true})}}}
}
