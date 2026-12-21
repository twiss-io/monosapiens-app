import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdirSync, readFileSync, writeFileSync, renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('.',import.meta.url));
const plan = path.join(root,'planning');
const review = path.join(plan,'release-review');
execFileSync(process.execPath,['planning/integration/package.mjs'],{cwd:root,stdio:'inherit'});
const {artifacts} = JSON.parse(readFileSync(path.join(review,'package-manifest.json'),'utf8'));
const clients = ['Connected','Remote'].map(kind=>{
  const name = 'Monosapiens-'+kind+'.html';
  const content = readFileSync(path.join(review,name));
  if(createHash('sha256').update(content).digest('hex')!==artifacts.find(a=>a.artifact===name)?.sha256)
    throw Error('Unexpected client checksum for '+name);
  return {name,content};
});
function stage(file,bytes){
  const temp = file+'.'+process.pid+'.tmp';
  writeFileSync(temp,bytes,{flag:'wx'});
  renameSync(temp,file);
}
const hud = path.resolve(root,'../../server/hud/cockpit');
mkdirSync(hud,{recursive:true});
stage(path.join(hud,'index.html'),clients[0].content);
for(const client of clients)stage(path.join(plan,client.name),client.content);
