import {icon,mark} from './craft';
import {preferences} from './voiceOptions';

type Models={typing?:string,voice?:string};
type Selection={provider:string,model:string};
type Catalog={options: {provider:string,models:string[],label?:string}[],current:Selection|null,chatModels:Models,codexOffline?:boolean,mac?:boolean,voiceFollows?:boolean};
type Access={api:(path:string,method?:string,data?:object)=>Promise<any>,local:()=>boolean,mac?:()=>boolean,enabled:()=>boolean,changed:()=>void};
const subscription='openai-codex',claude='hermes-anthropic',route='/api/chat/models',signin='/api/connections/subscription';
let selected:Models={},readOnly=false;
const pretty=(id:string)=>id==='qwen3.5-4b-instruct'?'Qwen 3.5 4B Instruct':id==='qwen2.5-1.5b-instruct'?'Qwen 2.5 1.5B Instruct':
 id.replace(/^gpt-/,'GPT-').replace(/-(codex|astra|sol|terra|luna)\b/g,(_,tier)=>' '+tier[0].toUpperCase()+tier.slice(1)).replace(/-900k$/,' · 900K');
export const caption='<button type="button" class="chatModel" aria-haspopup="dialog" aria-controls="quickModels" aria-expanded="false" data-model-menu hidden><span></span>'+icon('down',12)+'</button>';
export const setupPlan='<button type="button" id="arrivalPlan" data-plan aria-haspopup="dialog"><span>AI plan</span><b></b>'+icon('chev',16)+'</button>';

export function modelLabels(models?:Models,paired=false){
 if(models){selected=models;readOnly=paired}
 for(const button of document.querySelectorAll<HTMLButtonElement>('.chatModel')){
  const voice=!!button.closest('.withCue .dcTalk,.mainComposer[data-speaking]');
  const name=voice?selected.voice:selected.typing;
  button.hidden=!name&&(readOnly||selected.typing===undefined);
  const label=name?pretty(name):'Choose model';
  const text=button.querySelector('span')!;
  if(text.textContent!==label)text.textContent=label;
  const kind=voice?'voice':'typing';
  button.title=readOnly?label+' · Change on your Mac':'Change model · '+label;
  button.setAttribute('aria-label',readOnly?label+' for '+kind+'. Change on your Mac.':name?'Change model. Selected for '+kind+' · '+label:label);
  if(readOnly){
   button.setAttribute('aria-disabled','true');button.removeAttribute('aria-haspopup');
   button.removeAttribute('aria-controls');button.removeAttribute('aria-expanded')
  }else if(button.hasAttribute('aria-disabled')){
   button.removeAttribute('aria-disabled');button.setAttribute('aria-haspopup','dialog');
   button.setAttribute('aria-controls','quickModels');button.setAttribute('aria-expanded','false')
  }
 }
 const hint=document.querySelector('#arrivalPlan b');
 if(hint)hint.textContent=selected.typing?pretty(selected.typing):'Choose a model'
}

const privacy=(provider:string)=>provider===claude?'Anthropic will receive your messages and relevant context. Usage outside your plan may cost extra.':
 provider===subscription?'ChatGPT will receive your messages and relevant context. Your subscription limits apply.':
 'This model runs on your Windows PC. It can reply without an AI subscription.';
async function catalog(api:Access['api']):Promise<Catalog>{
 const result=await api(route);
 if(!Array.isArray(result.options)||!result.chatModels)throw Error();
 return result
}
async function selectModel(api:Access['api'],provider:string,model:string):Promise<Models>{
 const result=await api(route,'POST',{provider,model,confirm:true});
 if(result.chatModels?.typing!==model||result.chatModels.voice!==model)throw Error();
 return result.chatModels
}

// Mac owners choose from Hermes's signed-in providers. A paired phone may see
// the active name but has no access to the account or model settings routes.
async function macCatalog(api:Access['api']):Promise<Catalog>{
 const {models}=await api('/api/connections');
 if(!Array.isArray(models?.subscriptions))throw Error();
 const current:Selection|null=models.typing?.model&&models.typing.provider?models.typing:null;
 const voiceFollows=!models.voice?.provider||preferences().follow;
 const options:Catalog['options']=[];
 for(const group of models.subscriptions){
  if(typeof group?.provider!=='string'||!group.provider||!Array.isArray(group.models))continue;
  const ids=new Set<string>(group.models.filter((id:unknown)=>typeof id==='string'&&id.trim()));
  if(current?.provider===group.provider)ids.add(current.model);
  if(ids.size)options.push({provider:group.provider,label:group.label||group.provider,models:[...ids]})
 }
 const typing=current?.model||'';
 return {mac:true,voiceFollows,options,current,
  chatModels:{typing,voice:voiceFollows?typing:models.voice.model||models.voice.provider}}
}
async function selectMac(api:Access['api'],provider:string,model:string):Promise<Models>{
 // Preserve any independent voice pin. Changing the global voice preference is
 // a separate choice in Connections. The write returns only {ok:true}.
 const saved=await api('/api/connections/models','POST',{typing:{provider,model}});
 if(!saved?.ok)throw Error();
 const result=await api('/api/voice/options');
 if(result.chatModel!==model)throw Error();
 return {typing:model,voice:preferences().follow?model:result.voiceModel||model}
}

// A transparent backdrop gives the compact picker native focus and light
// dismissal without closing Main Chat or sending a half-written message.
function quickModels({api,enabled,changed,mac}:Access,settings:()=>void){
 const menu=document.createElement('dialog');
 menu.id='quickModels';menu.setAttribute('aria-label','Choose a model for text and voice');
 document.body.append(menu);
 let anchor:HTMLButtonElement|undefined,revision=0,saving=false;
 const viewport=window.visualViewport;
 function position(){
  if(!anchor||!menu.open)return;
  const r=anchor.getBoundingClientRect();
  const bar=anchor.closest('#dcComposer,.chatEntry')?.getBoundingClientRect()||r;
  const x=viewport?.offsetLeft||0,y=viewport?.offsetTop||0,w=viewport?.width||innerWidth,h=viewport?.height||innerHeight;
  // Clear the entire composer when possible, even after a keyboard resize.
  const start=bar.top-y>160?bar.top:r.top;
  const above=start-y-18,below=y+h-bar.bottom-18;
  const up=above>=Math.min(348,below);
  menu.style.width=Math.min(274,w-20)+'px';
  menu.style.maxHeight=Math.max(0,Math.min(348,h-20,Math.max(132,up?above:below)))+'px';
  const left=Math.max(bar.left,Math.min(r.left+(r.width-menu.offsetWidth)/2,bar.right-menu.offsetWidth));
  const top=up?start-8-menu.offsetHeight:bar.bottom+8;
  menu.style.left=Math.max(x+10,Math.min(left,x+w-10-menu.offsetWidth))+'px';
  menu.style.top=Math.max(y+10,Math.min(top,y+h-10-menu.offsetHeight))+'px'
 }
 const resize=new ResizeObserver(position);
 function close(){
  revision++;saving=false;
  resize.disconnect();
  window.removeEventListener('resize',position);
  viewport?.removeEventListener('resize',position);
  viewport?.removeEventListener('scroll',position);
  anchor?.setAttribute('aria-expanded','false');anchor=undefined;
  if(menu.open)menu.close();
  menu.replaceChildren()
 }
 menu.oncancel=e=>{e.preventDefault();if(!saving)close()};
 menu.onclick=e=>{
  if(e.target!==menu||saving)return;
  const rect=menu.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)close()
 };
 menu.onkeydown=e=>{
  e.stopPropagation();
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  const rows=Array.from(menu.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'));
  if(!rows.length)return;
  e.preventDefault();
  const at=rows.indexOf(document.activeElement as HTMLButtonElement);
  const next=e.key==='Home'?0:e.key==='End'?rows.length-1:(at+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length;
  for(const row of rows)row.tabIndex=row===rows[next]?0:-1;
  rows[next].focus()
 };
 function status(text:string,retry=false){
  menu.innerHTML='<div class="modelMessage" role="status"></div>';
  menu.firstElementChild!.textContent=text;
  if(retry){
   const button=document.createElement('button');
   button.type='button';button.textContent='Check again';button.className='quickRetry';
   button.onclick=()=>void load();menu.append(button);button.focus()
  }
  position()
 }
 async function save(provider:string,model:string){
  if(saving||!enabled())return;
  const id=++revision;
  saving=true;status('Switching to '+pretty(model)+'…');
  try{
   const onMac=mac?.();
   const result=await (onMac?selectMac:selectModel)(api,provider,model);
   if(revision!==id)return;
   modelLabels(result);close();
   // The Mac endpoint already triggers a refresh in connected.ts.
   if(!onMac)changed()
  }catch{
   if(revision!==id)return;
   saving=false;status('Couldn’t confirm the change. Check the current model before trying again.',true)
  }
 }
 function confirm(data:Catalog,provider:string,model:string){
  menu.innerHTML='<div class="quickConfirm"><strong></strong><p></p><div><button type="button">Back</button><button type="button">Use model</button></div></div>';
  menu.querySelector('strong')!.textContent=pretty(model);
  const name=data.options.find(o=>o.provider===provider)?.label||provider;
  menu.querySelector('p')!.textContent=data.mac?
   name+' will receive your future messages and relevant context. '+(data.voiceFollows?'Voice follows chat on this device.':'Your separate voice choice stays in place.'):
   privacy(provider)+' This applies to text and voice on all devices.';
  const [back,apply]=menu.querySelectorAll('button');
  back.onclick=()=>list(data);apply.onclick=()=>void save(provider,model);
  position();back.focus({preventScroll:true})
 }
 function list(data:Catalog){
  menu.innerHTML='<div class="quickRows" role="menu" aria-label="Available models"></div>'+
   '<div class="quickFooter"><span>Text &amp; voice</span><button type="button" class="quickSettings">AI plan settings'+icon('chev',13)+'</button></div>';
  const footer=menu.querySelector<HTMLElement>('.quickFooter')!;
  if(data.mac){
   footer.textContent=(data.voiceFollows?'Text & voice':'Typed replies')+' · Each model keeps its own context.';
   footer.classList.add('macModelNote')
  }else menu.querySelector<HTMLButtonElement>('.quickSettings')!.onclick=()=>{close();settings()};
  const rows=menu.firstElementChild!;
  const groups=[...data.options].sort((a,b)=>Number(b.provider===data.current?.provider)-Number(a.provider===data.current?.provider));
  for(const {provider,models,label} of groups){
   if(!models.length||!data.mac&&!['local',subscription,claude].includes(provider))continue;
   const group=document.createElement('div'),heading=document.createElement('div');
   const name=data.mac?label||provider:provider===claude?'Claude':provider===subscription?'ChatGPT':'On this PC';
   group.setAttribute('role','group');group.setAttribute('aria-label',name);
   heading.className='modelGroup';
   heading.textContent=name+(provider===subscription&&data.codexOffline?' · Offline list':'');
   group.append(heading);rows.append(group);
   for(const model of models){
    const current=provider===data.current?.provider&&model===data.current.model;
    const row=document.createElement('button');
    row.type='button';row.tabIndex=-1;row.setAttribute('role','menuitemradio');row.setAttribute('aria-checked',String(current));
    row.innerHTML='<span></span>'+(current?icon('tick',16):'');
    row.firstElementChild!.textContent=pretty(model);
    row.onclick=()=>{
     if(current&&(data.mac||data.chatModels.voice===model)){close();return}
     // The endpoint changes both modes. A new provider or an existing
     // separate voice choice needs an explicit explanation before saving.
     if(provider!==data.current?.provider||!data.mac&&data.chatModels.voice!==data.chatModels.typing)confirm(data,provider,model);
     else void save(provider,model)
    };
    group.append(row)
   }
  }
  if(!rows.childElementCount){
   if(data.mac){status('No models found. Connect an AI provider on your Mac, then check again.',true);return}
   rows.innerHTML='<div class="modelMessage">No models available. Check your AI plan.</div>'
  }
  position();
  const current=menu.querySelector<HTMLButtonElement>('[aria-checked="true"]')||menu.querySelector('button')!;
  current.tabIndex=0;current.focus({preventScroll:true});current.scrollIntoView({block:'nearest'})
 }
 async function load(){
  const id=++revision;
  status('Checking available models…');
  try{
   const data=await (mac?.()?macCatalog:catalog)(api);
   if(id!==revision)return;
   modelLabels(data.chatModels);list(data)
  }catch{
   if(id===revision)status('Couldn’t load models. Your choice is unchanged.',true)
  }
 }
 document.addEventListener('click',e=>{
  const button=(e.target as Element).closest<HTMLButtonElement>('[data-model-menu]');
  if(!button||button.disabled||readOnly||e.defaultPrevented||!enabled()||menu.open)return;
  menu.setAttribute('aria-label',mac?.()?'Choose a chat model':'Choose a model for text and voice');
  anchor=button;anchor.setAttribute('aria-expanded','true');
  menu.showModal();resize.observe(menu);resize.observe(button);
  if(button.form)resize.observe(button.form);
  window.addEventListener('resize',position);
  viewport?.addEventListener('resize',position);
  viewport?.addEventListener('scroll',position);
  void load()
 });
 return {close,active:()=>menu.open}
}

export function planPicker(access:Access){
 const {api,local,enabled,changed}=access;
 const quick=quickModels(access,()=>void open());
 const panel=document.createElement('dialog');
 panel.id='modelPicker';panel.setAttribute('aria-labelledby','pickerTitle');
 document.body.append(panel);
 let generation=0,poll=0,busy=false;
 function close(){
  quick.close();
  generation++;clearTimeout(poll);busy=false;
  if(panel.open)panel.close();
  panel.replaceChildren()
 }
 panel.addEventListener('cancel',e=>{e.preventDefault();if(!busy)close()});
 panel.addEventListener('click',e=>{if(e.target===panel&&!busy)close()});
 const el=<T extends HTMLElement=HTMLElement>(id:string)=>panel.querySelector<T>('#'+id)!;
 async function open(preferPlan=false){
  if(!enabled()||panel.open||access.mac?.())return;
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
     'Connect ChatGPT once in Monosapiens on your Windows PC. Then check again here.';
    apply.textContent=pending?'Cancel sign-in':'Sign in with ChatGPT'
   }else{
    info.textContent=privacy(p);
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
    const result=await catalog(api);
    if(!live())return;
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
    const result=await selectModel(api,provider,model);
    if(!live())return;
    modelLabels(result);close();changed()
   }catch{
    if(live()){
     lock(false);notice.textContent='Couldn’t confirm the change. Check your models before trying again.';check.hidden=false
    }
   }
  };
  await load(preferPlan?subscription:'')
 }
 return {open,close,active:()=>panel.open||quick.active()}
}
