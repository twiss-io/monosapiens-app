type Options = {
 api: (path:string, method?:'GET'|'PUT', payload?:object,signal?:AbortSignal)=>Promise<unknown>;
 initial: ()=>string;
 localOnly: ()=>boolean;
 applied: (alias:string)=>void;
};

const profilePath='/api/vault/doc/profile';
const object=(value:unknown):value is Record<string,unknown>=>
 typeof value==='object'&&value!==null&&!Array.isArray(value);

export function makeFirstProfile({api,initial,localOnly,applied}:Options){
 let saving=false;

 async function rename(before:string,alias:string){
  const doc=await api(profilePath,'GET');
  if(!object(doc)||!object(doc.meta)||typeof doc.body!=='string'||
     typeof doc.version!=='string'||!doc.version||doc.ok===false){
   throw Error('I couldn’t check your profile. Try again.');
  }
  const stored=doc.meta.alias??'';
  if(typeof stored!=='string')throw Error('Check your name in My profile before continuing.');
  // The life snapshot removes surrounding quotes from frontmatter values.
  const current=stored.trim().replace(/^['"]+|['"]+$/g,'');
  if(current===alias)return;
  if(current!==before||localOnly())throw Error('Your profile changed elsewhere. Reload to see the latest name.');

  // The native endpoint merges only the supplied metadata keys. Pass the
  // untouched body and the same read's version. Never retry a 409 automatically.
  let result:unknown;
  try{
   result=await api(profilePath,'PUT',{version:doc.version,body:doc.body,meta:{alias}},AbortSignal.timeout(18000));
  }catch{
   // A dropped confirmation may follow a successful update. Never repeat
   // the write on timeout. Check the stored name before leaving this step.
  }
  if(object(result)&&result.ok!==false&&typeof result.version==='string'&&result.version)return;
  const check=await api(profilePath,'GET').catch(()=>null);
  if(object(check)&&check.ok!==false&&object(check.meta)&&check.meta.alias===alias)return;
  throw Error('I couldn’t confirm your name. Your entry is still here. Check your connection and try again.');
 }

 async function save(alias:string,spoken:boolean):Promise<void>{
  if(saving)throw Error('Already saving your preferences.');
  const name=alias.trim(),before=initial().trim();
  if(!name||/[\p{Cc}\u2028\u2029]/u.test(name))throw Error('Enter your name on one line.');
  if(/^['"]|['"]$|^\[.*\]$/.test(name))throw Error('Enter your name without surrounding quotes or brackets.');
  saving=true;
  try{
   if(!localOnly()&&name!==before)await rename(before,name);
   applied(name);
   try{
    localStorage.setItem('ms.interaction.speak',spoken?'on':'off');
   }catch{
    throw Error('This browser couldn’t remember your reply preference. Choose it before speaking.');
   }
  }finally{saving=false}
 }

 return {save};
}
