// Only an explicit request allows writing. A milestone is an invitation to reflect.
type Intent={body:string,automatic:boolean,focus:'Career'|'Learning'|''};
const privateRequest=/\b(?:private|confidential|off[- ]the[- ]record|between (?:us|you and me)|forget (?:this|it)|not for (?:my |the )?(?:journal|diary)|no (?:journal|record|logging)|(?:don['’]?t|do not|never|avoid|stop|without|no need to|not to|rather not|shouldn['’]?t)\b.{0,64}\b(?:sav|writ|add|put|log|record|journal|stor|fil|remember|keep|not(?:e|ing))\w*)\b/is;
const learning=/\b(?:learn(?:ed|t|ing)?|courses?|class(?:es)?|lessons?|workshops?|exams?|skills?|certificat(?:e|ion)s?|degrees?|diploma|graduat(?:ed|ion)|training|studies|MBA|PhD)\b/i;
const career=/\b(?:career|work|promot(?:ed|ion)|jobs?|roles?|positions?|clients?|deals?|contracts?|sales?|raise|pay rise|projects?|presentations?|keynote|business)\b/i;
const progress=/^(?:(?:today|this (?:morning|evening|afternoon|week)|yesterday|tonight)[,\s]+)?(?:I|we)(?:['’]ve)?(?:\s+(?:have|just|finally|successfully|recently|officially|also|actually|now)){0,4}\s+(?:(?:got|was|were|been) promoted|learned|learnt|completed|passed|finished|graduated|earned|received|got|landed|won|signed|secured|closed|delivered|launched|mastered|started|made progress)\b/i;
const preamble=/^(?:(?:hi|hey|ok(?:ay)?)[,\s]+)?(?:monosapiens?[,\s]+)?(?:(?:can|could|would|will) you\s+)?(?:please[,\s]+)?/i;
const command=/(?:add|log|save|write|record|put|enter|note|capture)\s+(?:(?:this|that|it|the following)(?:\s+entry)?\s+)?(?:in(?:to)?|to)\s+(?:(?:my|the|today['’]s)\s+)?(?:daily\s+)?(?:journal|diary)\b/i;
const start=new RegExp('^'+command.source,'i');
const end=new RegExp('\\b(?:(?:can|could|would|will) you\\s+)?(?:please[,\\s]+)?(?:'+command.source+'|journal (?:this|that))(?: for me)?(?:,? please)?[.,!?\\s]*$','i');
const label=/^(?:(?:journal|diary)(?: entry)?\s*[:–—-]|dear (?:journal|diary)\b|journal (?:this|that)\b)/i;
// Keep conditional requests and references to missing content in conversation.
// The journal writer can only save text supplied for the current day.
const pendingConsent=/\b(?:wait (?:for my (?:approval|confirmation)|(?:for me to|until I) (?:confirm|approve|say yes))|ask me (?:first|before (?:saving|writing|adding))|only (?:once|if|after|when) I (?:confirm|approve))\b/i;
// A trailing command can be conditional too, especially after dictation
// adds a comma. Keep anything awaiting consent out of automatic filing.
const holdRequest=/\b(?:(?:if|unless|until|after|once|when)\s+(?:I|we)\s+(?:confirm|approve|agree|say yes|give (?:you )?(?:the )?(?:okay|ok|go-ahead))|check with me (?:first|before)|not (?:just )?yet|hold off (?:on |until )?(?:saving|writing|logging|recording|adding))\b/i;
const incomplete=/^(?:this|that|it|for me|please|(?:for )?(?:yesterday|today|tomorrow|later|now|next week)|(?:what|everything) I (?:just )?said(?: (?:before|earlier))?|my (?:last|previous) message)[.!?]*$/i;

export function journalIntent(text:string):Intent|null{
 const raw=text.trim();
 if(!raw||privateRequest.test(raw)||pendingConsent.test(raw)||holdRequest.test(raw)||/\b(?:scratch that|never mind|nevermind|cancel (?:that|this)|actually,? don['’]?t)\b/i.test(raw))return null;
 const request=raw.replace(preamble,'');
 let body=raw,automatic=false;
 const prefix=request.match(start)||request.match(label);
 if(prefix){
  const rest=request.slice(prefix[0].length);
  if(start.test(request)&&/^\s*,?\s*(?:(?:but|and)\s+)?(?:if|unless|before|after|until|instead of|without|on (?:my|the) (?:phone|computer))\b/i.test(rest))return null;
  // Drop a grammatical "that" only after a command, preserving the opening
  // words of entries such as "Dear journal, that was a wonderful day."
  const content=start.test(request)?rest.replace(/^(?:\s+for me)?(?:\s+that\b)?/i,''):rest;
  body=content.replace(/^[\s,:;.!?–—-]+/,'').trim();
  automatic=true
 }else{
  // A trailing command must be separate from the thought. Don't interpret
  // "How do I add this to my journal?" as an instruction.
  const suffix=request.match(end);
  const thought=suffix?request.slice(0,suffix.index):'';
  const spoken=progress.test(thought)&&!/\b(?:to|how|should|could|would|can|may|about|that|if|whether|where|when|want)\s*$/i.test(thought);
  if(suffix&&thought&&(/[,;.!?\n–—]\s*$/.test(thought)||spoken||/^(?:please|(?:can|could|would|will) you)\b/i.test(suffix[0]))){
   body=thought.trim().replace(/[,;–—]$/,'').trim();
   automatic=true
  }else if(!progress.test(request)||raw.includes('?'))return null
 }
 if(!/[\p{L}\p{N}]/u.test(body)||incomplete.test(body))return null;
 const caution=/\b(?:failed|fired|reject(?:ed|ion)|lost|laid off|let go|didn['’]?t|quit|unfortunately|bad news|not)\b/i.test(body);
 const focus=caution?'':learning.test(body)?'Learning':career.test(body)?'Career':'';
 return automatic||focus?{body,automatic,focus}:null
}

type Api=(path:string,method?:string,payload?:object)=>Promise<any>;
type Result='saved'|'exists'|'conflict'|'unknown'|'cancelled';
type Page={body:string,version:string};
const normalize=(s:string)=>s.replace(/\r\n?/g,'\n').trim();

// A day is a single versioned document. Never replay a PUT, even if the
// response is lost. Check the actual document before showing a receipt.
export async function appendJournal(api:Api,day:string,body:string,valid:()=>boolean):Promise<Result>{
 if(!valid())return 'cancelled';
 const entry=normalize(body);
 if(!entry||!/^\d{4}-\d\d-\d\d$/.test(day)||Number.isNaN(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)return 'unknown';
 const path='/api/vault/journal/'+day;
 const contains=(s:string)=>('\n'+normalize(s)+'\n').includes('\n'+entry+'\n');
 async function read():Promise<Page|null>{
  try{
   const page=await api(path);
   if(page?.ok!==false&&(page?.day===undefined||page.day===day)&&typeof page?.body==='string'&&typeof page.version==='string'&&page.version.trim())return page
  }catch{}
  return null
 }
 const before=await read();
 if(!valid())return 'cancelled';
 if(!before)return 'unknown';
 if(contains(before.body))return 'exists';
 const gap=!before.body||/(?:\r?\n){2}$/.test(before.body)?'':before.body.endsWith('\n')?'\n':'\n\n';
 const next=before.body+gap+entry+'\n';
 let written:string|undefined,conflict=false;
 try{
  const result=await api(path,'PUT',{body:next,version:before.version});
  if(result?.ok!==false&&typeof result?.version==='string')written=result.version
 }catch(error){
  conflict=(error as {status?:number})?.status===409||/changed elsewhere|\b409\b/i.test(String(error))
 }
 if(!valid())return 'cancelled';
 const after=await read();
 if(!valid())return 'cancelled';
 if(after&&after.version===written&&written!==before.version&&normalize(after.body)===normalize(next))return 'saved';
 if(after&&contains(after.body))return 'exists';
 return conflict||after&&after.version!==before.version?'conflict':'unknown'
}
