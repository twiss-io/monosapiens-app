import {icon,mark} from './craft';

type Models={typing?:string,voice?:string};
type Selection={provider:string,model:string};
type Catalog={options: {provider:string,models:string[]}[],current:Selection|null,chatModels:Models,codexOffline?:boolean};
type Access={api:(path:string,method?:string,data?:object)=>Promise<any>,local:()=>boolean,enabled:()=>boolean,changed:()=>void};
const subscription='openai-codex',claude='hermes-anthropic',route='/api/chat/models',signin='/api/connections/subscription';
let selected:Models={};
const pretty=(id:string)=>id==='qwen3.5-4b-instruct'?'Qwen 3.5 4B Instruct':id==='qwen2.5-1.5b-instruct'?'Qwen 2.5 1.5B Instruct':
 id.replace(/^gpt-/,'GPT-').replace(/-(codex|astra|sol|terra|luna)\b/g,(_,tier)=>' '+tier[0].toUpperCase()+tier.slice(1)).replace(/-900k$/,' · 900K');
export const caption='<button type="button" class="chatModel" aria-haspopup="dialog" aria-controls="modelPicker" data-plan hidden><span></span>'+icon('down',12)+'</button>';
export const setupPlan='<button type="button" id="arrivalPlan" data-plan aria-haspopup="dialog"><span>AI plan</span><b></b>'+icon('chev',16)+'</button>';

export function modelLabels(models?:Models){
 if(models)selected=models;
 for(const button of document.querySelectorAll<HTMLButtonElement>('.chatModel')){
  const voice=!!button.closest('.withCue .dcTalk,.mainComposer[data-speaking]');
  const name=voice?selected.voice:selected.typing;
  button.hidden=!name;
  const label=name?pretty(name):'';
  const text=button.querySelector('span')!;
  if(text.textContent!==label)text.textContent=label;
  button.title='Change model · '+label;
  button.setAttribute('aria-label','Change model. Selected for '+(voice?'voice':'typing')+' · '+label);
 }
 const hint=document.querySelector('#arrivalPlan b');
 if(hint)hint.textContent=selected.typing?pretty(selected.typing):'Choose a model'
}

export function planPicker({api,local,enabled,changed}:Access){
 const panel=document.createElement('dialog');
 panel.id='modelPicker';panel.setAttribute('aria-labelledby','pickerTitle');
 document.body.append(panel);
 let generation=0,poll=0,busy=false;
 function close(){
  generation++;clearTimeout(poll);busy=false;
  if(panel.open)panel.close();
  panel.replaceChildren()
 }
 panel.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
 panel.addEventListener('click',e=>{if(e.target===panel&&!busy)close()});
 const el=<T extends HTMLElement=HTMLElement>(id:string)=>panel.querySelector<T>('#'+id)!;
 async function open(preferPlan=false){
  if(!enabled()||panel.open)return;
  const id=++generation;
  const live=()=>panel.open&&generation===id;
  panel.innerHTML='<section><header><span>'+mark+' AI PLAN</span><button type="button" id="cancelPlan" aria-label="Close AI plan">'+icon('close',18)+'</button></header>'+
   '<h2 id="pickerTitle">Choose how I <em>reply.</em></h2>'+
   '<p class="planIntro">One choice for typed and spoken replies on your devices.</p>'+
   '<div id="planOptions" hidden>'+
   '<div class="planTabs" role="group" aria-label="AI plan">'+
   '<button type="button" data-provider="local">'+icon('shield',18)+'<span>On this PC<small>Local models</small></span></button>'+
   '<button type="button" data-provider="openai-codex">'+icon('star',19)+'<span>ChatGPT<small id="planStatus">Subscription</small></span></button>'+
   '<button type="button" data-provider="hermes-anthropic" hidden><span>Claude<small>Connected</small></span></button></div>'+
   '<label id="planField">Model<select id="planModel"></select></label>'+
   '<p id="planPrivacy"></p></div><p id="planNotice" role="status" aria-live="polite">Checking available models…</p>'+
   '<button type="button" class="planPrimary" id="applyPlan" hidden></button>'+
   '<button type="button" id="checkPlan" hidden>Check again</button></section>';
  panel.showModal();
  const options=el('planOptions'),notice=el('planNotice'),info=el('planPrivacy'),field=el('planField');
  const choose=el<HTMLSelectElement>('planModel'),apply=el<HTMLButtonElement>('applyPlan');
  const cancel=el<HTMLButtonElement>('cancelPlan'),check=el<HTMLButtonElement>('checkPlan');
  const buttons=Array.from(panel.querySelectorAll<HTMLButtonElement>('[data-provider]'));
  let data:Catalog,provider='',pending=false;
  const ids=(p:string)=>data.options.find(o=>o.provider===p)?.models||[];
  function lock(value:boolean){
   busy=value;[...buttons,choose,apply,cancel,check].forEach(btn=>btn.disabled=value)
  }
  cancel.onclick=()=>{if(!busy)close()};
  function select(p:string){
   const cloud=p===subscription||p===claude;
   provider=p;
   const models=ids(p);
   for(const btn of buttons)btn.setAttribute('aria-pressed',String(btn.dataset.provider===p));
   choose.replaceChildren(...models.map(m=>new Option(pretty(m),m)));
   if(data.current?.provider===p&&models.includes(data.current.model))choose.value=data.current.model;
   field.hidden=!models.length;
   apply.hidden=!models.length&&(!cloud||!local());
   const offline=p===subscription&&data.codexOffline;
   notice.textContent='';check.hidden=!!models.length&&!offline;
   if(!models.length){
    info.textContent=!cloud?'No local model is available on this PC.':local()?
     'Sign in with your ChatGPT account in the browser on this PC. Return here to choose a model.':
     'Connect ChatGPT once in Monosapien on your Windows PC. Then check again here.';
    apply.textContent=pending?'Cancel sign-in':'Sign in with ChatGPT'
   }else{
    info.textContent=p===claude?'Anthropic will receive your messages and relevant context. Usage outside your plan may cost extra.':
     cloud?'ChatGPT will receive your messages and relevant context. Your subscription limits apply.':
     'This model runs on your Windows PC. It can reply without an AI subscription.';
    const update=()=>{
     const same=data.current?.provider===provider&&data.current.model===choose.value&&data.chatModels.voice===choose.value;
     apply.textContent=same?'Keep current model':p===claude?'Use Claude':cloud?'Use ChatGPT':'Use this model';
     notice.textContent=offline?'Showing the offline list. Check again in a few seconds for the latest models.':''
    };
    choose.onchange=update;update()
   }
  }
  async function load(preferred=''){
   clearTimeout(poll);
   options.hidden=true;check.hidden=apply.hidden=true;notice.textContent='Checking available models…';
   try{
    const result=await api(route);
    if(!live())return;
    if(!Array.isArray(result.options)||!result.chatModels)throw Error();
    data=result;modelLabels(data.chatModels);
    const third=buttons.find(b=>b.dataset.provider===claude)!;
    third.hidden=!ids(claude).length;
    third.parentElement!.classList.toggle('threePlans',!third.hidden);
    el('planStatus').textContent=data.codexOffline?'Offline list':ids(subscription).length?'Connected':'Subscription';
    options.hidden=false;select(preferred||data.current?.provider||'local')
   }catch{
    if(live()){notice.textContent='Couldn’t check your models. Your current choice is unchanged.';check.hidden=false}
   }
  }
  async function login(action:'start'|'cancel'|'status'){
   if(!live()||!local())return;
   clearTimeout(poll);
   if(action!=='status')lock(true);
   try{
    const result=action==='status'?await api(signin):await api(signin,'POST',{action});
    if(!live())return;
    pending=result.state==='pending';
    if(result.state==='connected'){await load(subscription);return}
    if(pending){
     poll=window.setTimeout(()=>void login('status'),2000);
     if(provider===subscription){apply.textContent='Cancel sign-in';notice.textContent='Finish signing in with ChatGPT on this PC.'}
    }else if(provider===subscription){
     apply.textContent='Sign in with ChatGPT';
     notice.textContent=result.state==='cancelled'?'Sign-in cancelled.':result.state==='busy'?'A sign-in is already open. Finish it and check again.':'Sign-in did not finish. Try again when you’re ready.'
    }
   }catch{if(live())notice.textContent='Couldn’t check sign-in. Try again.'}
   finally{if(live()&&action!=='status')lock(false)}
  }
  for(const btn of buttons)btn.onclick=()=>{if(!busy)select(btn.dataset.provider!)};
  check.onclick=()=>void load(provider);
  apply.onclick=async()=>{
   if(!live()||busy)return;
   if(!ids(provider).length){
    if(provider===subscription&&local())await login(pending?'cancel':'start');
    return
   }
   const model=choose.value;
   if(!ids(provider).includes(model))return;
   if(data.current?.provider===provider&&data.current.model===model&&data.chatModels.voice===model){close();return}
   lock(true);notice.textContent='Saving your choice…';
   try{
    const result=await api(route,'POST',{provider,model,confirm:true});
    if(!live())return;
    if(result.chatModels?.typing!==model||result.chatModels.voice!==model)throw Error();
    modelLabels(result.chatModels);close();changed()
   }catch{
    if(live()){
     lock(false);notice.textContent='Couldn’t confirm the change. Check your models before trying again.';check.hidden=false
    }
   }
  };
  await load(preferPlan?subscription:'')
 }
 return {open,close,active:()=>panel.open}
}
