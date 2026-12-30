import {assistant} from './assistantIdentity';
import {icon} from './craft';
import {localDates} from './dailyInsight';
import type {Message} from './mainChat';
import styles from './chatDirectory.css?inline';

export type Topic={id:string,title:string,messages?:number,updated?:number|string};
export type ChatIndex={topics:boolean,query:string,limit:number};
export type ChatTarget={position:number,message:Message};
type Context={
 main:Topic,topics:Topic[],index:ChatIndex,zone?:string,
 open:(t:Topic,target?:ChatTarget)=>void,
 messages?:()=>Promise<Message[]>,escape:(s:string)=>string
};
type Row={topic:Topic,stamp:number,title:string,detail:string,target?:ChatTarget};
const collapse=(s:string)=>s.replace(/\s+/g,' ').trim();
const stamp=(v?:string|number)=>{
 if(!v)return 0;
 const numeric=typeof v==='number'||/^\d+(\.\d+)?$/.test(v);
 const ms=numeric?Number(v)*(Number(v)<1e12?1000:1):Date.parse(String(v));
 return Number.isFinite(new Date(ms).getTime())?ms:0
};
function format(ms:number,zone:string|undefined,options:Intl.DateTimeFormatOptions){
 if(!ms)return '';
 try{return new Date(ms).toLocaleString('en-GB',{timeZone:zone,...options})}
 catch{return new Date(ms).toLocaleString('en-GB',options)}
}
export const chatTimestamp=(v?:number|string,zone?:string)=>format(stamp(v),zone,{dateStyle:'medium',timeStyle:'short'});

// Render only the most recent batch on entry. Reaching the top prepends
// earlier messages without moving the text the reader is looking at.
// Search jumps start with the requested message already mounted.
export function chatLog(root:HTMLElement,initial:Message[],render:(messages:Message[],latest?:boolean)=>string,target?:ChatTarget){
 const log=root.querySelector<HTMLElement>('.wfLog')!;
 const batch=60;
 let messages=initial,first=Math.max(0,initial.length-batch);
 let found=-1;
 if(target){
  const {position,message}=target;
  const same=(m?:Message)=>m?.role===message.role&&m.content===message.content&&m.ts===message.ts&&m.via===message.via;
  found=same(initial[position])?position:initial.findIndex(same);
  if(found>=0)first=Math.min(first,Math.max(0,found-4))
 }
 const earlier=document.createElement('button');
 earlier.type='button';earlier.className='chatEarlier';
 function updateEarlier(){
  earlier.hidden=!first;
  earlier.textContent='Earlier messages · '+first
 }
 log.innerHTML=render(initial.slice(first));
 log.prepend(earlier);updateEarlier();
 log.scrollTop=log.scrollHeight;
 if(target)jumpToChatMessage(root,log,found<0?undefined:log.children[1+found-first] as HTMLElement);
 function prepend(clicked:boolean){
  const anchor=earlier.nextElementSibling;
  if(!first||!anchor)return;
  const y=anchor.getBoundingClientRect().top,from=Math.max(0,first-batch);
  earlier.insertAdjacentHTML('afterend',render(messages.slice(from,first),false));
  first=from;updateEarlier();
  log.scrollTop+=anchor.getBoundingClientRect().top-y;
  if(clicked){
   log.scrollTop-=Math.max(1,log.clientHeight-30);
   log.focus({preventScroll:true})
  }
 }
 earlier.onclick=()=>prepend(true);
 log.addEventListener('scroll',()=>{if(log.scrollTop<80&&first&&log.scrollHeight>log.clientHeight)prepend(false)});
 return (items:Message[])=>{
  // Once the server's recent history rolls forward, the same first
  // visible message can have a different index. Keep its DOM node.
  const before=messages[first];
  let from=Math.min(first,Math.max(0,items.length-batch));
  if(before?.ts&&items[from]?.ts!==before.ts){
   const at=items.findIndex(m=>m.ts===before.ts&&m.role===before.role&&m.content===before.content);
   if(at>=0)from=at
  }
  let same=0;
  while(first+same<messages.length&&from+same<items.length){
   const a=messages[first+same],b=items[from+same];
   if(a!==b&&JSON.stringify(a)!==JSON.stringify(b))break;
   same++
  }
  while(log.children.length>same+1)log.lastElementChild!.remove();
  if(items.length>from+same||!items.length)log.insertAdjacentHTML('beforeend',render(items.slice(from+same)));
  if(first!==from){first=from;updateEarlier()}
  messages=items
 }
}
function jumpToChatMessage(root:HTMLElement,log:HTMLElement,item?:HTMLElement){
 if(!item){
  root.querySelector<HTMLElement>('[role=alert]')!.textContent='This message is no longer in the available history.';
  return
 }
 // Let the initial message log size settle before leaving the latest reply.
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(!item.isConnected)return;
  item.classList.add('chatMatch');item.tabIndex=-1;
  item.focus({preventScroll:true});
  log.scrollTop+=item.getBoundingClientRect().top-log.getBoundingClientRect().top-6
 }))
}

export function chatDirectory(root:HTMLElement,{main,topics,index,zone,messages,open,escape:e}:Context){
 if(!document.getElementById('chatDirectoryStyle')){
  const css=document.createElement('style');css.id='chatDirectoryStyle';css.textContent=styles;document.head.append(css)
 }
 const mainTitle=main.title&&main.title!=='Main'?main.title:'Main chat';
 root.innerHTML='<button type="button" class="wfRow chatPrimary"><span class="chatMark">'+icon('chat',22)+'</span>'+
  '<span><b dir="auto">'+e(mainTitle)+'</b><small>'+(messages?'Continue with voice or text':'Read your conversation')+'</small></span>'+icon('next',18)+'</button>'+
  '<label class="chatFind"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/></svg>'+
  '<input type="search" autocomplete="off" enterkeyhint="search" spellcheck="false"></label>'+
  '<div class="chatSwitch" role="group" aria-label="Browse chats"><button type="button">Recent</button><button type="button">Topics</button></div>'+
  '<div class="chatResults"></div>'+
  '<button type="button" class="chatArchive" data-act="recall-history">'+icon('time',16)+'Transcripts &amp; saved notes'+icon('chev',14)+'</button>';
 root.querySelector<HTMLButtonElement>('.chatPrimary')!.onclick=()=>open(main);
 const field=root.querySelector('input')!;
 const [recent,byTopic]=root.querySelectorAll<HTMLButtonElement>('.chatSwitch button');
 const results=root.querySelector<HTMLElement>('.chatResults')!;
 const date=localDates(zone),today=date(new Date());
 const age=(day:string)=>(Date.parse(today)-Date.parse(day))/86400000;
 const named=topics.map(topic=>({
  topic,stamp:stamp(topic.updated),title:topic.title||'Untitled chat',
  detail:typeof topic.messages==='number'?topic.messages+' message'+(topic.messages===1?'':'s'):''
 }));
 let history:Message[]=[],status='',loaded=false;
 field.value=index.query;
 function draw(){
  const query=collapse(index.query).toLowerCase(),topicsOnly=index.topics;
  const hint=topicsOnly||!messages?'Search topic titles':'Search main chat and topic titles';
  field.placeholder=hint;field.setAttribute('aria-label',hint);
  recent.setAttribute('aria-pressed',String(!topicsOnly));
  byTopic.setAttribute('aria-pressed',String(topicsOnly));
  const rows:Row[]=named.filter(r=>collapse(r.title).toLowerCase().includes(query));
  if(topicsOnly){
   rows.sort((a,b)=>a.title.localeCompare(b.title,undefined,{sensitivity:'base',numeric:true}))
  }else{
   // One jump per active day in Main. A search instead jumps to each
   // matching message, including spoken transcripts and assistant replies.
   const days=new Map<string,{row:Row,count:number}>();
   history.forEach((m,position)=>{
    if(!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim())return;
    const text=collapse(m.content),match=query?text.toLowerCase().indexOf(query):0;
    if(match<0)return;
    const time=stamp(m.ts),day=time?date(new Date(time)):'';
    const bucket=days.get(day);
    if(!query&&bucket){
     bucket.row.stamp=Math.max(bucket.row.stamp,time);
     bucket.count++;return
    }
    const start=Math.max(0,match-28);
    const row:Row={
     topic:main,stamp:time,target:{message:m,position},
     title:(start?'…':'')+text.slice(start,start+150),
     detail:m.role==='assistant'?assistant():m.via==='voice'?'Voice':'You'
    };
    rows.push(row);if(!query)days.set(day,{row,count:1})
   });
   for(const {row,count} of days.values())row.detail=count+' message'+(count===1?'':'s');
   rows.sort((a,b)=>b.stamp-a.stamp)
  }
  let group='',html='';
  if(!topicsOnly&&status)html=status==='loading'?'<p class="wfHint" role="status">Finding recent messages…</p>':
   '<button type="button" class="chatRetry">Main chat unavailable · Try again</button>';
  if(rows.length>30||query||!topicsOnly&&history.length>=400){
   const count=rows.length>index.limit?'Showing '+index.limit+' of '+rows.length:
    rows.length?rows.length+(rows.length===1?' result':' results'):'';
   const scope=!topicsOnly&&history.length>=400?'Main chat covers the latest 200 exchanges.':'';
   if(count||scope)html+='<p class="chatScope" role="status">'+[count,scope].filter(Boolean).join(' · ')+'</p>'
  }
  rows.slice(0,index.limit).forEach((row,i)=>{
   const day=row.stamp?date(new Date(row.stamp)):'';
   const daysAgo=day?age(day):NaN;
   const heading=topicsOnly?'Topics A–Z':!day?'Undated':daysAgo===0?'Today':daysAgo===1?'Yesterday':
    daysAgo>1&&daysAgo<7?'Past 7 days':daysAgo<0?'Other dates':'Earlier';
   if(heading!==group){group=heading;html+='<h3>'+heading+'</h3>'}
   const detail=[row.target?'Main chat':topicsOnly?'':'Topic',row.detail].filter(Boolean).join(' · ');
   const stampText=daysAgo===0?format(row.stamp,zone,{timeStyle:'short'}):
    format(row.stamp,zone,{day:'numeric',month:'short',year:today.slice(0,4)!==day.slice(0,4)?'numeric':undefined});
   html+='<button type="button" class="wfRow chatItem" data-entry="'+i+'">'+icon(row.target?'calendar':'chat',18)+
    '<span><b dir="auto">'+e(row.title)+'</b><small>'+e(detail)+'</small></span><time>'+e(stampText)+'</time>'+icon('chev',13)+'</button>'
  });
  if(!rows.length&&(!status||topicsOnly))html+='<p class="wfHint">'+(query?'No matches. Try another word.':
   topicsOnly?'Use New chat to keep a goal or project in its own conversation.':'Start in Main chat or use New chat for a separate topic.')+'</p>';
  if(rows.length>index.limit)html+='<button type="button" class="chatMore">Show '+Math.min(30,rows.length-index.limit)+' more</button>';
  results.innerHTML=html;
  for(const button of results.querySelectorAll<HTMLButtonElement>('[data-entry]')){
   const row=rows[Number(button.dataset.entry)];
   button.onclick=()=>open(row.topic,row.target)
  }
  const more=results.querySelector<HTMLButtonElement>('.chatMore');
  if(more)more.onclick=()=>{
   const next=index.limit;index.limit+=30;draw();
   results.querySelector<HTMLButtonElement>('[data-entry="'+next+'"]')?.focus()
  };
  const retry=results.querySelector<HTMLButtonElement>('.chatRetry');
  if(retry)retry.onclick=()=>void load()
 }
 async function load(){
  if(!messages||loaded||status==='loading'){draw();return}
  status='loading';draw();
  try{
   const data=await messages();
   if(!Array.isArray(data))throw Error();
   history=data;loaded=true;status=''
  }catch{status='failed'}
  if(root.isConnected&&!index.topics)draw()
 }
 field.oninput=()=>{index.query=field.value;index.limit=30;draw()};
 field.onkeydown=event=>{
  if(event.key==='Enter'&&!event.isComposing)results.querySelector<HTMLButtonElement>('.chatItem')?.click()
 };
 recent.onclick=()=>{index.topics=false;index.limit=30;void load()};
 byTopic.onclick=()=>{index.topics=true;index.limit=30;draw()};
 if(index.topics)draw();else void load()
}
