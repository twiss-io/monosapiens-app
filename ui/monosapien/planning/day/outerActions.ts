import styles from './outerActions.css?inline';
import {localDates} from './dailyInsight';
import {dayText,shiftDay} from './dayPicker';

const two=(value:number)=>value.toLocaleString('en-GB',{maximumFractionDigits:2});
const dateLabel=(date:string)=>dayText(date,{day:'numeric',month:'short',year:'numeric'});
const field=(label:string,name:string,props:string)=>'<label>'+label+'<input name="'+name+'" '+props+'></label>';
const dateField=(label:string,name:string,min:string,required=false)=>
 field(label,name,'type="date" min="'+min+'" max="9999-12-31"'+(required?' required':''));
const ticks=(count:number)=>Array.from({length:count},()=>'<i></i>').join('');

export function outerActions(n:number,el:HTMLElement,kit:any):void{
 if(![8,9,10,11].includes(n))return;
 if(!document.getElementById('outerActionsCSS')){
  const style=document.createElement('style');style.id='outerActionsCSS';style.textContent=styles;document.head.append(style)
 }
 const zone=kit.life?.person?.timezone;
 const today=localDates(zone)(kit.life?.today||new Date());
 const headings=['One thing to finish','When will I reach my goal?','Plan a getaway','A letter for later'];
 const buttons=['Save work plan','Save projection','Save trip idea','Save letter'];
 const form=document.createElement('form');
 form.className='oaTool oaTool'+n;form.autocomplete='off';form.dataset.instrument='personal-plan';
 form.setAttribute('aria-label',headings[n-8]);
 form.onsubmit=event=>event.preventDefault();
 el.replaceChildren(form);
 const grab=<T extends HTMLElement=HTMLElement>(selector:string)=>form.querySelector<T>(selector)!;
 const input=(name:string)=>grab<HTMLInputElement>('[name="'+name+'"]');
 const val=(name:string)=>input(name).value.trim();
 const readout=()=>grab('.oaReadout');
 const output='<span class="oaReadout" role="status"></span>';
 const paint=(content:string)=>{
  form.innerHTML='<div class="oaHeading"><strong>'+headings[n-8]+'</strong>'+
   '<button type="button" data-oa="reset" aria-label="Reset draft" title="Reset draft">'+kit.icon('reset',16)+'</button></div>'+
   content+'<button type="button" data-oa="save">'+buttons[n-8]+kit.icon('tick',16)+'</button>'
 };
 let update:()=>void,note:()=>[string,string],reset=()=>{};
 if(n===8){
  type Project={name:string,status?:string,tasks?:{done:boolean,text:string}[]};
  const all:Project[]=Array.isArray(kit.extra?.projects)?kit.extra.projects:[];
  const projects=all.filter(p=>p?.name&&p.status!=='done');
  const menu=projects.length?'<label>Project<select name="project">'+projects.map((p,i)=>
   '<option value="'+i+'">'+kit.escape(String(p.name))+'</option>').join('')+'<option value="-1">Independent work</option></select></label>':'';
  const lengths=[15,30,60,90];
  paint(menu+field('Next step','step','required maxlength="220" placeholder="What could you finish in one sitting?"')+
   '<div class="oaInterval" aria-hidden="true">'+ticks(36)+'</div>'+
   '<div class="oaChoices" role="group" aria-label="Time needed">'+lengths.map(m=>
    '<button type="button" data-minutes="'+m+'">'+m+' min</button>').join('')+'</div>');
  let suggested='',minutes=30;
  const project=()=>projects.length?projects[Number(val('project'))]:null;
  update=()=>{
   const next=String(project()?.tasks?.find(t=>!t.done)?.text||'').trim().replace(/\s+/g,' ').slice(0,220);
   if(next!==suggested){
    if(input('step').value===suggested)input('step').value=next;
    suggested=next
   }
   form.querySelectorAll<HTMLElement>('[data-minutes]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.minutes)===minutes)));
   form.querySelectorAll('.oaInterval i').forEach((tick,i)=>tick.classList.toggle('oaOn',i<minutes/90*36))
  };
  form.querySelectorAll<HTMLButtonElement>('[data-minutes]').forEach(b=>b.onclick=()=>{
   minutes=Number(b.dataset.minutes);refresh()
  });
  reset=()=>{minutes=30;suggested=''};
  note=()=>['Work plan · '+(project()?.name||val('step')),
   [project()?.name,'Next step · '+val('step'),'Time needed · '+minutes+' min'].filter(Boolean).join('\n')]
 }else if(n===9){
  // Keep amounts in hundredths throughout. No currency conversion or assumed returns.
  const amount=(label:string,name:string,optional=false)=>field(label,name,
   'type="number" inputmode="decimal" step=".01" max="999999999999" '+(optional?'min="0" placeholder="0"':'min=".01" required placeholder="Amount"'));
  paint('<div class="oaBalance">'+output+'<span class="oaProgress" aria-hidden="true">'+ticks(40)+'</span></div>'+
   '<div class="oaAmounts">'+amount('Target','target')+amount('Saved','saved',true)+amount('Per month','monthly')+'</div>'+
   '<small>Use one currency. Assumes steady deposits and no interest.</small>');
  const cents=(name:string)=>Math.round(100*input(name).valueAsNumber);
  update=()=>{
   const goal=cents('target'),saved=cents('saved')||0,monthly=cents('monthly');
   const valid=input('target').validity.valid&&input('saved').validity.valid;
   const count=valid?Math.min(40,Math.floor(saved/goal*40)):0;
   form.querySelectorAll('.oaProgress i').forEach((tick,i)=>tick.classList.toggle('oaOn',i<count));
   if(!valid){readout().textContent='Set a savings target';return}
   const remaining=Math.max(0,goal-saved);
   const months=Math.ceil(remaining/monthly);
   readout().textContent=!remaining?'Target reached':input('monthly').validity.valid?
    two(months)+(months===1?' month':' months')+' to go · '+two(remaining/100)+' left':two(remaining/100)+' left to save'
  };
  note=()=>['Savings plan · '+two(cents('target')/100),
   ['Target · '+val('target'),'Already saved · '+(val('saved')||'0'),'Per month · '+val('monthly'),readout().textContent,
    'Assumes steady deposits and no interest.'].join('\n')]
 }else if(n===10){
  paint('<div class="oaRoute" aria-hidden="true"><svg viewBox="0 0 320 46" fill="none">'+
   '<path stroke="currentColor" stroke-opacity=".32" stroke-dasharray="2 4" d="M9 35Q154 -26 311 35"/>'+
   '<path class="oaTrail" pathLength="1" stroke="currentColor" d="M9 35Q154 -26 311 35"/>'+
   '<circle cx="9" cy="35" r="3" fill="currentColor"/><circle cx="311" cy="35" r="6" stroke="currentColor"/>'+
   '<circle cx="311" cy="35" r="2" fill="currentColor"/></svg></div>'+
   field('Destination','destination','required maxlength="84" placeholder="Where would you like to go?"')+
   '<div class="oaDates">'+dateField('Leave on','departure',today,true)+
   field('Nights','nights','type="number" inputmode="numeric" min="1" max="365" value="2" required')+'</div>'+output);
  const back=()=>shiftDay(val('departure'),Number(val('nights')));
  update=()=>{
   const start=input('departure'),length=input('nights');start.setCustomValidity('');
   if(start.validity.valid&&length.validity.valid&&back().length!==10)start.setCustomValidity('Choose an earlier departure date.');
   readout().textContent=start.validity.valid&&length.validity.valid?'Return · '+dateLabel(back()):'Choose your dates to see when you’ll return.'
  };
  note=()=>['Trip to '+val('destination'),[val('destination'),'Leave · '+dateLabel(val('departure')),
   'Return · '+dateLabel(back()),val('nights')+(Number(val('nights'))===1?' night':' nights')].join('\n')]
 }else{
  paint('<div class="oaSeal" aria-hidden="true"></div>'+field('Dear','recipient','required maxlength="72" placeholder="Someone you love, or your future self"')+
   '<textarea rows="3" name="letter" aria-label="Your letter" maxlength="12000" required placeholder="I want you to remember…"></textarea>'+
   '<div class="oaPost">'+dateField('Read on (optional)','readOn',today)+'<small>Stays in Legacy. <br>No automatic delivery.</small></div>');
  update=()=>{grab('.oaSeal').textContent=Array.from(val('recipient'))[0]?.toUpperCase()||'✧'};
  note=()=>['Letter to '+val('recipient'),(val('readOn')?'Read on '+dateLabel(val('readOn'))+'\n\n':'')+
   'Dear '+val('recipient')+',\n\n'+val('letter')]
 }
 const save=grab<HTMLButtonElement>('[data-oa=save]'),clear=grab<HTMLButtonElement>('[data-oa=reset]');
 const snapshot=()=>JSON.stringify([Array.from(new FormData(form).entries()),form.querySelector<HTMLElement>('[data-minutes][aria-pressed=true]')?.dataset.minutes]);
 function refresh(){
  update();
  const dirty=snapshot()!==initial;
  kit.dirty(dirty);clear.disabled=!dirty;
  save.disabled=!form.checkValidity()||Array.from(form.querySelectorAll<HTMLInputElement>('[required]')).some(node=>!node.value.trim())
 }
 update();
 const initial=snapshot();
 form.oninput=form.onchange=refresh;
 clear.onclick=()=>{form.reset();reset();refresh()};
 save.onclick=async()=>{
  if(save.disabled||!form.isConnected||!form.reportValidity())return;
  const [title,body]=note();
  await kit.save(title.replace(/\s+/g,' ').slice(0,120),body)
 };
 refresh()
}
