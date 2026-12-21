// Everything lives under a new temporary folder, including the fake Mac home.
// No launcher, network, credentials, live cockpit or real vault is used.
import assert from 'node:assert/strict';
import {spawnSync,execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {unzipSync} from '../../cockpit/node_modules/three/examples/jsm/libs/fflate.module.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const p=(...files)=>path.join(root,...files);
const temp=realpathSync(tmpdir());
const sandbox=mkdtempSync(path.join(temp,'monosapien installer '));
const file=(...names)=>path.join(sandbox,...names);
const save=(name,data)=>{mkdirSync(path.dirname(name),{recursive:true});writeFileSync(name,data)};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const same=(name,bytes)=>assert.equal(hash(readFileSync(name)),hash(bytes),path.relative(sandbox,name));
const app='server/hud/cockpit/index.html',installer='Open-Cockpit.command',restore='Restore-Cockpit.command';
const release='Monosapien-Cockpit.zip';
const bash=process.platform==='win32'?path.join(process.env.ProgramFiles,'Git','bin','bash.exe'):'/bin/bash';
function runBuild(folder,tz){
 const log=execFileSync(process.execPath,[p('planning/integration/package.mjs'),'--release-dir='+folder],
  {env:{...process.env,TZ:tz},encoding:'utf8',windowsHide:true});
 assert.match(log,/Monosapien-Cockpit\.zip [a-f0-9]{64}/);
 const manifest=JSON.parse(readFileSync(path.join(folder,'package-manifest.json')));
 for(const {artifact,bytes,sha256} of manifest.artifacts){
  const content=readFileSync(path.join(folder,artifact));
  assert.equal(content.length,bytes);assert.equal(hash(content),sha256)
 }
 for(const required of ['cockpit/package-lock.json','cockpit/public/figure/F-home.png','planning/day/build.mjs',
  'planning/day/connected.ts','planning/day/scan/worker.js','planning/day/scan/pack.json','planning/integration/Open-Cockpit.command'])
  assert.equal(manifest.inputs[required],hash(readFileSync(p(required))),required);
 return manifest
}
function testPermissions(bytes){
 const end=bytes.length-22;
 assert.equal(bytes.readUInt32LE(end),0x06054b50);
 let i=bytes.readUInt32LE(end+16);
 for(let count=bytes.readUInt16LE(end+10);count>0;count--){
  assert.equal(bytes.readUInt32LE(i),0x02014b50);
  const len=bytes.readUInt16LE(i+28),name=bytes.subarray(i+46,i+46+len).toString();
  assert.equal(bytes[i+5],3,'Unix attributes');
  assert.equal(bytes.readUInt32LE(i+38)>>>16,name.endsWith('.command')?0o100755:0o100644,name);
  i+=46+len+bytes.readUInt16LE(i+30)+bytes.readUInt16LE(i+32)
 }
}
try{
 const first=runBuild(file('build a'),'America/New_York');
 const second=runBuild(file('build b'),'Asia/Singapore');
 assert.deepEqual(first,second,'Source changed during build or non-deterministic package');
 console.log('PASS identical connected, remote and ZIP digests in two builds and time zones,',Object.keys(first.inputs).length,'inputs');
 const archive=readFileSync(file('build a',release));
 testPermissions(archive);
 const zip=unzipSync(archive);
 assert.deepEqual(Object.keys(zip),[app,installer,restore,'INSTALL.md']);
 same(file('build a','Monosapiens-Connected.html'),zip[app]);
 console.log('PASS exact reviewed HTML, four ZIP entries, Mac executable modes');
 const cli=(args,env={})=>{
  const res=spawnSync(bash,['--noprofile','--norc',...args],
   {cwd:sandbox,encoding:'utf8',windowsHide:true,timeout:40000,env:{
    ...process.env,BASH_ENV:'',ENV:'',HOME:file('test home'),TEST_HTTP_STATUS:'401',...env}});
  if(res.error)throw res.error;
  return res
 };
 for(const name of [installer,restore]){
  save(file(name),zip[name]);
  const res=cli(['-n',name]);assert.equal(res.status,0,res.stderr);
 }
 const current=Buffer.from(zip[app]);
 // Only the disposable copy gets a simulated platform and a loopback response.
 // A required marker file and an absolute test home guard against a wrong cwd.
 const sim=(name,pageData=current)=>{
  let shell=Buffer.from(zip[name]).toString('utf8');
  assert.match(shell,/\[\[ "\$\(uname -s\)" == Darwin && \$EUID != 0 \]\]/);
  shell=shell.replace(/^\[\[ "\$\(uname -s\)".*$/m,
    '[[ -f "$PWD/.test-sandbox" && -d "$PWD/test home" ]] || exit 72\nHOME="$PWD/test home"')
   .replace(/local_status\(\) \{[\s\S]+?\n\}/,'local_status() { if [[ "$1" == --head ]]; then printf 200; else printf "%s" "$TEST_HTTP_STATUS"; fi; }')
   .replaceAll(hash(current),hash(pageData));
  if(process.platform!=='darwin')shell=shell.replace('umask 077','umask 077\nshasum() { sha256sum; }');
  assert(!shell.includes('/usr/bin/curl'));
  assert(shell.includes('HOME="$PWD/test home"'));
  save(file('test-'+name),shell)
 };
 const run=(command,ok,match,env)=>{
  const r=cli(['test-'+command],env);
  assert.equal(r.status===0,ok,(r.stdout+r.stderr).trim());
  assert.match(r.stdout+r.stderr,match)
 };
 const base='test home/.monosapiens/',hud=base+'app/server/hud/',page=file(hud,'cockpit/index.html');
 const setup=()=>{sim(installer);sim(restore);save(file(app),current)};
 save(file('.test-sandbox'),'temporary');setup();
 save(file(base,'app/server/server.py'),'fake server');
 save(file(hud,'index.html'),'original UI');
 save(file(hud,'cockpit/unrelated.txt'),'untouched');
 run(installer,false,/accepted a request/,{TEST_HTTP_STATUS:'200'});
 run(installer,false,/local API is offline/,{TEST_HTTP_STATUS:'000'});
 assert(!existsSync(page));
 save(file(app),'damaged');
 run(installer,false,/bundled page failed/);assert(!existsSync(page));
 setup();
 run(installer,true,/Installed the cockpit/);same(page,current);
 run(installer,true,/already installed/);same(page,current);
 const next=Buffer.concat([current,Buffer.from('\n<!-- temporary fixture revision -->')]);
 sim(installer,next);sim(restore,next);save(file(app),next);
 run(installer,true,/Installed the cockpit/);same(page,next);
 const saved=file(base,'cockpit-versions',hash(current)+'.html');
 same(saved,current);save(saved,'damaged archive');
 run(restore,false,/saved version failed/);same(page,next);
 save(saved,current);
 run(restore,true,/Restored the previous/,{TEST_HTTP_STATUS:'000'});same(page,current);
 run(restore,false,/differs from this package/);same(page,current);
 setup();
 run(restore,true,/Removed the added/);assert(!existsSync(page));
 same(file(hud,'index.html'),'original UI');same(file(hud,'cockpit/unrelated.txt'),'untouched');
 console.log('PASS API preflight, corrupt package, fresh installation, repeated installation, upgrade, corrupt backup, offline rollback, first-install removal');
 save(page,'independent custom page');
 run(installer,false,/unrecognized or edited/);same(page,'independent custom page');
 run(restore,false,/differs from this package/);same(page,'independent custom page');
 console.log('PASS unrecognized pages, changed pages, original UI and unrelated files preserved');
 // Use only the previously saved release archive, never the mounted HTML.
 const prior=p('planning/release-review/windows-before-20261221.html');
 if(existsSync(prior)){
  const previous=readFileSync(prior);
  assert.equal(hash(previous),'955f45ee8828b83444b40ff48d166b550d57f951a238e181734f320d87019382');
  save(page,previous);
  // An older branch cannot silently overwrite a previous restore receipt.
  run(installer,false,/different history/);same(page,previous);
  const fromLegacy=Buffer.concat([current,Buffer.from('\n<!-- temporary legacy-upgrade fixture -->')]);
  sim(installer,fromLegacy);sim(restore,fromLegacy);save(file(app),fromLegacy);
  run(installer,true,/Installed the cockpit/);same(page,fromLegacy);
  run(restore,true,/Restored the previous/);same(page,previous);
  same(file(hud,'index.html'),'original UI');same(file(hud,'cockpit/unrelated.txt'),'untouched');
  console.log('PASS upgrade from the verified December package, restore original bytes, preserve previous branch')
 }else console.log('SKIP no December archive available on this checkout');
}finally{
 const checked=realpathSync(sandbox);
 if(path.dirname(checked)===temp&&path.basename(checked).startsWith('monosapien installer '))
  rmSync(checked,{recursive:true,force:true})
}
