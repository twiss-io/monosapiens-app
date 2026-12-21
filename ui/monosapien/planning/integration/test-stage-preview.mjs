// Rehearse all preview changes in a private temporary directory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {stagePreview} from './stage-preview.mjs';
const tmp=realpathSync(tmpdir());
const root=mkdtempSync(path.join(tmp,'preview-switch-'));
const review=path.join(root,'release-review');
const history=path.join(review,'preview-history');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const names=['Monosapiens-Connected.html','Monosapiens-Remote.html'];
// A previously installed singular title must still roll back intact.
const bytes=version=>names.map(name=>Buffer.from('<title>'+(version===1?'Monosapien':'Monosapiens')+' · Cockpit</title>'+version+' '+name));
const dirs=(dir,files)=>files.forEach((buf,i)=>writeFileSync(path.join(dir,names[i]),buf));
const id=files=>hash(files.map(hash).join(':'));
const stage=(action,opts={})=>stagePreview(root,action,{trusted:[id(bytes(1))],...opts});
const check=version=>bytes(version).forEach((buf,i)=>assert.deepEqual(readFileSync(path.join(root,names[i])),buf));
function build(version){
 const files=bytes(version);dirs(review,files);
 const artifacts=files.map((data,i)=>({artifact:names[i],sha256:hash(data),bytes:data.length}));
 writeFileSync(path.join(review,'package-manifest.json'),JSON.stringify({artifacts}))
}
try{
 mkdirSync(review);dirs(root,bytes(1));build(2);
 const untouched=path.join(root,'unrelated.txt');writeFileSync(untouched,'unchanged');
 assert.equal(stage('--status').managed,true);
 assert.throws(()=>stage('--apply',{trusted:[]}),/Unrecognized/);check(1);
 writeFileSync(path.join(review,names[1]),'corrupt');
 assert.throws(()=>stage('--apply'),/mismatch/);check(1);
 build(2);let count=0;
 assert.throws(()=>stage('--apply',{move:(a,b)=>{if(++count===2)throw Error('interrupted');renameSync(a,b)}}),/interrupted/);
 check(1);assert.equal(stage('--status').pending,false);
 assert.equal(stage('--apply').changed,true);check(2);
 assert.equal(stage('--apply').changed,false);
 assert.equal(stage('--status').backups,1);
 build(3);stage('--apply');check(3);
 assert.equal(stage('--status').backups,2);
 stage('--rollback');check(2);
 const backup=path.join(history,id(bytes(1)),names[0]);writeFileSync(backup,'corrupt');
 assert.throws(()=>stage('--rollback'),/failed verification/);check(2);
 writeFileSync(backup,bytes(1)[0]);
 dirs(root,bytes('local edit'));assert.throws(()=>stage('--rollback'),/edited/);check('local edit');
 dirs(root,bytes(2));
 // A power cut between renames left only the first new page on disk.
 const before=JSON.parse(readFileSync(path.join(history,'current.json')));
 const after={current:id(bytes(3)),stack:[...before.stack,before.current]};
 writeFileSync(path.join(history,'pending.json'),JSON.stringify({before,after}));
 writeFileSync(path.join(root,names[0]),bytes(3)[0]);
 assert.throws(()=>stage('--apply'),/interrupted/);
 stage('--recover');check(2);
 stage('--rollback');check(1);assert.equal(stage('--status').backups,0);
 assert.throws(()=>stage('--rollback'),/No earlier/);
 assert.equal(readFileSync(untouched,'utf8'),'unchanged');
 assert(!existsSync(path.join(history,'pending.json')));
 console.log('PASS Windows staging, repeat apply, two rollbacks, failures, interrupted pair, modified backups and unrelated files')
}finally{
 const target=realpathSync(root);
 if(path.dirname(target)===tmp&&path.basename(target).startsWith('preview-switch-'))rmSync(target,{recursive:true,force:true})
}
