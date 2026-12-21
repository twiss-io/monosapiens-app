// Switch only this PC's two side-by-side preview HTML files. Nothing is sent
// to the relay or restarted. The original HUD, services and vault are separate.
import {createHash,randomUUID} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,readFileSync,renameSync,unlinkSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const names=['Monosapiens-Connected.html','Monosapiens-Remote.html'];
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const id=bytes=>hash(bytes.map(hash).join(':'));
const oldRemote='1e00db10ada3be29065d34d46f155a3f86a9032d8d97b75acf0f8b9596848cd9';
const previous=[
 '955f45ee8828b83444b40ff48d166b550d57f951a238e181734f320d87019382',
 'f456ff682b70f494eef3e7a2b845ddf3ed548fded563fc7cffd4cae24873ea88'
].map(local=>hash(local+':'+oldRemote));
function requireThat(ok,reason){if(!ok)throw Error(reason)}
function folder(p){
 const st=lstatSync(p);
 requireThat(st.isDirectory()&&!st.isSymbolicLink(),'Unexpected folder '+p);
 return p
}
function read(p){
 const st=lstatSync(p);
 requireThat(st.isFile()&&!st.isSymbolicLink()&&st.size>0,'Not a regular file '+p);
 return readFileSync(p)
}
function pair(dir){
 folder(dir);return names.map(name=>read(path.join(dir,name)))
}
function candidate(dir){
 const {artifacts}=JSON.parse(read(path.join(dir,'package-manifest.json')));
 const files=pair(dir);
 files.forEach((bytes,i)=>{
  const record=artifacts.find(a=>a.artifact===names[i]);
  requireThat(record&&record.bytes===bytes.length&&record.sha256===hash(bytes),'Build or manifest mismatch for '+names[i]);
  requireThat(bytes.includes('<title>Monosapiens · Cockpit</title>')&&
   !bytes.includes('View sample')&&!bytes.includes('Sample day')&&!bytes.includes('"showcase":true'),
   'Only a release client can be staged.');
 });
 return files
}
function valid(state){
 const ref=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
 requireThat(state&&ref(state.current)&&Array.isArray(state.stack)&&state.stack.every(ref),'Damaged preview history.');
 return state
}
function replace(file,data,move=renameSync){
 const tmp=file+'.'+randomUUID()+'.tmp';
 writeFileSync(tmp,data,{flag:'wx',mode:0o600});
 try{
  requireThat(hash(read(tmp))===hash(data),'Staged content changed.');
  move(tmp,file)
 }finally{if(existsSync(tmp))unlinkSync(tmp)}
}
export function stagePreview(root,action,{trusted=previous,move=renameSync}={}){
 requireThat(['--status','--apply','--rollback','--recover'].includes(action),'Use --status, --apply, --rollback or --recover.');
 const review=folder(path.join(folder(root),'release-review'));
 const history=path.join(review,'preview-history');
 const stateFile=path.join(history,'current.json'),journal=path.join(history,'pending.json');
 if(existsSync(history))folder(history);
 const current=pair(root);
 const active=id(current);
 const state=existsSync(stateFile)?valid(JSON.parse(read(stateFile))):null;
 const readVersion=key=>{
  const saved=pair(path.join(history,key));
  requireThat(id(saved)===key,'A stored preview failed verification.');
  return saved
 };
 const saveVersion=files=>{
  const key=id(files),dir=path.join(history,key);
  if(!existsSync(dir)){
   mkdirSync(dir,{mode:0o700});
   files.forEach((bytes,i)=>writeFileSync(path.join(dir,names[i]),bytes,{flag:'wx',mode:0o600}))
  }
  readVersion(key)
 };
 const restore=()=>{
  const transaction=JSON.parse(read(journal));
  const from=valid(transaction.before),to=valid(transaction.after);
  const a=readVersion(from.current),b=readVersion(to.current);
  const saved=existsSync(stateFile)?valid(JSON.parse(read(stateFile))):from;
  requireThat([from.current,to.current].includes(saved.current),'Unknown update state. No files were replaced.');
  const chosen=saved.current===from.current?a:b;
  const actual=pair(root);
  actual.forEach((file,i)=>requireThat(file.equals(a[i])||file.equals(b[i]),'Unexpected changes. Kept all files for review.'));
  actual.forEach((file,i)=>{if(!file.equals(chosen[i]))replace(path.join(root,names[i]),chosen[i])});
  requireThat(id(pair(root))===saved.current,'Preview recovery incomplete.');
  unlinkSync(journal);
  return saved.current
 };
 if(action==='--recover'){
  requireThat(existsSync(journal),'No interrupted change to recover.');
  return {recovered:restore()}
 }
 const next=action==='--rollback'?null:candidate(review);
 if(action==='--status')return {active,candidate:id(next),matches:active===id(next),
  managed:state?state.current===active:trusted.includes(active),backups:state?.stack.length||0,pending:existsSync(journal)};
 requireThat(!existsSync(journal),'A change is active. Use --recover only after an interrupted update.');
 const before=state||{current:active,stack:[]};
 requireThat(before.current===active,'The active files were edited since staging. Nothing was changed.');
 if(next&&id(next)===active)return {active,changed:false};
 requireThat(state||trusted.includes(active),'Unrecognized starting versions. Review the installed previews first.');
 if(!next)requireThat(before.stack.length,'No earlier preview has been backed up.');
 const desired=next||readVersion(before.stack.at(-1));
 const after={current:id(desired),stack:next?[...before.stack,active]:before.stack.slice(0,-1)};
 if(!existsSync(history))mkdirSync(history,{mode:0o700});
 folder(history);
 saveVersion(current);saveVersion(desired);
 writeFileSync(journal,JSON.stringify({before,after}),{flag:'wx',mode:0o600});
 try{
  requireThat(id(pair(root))===active,'The active previews changed while preparing the update.');
  for(const [i,bytes] of desired.entries()){
   if(bytes.equals(current[i]))continue;
   const target=path.join(root,names[i]);
   requireThat(read(target).equals(current[i]),'Unexpected edit while staging.');
   replace(target,bytes,move)
  }
  requireThat(id(pair(root))===after.current,'Preview verification failed.');
  replace(stateFile,JSON.stringify(after)+'\n')
 }catch(err){
  restore();
  throw err
 }
 unlinkSync(journal);
 return {active:after.current,previous:active,changed:true,backups:after.stack.length}
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 requireThat(process.argv.length<=3,'Use one preview operation at a time.');
 const root=fileURLToPath(new URL('../',import.meta.url));
 console.log(JSON.stringify(stagePreview(root,process.argv[2]||'--status'),null,2))
}
