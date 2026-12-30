// A reflection stays in the open journal editor. Only an explicit save can
// call the versioned writer. Responses never contain text from the entry.
type Reply={status:'draft'|'saved'|'blocked'|'closed',reply:string};
export type ReflectionEditor={
 mount:HTMLElement;
 prompt:string;
 active:()=>boolean;
 submit:(text:string)=>Promise<Reply>
};
type Options={
 mount:HTMLElement;
 text:HTMLTextAreaElement;
 active:()=>boolean;
 busy:()=>boolean;
 changed:()=>boolean;
 conflicted:()=>boolean;
 save:()=>Promise<boolean>
};

const changesElsewhere='This entry changed elsewhere. Copy your draft before reloading.';
const saveHint='Say “Save this reflection” when you’re ready.';
const blocked=(reply:string):Reply=>({status:'blocked',reply});
const closed:Reply={status:'closed',reply:''};

export function reflectionEditor({mount,text,active,busy,changed,conflicted,save}:Options):ReflectionEditor{
 // Store only additions made here. A manual edit establishes a new baseline
 // so an undo or correction can never remove a user's own revision.
 const additions:{start:number,content:number}[]=[];
 let seen=text.value;
 function sync(){
  if(text.value!==seen){additions.length=0;seen=text.value}
 }
 text.addEventListener('input',sync);
 function render(value:string){
  text.value=value;
  seen=text.value;
  text.setSelectionRange(seen.length,seen.length);
  text.dispatchEvent(new Event('input',{bubbles:true}));
  text.scrollTop=text.scrollHeight
 }
 async function submit(input:string):Promise<Reply>{
  if(!active())return closed;
  if(busy())return blocked('I’m still saving. Please wait before adding more.');
  if(conflicted())return blocked(changesElsewhere);
  sync();
  const line=input.replace(/\r\n?/g,'\n').trim();
  const command=line.replace(/^(?:please[,\s]+|(?:can|could|would) you (?:please )?)/i,'')
   .replace(/(?:,? please)?[.!?]*$/i,'').trim();
  if(/^save (?:this|my|the|today['’]s) (?:reflection|journal entry)(?: now)?$/i.test(command)){
   if(!text.value.trim())return blocked('What would you like to remember first?');
   if(!changed())return blocked('That entry is already saved.');
   if(await save()){
    additions.length=0;
    return {status:'saved',reply:'Saved to your journal.'}
   }
   if(!active())return closed;
   return blocked(conflicted()?changesElsewhere:'I couldn’t confirm the save. Your draft is still here.')
  }
  const undo=/^(?:undo(?: (?:that|(?:the |my )?last (?:spoken )?(?:addition|answer|thought|line)))?|scratch that|remove (?:the |my )?last (?:thought|answer|line))$/i.test(command);
  const change=line.match(/^(?:please[,\s]+|(?:can|could|would) you (?:please )?)?change that to[,:]?\s+([\s\S]+)$/i);
  if(undo||change){
   const last=additions.at(-1);
   if(!last)return blocked('There’s no new answer to change. Your earlier words are untouched.');
   if(change){
    render(text.value.slice(0,last.content)+change[1]);
    return {status:'draft',reply:'Updated your last answer. '+saveHint}
   }
   additions.pop();
   render(text.value.slice(0,last.start));
   return {status:'draft',reply:'Removed the last answer. What would you like to add?'}
  }
  if(!command||/^(?:save\b|undo\b|change that\b|(?:do not|don['’]?t) save\b|(?:stop|cancel|no thanks|no, thank you|never mind|that['’]s (?:all|it)|yes|no)$)/i.test(command))
   return blocked('Nothing changed. Keep talking or say “Save this reflection”.');
  const current=text.value;
  const gap=!current||current.endsWith('\n\n')?'':current.endsWith('\n')?'\n':'\n\n';
  additions.push({start:current.length,content:current.length+gap.length});
  render(current+gap+line);
  const reply=additions.length===1?'Added to your draft. What made that stand out?':
   additions.length===2?'What would you like to carry into tomorrow?':'Added to your draft. '+saveHint;
  return {status:'draft',reply}
 }
 return {mount,prompt:'What stood out today?',active,submit}
}
