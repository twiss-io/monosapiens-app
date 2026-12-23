import {engraving} from './pillarMotion';
import {$,icon,names} from './craft';
import {preview,sample} from './showcase';
import {composeBrief,requestFor,Brief,Point} from './briefing';
import {pulse} from './feedback';

const glide='cubic-bezier(.22,.72,.17,1)';
const settle='cubic-bezier(.54,.03,.22,1)';
const digits=(n:number)=>String(n).padStart(2,'0');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
const travel=(a:DOMRect,b:DOMRect)=>
 'translate('+(a.x+a.width/2-b.x-b.width/2)+'px,'+(a.y+a.height/2-b.y-b.height/2)+'px) scale('+a.width/b.width+','+a.height/b.height+')';
const prompts=[
 'What kept you grounded?', 'Who are you becoming?', 'How have you been sleeping?',
 'What deserves more of your time?', 'Who would you like to see again?', 'What caught your curiosity?',
 'Which step would move you forward?', 'What would you like to be known for?', 'What needs your attention?',
 'What are you saving for?', 'How would you spend a free day?', 'What would you like to pass on?'
];
function geometry(panel:HTMLElement,isCard:boolean){
 const title=panel.querySelector(isCard?'.brFace b':'.psHeading h2')!;
 const text=document.createRange();text.selectNodeContents(title);
 const style=getComputedStyle(title);
 return {
  glass:panel.getBoundingClientRect(),
  art:panel.querySelector(isCard?'.brFace ms-art':'.psScene ms-art')!.getBoundingClientRect(),
  text:text.getBoundingClientRect(),font:style.fontSize,spacing:style.letterSpacing
 }
}
type Bounds=ReturnType<typeof geometry>;

export function makeBriefStage({phone,host,dialog,field,show,close,handle,escape:e,btn,main,tone,fig,snapshot,available,api}){
 const root=document.createElement('section');
 root.id='briefRow';root.hidden=true;root.role='dialog';
 root.setAttribute('aria-modal','true');root.setAttribute('aria-labelledby','brTitle');
 phone.insertBefore(root,dialog);
 const zones=Array.from(host.querySelectorAll('.dcHeader,.dcGrid,#dcActivity')) as HTMLElement[];
 let brief:Brief|null=null,selected=0,history:Point[]=[],generation=0;
 let plates:HTMLButtonElement[]=[],index=0,pressed=false,lastWheel=0;
 let originalFocus:HTMLElement|null=null;
 let times:number[]=[],current:'none'|'loading'|'row'|'panel'|'leaving'='none';
 let entryFrame=0;
 let quiet=false,lastPillar:number|null=null;
 const sleep=(fn:()=>void,ms:number)=>times.push(window.setTimeout(fn,ms));
 const stop=()=>{
  cancelAnimationFrame(entryFrame);
  cancelAnimationFrame(frame);times.forEach(clearTimeout);times=[];
  root.classList.remove('brPlaying','brArriving','brDragging');
  root.querySelectorAll('.brEmblem,.brFlying,.brPane,.brTitleFlight').forEach(el=>el.remove());
 };
 const mod=(n:number)=>((n%plates.length)+plates.length)%plates.length;
 const id=(i:number)=>brief!.cards[i].n;
 const interactive=()=>current==='row'&&!root.hidden;
 const motion=()=>!reduced.matches;
 function dim(on:boolean){
  phone.classList.remove('voiceReveal');
  phone.classList.toggle('inBrief',on);
  for(const el of zones)el.inert=on;
 }
 function hide(){
  stop();dim(false);
  root.hidden=true;root.replaceChildren();root.className='';
  plates=[];brief=null;pressed=false;current='none';
 }
 function end(restore=true){
  if(quiet)return;
  generation++;
  if(current==='none')return;
  if(current==='loading')fig.react('idle');
  hide();
  const prior=originalFocus;
  // close() releases the dashboard's inert state just after end(). Do not
  // bring a soft keyboard back over the sculpture on a touch device.
  if(restore&&prior&&!(prior===field&&matchMedia('(pointer:coarse)').matches))
   queueMicrotask(()=>{if(current==='none'&&dialog.hidden&&prior.isConnected&&document.activeElement===document.body)prior.focus({preventScroll:true})});
  originalFocus=null;
 }
 function reset(){end(false);history=[];index=0;lastPillar=null}
 function done(){
  if(!interactive())return;
  index=shown;lastPillar=id(shown);
  if(!motion()){end();return}
  stop();current='leaving';root.classList.add('brLeaving');root.inert=true;dim(false);
  emblem(shown,true);
  for(const [i,p] of plates.entries()){
   if(!Number(p.style.opacity))continue;
   const b=target(i),style=getComputedStyle(p),from={transform:style.transform,opacity:style.opacity};
   p.getAnimations().forEach(a=>a.cancel());
   p.animate([from,{transform:b,opacity:0}],{duration:420,easing:settle,fill:'both'})
  }
  sleep(()=>end(),485)
 }
 // Expand the orbit image into the card's full engraving. The transfer
 // follows the same shared clock in both directions.
 function emblem(i:number,home=false){
  const source=host.querySelector('#orbit [data-act="pillar-'+id(i)+'"] ms-art') as HTMLElement;
  const face=plates[i].querySelector<HTMLElement>('.brFace ms-art')!;
  const a=source.getBoundingClientRect(),b=face.getBoundingClientRect();
  if(!a.width||!b.width)return;
  const mark=source.cloneNode(false) as HTMLElement;
  mark.className='brEmblem';
  mark.setAttribute('aria-hidden','true');
  mark.style.cssText='left:'+b.left+'px;top:'+b.top+'px;width:'+b.width+'px;height:'+b.height+'px';
  mark.append(source.querySelector('img')!.cloneNode(true));root.append(mark);
  const orbit=travel(a,b);
  const flight=mark.animate([
   {transform:orbit,opacity:.82,filter:'grayscale(1) brightness(1.35)'},
   {transform:orbit+' scale(1.28)',opacity:1,offset:.19,filter:'grayscale(1) brightness(1.35)'},
   {transform:'none',opacity:1,offset:.84},
   {transform:'none',opacity:0}
  ],{duration:home?460:720,easing:'cubic-bezier(.38,.04,.19,1)',direction:home?'reverse':'normal',fill:'both'});
  flight.onfinish=()=>mark.remove()
  return flight
 }
 // On a cold compositor the first rendered frame can take hundreds of ms.
 // Share one clock between the symbol and every card. Limit the jump between
 // visible frames without ever rewinding, delaying taps or auto-navigation.
 function steadyEntry(start:Animation[]){
  cancelAnimationFrame(entryFrame);
  const first=performance.now();
  let last=first,time=0;
  for(const a of start){a.pause();a.currentTime=0}
  const tick=(now:number)=>{
   if(!interactive()||!root.classList.contains('brArriving')||document.hidden)return;
   time+=Math.min(65,Math.max(0,now-last));
   last=now;
   if(time>=980||now-first>=1600){
    for(const a of start)a.finish();
    root.classList.remove('brArriving');return
   }
   for(const a of start)a.currentTime=time;
   entryFrame=requestAnimationFrame(tick)
  };
  entryFrame=requestAnimationFrame(tick)
 }
 function target(i:number){
  const cover=host.querySelector('#orbit [data-act="pillar-'+id(i)+'"]') as HTMLElement;
  const b=cover.getBoundingClientRect(),stage=$('brTrack').getBoundingClientRect();
  return 'translate3d('+(b.left+b.width/2-stage.left-stage.width/2)+'px,'+(b.top+b.height/2-stage.top-stage.height/2)+'px,0) scale(.145) rotateY(8deg)'
 }
 let camera=0,frame=0,shown=-1;
 function distance(i:number,centre:number){
  const d=i-centre,n=plates.length;
  return n>=3?d-Math.round(d/n)*n:d
 }
 function announce(i:number){
  if(i===shown)return;
  if(pressed&&shown>=0)pulse('step');
  shown=i;
  plates.forEach((p,k)=>{
   p.classList.toggle('brNow',k===i);
   p.setAttribute('aria-current',String(k===i));
   p.tabIndex=k===i?0:-1;
  });
  root.querySelectorAll<HTMLButtonElement>('[data-dot]').forEach((b,k)=>{
   b.setAttribute('aria-current',String(i===k));b.tabIndex=i===k?0:-1
  });
  $('brPosition').textContent=digits(i+1)+' / '+digits(plates.length);
  $('brView').innerHTML='Open '+names[id(i)]+icon('next',17);
  $('brStatus').textContent=names[id(i)]+', '+(i+1)+' of '+plates.length+'. '+brief!.cards[i].line;
  if(!brief!.overview&&!brief!.gallery&&brief!.auto){
   $('brTitle').textContent='Your '+names[id(i)].toLowerCase()+'.';
   root.querySelector('.brText p')!.textContent=brief!.cards[i].line
  }
 }
 // Project each panel independently along the arc. The wrap seam stays in darkness.
 function project(pos:number,w:number){
  camera=pos;
  const n=plates.length,limit=n>=3?Math.min(4.6,n/2):3;
  const pitch=innerWidth<700?.96:1.057;
  for(const [i,p] of plates.entries()){
   const d=distance(i,pos),a=Math.abs(d);
   const fade=Math.min(1,Math.max(0,(limit-a)/(n<=5?.42:1)));
   if(!fade){
    p.style.opacity='0';p.style.pointerEvents='none';continue
   }
   const depth=.56*(Math.sqrt(a*a+.065)-.255)+.145*a*a;
   // Compensate for perspective so the distant silhouettes never stack.
   const x=w*(1+depth/3.95)*pitch*d/(.792+.208*a);
   const yaw=Math.sign(d)*Math.min(36,17*a);
   p.style.pointerEvents=fade>.32?'auto':'none';
   p.style.zIndex=String(500-Math.round(a*100));
   p.style.transform='translate3d('+x+'px,'+(-depth*w*.047)+'px,'+(-depth*w)+'px) rotateY('+yaw+'deg)';
   p.style.opacity=String(fade/(1+.24*a+.125*a*a));
   p.style.setProperty('--glint',Math.max(-100,Math.min(100,45+d*78))+'%');
   p.style.setProperty('--drift',Math.max(-6,Math.min(6,-d*4))+'%');
  }
  root.style.setProperty('--brShift',(-Math.sin(pos*Math.PI*2)*2).toFixed(2)+'%');
  announce(mod(Math.round(pos)));
 }
 function place(centre:number,instant=false){
  cancelAnimationFrame(frame);
  const w=plates[0].offsetWidth,from=camera,by=distance(centre,from);
  if(instant||!motion()||Math.abs(by)<.002){project(centre,w);return}
  const start=performance.now(),duration=320+Math.min(330,Math.abs(by)*125);
  const step=(now:number)=>{
   const t=Math.min(1,Math.max(0,(now-start)/duration));
   project(t===1?centre:from+by*(1-Math.pow(1-t,3.6)),w);
   if(t<1)frame=requestAnimationFrame(step);
  };
  frame=requestAnimationFrame(step)
 }
 function freeze(){
  if(!interactive())return;
  stop();
  for(const p of plates)p.getAnimations().filter(a=>a.id==='arrival').forEach(a=>a.finish());
  root.classList.add('brHeld');
  if(brief?.overview)root.querySelector('.brText p')!.textContent='Choose a card to take a closer look.'
 }
 function change(n:number){
  if(!interactive())return;
  if(mod(n)!==shown)pulse('step');
  freeze();selected=mod(n);place(selected)
 }
 // Each surface has its own aspect ratio. Match the actual text, image and
 // glass independently, sharing the same timing curve in either direction.
 function lift(card:HTMLElement,from:Bounds,to:Bounds,duration:number){
  const fly=(layer:HTMLElement,cls:string,a:DOMRect,b:DOMRect)=>{
   if(!(a.width&&a.height&&b.width&&b.height))return;
   layer.className=cls;
   layer.setAttribute('aria-hidden','true');
   layer.style.cssText+=';left:'+b.x+'px;top:'+b.y+'px;width:'+b.width+'px;height:'+b.height+'px';
   root.append(layer);
   const flight=layer.animate([
    {transform:travel(a,b),opacity:1},{transform:'none',opacity:1,offset:.76},{transform:'none',opacity:0}
   ],{duration,easing:'cubic-bezier(.37,.04,.2,1)',fill:'both'});
   flight.onfinish=()=>layer.remove()
  };
  fly(document.createElement('div'),'brPane',from.glass,to.glass);
  const art=card.querySelector<HTMLElement>('ms-art')!;
  const projection=art.cloneNode(false) as HTMLElement;
  projection.append(art.querySelector('img')!.cloneNode(true));
  fly(projection,'brFlying',from.art,to.art);
  const label=card.querySelector('.brFace b')!.cloneNode(true) as HTMLElement;
  label.style.fontSize=to.font;label.style.letterSpacing=to.spacing;
  fly(label,'brTitleFlight',from.text,to.text)
 }
 function expand(){
  if(!interactive()||!brief||!dialog.hidden||document.hidden)return;
  stop();index=selected;lastPillar=id(selected);current='panel';
  const card=plates[selected],from=motion()?geometry(card,true):null;
  const extras=plates.filter(p=>p!==card);
  const stage=$('dcStage'),old=stage.getBoundingClientRect();
  dim(false);root.inert=true;
  handle('pillar-'+id(selected));
  const sheet=dialog.querySelector('.psSheet') as HTMLElement;
  if(!sheet){end();return}
  if(motion()&&from){
   sheet.style.animation='none';
   const stageRect=stage.getBoundingClientRect();
   const dx=old.x+old.width/2-stageRect.x-stageRect.width/2;
   if(Math.abs(dx)>1)stage.animate([{transform:'translateX('+dx+'px)'},{transform:'none'}],{duration:650,easing:glide});
   lift(card,from,geometry(sheet,false),580);
   sheet.animate([{opacity:0,clipPath:'inset(2% 0 8% 0 round 22px)'},{opacity:1,clipPath:'inset(0 0 round 0)'}],{delay:205,duration:355,fill:'backwards',easing:glide});
   card.style.visibility='hidden';
   for(const p of extras)if(Number(p.style.opacity))p.animate([{opacity:Number(p.style.opacity)},{opacity:0,scale:'.89'}],{duration:370,easing:glide,fill:'forwards'});
   root.classList.add('brOpening');
   sleep(()=>{root.hidden=true},595)
  }else root.hidden=true;
 }
 function choose(n:number){
  if(!interactive())return;
  // Even in mid-swipe, open the card actually tapped. The shared artwork
  // can lift straight from an angled card without making the user wait.
  freeze();selected=mod(n);pulse('open');expand()
 }
 function browse(reverse=false,returnFrom?:Bounds){
  if(!brief)return;
  stop();current='row';dim(true);root.inert=false;root.hidden=false;root.className='';
  const {title,lead,cards,auto,overview}=brief;
  const play=auto&&!reverse;
  const date=snapshot().life.today;
  const stamp=date?new Date(date+'T12:00:00').toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long'}):'Today';
  const hour=Number(snapshot().clock(new Date()).slice(0,2));
  root.innerHTML='<div class="brSky"></div><header><span>'+icon(preview||hour>=5&&hour<10?'rise':hour>=20||hour<5?'moon':'sun',17)+e(stamp)+(preview?' · Sample':'')+'</span>'+
   '<button type="button" id="brDone">Done '+icon('close',17)+'</button></header>'+
   '<div class="brText"><h2 id="brTitle">'+e(title)+'</h2><p>'+e(lead)+'</p></div>'+
   '<div id="brTrack" role="group" aria-roledescription="carousel" aria-labelledby="brTitle">'+cards.map(({n,line,tag},i)=>
    '<button type="button" class="brPlate" data-card="'+i+'" aria-label="Open '+e(names[n])+', '+e(line)+'">'+
    '<span class="brRim"></span><span class="brFace"><span class="brTop"><small>'+digits(n+1)+'</small></span>'+
    engraving(n)+
    '<b>'+e(names[n])+'</b><i></i><span class="brDetail">'+e(line)+'</span><span class="brTag">'+e(tag)+'</span></span></button>').join('')+'</div>'+
   '<div class="brBelow"><div class="brSlide">'+
   '<button type="button" aria-label="Previous card" data-turn="-1">'+icon('left',21)+'</button>'+
   '<div class="brDots">'+cards.map(({n},i)=>'<button type="button" data-dot="'+i+'" aria-label="Focus '+names[n]+'"><i></i></button>').join('')+'</div>'+
   '<button type="button" aria-label="Next card" data-turn="1">'+icon('chev',21)+'</button>'+
   '</div><div class="brButtons"><button id="brPlay" type="button"><i></i>'+icon('pause',14)+'Keep browsing</button><button id="brView" type="button"></button></div>'+
   '<span id="brPosition"></span><span class="brSR" id="brStatus" aria-live="polite"></span></div>';
  plates=Array.from(root.querySelectorAll<HTMLButtonElement>('.brPlate'));
  root.classList.toggle('brSingle',plates.length===1);
  if(reverse&&overview)root.querySelector('.brText p')!.textContent='Choose a card to take a closer look.'
  root.classList.toggle('brGallery',!!brief.gallery);shown=-1;
  const first=selected;
  place(first,true);
  if(motion()){
   const opening:Animation[]=[];
   if(!reverse){
    root.classList.add('brArriving');
    const glyph=emblem(first);
    if(glyph)opening.push(glyph);
   }else if(returnFrom){
    lift(plates[first],returnFrom,geometry(plates[first],true),505)
   }
   const width=plates[0].offsetWidth;
   const origin=reverse?'':target(first);
   for(const [i,p] of plates.entries()){
    if(!Number(p.style.opacity))continue;
    const d=distance(i,first),k=Math.min(3,Math.abs(d))*(reverse?27:50);
    // Unfold outwards behind the chosen piece. No cards cross the reader's
    // line of sight and the first destination is immediately interactive.
    const mid=p.style.transform+' translate3d('+(-width*d*.16)+'px,8px,'+(-width*.42)+'px) rotateY('+(-Math.sign(d)*8)+'deg)';
    const final={transform:p.style.transform,opacity:p.style.opacity};
    const land=reverse&&returnFrom&&i===first;
    const arrival=reverse?[{transform:land?p.style.transform:mid,opacity:0},final]:
     [{transform:origin,opacity:0,easing:'cubic-bezier(.2,.64,.4,.98)'},{transform:mid,opacity:Number(p.style.opacity)*.76,offset:.5,easing:glide},final];
    opening.push(p.animate(arrival,{id:'arrival',delay:land?205:k,duration:land?220:reverse?430:830,easing:reverse?glide:'linear',fill:'backwards'}));
   }
   if(!reverse)steadyEntry(opening)
  }
  if(play){
   const run=motion()?(overview?4510:1850):(overview?3900:200);
   root.style.setProperty('--run',run+'ms');root.classList.add('brPlaying');
   sleep(()=>{if(document.hidden)freeze();else expand()},run)
  }
  $('brDone').onclick=done;
  $('brView').onclick=()=>choose(selected);
  $('brPlay').onclick=()=>{freeze();place(selected);$('brView').focus({preventScroll:true})};
  root.querySelectorAll<HTMLButtonElement>('[data-dot]').forEach((b,n)=>b.onclick=()=>change(n));
  root.querySelectorAll<HTMLButtonElement>('[data-turn]').forEach(b=>b.onclick=()=>change(selected+Number(b.dataset.turn)));
  let start=0,delta=0,at=0,origin=0,velocity=0,width=0,swiped=false;
  const track=$('brTrack');
  track.onpointerdown=ev=>{
   if(ev.button!==0||!ev.isPrimary||!interactive())return;
   freeze();pressed=true;swiped=false;start=ev.clientX;delta=velocity=0;at=performance.now();
   root.classList.add('brDragging');
   origin=camera;selected=shown;width=plates[0].offsetWidth;
   const hit=(ev.target as HTMLElement).closest('.brPlate')||track;
   hit.setPointerCapture(ev.pointerId);
  };
  track.onpointermove=ev=>{
   if(!pressed||!ev.isPrimary||!interactive())return;
   const now=performance.now(),dx=ev.clientX-start;
   velocity=.62*velocity+.38*(dx-delta)/Math.max(9,now-at);at=now;delta=dx;
   if(Math.abs(delta)>7)swiped=true;
   if(swiped&&motion()){
    const pos=origin-delta/width;
    project(plates.length<3?Math.min(plates.length-1,Math.max(0,pos)):pos,width)
   }
  };
  track.onpointerup=ev=>{
   if(!pressed||!ev.isPrimary)return;
   pressed=false;root.classList.remove('brDragging');
   if(!swiped){place(selected);return}
   const coast=performance.now()-at<85?Math.min(.51,Math.max(-.51,velocity*92/width)):0;
   let dest=Math.round(origin-delta/width-coast);
   if(dest===Math.round(origin)&&Math.abs(delta)>38)dest-=Math.sign(delta);
   change(plates.length<3?Math.max(0,Math.min(plates.length-1,dest)):dest)
  };
  track.onpointercancel=()=>{pressed=false;swiped=false;change(shown)};
  plates.forEach((p,i)=>p.onclick=ev=>{if(!swiped||!ev.detail)choose(i);swiped=false});
  let wheel=0,turned=0;
  root.onwheel=ev=>{
   if(ev.ctrlKey||pressed||!interactive())return;
   ev.preventDefault();
   const d=Math.abs(ev.deltaX)>Math.abs(ev.deltaY)?ev.deltaX:ev.deltaY;
   const now=performance.now();
   const sign=Math.sign(d);
   if(now-lastWheel>135||wheel*d<0||(turned&&Math.sign(turned)!==sign)){wheel=0;turned=0}
   lastWheel=now;wheel+=ev.deltaMode?d*28:d;
   // Suppress a trackpad's long deceleration tail while accepting successive
   // deliberate wheel notches, including an immediate reversal.
   if(Math.abs(wheel)>=60&&(!turned||(now-Math.abs(turned)>160&&Math.abs(d)>=12))){
    change(selected+sign);turned=sign*now;wheel=0
   }
  };
  root.tabIndex=-1;root.focus({preventScroll:true});
 }
 root.onkeydown=ev=>{
  if(!interactive())return;
  if(ev.key==='Escape'){ev.stopPropagation();ev.preventDefault();done();return}
  if(ev.altKey||ev.ctrlKey||ev.metaKey)return;
  if(['ArrowRight','ArrowLeft','Home','End'].includes(ev.key)){
   ev.preventDefault();
   change(ev.key==='Home'?0:ev.key==='End'?plates.length-1:selected+(ev.key==='ArrowRight'?1:-1));
   root.focus({preventScroll:true});return
  }
  if((ev.key==='Enter'||ev.key===' ')&&ev.target===root){ev.preventDefault();choose(selected);return}
  if(ev.key==='Tab'){
   freeze();place(selected);
   const all=Array.from(root.querySelectorAll('button')).filter(b=>b.offsetWidth&&b.tabIndex>=0);
   if(ev.shiftKey&&(ev.target===all[0]||ev.target===root)){ev.preventDefault();all.at(-1)?.focus()}
   else if(!ev.shiftKey&&ev.target===all.at(-1)){ev.preventDefault();all[0].focus()}
  }
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&interactive()){freeze();place(selected)}});
 window.addEventListener('resize',()=>{if(interactive()){
  if(pressed){pressed=false;freeze();selected=shown}
  place(selected,true)
 }});
 document.addEventListener('keydown',ev=>{if(ev.key==='Escape'&&current==='loading')end()});
 function present(raw:string,forced:number[]=[],tour=false){
  if(!available()||current!=='none')return false;
  const s=snapshot(),req=requestFor(raw,s,history,index,forced);
  if(!req)return false;
  if(navigator.userActivation?.isActive)pulse('open');
  if(!dialog.hidden)close();
  const ticket=++generation;
  current='loading';
  originalFocus=document.activeElement as HTMLElement;
  if(field===originalFocus)field.blur();
  if(motion())fig.react('think');
  const arrive=(measures)=>{
   if(ticket!==generation)return;
   if(!available()||document.hidden||!dialog.hidden||field.value.trim()){fig.react('idle');end();return}
   const plan=composeBrief(req,s,measures);
   if(!plan.cards.length){
    end();fig.react('idle');
    show('A quiet day',tone('I don’t see a dated priority or a recent update to bring forward yet. Ask for a specific pillar, or explore all twelve.')+main('pillars','All twelve pillars','next'),'Today');return
   }
   if(!preview&&plan.gallery){
    const relevant=plan.cards.findIndex(p=>p.tag!=='Saved here');
    const remembered=plan.cards.findIndex(p=>p.n===lastPillar);
    if(remembered>=0)plan.target=remembered;
    else if(relevant>=0)plan.target=relevant;
    for(const point of plan.cards){
     // Empty pillars should invite a reflection without implying that any
     // records already exist. Always leave actual vault highlights intact.
     if(point.tag!=='Saved here')continue;
     const pillar=s.life.pillars?.find(p=>Number(p.id)===point.n+1);
     point.line=prompts[point.n];
     point.tag=pillar?.answered?pillar.answered+' answer'+(Number(pillar.answered)===1?'':'s')+' saved':'For reflection'
    }
   }
   if(tour)plan.target=0;
   brief=plan;history=plan.cards;selected=index=plan.target;
   fig.react('idle');if(motion())fig.speak(1.2,plan.lead);
   browse()
  };
  const delay=motion()?200:0;
  if(req.overview&&!preview&&!s.fixture){
   const extra=api('/api/pillars/measures').catch(()=>null);
   void Promise.all([new Promise(resolve=>setTimeout(resolve,delay)),Promise.race([extra,new Promise(resolve=>setTimeout(()=>resolve(null),1250))])]).then(([,data])=>arrive(data||{}))
  }else sleep(()=>arrive(preview?sample(4).data.numbers:{}),delay);
  return true
 }
 function nav(n:number){
  if(!brief||current!=='panel'||id(selected)!==n)return;
  const point=brief.cards[selected],many=plates.length>1;
  return {point,many,at:selected,total:plates.length,prev:id(mod(selected-1)),next:id(mod(selected+1))};
 }
 function leavePanel(back=false){
  const sheet=dialog.querySelector('.brDetailSheet:not(.psEdit)') as HTMLElement|null;
  if(!sheet||current!=='panel')return false;
  if(sheet.hasAttribute('data-leaving'))return true;
  const desktop=matchMedia('(min-width:981px)').matches;
  const finish=()=>{
   if(!sheet.isConnected||current!=='panel')return;
   const stage=$('dcStage');
   const from=back&&motion()&&sheet.scrollTop<4?geometry(sheet,false):undefined;
   const oldX=stage.getBoundingClientRect().left+stage.clientWidth/2;
   quiet=back;try{close()}finally{quiet=false}
   if(back){browse(true,from);return}
   if(!motion())return;
   const dx=oldX-stage.getBoundingClientRect().left-stage.clientWidth/2;
   // Re-centre the intact stage and let the side content return behind it.
   if(desktop)stage.animate([{transform:'translateX('+dx+'px)'},{transform:'none'}],{duration:560,easing:glide});
   for(const el of host.querySelectorAll('.dcLeft,.dcRight,.dcHeader,.dcIntro,.dcTalk,#dcActivity,.liveDock,#cmPeek')){
    el.animate([{opacity:0,transform:'translateY(6px)'},{opacity:1,transform:'none'}],{duration:450,delay:desktop?115:0,easing:glide,fill:'backwards'})
   }
  };
  if(back||!motion()||!root.hidden){finish();return true}
  sheet.setAttribute('data-leaving','');
  const exit=sheet.animate([{opacity:1,transform:'none'},{opacity:0,transform:desktop?'translateX(38px)':'translateY(40px)'}],{duration:255,easing:'cubic-bezier(.4,0,.7,.4)',fill:'forwards'});
  dialog.querySelector('.scrim')?.animate([{opacity:1},{opacity:0}],{duration:245,fill:'forwards'});
  exit.onfinish=finish;
  return true
 }
 function action(k:string){
  if(k==='brief-gallery'){present('Open gallery');return true}
  if(k==='brief-today'){present('Show me my key points today');return true}
  if(k==='brief-back'&&brief){
   return leavePanel(true)
  }
  if(k==='brief-ask'){close();field.focus();return true}
  if(k==='brief-all'){end(false);handle('pillars');return true}
  if(current==='panel'&&brief&&/^pillar-\d+$/.test(k)){
   const next=brief.cards.findIndex(p=>p.n===Number(k.slice(7)));
   if(next>=0){index=selected=next;lastPillar=id(next)}else end(false)
  }
  return false
 }
 // Run the same orbit-to-gallery and card-to-pillar transitions as a tap.
 // Restore the user's place in their own gallery when the tour releases it.
 let beforeTour:{history:Point[],index:number,lastPillar:number|null}|undefined;
 function tourGallery(){
  const previous={history,index,lastPillar};
  if(!present('Open gallery',[],true))return false;
  beforeTour=previous;return true
 }
 function tourFocus(){
  if(!beforeTour||!interactive()||!brief?.gallery)return false;
  selected=brief.cards.findIndex(p=>p.n===2);
  if(selected<0)return false;
  place(selected,!!document.querySelector("#glide[data-space]"));return true
 }
 function tourHealth(){
  if(!tourFocus())return false;
  expand();return current==='panel'
 }
 function restoreTour(){
  if(!beforeTour)return;
  history=beforeTour.history;index=beforeTour.index;lastPillar=beforeTour.lastPillar;beforeTour=undefined
 }
 return {tourGallery,tourFocus,tourHealth,restoreTour,present,action,nav,end,reset,leavePanel,active:()=>current!=='none',inPanel:()=>current==='panel'}
}
