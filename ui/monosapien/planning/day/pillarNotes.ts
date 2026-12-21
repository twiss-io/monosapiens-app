import {names} from './craft';
import {savedNoteAction} from './liveRecords';

type Options={
 api:(path:string,method:string,payload:object)=>Promise<unknown>;
 show:(title:string,html:string,tag:string,cls:string)=>void;
 escape:(value:string)=>string;
 small:(action:string,label:string,glyph?:string)=>string;
 main:(action:string,label:string,glyph?:string)=>string;
 life:()=>{today?:string,pillars:{id:string,folder?:string}[]};
 filed:(label:string,action?:string)=>void;
 btn?:unknown;
 handle?:unknown;
};

// In the same order as the twelve orbit buttons and life.PILLARS.
const prompts=[
 ['Add reflection','Reflection','What guided a decision you made today?'],
 ['Write a vision','My vision','A year from now, what do you want an ordinary day to feel like?'],
 ['Add health note','Health check-in','How did you feel today? What gave you energy or helped you rest?'],
 ['Write a focus idea','Time for focus','If you had an hour to yourself tomorrow, how would you spend it?'],
 ['Note a meeting','A conversation to remember','Who did you see, and what would you like to remember next time?'],
 ['Save a lesson','A lesson worth keeping','What did you learn, and where could you try it out?'],
 ['Record a milestone','Career milestone','What changed because of your work? What are you proud of?'],
 ['Draft a story','Story draft','Who would you like to reach, and which moment would you share with them?'],
 ['Capture an idea','Project idea','Whose problem could you solve? What would you try first?'],
 ['Add money note','Money decision','What are you weighing up, and what would make the cost worthwhile?'],
 ['Save an adventure','An adventure to plan','Where would you love to go? Who would you bring along?'],
 ['Write a letter','A letter for the future','Who is this for? What do you hope they remember years from now?']
];
export const noteLabels:string[]=prompts.map(([label])=>label);

export function makePillarNotes({api,show,escape,small,main,life,filed}:Options){
 return (n:number)=>{
  if(!Number.isInteger(n)||!prompts[n])return;
  const snapshot=life(),id=String(n+1).padStart(2,'0');
  const folder=snapshot.pillars.find(p=>Number(p.id)===n+1)?.folder||id+'-'+names[n].toLowerCase();
  const [label,subject,question]=prompts[n];
  const today=snapshot.today?new Date(snapshot.today+'T12:00:00'):new Date();
  const title=subject+' · '+today.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'});
  show(label,'<div class="lsBody">'+small('pillar-'+n,'Back to '+names[n],'left')+
   '<form class="lsView">'+
   '<label class="lsField">Note title<input name="title" maxlength="120" required value="'+escape(title)+'"></label>'+
   '<label class="lsField">'+escape(question)+'<textarea name="body" required rows="6" maxlength="16000" placeholder="Write your note…"></textarea></label>'+
   '<div class="error" role="alert"></div>'+main('ps-save-note','Save note to '+names[n],'check')+
   '</form></div>',names[n]+' · New note','lifeStudio psWriting');

  const form=document.querySelector<HTMLFormElement>('#dialog .psWriting form')!;
  const save=form.querySelector<HTMLButtonElement>('[data-act="ps-save-note"]')!;
  // Let both Enter and the primary action use the same native form validation.
  save.removeAttribute('data-act');
  save.type='submit';
  form.onsubmit=async event=>{
   event.preventDefault();
   if(save.disabled||!form.isConnected)return;
   const error=form.querySelector<HTMLElement>('.error')!;
   const fields=new FormData(form);
   const title=String(fields.get('title')||'').trim(),body=String(fields.get('body')||'').trim();
   if(!title||!body){error.textContent='Add a title and a note before saving.';return}
   const controls=form.querySelectorAll<HTMLInputElement|HTMLTextAreaElement|HTMLButtonElement>('input,textarea,button');
   controls.forEach(c=>c.disabled=true);
   error.textContent='Saving…';
   let action:string|undefined;
   try{
    const saved=await api('/api/vault/notes','POST',{folder,title,body}) as {id?:unknown}|undefined;
    action=savedNoteAction(saved?.id,folder);
   }catch(err){
    if(!form.isConnected)return;
    controls.forEach(c=>c.disabled=false);
    error.textContent=err instanceof Error?err.message:'Couldn’t confirm the save. Check Notes before trying again.';
    return
   }
   if(form.isConnected)filed('Note · '+names[n],action)
  }
 }
}
