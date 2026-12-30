import {companyFlow} from './laneRecords/companyFlow.js';
import {captureReview} from './laneRecords/captureReview.js';
import {extractPortfolio} from './laneRecords/portfolio.js';
import {openRecords} from './laneRecords/records.js';

// Ordinary requests stay with the assistant. A command to schedule, send,
// approve or sign something must never turn into a saved note instead.
export function companyCandidate(line:string,today:string){
 if(!line||line.length>2400||/[?？]|\b(?:help me|how do|can you|could you|remind me|schedule|send|approve|sign|book|calendar|email|call|text me|please plan|make a plan|draft|prepare|(?:want|need) (?:a |an |to (?!expand\b|open\b))|(?:day|week|month|year) plan)\b/i.test(line))return false;
 const draft=extractPortfolio(line,{today});
 if(!draft)return false;
 if(/^(?:please )?(?:remember|note that|make a note|save (?:in|to) (?:my )?(?:career|work))\b/i.test(line))return true;
 if(/^(?:please )?(?:review|revisit|consider|evaluate|negotiate|renew|decide)\b/i.test(line))
  return draft.records.some(r=>r.fields.company&&(r.fields.location||r.fields.review));
 if(!/\b(?:compan(?:y|ies)|business|co-?own|own|co-?founded|founded|partner|shareholder|founder|promoted|promotion|hires?|hiring|CEO|CTO|CFO|COO|director|investor|incorporated|acquired|joined|work at|work for|launched|opened|expanded|headquartered)\b/i.test(line))return false;
 if(draft.records.some(({fields:f})=>/^(?:property|real estate|stocks?|shares?|friends?|family|colleagues?|chrome|safari|firefox|tabs?|files?|folders?|accounts?|homes?|houses?|apartments?|cars?|cats?|dogs?)$/i.test(f.company)))return false;
 return draft.records.some(({fields:f})=>f.location||f.year||f.role&&f.role!=='Owner')||
  draft.records.length>1||!!draft.question||/^(?:(?:I|i|[Ww]e) )?own [A-Z][\p{L}\d'’-]*[.!]?$/u.test(line)
}

type Options={
 line:string,day:string,voice:boolean,follow:boolean,career:string,work:string,
 valid:()=>boolean,clear:()=>void,refresh:()=>void,close:()=>void,
 open:(room:'career'|'work')=>boolean,
 api:(path:string,method?:string,payload?:object)=>Promise<any>,
 connect:(element:HTMLElement,receive:(line:string,spoken:boolean)=>void)=>{
  cancel:()=>void,stop:()=>void,read:(text:string)=>void,ready:()=>void
 }
};
type Action=[string,()=>unknown];
type View={message:string,records?:{title:string,pillar:string,fields:Record<string,string>}[],actions?:Action[],follow?:boolean};

export function reviewPortfolio(sheet:HTMLElement,options:Options){
 const root=sheet.querySelector<HTMLElement>('[data-company-review]')!;
 const {line,day,voice,career,work}=options;
 root.innerHTML='<p class="body" role="status"></p><div data-entries></div>'+
  '<div data-answer style="margin-top:16px"></div><small style="display:block;opacity:.75;line-height:1.6;margin-top:12px"></small>';
 const status=root.querySelector('p')!,entries=root.querySelector<HTMLElement>('[data-entries]')!;
 const answer=root.querySelector<HTMLElement>('[data-answer]')!;
 const foot=root.querySelector('small')!;
 let gone=false,busy=false,follow=options.follow,prompt='';
 const valid=()=>!gone&&sheet.isConnected&&options.valid();
 const db=openRecords({desktop:true,folders:{career,work,async api(suffix='',method='GET',payload?:object){
  if(!valid())throw Error('This session has ended.');
  const body=await options.api('/api/vault/notes'+suffix,method,payload);
  if(!valid()||body?.ok!==true)throw Error('Check your workspace before continuing.');
  return body
 }}});
 const input=options.connect(answer,(text,spoken)=>{
  if(!valid()||busy)return;
  follow=spoken;
  // An incidental “yes” is too easy to pick up in a live conversation.
  if(spoken&&flow.pending&&/^(?:please )?(?:yes(?: please)?|go ahead|looks good)[.!?,]*$/i.test(text)){
   status.textContent='Say “save” to confirm, or “discard” to cancel.';
   input.read(status.textContent);return
  }
  const invalid=entries.querySelector<HTMLInputElement>('input:invalid');
  if(invalid&&!/^(?:no|cancel|discard|never mind|stop)[.!?,]*$/i.test(text)){
   invalid.closest('details')!.open=true;invalid.reportValidity();return
  }
  void run(()=>flow.handle(text))
 });
 function show({message,records=[],actions:choices=[],follow:ask}:View){
  if(!valid())return;
  status.textContent=message;
  entries.replaceChildren();
  const actions=choices.map(([label,act])=>[label,()=>run(act)]);
  captureReview(entries,{records,actions},error=>{status.textContent=error},()=>{follow=false;input.cancel()});
  const descriptions=Array.from(entries.querySelectorAll('summary'),node=>node.textContent);
  answer.hidden=!flow.pending;
  foot.textContent=flow.pending?(voice?'Your message is already in Chat. Save here to add these entries to your rooms.':'Saving adds entries to your rooms. No calendar events or messages will be sent.'):'';
  if(!flow.pending)options.clear();
  prompt=ask&&follow?(records.length?descriptions.join('. ')+'. Say “save” or “discard”.':message):''
 }
 const flow=companyFlow({
  today:()=>day,db:()=>db,context:()=>({company:'',place:''}),show,
  change:()=>{if(valid()){options.clear();options.refresh()}},
  open:(room:'career'|'work')=>{
   if(!valid())return;
   sheet.removeAttribute('aria-busy');
   if(!options.open(room))status.textContent='Finish your current action and try again.'
  },
  hide:()=>{if(valid()){options.clear();options.close()}}
 });
 async function run(act:()=>unknown){
  if(busy||!valid()||document.hidden)return;
  busy=true;prompt='';input.cancel();answer.inert=true;entries.inert=true;
  sheet.setAttribute('aria-busy','true');
  try{
   if(await act()===false&&valid())status.textContent='Tell me about a company, say “save”, or discard this update.'
  }catch{
   if(valid())status.textContent='I couldn’t read your company records. Close this view and try again.'
  }finally{
   busy=false;
   sheet.removeAttribute('aria-busy');answer.inert=false;entries.inert=false;
   if(valid()&&!document.hidden&&!answer.hidden){
    if(prompt)input.read(prompt);else input.ready()
   }
  }
 }
 status.textContent='Checking your Career and Work entries…';
 void run(()=>flow.handle(line));
 return ()=>{gone=true;input.stop();flow.forget()}
}
