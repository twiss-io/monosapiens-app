// Compare the server's indexes in memory. A change during a turn can also
// come from a second client. It is never a receipt for an agent action.
const sources = [
 ['entities','/api/entities','Pillars'],
 ['people','/api/vault/people','People'],
 ['notes','/api/vault/notes','Notes'],
 ['tasks','/api/vault/tasks','Tasks']
] as const;
type Source=typeof sources[number][0];
type Row={kind:Source, value:any, version:string};
type Index=Map<string,Row>;
type Snapshot=(Index|null)[];

function index(kind:Source,rows:any[]):Index {
 const result:Index=new Map();
 const counts=new Map<string,number>();
 for(const v of rows){
  if(v.id==null)continue;
  let key=String(v.id);
  let version:string;
  switch(kind){
   case 'entities':
    key=JSON.stringify([v.type,v.id]);
    version=JSON.stringify([v.name,v.pillars,v.unconfirmed,v.why,v.links]);
    break;
   case 'people':version=JSON.stringify([v.version,v.name]);break;
   case 'notes':version=JSON.stringify([v.updated,v.title]);break;
   case 'tasks':{
    // Line numbers move when a new task is inserted.
    const count=counts.get(v.text)||0;
    counts.set(v.text,count+1);
    key=JSON.stringify([v.text,count]);
    version=JSON.stringify([v.done,v.star,v.project,v.tags]);break;
   }
  }
  result.set(key,{kind,value:v,version});
 }
 return result
}

export function vaultChanges(api:(path:string)=>Promise<any>){
 let before:Snapshot|null=null, generation=0;
 function reset(){before=null;generation++}
 async function snapshot(limit?:number):Promise<Snapshot>{
  const results:Snapshot=sources.map(()=>null);
  const scans=sources.map(async ([key,path],n)=>{
   try{
    const data=await api(path);
    if(Array.isArray(data[key]))results[n]=index(key,data[key]);
   }catch{/* A missing index must never make all of its records look new. */}
  });
  const all=Promise.all(scans);
  if(limit)await Promise.race([all,new Promise(resolve=>setTimeout(resolve,limit))]);
  else await all;
  return results.slice()
 }
 async function begin(budget=(window as any).trialFetch?7000:1500){
  reset();
  const id=generation,baseline=await snapshot(budget);
  if(id===generation)before=baseline
 }
 function freeze(){
  // Discard a slow voice baseline if the microphone was stopped immediately.
  generation++
 }
 async function compare(){
  const base=before,current=await snapshot(),missing:string[]=[];
  const rows:(Row & {label:string})[]=[];
  current.forEach((latest,n)=>{
   const initial=base?.[n];
   if(!latest||!initial){missing.push(sources[n][2]);return}
   for(const [id,row] of latest){
    const previous=initial.get(id);
    if(previous?.version===row.version)continue;
    const label=previous?'Updated':row.kind==='tasks'?'New or renamed':'New';
    rows.push({...row,label})
   }
  });
  return {rows,missing}
 }
 return {begin,freeze,reset,compare}
}
