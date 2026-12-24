import {guidedDashboard} from './signature';
import {icon} from './craft';
import styles from './pillarVisit.css?inline';

export const visitSeconds=6.6;
const words=[
 ["Let’s start somewhere quieter.","In Faith, a thought before bed can become a reflection you revisit."],
 ["Who do you want to be?","In Identity, turn being present into dinner with your phone away."],
 ["How did you sleep?","In Health, check in again tomorrow and compare your energy."],
 ["Back in Time, that proposal still needs a home.","See how it fits between meetings?"],
 ["Here’s Maya.","In People, scan her card and keep the reason you wanted to follow up."],
 ["What did Maya teach you?","Save the lesson in Learning and try it in your next pitch."],
 ["Thinking about a promotion?","In Career, pick a milestone and build your year around it."],
 ["Your first big win has a story.","In Brand, start a draft while it’s fresh."],
 ["A whole proposal feels big.","In Work, start with one page and find time for it."],
 ["Saving for a trip?","In Finance, change the date and see what you’d need each month."],
 ["Let’s give that trip a weekend.","In Lifestyle, choose where you’ll go and when you’ll be back."],
 ["And here’s Legacy.","What’s one story you’d love your family to hear in your own words?"]
];
const targets=['note','guide-north-star','note','calendar','rec-scan','note','note','note','tools-projects','cash','calendar','note'];
const caption=(label:string)=>'<span class="psCaption">'+label+'</span>';
const note=(text:string)=>'<div class="glInk">'+text+'</div>';

// Use the same rows on both sides of the dissolve. The proposed block
// grows into its gap and both existing commitments stay in place.
function dayPreview(proposed:boolean){
 return '<div class="glPlanner">'+caption('Thursday · Morning')+
  '<div><time>09:00</time><span>Team meeting</span></div>'+
  '<div><time>10:00</time>'+(proposed?
   '<span class="glHour">Maya’s proposal<small>Proposed</small></span>':
   '<span class="glGap" data-point="calendar">'+icon('plus',14)+' 45 min free</span>')+'</div>'+
  '<div><time>11:00</time><span>Client call</span></div></div>'
}

function example(n:number){
 switch(n){
  case 0:
   return '<div class="glSunset">'+icon('dusk',30)+'</div>'+caption('Evening reflection')+
    note('I left my phone in my pocket and walked home in the evening light.');
  case 1:
   return '<div class="glNorth">'+icon('star',38)+'</div>'+caption('My North Star')+
    note('Dinner with my family. My phone stays in my pocket.');
  case 2:
   return '<div class="glRest">'+caption('Last night')+'<b>7 h</b></div>'+
    '<div class="glNight">'+icon('moon',17)+'11 pm<i></i>6 am'+icon('rise',19)+'</div>'+
    note('I woke up rested and ready for a walk.');
  case 3:return dayPreview(true);
  case 4:
   return '<div class="glCard"><i>MT</i><div>'+caption('Name card')+'<b>Maya Tan</b><small>Send the proposal by Friday</small></div></div>';
  case 5:
   return '<div class="glLesson"><div>'+caption('A lesson to keep')+note('Maya asked what success looks like for the client.')+
    '</div><small>'+icon('next',15)+' Open the pitch with that question.</small></div>';
  case 6:
   return '<div class="glLaunch"><div>'+caption('Next milestone')+note('Lead my first product launch.')+'</div>'+
    '<div class="glAhead">Q2<span>this year</span></div></div>';
  case 7:
   return '<div class="glDraft">'+icon('pen',16)+caption('Story draft')+'</div>'+
    note('My first customer said yes. Here’s what changed that day…')+
    '<div class="glLines"></div>';
  case 8:
   return caption('Maya’s proposal')+'<div class="glTasks"><span>'+icon('check',16)+' Agree on scope</span><span><i></i> Draft page one · 45 min</span></div>';
  case 9:
   return caption('Trip fund · 6 months left')+'<div class="glMoney">2,400 <em>−</em> 900 <em>=</em> <b>1,500</b></div>'+
    '<div class="glSplit"><i></i><i></i></div><div class="glLegend">Left to save<span>250 / month</span></div>';
  case 10:
   return '<div class="glTrip"><div>'+caption('Weekend away')+note('Two days by the sea')+'</div>'+
    '<div class="glPass">Sat<i></i>Sun</div></div>';
  case 11:
   return '<div class="glLetter"><span class="psStamp">'+icon('mail',24)+'</span><div>'+
    caption('A letter for the future')+note('Dear family, here’s the story behind our Sunday dinners…')+'</div></div>'
 }
 return ''
}

export function pillarVisit(screen:HTMLElement,line:HTMLElement,fig:any,open:()=>void){
 const style=document.createElement('style');style.textContent=styles;screen.append(style);
 const panel=document.createElement('section');
 panel.className='glVisit';panel.hidden=true;
 // The visible example has no executable form or vault actions. The one
 // handoff (also available from the keyboard) opens its real dashboard.
 panel.setAttribute('aria-hidden','true');panel.onclick=open;
 screen.append(panel);
 let n=-1,phase='',sample:HTMLElement,target:HTMLElement,body:HTMLElement,cursor:HTMLElement;
 let cue=0,layout='',pose:{y:number,size:number}|undefined;
 // Focus alone does not count as typing. The artist's pose engine uses
 // real input cadence without holding on to the user's words.
 screen.addEventListener('input',ev=>{
  if((ev.target as Element)?.closest('.glInput'))return; // guideInput owns this field.
  if((ev.target as Element)?.matches('textarea,input:not([type]),input[type=text],[contenteditable=true]'))fig.typing()
 });
 let ink:HTMLElement[]=[];
 // Match the selected plate to the panel across the camera move. Only the
 // glass changes proportions, so lettering and signature art stay intact.
 let folded=0,origin:{w:number,h:number,x:number,y:number,sx:number,sy:number}|undefined;
 function unfold(amount:number){
  if(!amount&&!folded)return;
  folded=amount;
  if(!amount){body.style.transform='none';body.style.removeProperty('--glass-x');body.style.removeProperty('--glass-y');return}
  const w=screen.clientWidth,h=screen.clientHeight;
  if(!origin||origin.w!==w||origin.h!==h){
   const plate=document.querySelector<HTMLElement>('#briefRow.brCeremony .brNow[data-card="'+n+'"]');
   if(!plate)return;
   body.style.transform='none';
   const card=plate.getBoundingClientRect(),box=body.getBoundingClientRect();
   if(!box.width||!box.height)return;
   // The gallery track itself zooms. Use its centre in screen space but
   // start at the plate's natural size, including landscape panel zoom.
   const unit=body.offsetWidth/box.width;
   origin={w,h,x:(card.left+card.width/2-box.left-box.width/2)*unit,
    y:(card.top+card.height/2-box.top-box.height/2)*unit,
    sx:plate.offsetWidth/box.width,sy:plate.offsetHeight/box.height};
  }
  const arc=Math.sin(amount*Math.PI);
  body.style.transform='perspective(1350px) translate3d('+origin.x*amount+'px,'+
   (origin.y*amount-arc*9)+'px,0) rotateY('+(-6*arc)+'deg)';
  body.style.setProperty('--glass-x',String(1+(origin.sx-1)*amount));
  body.style.setProperty('--glass-y',String(1+(origin.sy-1)*amount))
 }
 function guide(){
  // Centre the figure in the actual space between controls and dashboard.
  // This also handles compact phones and landscape rotation while paused.
  const w=screen.clientWidth,h=screen.clientHeight;
  if(folded&&origin&&(origin.w!==w||origin.h!==h))unfold(folded);
  if(n<0||w>680||w>h){layout='';return}
  const key=[w,h,n,body.offsetHeight].join('/');
  if(key!==layout){
   layout=key;
   const tools=screen.querySelector<HTMLElement>('.glTools')!;
   const top=tools.offsetTop+tools.offsetHeight+4;
   const bottom=panel.offsetTop+body.offsetTop-5;
   pose={y:(top+bottom)*.5,size:Math.max(82,Math.min(w*.62,bottom-top+5))};
   screen.style.setProperty('--guide-y',pose.y+'px');
   screen.style.setProperty('--guide-size',pose.size+'px')
  }
  return pose
 }
 function begin(index:number){
  n=index;phase='';cue=0;folded=0;origin=undefined;
  panel.hidden=n<0;panel.style.opacity='0';
  if(n<0){panel.replaceChildren();delete panel.dataset.pillar;delete panel.dataset.phase;return}
  panel.dataset.pillar=String(n);
  panel.dataset.phase='enter';
  panel.innerHTML='<div class="glPanel"><div class="glDemo">Guided example</div>'+guidedDashboard(n)+'</div>';
  body=panel.querySelector('.glPanel')!;
  const stage=panel.querySelector<HTMLElement>('.glLive')!;
  const focus=stage.querySelector<HTMLElement>('.psFocus')!;
  if(n===3)focus.innerHTML=dayPreview(false);
  const demo=document.createElement('div');demo.className='glExample';demo.innerHTML=example(n);
  focus.before(demo);sample=demo;
  const phrase=demo.querySelector<HTMLElement>('.glInk');
  ink=[];
  if(phrase){
   ink=(phrase.textContent||'').split(' ').map(word=>{
    const span=document.createElement('span');span.textContent=word+' ';return span
   });
   phrase.replaceChildren(...ink)
  }
  target=(targets[n]==='cash'?focus.querySelector<HTMLElement>('.psCash'):stage.querySelector<HTMLElement>('[data-point="'+targets[n]+'"]'))||focus;
  target.classList.add('glTarget');
  cursor=document.createElement('i');cursor.className='glHand';
  cursor.innerHTML='<svg width="24" height="27" viewBox="0 0 24 27" fill="none"><path d="M3 2L21 16L13 17L10 24Z" fill="#fff1d5" stroke="#352713" stroke-width="1.3" stroke-linejoin="round"/></svg>';
  target.append(cursor);
  line.textContent=words[n][0]
 }
 function frame(t:number,motion:boolean){
  if(n<0)return;
  const ease=(a:number,b:number)=>{const x=Math.max(0,Math.min(1,(t-a)/(b-a)));return x*x*(3-2*x)};
  const depth=motion?ease(.126,.235)*(1-ease(.918,.99)):Number(t>=.185&&t<.98);
  if(depth&&!screen.hasAttribute('data-space'))guide();
  panel.style.opacity=String(depth);
  body.style.pointerEvents=depth>.8?'auto':'none';
  const state=t<.275?'enter':t<.56?'show':t<.91?'example':'leave';
  if(state!==phase){phase=state;panel.dataset.phase=state}
  if(!cue&&t>=.24){cue=1;line.textContent=words[n][1]}
  // The transition to the example cues a nod in guideMovement. Calling
  // react('confirm') here would stop the ongoing narration envelope.
  if(!depth)return;
  unfold(motion?1-ease(.138,.303)*(1-ease(.89,.989)):0);
  body.style.setProperty('--reveal',String(motion?ease(.195,.29)*(1-ease(.89,.95)):1));
  const point=motion?ease(.28,.455):1,press=motion?ease(.455,.505)*(1-ease(.505,.55)):0;
  const show=motion?ease(.515,.635):Number(t>=.56);
  panel.style.setProperty('--highlight',String((motion?ease(.38,.46):1)*(1-show)));
  cursor.style.opacity=String(motion?ease(.27,.34)*(1-ease(.51,.56)):0);
  cursor.style.transform='translate3d('+((point-1)*Math.min(170,innerWidth*.31))+'px,'+(66*(1-point)-18*Math.sin(point*Math.PI))+'px,0) scale('+(1-.22*press)+')';
  // Keep meeting rows fixed as an empty slot becomes a proposed block.
  // Elsewhere the result slides over the tool, on the same clock as the tap.
  sample.style.opacity=String(show);
  panel.style.setProperty('--base',String(1-show));
  panel.style.setProperty('--slide',String(motion&&n!==3?show:0));
  const written=motion?ease(.58,.76):1;
  sample.style.setProperty('--written',String(written));
  ink.forEach((word,i)=>word.style.opacity=String(Math.min(1,Math.max(0,written*ink.length-i))));
  if(n===4)panel.style.setProperty('--scan',String(Math.min(1,(1-written)*6)));
  panel.style.setProperty('--ink',((1-written)*100)+'%')
 }
 return {begin,frame,guide,speech:(i:number)=>words[i].join(' ')}
}
