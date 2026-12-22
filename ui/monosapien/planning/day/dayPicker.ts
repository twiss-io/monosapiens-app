import {icon} from './craft';

// Do calendar arithmetic on plain dates, independent of either machine's DST.
const midnight=(day:string)=>new Date(day+'T00:00:00Z');
const iso=(date:Date)=>date.toISOString().slice(0,10);
const valid=(day:string)=>/^\d{4}-\d\d-\d\d$/.test(day)&&Number.isFinite(+midnight(day))&&iso(midnight(day))===day;
export const shiftDay=(day:string,amount:number)=>{
 const date=midnight(day); date.setUTCDate(date.getUTCDate()+amount);return iso(date)
};
export const dayText=(day:string,opts:Intl.DateTimeFormatOptions={weekday:'short',day:'numeric',month:'short'})=>
 midnight(day).toLocaleDateString('en-GB',{timeZone:'UTC',...opts});
// Keep the profile zone for scheduling, but read its name like a person would.
export function timeZoneLabel(zone?:string){
 try{
  const format=new Intl.DateTimeFormat('en-GB',{timeZone:zone,timeZoneName:'longGeneric'});
  return format.formatToParts().find(p=>p.type==='timeZoneName')?.value||zone||'Local time'
 }catch{return zone||'Local time'}
}
type Options={today:string;selected:string;markers?:string[];onSelect:(day:string)=>void};
export function bindDayPicker(root:HTMLElement,{today,selected,onSelect,markers=[]}:Options){
 if(!valid(today))throw Error('No calendar day available');
 if(!valid(selected))selected=today;
 const points=new Set(markers);
 root.classList.add('dayPicker');
 root.setAttribute('role','group');root.setAttribute('aria-label','Select a date');
 let month=selected.slice(0,7)+'-01',expanded=false;
 const control=(action:string,title:string,html:string,attrs='')=>'<button type="button" data-pick="'+action+'" aria-label="'+title+'" '+attrs+'>'+html+'</button>';
 function paint(){
  const base=expanded?month:selected;
  const start=shiftDay(base,-((midnight(base).getUTCDay()+6)%7));
  const end=new Date(+midnight(month));end.setUTCMonth(end.getUTCMonth()+1,0);
  const count=expanded?Math.ceil((+end- +midnight(start)+86400000)/604800000)*7:7;
  let grid='';
  for(let j=0;j<count;j++){
   const day=shiftDay(start,j);
   const label=dayText(day,{dateStyle:'full'});
   grid+='<button type="button" data-day="'+day+'" aria-label="'+label+'" aria-pressed="'+(day===selected)+'" '+
    (day===today?'aria-current="date" ':'')+'class="'+(expanded&&day.slice(0,7)!==month.slice(0,7)?'adjacent ':'')+(points.has(day)?'marked':'')+'">'+
    Number(day.slice(-2))+'</button>'
  }
  const bar=control('previous','Previous day',icon('left',18))+
   control('month','Choose month',dayText(base,{month:'long',year:'numeric'})+icon('down',14),'aria-expanded="'+expanded+'"')+
   control('next','Next day',icon('chev',18))+control('today','Today','Today');
  const nav=expanded?'<div class="dpMonths">'+control('back','Previous month',icon('left',15)+'Previous month')+
    control('forward','Next month','Next month'+icon('chev',15))+'</div>':'';
  root.innerHTML='<div class="dpBar">'+bar+'</div>'+nav+
   '<div class="dpWeek" aria-hidden="true">'+['M','T','W','T','F','S','S'].map(t=>'<span>'+t+'</span>').join('')+
   '</div><div class="dpDays">'+grid+'</div><span class="dpRead" aria-live="polite">'+dayText(selected,{dateStyle:'full'})+'</span>';
 }
 function select(day:string,notify=true){
  if(!valid(day))return;
  selected=day;month=day.slice(0,7)+'-01';expanded=false;paint();if(notify)onSelect(day)
 }
 const focus=(selector:string)=>root.querySelector<HTMLElement>(selector)?.focus({preventScroll:true});
 root.onclick=ev=>{
  const b=(ev.target as Element).closest<HTMLButtonElement>('button');if(!b)return;
  const {pick,day}=b.dataset;
  if(day){select(day);focus('[aria-pressed="true"]');return}
  if(pick==='month'){expanded=!expanded;month=selected.slice(0,7)+'-01';paint()}
  else if(pick==='back'||pick==='forward'){
   const d=midnight(month);d.setUTCMonth(d.getUTCMonth()+(pick==='back'?-1:1));month=iso(d);paint()
  }else select(pick==='today'?today:shiftDay(selected,pick==='previous'?-1:1));
  focus('[data-pick="'+pick+'"]')
 };
 root.onkeydown=ev=>{
  if(ev.key==='Escape'&&expanded){ev.preventDefault();expanded=false;paint();focus('[data-pick="month"]');return}
  const d=(ev.target as HTMLElement).dataset.day;
  if(!d||ev.altKey||ev.ctrlKey||ev.metaKey)return;
  const delta=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7} as Record<string,number>)[ev.key];
  if(delta){ev.preventDefault();select(shiftDay(d,delta));focus('[aria-pressed="true"]')}
 };
 paint();
 return {set(day:string){select(day,false)},destroy(){root.onclick=null;root.onkeydown=null;root.replaceChildren()}}
}
