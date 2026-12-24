import {savedNoteAction} from './liveRecords';
import styles from './innerActions.css?inline';

const subjects=['Quiet moment','Daily intention','Energy check'];
const energyLabels=['Very low','Low','Steady','Good','High'];

// Generate the seven civil dates from the profile's day in UTC, so a phone
// in another time zone or a daylight-saving change cannot move a check-in.
function checkInWeek(n:number,kit:any){
 const today=kit.life?.today;
 if(typeof today!=='string'||!/^\d{4}-\d\d-\d\d$/.test(today))return [];
 const noon=Date.parse(today+'T12:00:00Z');
 if(!Number.isFinite(noon)||new Date(noon).toISOString().slice(0,10)!==today)return [];
 const prefix='0'+(n+1);
 const folders=Array.isArray(kit.life?.pillars)?kit.life.pillars:[];
 const folder=folders.find((p:any)=>Number(p?.id)===n+1)?.folder||kit.detail?.id||
  prefix+'-'+['faith','identity','health'][n];
 const notes=Array.isArray(kit.detail?.notes)?kit.detail.notes:[];
 const validFolder=typeof folder==='string'&&folder.startsWith(prefix+'-');
 const byDay=new Map<string,{action:string,sequence:number}>();
 for(const note of notes){
  const name=String(note?.title||'').replaceAll('-',' ').toLowerCase();
  // The vault appends a number when there are several entries for a day.
  const hit=/^([a-z ]+) (\d{4}) (\d\d) (\d\d)(?: (\d+))?$/.exec(name);
  if(!hit||hit[1]!==subjects[n].toLowerCase())continue;
  const day=hit.slice(2,5).join('-');
  const action=validFolder&&savedNoteAction(note.id,folder);
  if(!action||action.endsWith('/_overview'))continue;
  const sequence=Number(hit[5]||1);
  if(sequence>=(byDay.get(day)?.sequence||0))byDay.set(day,{action,sequence})
 }
 return Array.from({length:7},(_,i)=>{
  const date=new Date(noon-(6-i)*86400000);
  const day=date.toISOString().slice(0,10);
  return {day,date,action:byDay.get(day)?.action}
 })
}

function weekStrip(week:ReturnType<typeof checkInWeek>){
 if(!week.some(d=>d.action))return '';
 return '<div class="iaWeek" role="group" aria-label="Check-ins over the last seven days">'+week.map(({day,date,action},i)=>{
  const label=date.toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'});
  const letter=date.toLocaleDateString('en-GB',{weekday:'narrow',timeZone:'UTC'});
  const text='<span>'+letter+'</span><b>'+date.getUTCDate()+'</b>';
  const current=i===6?' aria-current="date"':'';
  return action?'<button type="button" data-ia-day="'+day+'" aria-label="Open check-in for '+label+'"'+current+'>'+text+'</button>':
   '<div aria-label="No check-in for '+label+'"'+current+'>'+text+'</div>'
 }).join('')+'</div>'
}

// The pillar endpoint exposes note filenames, not their contents. Never treat
// a wellness note as a synced reading, or a reflection as an assessment.
export function innerActions(n:number,el:HTMLElement,kit:any):void{
 if(![0,1,2].includes(n))return;
 if(!document.getElementById('innerActionStyle')){
  const style=document.createElement('style');style.id='innerActionStyle';style.textContent=styles;
  document.head.append(style)
 }
 const {escape:e,icon}=kit;
 const week=checkInWeek(n,kit);
 const title=subjects[n]+(week.length?' '+week[6].day:'');
 const logged=!!week[6]?.action;
 const rows=Array.isArray(kit.data?.entities)?kit.data.entities:[];
 const values:string[]=rows.filter((v:any)=>v?.type==='value'&&!v.unconfirmed&&
  typeof v.name==='string'&&v.name.trim()&&v.name.length<=18).map((v:any)=>v.name.trim());
 const choices=n===0?['Stillness','Prayer','Gratitude']:
  [...new Set([...values,'Presence','Courage','Kindness'])].slice(0,3);
 const heading=['A quiet moment','One intention','Sleep & energy'][n];
 const header='<div class="iaHead"><strong>'+heading+'</strong>'+
  (logged?'<small>'+icon('check',15)+' Logged earlier</small>':'')+'</div>';
 const button=(label:string,i:number,content:string)=>
  '<button type="button" data-ia-choice="'+i+'" aria-label="'+e(label)+'" aria-pressed="false">'+content+'</button>';
 const group=(label:string,buttons:string)=>'<div class="iaChoices" role="group" aria-label="'+label+'">'+buttons+'</div>';
 function practice(){
  return group('Your practice',choices.map((v,i)=>button(v,i,icon(['dusk','moon','sun'][i],20)+v)).join(''))+
   '<label class="iaWords"><span>What stayed with you?</span><textarea rows="2" maxlength="1200" placeholder="A thought or a few words…"></textarea></label>'
 }
 function intention(){
  return '<label class="iaValue">'+icon('star',20)+'<input type="text" maxlength="80" aria-label="Value to practise" placeholder="Name a value or choose one"></label>'+
   group('Choose a value',choices.map((v,i)=>button(v,i,e(v))).join(''))+
   '<label class="iaWords"><span>How will you live it today?</span><textarea rows="2" maxlength="1200" placeholder="One small thing I can do…"></textarea></label>'
 }
 function health(){
  return '<label class="iaSleep">'+icon('moon',20)+' Last night<input type="number" inputmode="decimal" min="0" max="24" step="any" placeholder="—" aria-label="Hours slept last night"> hours</label><small class="iaInvalid" hidden>Enter a number from 0 to 24.</small>'+
   '<div class="iaEnergy">How’s your energy?<output aria-live="polite"></output></div>'+
   group('Energy from very low to high',energyLabels.map((v,i)=>button(v,i,
    '<i style="height:'+(5+4*i)+'px"></i><span>'+v+'</span>')).join(''))
 }
 const actions=['Save reflection','Save intention','Save check-in'];
 el.innerHTML='<div class="iaPanel iaMode'+n+'">'+header+weekStrip(week)+[practice,intention,health][n]()+
  '<div class="iaFoot"><button type="button" class="iaClear" hidden>Clear</button>'+
  '<button type="button" class="iaSave" disabled>'+icon('check',16)+actions[n]+'</button></div></div>';
 const panel=el.querySelector<HTMLElement>('.iaPanel')!;
 panel.querySelectorAll<HTMLButtonElement>('[data-ia-day]').forEach(b=>{
  const action=week.find(d=>d.day===b.dataset.iaDay)?.action;
  if(action)b.onclick=()=>kit.handle(action)
 });
 const buttons=Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-ia-choice]'));
 const input=panel.querySelector('input'),words=panel.querySelector('textarea');
 const save=panel.querySelector<HTMLButtonElement>('.iaSave')!;
 const clear=panel.querySelector<HTMLButtonElement>('.iaClear')!;
 let selected=-1;
 function update(){
  const text=words?.value.trim()||'',value=input?.value.trim()||'';
  const dirty=selected!==-1||!!text||!!value||!!input?.validity.badInput;
  kit.dirty(dirty);
  clear.hidden=!dirty;
  buttons.forEach((b,i)=>{
   b.setAttribute('aria-pressed',String(i===selected));
   if(n===2)b.classList.toggle('iaLit',i<=selected)
  });
  if(n===0){
   words!.placeholder=['Where did you find a little stillness?','What’s on your heart?','What are you grateful for?'][selected]||'A thought or a few words…';
   save.innerHTML=icon('check',16)+(selected>=0?'Log practice':actions[0]);
   save.disabled=selected<0&&!text
  }else if(n===1){
   panel.style.setProperty('--ia-turn',(selected+1)*30+'deg');
   save.disabled=!value||!text
  }else{
   panel.querySelector('output')!.textContent=selected<0?'':(selected+1)+' / 5';
   save.disabled=!dirty||!input!.validity.valid;
   panel.querySelector<HTMLElement>('.iaInvalid')!.hidden=input!.validity.valid;
   input!.setAttribute('aria-invalid',String(!input!.validity.valid))
  }
 }
 buttons.forEach((b,i)=>b.onclick=()=>{
  selected=selected===i?-1:i;
  if(n===1){input!.value=choices[selected]||'';if(selected>=0)words!.focus()}
  update()
 });
 if(input)input.oninput=()=>{
  if(n===1)selected=choices.findIndex(v=>v.toLowerCase()===input.value.trim().toLowerCase());
  update()
 };
 if(words)words.oninput=update;
 clear.onclick=()=>{
  if(words)words.value='';
  if(input)input.value='';
  selected=-1;update()
 };
 save.onclick=async()=>{
  if(save.disabled)return;
  const text=words?.value.trim()||'',value=input?.value.trim()||'';
  let body:string;
  if(n===0)body=[selected>=0?'Practice: '+choices[selected]:'',text].filter(Boolean).join('\n\n');
  else if(n===1)body='Value: '+value+'\n\nToday: '+text;
  else body=[value?'Last night: '+value+' hours of sleep':'',selected>=0?'Energy: '+energyLabels[selected]+' ('+(selected+1)+'/5)':''].filter(Boolean).join('\n');
  await kit.save(title,body)
 }
}
