import {laneNote} from './workspaceLane';
import {icon,names,titles} from './craft';
import {engraving} from './pillarMotion';
import {readPillar,saveAnswer} from './pillarGoal';
import {showSavedGoal} from './pillarSaved';
import type {PillarRecord} from './pillarGoal';
import type {CoachApi} from './seasonPlan';
import styles from './pillarDraft.css?inline';

// A closed vocabulary selects a pillar. A transcript is never a vault path,
// field name or tool call. Questions and mixed requests stay in conversation.
const aliases=new Map<string,number>();
names.forEach((name,index)=>{
 const title=titles[index].toLowerCase();
 for(const key of [name.toLowerCase(),title,title.replace(' & ',' and ')])aliases.set(key,index)
});
for(const [name,index] of Object.entries({spiritual:0,relationships:4,education:5,branding:7,financial:9,finances:9}))aliases.set(name,index);
const destination='('+Array.from(aliases.keys()).join('|')+')';
const named=new RegExp('^my '+destination+' (?:pillar )?goal(?: is(?: to)? | ?: ?)(.+)$','i');
const setGoal=new RegExp('^(?:set|add|record|save) (?:my |a |a new )?'+destination+' (?:pillar )?goal(?: to | of | ?: ?)(.+)$','i');
const fileGoal=new RegExp('^(?:put|add|file|record|save) (.+) (?:in|under|to|into|as) (?:my |the )?'+destination+' (?:pillar )?goals?$','i');
const unsafe=/[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069•]|Season \(/iu;
const avoid=/\b(?:not|no|never|nope|don['’]?t|can['’]?t|won['’]?t|wouldn['’]?t|shouldn['’]?t|isn['’]?t|wasn['’]?t|maybe|if|whether|should|could|journal(?:ing)?|diary|private|cancel|forget|discard|overwrite|replace|remove|delete|undo)\b|[?;]|\b(?:and|then|but) (?:please |also )?(?:set|add|file|save|put|send|open|post|book|schedule|my|email|text|message|remind|call)\b/i;
const clean=(text:string)=>text.trim().replace(/\s+/g,' ');
const valid=(text:string)=>text.length<=900&&!unsafe.test(text)&&/[\p{L}\p{N}]/u.test(text);

export function pillarIntent(text:string):{index:number,goal:string}|null{
 if(text.length>1000||unsafe.test(text))return null;
 let request=clean(text).replace(/^(?:(?:hey|hello|hi)[, ]+)?monosapiens?[, ]+/i,'');
 if(/^(?:can|could|would|will) you (?:please )?(?:put|add|file|record|save|set) /i.test(request)){
  request=request.replace(/^(?:can|could|would|will) you /i,'').replace(/\?$/,'')
 }
 request=request
  .replace(/^please[, ]+/i,'').replace(/[.!]+$/,'').replace(/,? please$/i,'');
 if(avoid.test(request))return null;
 const match=named.exec(request)||setGoal.exec(request),file=match?null:fileGoal.exec(request);
 if(!match&&!file)return null;
 const index=aliases.get((match?.[1]??file![2]).toLowerCase());
 const goal=(match?.[2]??file![1]).trim();
 if(index===undefined||!valid(goal)||/^(?:to|it|this|that|something|one|a goal)$/i.test(goal)||/\bgoals?\s+(?:is|to)\b/i.test(goal))return null;
 return {index,goal}
}

type Options={
 api:CoachApi,show:(title:string,html:string,tag:string,cls:string)=>void,
 escape:(s:string)=>string,refresh:()=>void,fig:{react:(state:'think'|'idle'|'confirm')=>void,typing:()=>void},
 close:()=>void,handle:(key:string,voice?:boolean)=>void,spoken?:boolean,
 connect:(root:HTMLElement,receive:(text:string,voice:boolean)=>void)=>{
  cancel:()=>void,listen:()=>void,read:(text:string)=>void,stop:()=>void
 },
 route:(text:string,voice:boolean,current?:number)=>boolean
};
const comparable=(s:string)=>clean(s).toLowerCase().replace(/[.!]+$/,'');
function present(before:string,goal:string){
 return before.split(' • ').some(item=>comparable(/^Season \([^)]+\): “(.*)”$/.exec(item)?.[1]??item)===comparable(goal))
}

// The same composer survives the read, review, any edits and verification.
// Only save() can issue a PUT, always against the version visible at review.
export function pillarDraft(index:number,goal:string,{api,show,escape:e,refresh,fig,close,handle,connect,route,spoken}:Options){
 if(!Number.isInteger(index)||!names[index]||!valid(goal))return ()=>{};
 const name=names[index];
 show('Your '+name+' goal.',
  '<div class="pdBody"><div class="pdArt" aria-hidden="true">'+engraving(index)+'</div>'+
  '<label class="pdLabel"><span>New goal</span><textarea rows="2" maxlength="900" name="pillarGoal" dir="auto">'+e(goal)+'</textarea></label>'+
  '<details hidden><summary>Already in '+name+'</summary><p dir="auto"></p></details>'+
  '<p class="pdNote" role="status" aria-live="polite"></p>'+
  '<div class="pdActions"><button type="button" class="metal" data-draft="save" disabled>Save goal</button>'+
  '<button type="button" class="metal" data-draft="reload" hidden>Check again</button>'+
  '<button type="button" class="metal" data-draft="open" hidden>Open '+name+icon('next',16)+'</button>'+
  '<button type="button" data-draft="back">Discard</button></div></div><div class="pdChat"></div>',
  'Pillar '+String(index+1).padStart(2,'0')+' · '+name,'careerPanel pillarDraft');
 const panel=document.querySelector<HTMLElement>('#dialog .sheet.pillarDraft')!;
 if(!document.getElementById('pillarDraftStyle')){
  const tag=document.createElement('style');tag.id='pillarDraftStyle';tag.textContent=styles;document.head.append(tag)
 }
 const get=<T extends HTMLElement=HTMLElement>(selector:string)=>panel.querySelector<T>(selector)!;
 const dismiss=panel.querySelector<HTMLElement>('.sheetTop [data-act=close]');
 if(dismiss)dismiss.innerHTML='Close '+icon('close',17);
 const input=get<HTMLTextAreaElement>('textarea[name=pillarGoal]'),chat=get('.pdChat');
 const saveButton=get<HTMLButtonElement>('[data-draft=save]'),earlier=get('details');
 const active=()=>!disposed&&panel.isConnected;
 let disposed=false,busy=false,loading=false,complete=false,prior:PillarRecord|undefined;
 const guide=connect(chat,receive);
 const current=()=>input.value.trim().replace(/[\r\n\t]+/g,' ');
 const pending=()=>!!chat.querySelector('input')?.value.trim();
 const prompt='Say “save it” or “change it to…”';
 const review=()=>current().length>120?'Review your '+name+' goal on screen. '+prompt:
  'In '+name+', I have “'+current()+'”. '+prompt;
 function notify(text:string,say=''){
  get('.pdNote').textContent=text;
  if(say)laneNote(chat,say);
  if(say&&spoken&&!pending())guide.read(say)
 }
 function dirty(){panel.toggleAttribute('data-unsaved',!complete||pending())}
 function update(){
  dirty();
  const value=current(),known=!!prior&&present(prior.goals,value);
  saveButton.disabled=!prior||busy||complete||pending()||!valid(value);
  saveButton.textContent=known?'Check saved goal':'Save goal';
  if(!prior||busy||complete)return;
  if(!valid(value))notify('Use one short goal in plain text.');
  else if(pending())notify('Send your correction below or clear it first.');
  else if(known)notify('This goal is already in '+name+'. I won’t add it twice.');
  else notify('Save to see it on your '+name+' dashboard. Your earlier goals stay in place.')
 }
 function fail(message:string){
  prior=undefined;saveButton.hidden=true;get('[data-draft=reload]').hidden=false;
  earlier.hidden=true;update();notify(message,message)
 }
 async function load(){
  if(loading||busy||complete)return;
  guide.cancel();loading=true;get('[data-draft=reload]').hidden=true;
  chat.inert=true;const field=chat.querySelector('input');if(field)field.disabled=true;
  update();notify('Checking your goals in '+name+'…');
  try{
   prior=await readPillar(api,name);
   if(!active())return;
   earlier.hidden=!prior.goals;get('details p').textContent=prior.goals;
   chat.inert=false;if(field)field.disabled=false;
   saveButton.hidden=false;update();
   if(spoken&&!pending()&&valid(current()))guide.read(review());
   else laneNote(chat,'Review your '+name+' goal. Say “Save it” or “Change that to…”')
  }catch{chat.inert=false;if(field)field.disabled=false;if(active())fail('I couldn’t open '+name+'. Your draft is here. Say “check again” to retry.')}
  finally{loading=false}
 }
 async function save(){
  if(!active()||busy||complete||loading||!prior||pending())return;
  const value=current();
  if(!valid(value)){update();return}
  guide.cancel();busy=true;panel.setAttribute('aria-busy','true');
  input.readOnly=true;chat.inert=true;saveButton.disabled=true;
  get<HTMLButtonElement>('[data-draft=back]').disabled=true;
  const known=present(prior.goals,value),desired=known?prior.goals:[prior.goals,value].filter(Boolean).join(' • ');
  panel.dataset.attention='think';fig.react('think');
  saveButton.textContent=known?'Checking…':'Saving…';
  notify((known?'Checking your goal in ':'Saving your goal in ')+name+'…');
  let verified=false;
  try{
   const record=await saveAnswer(api,prior,'goals',desired,active);
   verified=record.goals===desired
  }catch{/* A lost reply or another device's edit requires a fresh review. */}
  if(!active())return;
  busy=false;panel.removeAttribute('aria-busy');chat.inert=false;
  get<HTMLButtonElement>('[data-draft=back]').disabled=false;
  if(!verified){
   input.readOnly=false;panel.dataset.attention='';fig.react('idle');
   fail('I couldn’t confirm that save. Say “check again” to review '+name+' before retrying.');return
  }
  complete=true;dirty();saveButton.hidden=true;earlier.hidden=true;
  const label=(known?'Already in ':'Saved in ')+name;
  panel.dataset.attention='confirm';fig.react('confirm');
  handle('pillar-'+index,false);
  showSavedGoal(index,value,label);
  void refresh();
  // If navigation was unavailable, keep the verified receipt and a retry.
  if(!active())return;
  get('#sheetTitle').textContent=label+'.';
  get('.pdLabel span').textContent='Saved goal';get('[data-draft=open]').hidden=false;get('[data-draft=back]').textContent='Back';
  notify('Your goal is saved. Open '+name+' to see it.',label+'.')
 }
 function receive(text:string,voice:boolean){
  if(!active()||busy||loading)return;
  spoken=voice;update();
  const line=clean(text).replace(/[.!]+$/,'').replace(/^please /i,'').replace(/,? please$/i,'');
  if(/^discard(?: (?:the |this |my )?(?:draft|goal|it))?$/i.test(line)){close();return}
  if(/^(?:exit|go back|back|close|cancel|go to overview)$/i.test(line)){
   if(complete)close();
   else {
    const remind='This goal is still a draft. Say “discard draft” or '+(prior?'“save goal”.':'“check again”.');
    notify(remind,remind)
   }
   return
  }
  const confirm=/^(?:(?:yes|okay|ok)[, ]+)?(?:save(?: (?:it|this|that|(?:my |the |this )?goal))?|confirm(?: save)?)$/i.test(line)||
   ['save to ','save goal to ','save my goal to ','save it to '].some(start=>line.toLowerCase()===start+name.toLowerCase());
  if(complete){
   if(confirm){notify('Already saved in '+name+'.','Already saved in '+name+'.');return}
   if(/^(?:open(?: it| the pillar)?|show me|take me there)$/i.test(line)||line.toLowerCase()==='open '+name.toLowerCase()){handle('pillar-'+index,voice);return}
   if(!route(text,voice,index))notify('You can open '+name+' or go back.','Say “open '+name+'” or “go back”.');
   return
  }
  if(!prior&&/^(?:check again|retry|try again|reload)$/i.test(line)){void load();return}
  if(confirm){
   if(prior&&valid(current()))void save();
   else notify(prior?'Check your wording first.':'Say “check again” to reopen '+name+'.');
   return
  }
  const replacement=/^(?:(?:change|set|edit|correct|update) (?:it|this|that|(?:my |the )?goal) to|make (?:it|this|that)) (.+)$/i.exec(line)?.[1];
  const draft=pillarIntent(text);
  const value=draft?.index===index?draft.goal:replacement;
  if(value&&valid(value)&&!avoid.test(value)){
   input.value=value;update();
   if(prior)notify('I’ve revised the wording. Say “save it” when you’re ready.',review());
   return
  }
  const help=prior?'Say “save it”, “change it to…” or “discard draft”.':'Say “check again” or “discard draft”.';
  notify(help,help)
 }
 get('[data-draft=back]').onclick=()=>{if(!busy){if(complete&&pending())handle('close');else close()}};
 get('[data-draft=open]').onclick=()=>{if(complete)handle('pillar-'+index)};
 get('[data-draft=reload]').onclick=()=>{void load()};
 saveButton.onclick=()=>{spoken=false;void save()};
 input.onfocus=()=>{if(!busy&&!complete){spoken=false;guide.cancel()}};
 input.oninput=()=>{spoken=false;guide.cancel();panel.dataset.attention='typing';fig.typing();update()};
 input.onblur=()=>{if(panel.dataset.attention==='typing')panel.dataset.attention=''};
 chat.addEventListener('input',update);
 void load();
 return ()=>{disposed=true;guide.stop();chat.removeEventListener('input',update)}
}
