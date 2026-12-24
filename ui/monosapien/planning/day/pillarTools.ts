import {names,icon} from './craft';
import {savedNoteAction} from './liveRecords';
import {innerActions} from './innerActions';
import {outerActions} from './outerActions';
import styles from './pillarTools.css?inline';

const milestones=[
 ['Stay in touch','Who’s on your mind?','Their name','What would you like to follow up on?','A detail from your conversation…','Save follow-up note','Conversation'],
 ['Put it into practice','What did you learn?','A skill or idea','Where could you try it?','One real situation…','Save lesson','Lesson'],
 ['A moment worth keeping','What changed at work?','Name your milestone','What difference did you make?','A result you want to remember…','Save milestone','Career milestone'],
 ['Shape your story','What’s the headline?','A thought worth sharing','What do you want people to remember?','Start with one moment…','Save draft','Story draft']
];
function growth(n:number,el:HTMLElement,kit:any){
 const {escape:e,detail,data}=kit;
 const [heading,prompt,hint,question,placeholder,action,label]=milestones[n-4];
 const choices=[['Catch up','Send a note','Meet again'],['Practise','Teach','Try once'],['Leadership','Skills','Results'],['A story','A lesson','An idea']][n-4];
 const contacts=(data.entities||[]).filter(v=>v?.type==='person'&&v.name&&!v.unconfirmed);
 const suggestions=n===4?contacts:n===5?(data.entities||[]).filter(v=>['resource','skill'].includes(v?.type)&&!v.unconfirmed&&v.name):[];
 const hero=n===4?'<button type="button" class="gaScan">'+icon('camera',16)+'Scan card</button>':
  n===5?'<div class="gaBook" aria-hidden="true">'+icon('note',20)+'</div>':
  n===6?'<button type="button" class="gaPlan">'+icon('rise',16)+'Plan my year</button>':
  '<div class="gaSignal" aria-hidden="true">'+Array.from({length:21},(_,i)=>'<i style="height:'+(3+Math.round(21*Math.abs(Math.sin(i*.9)*Math.sin(i*.18))))+'px"></i>').join('')+'</div>';
 const date=kit.life.today;
 el.innerHTML='<div class="gaTool ga'+n+'"><div class="gaHead"><b>'+heading+'</b>'+hero+'</div>'+
   (n===6&&detail?.goals?'<div class="gaGoal">My goal · '+e(detail.goals)+'</div>':'')+
   '<label>'+prompt+'<input type="text" name="subject" maxlength="100" autocomplete="off" placeholder="'+hint+'"></label>'+
   (suggestions.length?'<div class="gaPick">'+suggestions.slice(0,3).map((v,i)=>'<button type="button" data-entry="'+i+'">'+e(v.name)+'</button>').join('')+'</div>':'')+
   '<div class="gaOptions" role="group" aria-label="Choose a theme">'+choices.map((c,i)=>'<button type="button" data-choice="'+i+'" aria-pressed="false">'+c+'</button>').join('')+'</div>'+
   '<label><span class="gaQuestion">'+question+'</span><textarea name="detail" rows="2" maxlength="4000" placeholder="'+placeholder+'"></textarea></label>'+
   '<div class="gaActions"><button type="button" data-ga="reset" hidden>Clear</button><small></small><button type="button" data-ga="save" disabled>'+icon('check',16)+action+'</button></div></div>';
 const button=(s:string)=>el.querySelector<HTMLButtonElement>(s)!;
 const subject=el.querySelector<HTMLInputElement>('input')!,detailField=el.querySelector('textarea')!;
 const clear=button('[data-ga=reset]'),save=button('[data-ga=save]'),small=el.querySelector('small')!;
 if(n===4)button('.gaScan').onclick=()=>kit.handle('rec-scan');
 if(n===6)button('.gaPlan').onclick=()=>kit.handle('plan-career-year');
 el.querySelectorAll<HTMLButtonElement>('[data-entry]').forEach((b,i)=>{
  b.onclick=()=>{subject.value=String(suggestions[i].name).slice(0,100);update();detailField.focus()}
 });
 const pills=Array.from(el.querySelectorAll<HTMLButtonElement>('[data-choice]'));
 let selection=-1;
 function update(){
  const a=subject.value.trim(),b=detailField.value.trim();
  const dirty=!!(a||b||selection>=0);
  clear.hidden=!dirty;kit.dirty(dirty);save.disabled=!a||!b;
  pills.forEach((p,i)=>p.setAttribute('aria-pressed',String(selection===i)));
  const prompts=[
   ['What would you love to ask them?','What should your message say?','When and where could you meet?'],
   ['How will you practise?','Who would benefit from this?','Where can you test it today?'],
   ['Who benefited from your leadership?','Where did you use this skill?','What changed, and how do you know?'],
   ['Which moment changed your mind?','What can someone take away?','What could someone try next?']
  ];
  el.querySelector('.gaQuestion')!.textContent=prompts[n-4][selection]||question;
  if(n===7)small.textContent=b?b.split(/\s+/).length+' words':'';
 }
 subject.oninput=detailField.oninput=update;
 pills.forEach((p,i)=>p.onclick=()=>{selection=selection===i?-1:i;update()});
 clear.onclick=()=>{subject.value=detailField.value='';selection=-1;update()};
 save.onclick=()=>{
  if(save.disabled)return;
  const theme=selection>=0?' · '+choices[selection]:'';
  const subjectLine=subject.value.trim();
  void kit.save(label+' · '+subjectLine.slice(0,56),subjectLine+theme+'\n'+date+'\n\n'+detailField.value.trim())
 }
}

export function mountTool(el:HTMLElement,n:number,ctx:any,folder:string,data:any,detail:any,extra:any){
 if(!document.getElementById('pillarToolStyle')){
  const style=document.createElement('style');style.id='pillarToolStyle';style.textContent=styles;document.head.append(style)
 }
 const {escape:e,handle,api}=ctx;
 const dirty=(state:boolean)=>el.toggleAttribute('data-draft',state);
 const render=()=>{
  el.replaceChildren();
  const kit={data,detail,extra,life:ctx.life(),escape:e,icon,handle,save,dirty};
  (n<3?innerActions:n<8?growth:outerActions)(n,el,kit)
 };
 async function save(title:string,body:string){
  if(!el.isConnected||el.getAttribute('aria-busy')==='true'||!title.trim()||!body.trim())return;
  const text=el.querySelector<HTMLElement>('.paError')||document.createElement('div');
  text.setAttribute('role','status');text.className='paError';text.textContent='Saving to '+names[n]+'…';el.append(text);
  el.setAttribute('aria-busy','true');
  const children=Array.from(el.children).filter(c=>c!==text) as HTMLElement[];
  children.forEach(c=>c.inert=true);
  try{
   const clean=title.replace(/[\x00-\x1f\x7f]+/g,' ').trim().slice(0,120);
   const result=await api('/api/vault/notes','POST',{folder,title:clean,body});
   if(!el.isConnected)return;
   const open=savedNoteAction(result?.id,folder);
   if(!open)throw Error('Missing note ID');
   const proposed=()=>{
    const input=(name:string)=>el.querySelector<HTMLInputElement>('[name="'+name+'"]')?.value.trim()||'';
    const subject=input('subject');
    if(n===8)return {title:input('step'),minutes:Number(el.querySelector<HTMLElement>('[data-minutes][aria-pressed=true]')?.dataset.minutes||30)};
    if(n===5)return {title:'Practise · '+subject,minutes:30};
    if(n===4)return {title:'Follow up · '+subject,minutes:15};
    if(n===7)return {title:'Edit · '+subject,minutes:30};
    if(n===9)return {title:'Review savings plan',minutes:15};
    if(n===10)return {title:'Plan trip · '+input('destination'),minutes:30};
    return null
   };
   const block=proposed();
   dirty(false);
   if(detail&&Array.isArray(detail.notes))detail.notes.push({title:clean,id:result.id});
   el.innerHTML='<div class="paReceipt" role="status"><span>'+icon('check',18)+'Saved in '+names[n]+'</span><strong>'+e(clean)+'</strong>'+
    '<div><button type="button" data-act="'+open+'">Open note '+icon('next',16)+'</button><button type="button" class="paAgain">Add another</button></div></div>';
   el.querySelector<HTMLButtonElement>('.paAgain')!.onclick=render;
   if(block&&ctx.findTime){
    const button=document.createElement('button');
    button.type='button';button.className='paSchedule';
    button.innerHTML=icon('calendar',17)+'Find '+block.minutes+' min in my day';
    button.onclick=()=>ctx.findTime(block);
    el.querySelector('.paReceipt')!.append(button)
   }
   const list=el.closest('.psView')?.querySelector('.psActivity');
   if(list&&ctx.item){
    list.querySelector('.psEmpty')?.remove();
    const notes=list.querySelector<HTMLElement>('.psNotes');
    const heading=notes?.querySelector('h3');
    if(notes&&heading){
     notes.hidden=false;
     heading.insertAdjacentHTML('afterend',ctx.item(open,e(clean),'Saved just now','chev',icon('note',18)));
     heading.textContent='Notes · '+String(notes.children.length-1)
    }
   }
   el.scrollIntoView({block:'nearest'});
   void ctx.refresh?.()
  }catch{
   if(!el.isConnected)return;
   children.forEach(c=>c.inert=false);
   text.textContent='I couldn’t confirm the save. Your draft is still here. Check Notes before trying again.'
  }finally{el.removeAttribute('aria-busy')}
 }
 render()
}
