// Read-only, self-contained design preview. No sample records are sent to a server.
import {names,titles,icon,gem} from './craft';
import {release} from './release';
import {innerSample,innerPanel} from './innerPanels';
import {growthSample,growthPanel} from './growthPanels';
import {outerSample,outerPanel} from './outerPanels';

const query=new URLSearchParams(location.search);
export const standalone=!release&&!!(window as any).pictures?.showcase;
export const guided=standalone&&!!(window as any).pictures?.guided;
export const preview=!release&&(standalone||query.get('view')==='showcase');
export const startAt=query.get('pillar')||'';
export const panelFor=(n:number)=>n<4?innerPanel:n<8?growthPanel:outerPanel;
let catalogue:any[]=[];
export function sample(n:number):any{
 if(!preview)throw Error('Open the sample preview first.');
 return catalogue[n]??=([innerSample,growthSample,outerSample][Math.floor(n/4)](n))
}
const date='2026-12-17',stamp=(hm:string)=>date+'T'+hm+':00+08:00';
let followup='';
export function now(){return preview?new Date(stamp(followup?'11:05':'09:42')):new Date()}
export const sampleDue=()=>followup;
export function planFollowup(day:'Friday'|'Monday'|''){
 if(!guided)return;
 followup=day;
 // Rebuild from the original fixture so replay and undo never duplicate a card.
 catalogue[4]=undefined;
 if(!day)return;
 const {entities,numbers}=sample(4).data;
 const maya=entities.find(r=>r.id==='maya-chen');
 if(maya){
  maya.fields.last_met=date;
  maya.fields.next='Maya liked the pilot. Send the outline on '+day+'.';
  numbers.people_overdue=numbers.people_overdue.filter(r=>r.id!==maya.id)
 }
}
const levels=[74,86,81,69,91,63,77,56,88,72,68,49];
const priority=[
 ['Share the Northline proposal','Adrian asked for the updated scope and timeline before lunch.',8],
 ['Send Maya the introduction','Connect Maya Chen with the studio team after coffee.',4],
 ['Review the Kyoto itinerary','Check the dates before confirming a hotel.',10],
 ['Strength session','Start the morning with a short workout.',2],
 ['Morning reflection','Set an intention for the day.',0]
];
const agenda=[
 ['06:45','07:15','Morning training','East Coast Park',2],
 ['08:30','09:00','Team check-in','Studio',8],
 ['10:15','11:00','Coffee with Maya','Mandarin Oriental',4],
 ['12:30','13:45','Northline review','Marina Bay',8],
 ['15:00','16:00','Record the founder story','Studio',7],
 ['18:45','20:00','Dinner with family','Dempsey Hill',10],
 ['21:30','21:45','Evening reflection','Journal',0]
];
const activity=[['09:34','Brief updated','Northline proposal',8],['09:12','Follow-up saved','Maya Chen',4],['07:16','Training logged','Morning strength',2]];
const people=[['maya-chen','Maya Chen','Bright Studio'],['adrian-lim','Adrian Lim','Northline Studio'],['daniel-lee','Daniel Lee','Running partner']];
export function showcaseData(){
 const pillars=names.map((name,n)=>({id:String(n+1).padStart(2,'0'),folder:String(n+1).padStart(2,'0')+'-'+name.toLowerCase(),title:titles[n],pct:levels[n],answered:levels[n],total:100,xp:levels[n]*5,level:3}));
 const tasks=priority.map(([text,body,n],id)=>({id,text,body,n,done:id>=3,star:id===0,tags:id===0?['on-'+date]:[]}));
 if(followup)tasks.unshift({id:5,text:'Send Maya the pilot outline · '+followup,body:'Maya liked the pilot at coffee.',n:4,done:false,star:true,tags:['on-2026-12-'+(followup==='Friday'?'18':'21')]});
 const recent=followup?[['11:05','Follow-up planned','Maya Chen · '+followup,4],...activity]:activity;
 return {
  life:{today:date,person:{alias:'Jeremy',timezone:'Asia/Singapore'},pillars,streak:{days:12,checked_in_today:true,last9:Array(9).fill(true)},overall:{level:9,xp:4380,into:480,need:1500},
   activity:recent.map(([when,kind,note,n])=>({ts:stamp(String(when)),note,kind,pillars:[pillars[+n].id]}))},
  tasks,
  events:agenda.map(([start,end,title,location,n],id)=>({id,start:stamp(String(start)),end:stamp(String(end)),title,location,n,done:id<(followup?3:2)})),
  people:people.map(([id,name,role])=>({id,name,role}))
 }
}

export function makeTour({show,btn,item,small,tone,main,escape:e,handle,close,field,life,fig}){
 const back=()=>small('home','Overview','left');
 const jump=(n:number,label='')=>item('pillar-'+n,e(label||names[n]),'Explore '+names[n].toLowerCase(),'chev',gem(n,32));
 const exit=()=>standalone?'':small('tour-exit','Return to my workspace','open');
 function page(title:string,body:string){
  show(e(title),body+back()+exit(),'Sample day · Singapore','tourSheet')
 }
 function recap(){
  if(followup){handle('demo-receipt');return}
  page('Your morning',tone('Coffee with Maya is at 10:15. You have 33 minutes to review her brief. Adrian is expecting your revised proposal before lunch.')+
   jump(4,'Prepare for Maya')+jump(8,'Review Northline')+main('pillars','Explore all 12 pillars','next'))
 }
 function ask(){
  const q=field.value.trim().toLocaleLowerCase();
  if(!q)return;
  field.value='';field.dispatchEvent(new Event('input'));
  const terms=['faith|prayer|meditat','identity|vision|values','health|train|fitness|sleep|workout','time|hours|focus','people|maya|adrian|contacts?|friend','learning|book|skill','career|job|promotion','brand|reach|post|content','work|project|northline','financ|cash|money|spend|wealth','lifestyle|travel|holiday|kyoto','legacy|letter|future'];
  const index=terms.findIndex(t=>new RegExp(t).test(q));
  if(index>=0)handle('pillar-'+index);
  else if(/agenda|today|calendar|meeting/.test(q))handle('calendar');
  else if(/task|priority/.test(q))handle('rec-tasks');
  else if(/pillar/.test(q))handle('pillars');
  else recap()
 }
 function detail(n:number,v:any){
  const raw=v.fields||{};
  const fields=Object.entries(raw).filter(([,x])=>['string','number'].includes(typeof x)&&x!=='').slice(0,8);
  page(v.name||v.title||names[n],
   (fields.length?'<dl class="entityFields">'+fields.map(([k,x])=>'<dt>'+e(k.replaceAll('_',' '))+'</dt><dd>'+e(x)+'</dd>').join('')+'</dl>':tone(e(v.body||v.description||sample(n).detail?.goals||titles[n])))+
   small('pillar-'+n,'Back to '+names[n],'left'))
 }
 function action(k:string){
  if(k==='tour-exit'){if(!standalone)location.assign(location.pathname);return true}
  if(k==='tour-brief'){close();handle('brief-today');return true}
  if(k==='thread'||k==='queue'){recap();return true}
  if(k==='tour-intro'||k==='guide-profile'){
   page('Explore a sample day',tone('This is a fictional Thursday in Singapore. Choose any of the 12 orbiting symbols, then tap its chart to inspect the details. All examples stay separate from your vault.')+
    main('pillars','Explore all 12 pillars','next')+small('calendar','See the day','calendar'));return true
  }
  if(k==='calendar'){
   page('Thursday, 17 December',agenda.map(([t,u,v,w,n],j)=>item('event-'+j,e(t)+' · '+e(v),e(w))).join(''));return true
  }
  if(k.startsWith('event-')){
   const [t,u,v,w,n]=agenda[+k.slice(6)]||[];
   if(v)page(String(v),tone(e(t)+' – '+e(u)+' · '+e(w))+jump(Number(n))+small('calendar','Other events','calendar'));return true
  }
  if(k==='rec-tasks'){
   page('Today’s priorities',(followup?item('demo-receipt','Send Maya the pilot outline',followup+' · Sample reminder'):'')+priority.map(([t,body,n],j)=>item('rec-task-'+j,e(t),j>=3?'Completed':names[+n],'chev',icon(j>=3?'check':'time',19))).join(''));return true
  }
  if(k.startsWith('rec-task-')){
   const [t,body,n]=priority[+k.slice(9)]||[];if(t)page(String(t),tone(e(body))+jump(Number(n))+small('rec-tasks','All tasks','left'));return true
  }
  if(k==='activity'||k==='tools-chronicle'){
   page('Recent activity',activity.map(([t,s,v,n])=>item('pillar-'+n,e(v),t+' · '+s,'chev',gem(+n))).join(''));return true
  }
  if(k==='rec-journal'){
   page('Morning reflection',tone('Today I want to give people my full attention. Leave the phone in my pocket over coffee and keep dinner free for family.')+jump(0));return true
  }
  if(k==='tour-measures'||k==='guide-measures'){
   page('The past seven days',names.map((name,n)=>item('pillar-'+n,name,sample(n).data.numbers.hours_this_week+' hours recorded','chev',gem(n,30))).join(''));return true
  }
  if(k==='rec-people'||k.startsWith('rec-person-')){handle('pillar-4');return true}
  if(k==='tools-projects'||k==='tools-business'){handle('pillar-8');return true}
  if(k==='tools-all'){
   page('Explore the cockpit',main('pillars','All 12 dashboards','next')+
    [['calendar','Day planner','calendar'],['rec-tasks','Priorities','check'],['rec-journal','Journal','pen'],['activity','Recent activity','time'],['tour-measures','Hours by pillar','sun'],['tour-intro','About this preview','note']].map(([a,b,g])=>item(a,b,'','chev',icon(g,19))).join(''));return true
  }
  if(k==='talk'||k==='capture'||k==='start'){
   if(k==='talk'){
    const live=!standalone&&!!(window as any).trialFetch;
    page('Talk to Monosapiens',tone('Try “Show me today’s highlights” or “How did I sleep?”')+
     (live?tone('Tap the arrow to send your question to your Windows PC for English transcription. The sample doesn’t save the recording or file anything.')+main('brief-record','Start listening','mic'):tone('Use the keyboard or your device’s dictation to ask a question in this offline preview.'))+
     small('brief-ask','Type a question','pen')+small('tour-brief','See today’s highlights','next'));return true
   }
   page(k==='capture'?'Capture a record':'Talk to Monosapiens',tone('Sample mode keeps recordings, messages and edits out of your vault. Use your connected workspace to '+(k==='capture'?'scan a card or save notes.':'speak with Monosapiens.'))+
    (!standalone?main('tour-exit','Open my workspace','open'):'')+small('tour-brief','See today’s highlights','note'));return true
  }
  if(k==='send'){ask();return true}
  if(/^guide-\d\d$/.test(k)){
   const n=Number(k.slice(6))-1,d=sample(n).detail||{};
   page(names[n]+' goals',tone(e(d.goals||titles[n]))+(d.why?tone(e(d.why)):'')+(d.current_state?tone(e(d.current_state)):'')+jump(n));return true
  }
  if(k==='guide-north-star'){page('North Star',tone(e(sample(1).extra?.body||sample(1).detail.goals))+jump(1));return true}
  if(k==='pillars'||/^pillar-\d+$/.test(k)||k.startsWith('ls-')||k.startsWith('activity-'))return false;
  if(k==='home'||k==='refresh'){close();return true}
  page('Sample day',tone('Explore all twelve dashboards with example records.')+main('pillars','Open pillars','next'));return true
 }
 return {action,detail,ask}
}
