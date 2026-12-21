import {icon} from './craft';
import {planFollowup,sampleDue} from './showcase';

// This controller is mounted only in the independent, network-disabled demo.
export function makeWalkthrough({show,btn,close,field,fig,host,assets,refresh,handle}){
 const $=(id:string)=>document.getElementById(id)!;
 const tab=host.querySelector('.cmSwitch');
 tab.setAttribute('aria-label','Start or replay the guided tour');
 tab.querySelector('span').textContent='Guided tour';
 host.classList.add('walkDemo');
 let due:'Friday'|'Monday'='Friday',audio:AudioContext|undefined,frame=0;
 const line=[
  'Good morning, Jeremy. You’re meeting Maya for coffee at 10:15. Want a quick reminder of what you talked about?',
  'Last time, Maya asked about a small pilot. Bring the outline. You can leave the rest with me.',
  'I can save a note about Maya, remind you to send the outline, and draft a message for you to review.',
  'I’ve added the note and the reminder. Your message is still a draft. Nothing has been sent.'
 ];
 const play=icon('sound',16)+'Listen';
 function silence(){
  if(!audio)return;
  const c=audio;audio=undefined;cancelAnimationFrame(frame);fig.output(0);void c.close().catch(()=>{});
  const b=document.querySelector('.walkListen');if(b)b.innerHTML=play
 }
 async function listen(i:number){
  if(audio){silence();return}
  const b=document.querySelector('.walkListen');if(!b)return;
  let c:AudioContext|undefined;
  try{
   c=audio=new AudioContext();b.innerHTML=icon('stop',15)+'Stop';await c.resume();
   if(audio!==c)return;
   const bytes=Uint8Array.from(atob(assets.walkVoice[i]),s=>s.charCodeAt(0));
   const buffer=await c.decodeAudioData(bytes.buffer);
   if(audio!==c)return;
   const source=c.createBufferSource(),meter=c.createAnalyser();meter.fftSize=256;
   source.buffer=buffer;source.connect(meter);meter.connect(c.destination);
   source.onended=()=>{if(audio===c)silence()};source.start();
   const samples=new Float32Array(256);
   const tick=()=>{if(audio!==c)return;if(!b.isConnected||document.hidden){silence();return}
    meter.getFloatTimeDomainData(samples);let total=0;for(const s of samples)total+=s*s;
    fig.output(Math.min(1,Math.sqrt(total/samples.length)*6));frame=requestAnimationFrame(tick)};
   tick()
  }catch{if(audio===c){silence();b.textContent='Audio unavailable'}}
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)silence()});
 const go=(act:string,text:string,cls='walkMain')=>btn('demo-'+act,text,cls);
 const subtitle=(s:string)=>'<p class="walkCopy">'+s+'</p>';
 const note=(a:string,b:string)=>'<div class="walkNote"><span>'+a+'</span><strong>'+b+'</strong></div>';
 function panel(tag:string,title:string,contents:string,step=-1){
  silence();
  const progress=step<0?'':'<div class="walkProgress" aria-hidden="true">'+[0,1,2,3].map(n=>'<i class="'+(n<=step?'lit':'')+'"></i>').join('')+'</div>';
  const spoken=step<0?'':subtitle(line[step])+go('hear-'+step,play,'walkListen');
  show(title,progress+spoken+contents,step<0?tag:'Step '+(step+1)+' of 4 · '+tag,'walkSheet');
  const b=document.querySelector<HTMLButtonElement>('.walkSheet [data-act="close"]');
  if(b){b.textContent='Close';b.setAttribute('aria-label','Close tour and explore the sample day')}
 }
 function intro(){
  panel('Guided demo · About a minute','A morning with <em>Jeremy</em>',
   subtitle('You’re Jeremy for the next minute. Find out who you’re meeting, then turn one thought into a reminder.')+
   '<div class="walkIntro"><span>'+icon('calendar',19)+'See your day</span><span>'+icon('note',19)+'Save a note</span><span>'+icon('check',19)+'Find it later</span></div>'+
   go('start',sampleDue()?'Replay from the start':'Start the tour')+go('free','Explore on my own','walkAlt')+
   '<p class="walkFine">Fictional records. No typing, microphone or real messages. Reload to start fresh.</p>')
 }
 function morning(){
  panel('Before coffee','What’s next?',
   note('10:15 am · Mandarin Oriental','Coffee with Maya Chen')+note('12:30 pm · Marina Bay','Northline review')+
   go('maya','What should I bring?')+go('free','Explore on my own','walkAlt'),0)
 }
 function maya(){
  panel('Remember the details','Coffee with <em>Maya</em>',
   note('From People · Last conversation','Maya Chen, founder of Bright Studio, wants to try a small project first.')+
   go('after','See what happens after coffee')+go('morning','Back','walkAlt'),1)
 }
 function after(){
  panel('After coffee','One quick thought',
   note('Jeremy · Sample voice note','“Maya liked the pilot. Remind me to send her the outline on '+due+'.”')+
   '<div class="walkDays" role="group" aria-label="Choose a reminder day">'+(['Friday','Monday'] as const).map(d=>btn('demo-'+d,d,'walkDate','','aria-pressed="'+(due===d)+'"')).join('')+'</div>'+
   go('save','Save this example')+go('maya','Back','walkAlt'),2)
 }
 function receipt(){
  if(!sampleDue()){after();return}
  panel('Find it later','Where did it <em>go?</em>',
   go('person',icon('note',18)+'<span><b>People · Maya Chen</b>She liked the pilot at coffee.</span>'+icon('chev',16),'walkItem')+
   go('tasks',icon('check',18)+'<span><b>Tasks · '+sampleDue()+'</b>Send Maya the pilot outline.</span>'+icon('chev',16),'walkItem')+
   go('draft',icon('pen',18)+'<span><b>Message · Draft only</b>Read the suggested wording.</span>'+icon('chev',16),'walkItem')+
   go('done','Show my updated day')+go('undo','Undo this example','walkAlt'),3)
 }
 function controls(){
  panel('Sample day · 11:05 am','Now try it <em>yourself.</em>',
   subtitle('Your 12:30 review is next. Look in Tasks for Maya’s reminder, or choose a symbol around the sculpture to explore that part of your life.')+
   go('free','Open my day')+go('gallery','Browse the 12 pillars','walkAlt')+go('receipt','See my saved example','walkAlt'))
 }
 function open(){
  silence();close();fig.react('idle')
 }
 function action(k:string){
  if(k.startsWith('demo-hear-')){void listen(+k.slice(-1));return true}
  silence();
  if(k==='tour-intro'||k==='guide-profile'){intro();return true}
  if(k==='talk'||k==='capture'||k==='recall-history'||k==='thread'&&!sampleDue()){
   panel('Try an example',k==='capture'?'Keep a thought':'Ask Monosapiens',
    subtitle('This sample works without a microphone or uploads. Choose a question below, or type “Show me my day” on the home screen.')+
    (sampleDue()?go('receipt','What did I save about Maya?'):go('morning','What’s next?'))+
    (sampleDue()?'':go('after','Try a sample voice note','walkAlt'))+go('gallery','See my 12 pillars','walkAlt'));return true
  }
  if(k==='rec-task-5'||k==='thread'&&sampleDue()){receipt();return true}
  if(!k.startsWith('demo-'))return false;
  switch(k.slice(5)){
   case 'start':case 'undo':planFollowup('');due='Friday';void refresh();morning();break;
   case 'morning':morning();break;
   case 'maya':maya();break;
   case 'after':after();break;
   case 'Friday':case 'Monday':due=k==='demo-Friday'?'Friday':'Monday';after();document.querySelector<HTMLButtonElement>('.walkDate[aria-pressed=true]')?.focus({preventScroll:true});break;
   case 'save':planFollowup(due);void refresh();fig.react('confirm');receipt();break;
   case 'receipt':receipt();break;
   case 'person':open();handle('pillar-4');break;
   case 'tasks':open();handle('rec-tasks');break;
   case 'draft':panel('Unsent example','A message for Maya',note('Draft · No recipient connected','“Hi Maya, great catching up over coffee. I’ll send the pilot outline on '+sampleDue()+'. Looking forward to hearing what you think.”')+go('receipt','Back to my example'));break;
   case 'done':controls();break;
   case 'gallery':open();handle('brief-gallery');break;
   case 'free':open();break;
  }
  return true
 }
 function question(text:string){
  if(!/^(what(’s|'s| is) next|who am i meeting|what should i bring|what did i save|start (the )?tour)[?.! ]*$/i.test(text))return false;
  field.value='';field.dispatchEvent(new Event('input'));
  if(/^start/i.test(text))intro();else if(sampleDue())receipt();else if(/bring/i.test(text))maya();else morning();
  return true
 }
 return {intro,silence,action,question}
}
