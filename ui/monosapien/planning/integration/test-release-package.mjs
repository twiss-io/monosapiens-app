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
const lane='server/hud/cockpit/memory-lane.html',lanePin='app/memory-lane.sha256';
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
  'planning/day/connected.ts','planning/day/scan/worker.js','planning/day/scan/pack.json','planning/integration/Open-Cockpit.command',
  '../../'+lane,'../../'+lanePin])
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
 assert.deepEqual(Object.keys(zip),[app,lane,installer,restore,'INSTALL.md']);
 same(file('build a','Monosapiens-Connected.html'),zip[app]);
 same(p('../..',lane),zip[lane]);
 console.log('PASS exact reviewed cockpit and Memory Lane, five ZIP entries, Mac executable modes');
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
 const room=Buffer.from(zip[lane]);
 // Only the disposable copy gets a simulated platform and a loopback response.
 // A required marker file and an absolute test home guard against a wrong cwd.
 function simulateMac(source){
  let shell=source.replaceAll('\r\n','\n');
  assert.match(shell,/\[\[ "\$\(uname -s\)" == Darwin && \$EUID != 0 \]\]/);
  shell=shell.replace(/^\[\[ "\$\(uname -s\)".*$/m,
    '[[ -f "$PWD/.test-sandbox" && -d "$PWD/test home" ]] || exit 72\nHOME="$PWD/test home"')
   .replace(/local_status\(\) \{[\s\S]+?\n\}/,'local_status() { if [[ "$1" == --head ]]; then printf 200; else printf "%s" "$TEST_HTTP_STATUS"; fi; }');
  if(process.platform!=='darwin')shell=shell.replace('umask 077','umask 077\nshasum() { sha256sum; }');
  assert(!shell.includes('/usr/bin/curl'));
  assert(shell.includes('HOME="$PWD/test home"'));
  return shell
 }
 const sim=(name,pageData=current,roomData=room)=>{
  const shell=simulateMac(Buffer.from(zip[name]).toString('utf8'));
  save(file('test-'+name),shell.replaceAll(hash(current),hash(pageData)).replaceAll(hash(room),hash(roomData)))
 };
 const run=(command,ok,match,env)=>{
  const r=cli(['test-'+command],env);
  assert.equal(r.status===0,ok,(r.stdout+r.stderr).trim());
  assert.match(r.stdout+r.stderr,match)
 };
 const base='test home/.monosapiens/',hud=base+'app/server/hud/',page=file(hud,'cockpit/index.html');
 const roomPage=file(base,'app',lane);
 const setup=()=>{sim(installer);sim(restore);save(file(app),current);save(file(lane),room)};
 save(file('.test-sandbox'),'temporary');setup();
 save(file(base,'app/server/server.py'),'fake server');
 save(file(hud,'index.html'),'original UI');
 save(file(hud,'cockpit/unrelated.txt'),'untouched');
 run(installer,false,/accepted a request/,{TEST_HTTP_STATUS:'200'});
 run(installer,false,/local API is offline/,{TEST_HTTP_STATUS:'000'});
 assert(!existsSync(page));
 save(file(app),'damaged');
 run(installer,false,/bundled page failed/);assert(!existsSync(page));
 save(file(app),current);save(file(lane),'damaged');
 run(installer,false,/bundled Memory Lane failed/);assert(!existsSync(page));assert(!existsSync(roomPage));
 setup();
 run(installer,true,/Installed the cockpit/);same(page,current);same(roomPage,room);
 run(installer,true,/already installed/);same(page,current);
 save(roomPage,'local edits');
 run(installer,false,/edited Memory Lane/);same(roomPage,'local edits');same(page,current);
 run(restore,false,/Memory Lane differs/);same(roomPage,'local edits');same(page,current);
 save(roomPage,room);
 const next=Buffer.concat([current,Buffer.from('\n<!-- temporary fixture revision -->')]);
 const nextRoom=Buffer.concat([room,Buffer.from('\n<!-- temporary room revision -->')]);
 sim(installer,next,nextRoom);sim(restore,next,nextRoom);save(file(app),next);save(file(lane),nextRoom);
 run(installer,true,/Installed the cockpit/);same(page,next);same(roomPage,nextRoom);
 const savedRoom=file(base,'cockpit-versions',hash(room)+'.html');
 same(savedRoom,room);save(savedRoom,'damaged room');
 run(restore,false,/saved version failed/);same(page,next);same(roomPage,nextRoom);
 save(savedRoom,room);
 const saved=file(base,'cockpit-versions',hash(current)+'.html');
 same(saved,current);save(saved,'damaged archive');
 run(restore,false,/saved version failed/);same(page,next);
 save(saved,current);
 run(restore,true,/Restored the previous/,{TEST_HTTP_STATUS:'000'});same(page,current);same(roomPage,room);
 run(restore,false,/differs from this package/);same(page,current);
 setup();
 run(restore,true,/Removed the added/);assert(!existsSync(page));assert(!existsSync(roomPage));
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

 // A real, disposable Git repository tests the separate Update Dashboard
 // launcher. The optional argument names a read-only history source for
 // the original setup page, never the checkout to update.
 const gitEnv=Object.fromEntries(Object.entries(process.env).filter(([key])=>!/^GIT_/i.test(key)));
 Object.assign(gitEnv,{HOME:file('test home'),GIT_CONFIG_NOSYSTEM:'1',GIT_CONFIG_GLOBAL:file('empty.gitconfig'),
  GIT_NO_LAZY_FETCH:'1',GIT_ALLOW_PROTOCOL:'',GIT_TERMINAL_PROMPT:'0',GIT_OPTIONAL_LOCKS:'0'});
 const repo=file('checkout with spaces'),wrapper='app/Update Dashboard.command';
 const history=process.argv[2]||p('../..');
 const sha38='33ad2fc13932519badf5370bb1e15d19a18ee6956be7facf2574640687c9578a';
 const source=readFileSync(p('planning/integration',installer),'utf8');
 assert(source.includes("previous_setup='"+sha38+"'"),'Missing 38a0490 recognition');
 let previous=Buffer.from('<html>synthetic first setup</html>');
 if(process.argv[2]||existsSync(path.join(history,'.git'))){
  const old=spawnSync('git',['-C',history,'cat-file','blob','38a0490:'+app],
   {cwd:sandbox,env:gitEnv,windowsHide:true,maxBuffer:24*1024*1024,timeout:20000});
  if(process.argv[2])assert.equal(old.status,0,old.stderr?.toString());
  if(old.status===0){
   previous=old.stdout;assert.equal(hash(previous),sha38);
   console.log('PASS 38a0490 Git blob matches the recognized previous Setup.app page')
  }
 }
 if(hash(previous)!==sha38)console.log('SKIP 38a0490 blob unavailable. Exercising the receipt-free upgrade with synthetic bytes.');
 const launcher=[p('planning/installer-review',wrapper),p('../..',wrapper)].find(existsSync);
 assert(launcher,'Missing checkout dashboard launcher');
 const entry=readFileSync(launcher,'utf8').replaceAll('\r\n','\n')
  .replace(/^  open '(http:\/\/localhost:8765\/hud\/cockpit\/\?tour=all)'$/m,"  printf 'TEST-OPEN %s\\n' '$1'");
 assert(entry.includes('TEST-OPEN')&&!/\bopen\s+['"]/.test(entry),'Browser launch must be simulated');
 const checkoutInstaller=simulateMac(source).replace(sha38,hash(previous))
  // Git for Windows has its Git executable outside the Mac system PATH.
  .replace('umask 077',process.platform==='win32'?'umask 077\nexport PATH=/ucrt64/bin:/mingw64/bin:/cmd:$PATH':'umask 077');
 const fixture=(...names)=>path.join(repo,...names);
 const installed=fixture('test home/.monosapiens/app',app);
 const installedRoom=fixture('test home/.monosapiens/app',lane);
 const historyDir=fixture('test home/.monosapiens/cockpit-versions');
 save(fixture('.test-sandbox'),'temporary');
 save(fixture(wrapper),entry);
 save(fixture('ui/monosapien/planning/integration',installer),checkoutInstaller);
 save(fixture(app),current);
 save(fixture(lane),room);
 save(fixture('test home/.monosapiens/app/server/server.py'),'fake server');
 save(fixture('test home/.monosapiens/app/server/hud/index.html'),'original UI');
 save(installed,previous);
 const git=(...args)=>execFileSync('git',['-c','core.autocrlf=false','-c','core.hooksPath=no-hooks',...args],
  {cwd:repo,env:gitEnv,windowsHide:true,timeout:20000});
 git('init','-q','--template=');
 git('add','--',app,lane,wrapper,'ui/monosapien/planning/integration/'+installer);
 git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Offline dashboard fixture');
 const launch=(args,ok,match,status='401',folder=repo)=>{
  const result=spawnSync(bash,['--noprofile','--norc',path.relative(sandbox,path.join(folder,wrapper)).replaceAll('\\','/'),...args],{
   cwd:sandbox,env:{...gitEnv,BASH_ENV:'',ENV:'',TEST_HTTP_STATUS:status},windowsHide:true,encoding:'utf8',timeout:40000});
  if(result.error)throw result.error;
  const log=result.stdout+result.stderr;
  assert.equal(result.status===0,ok,log);assert.match(log,match);
  assert.equal(log.includes('TEST-OPEN '),ok&&!args.length,log);
  if(ok&&!args.length)assert(log.includes('TEST-OPEN http://localhost:8765/hud/cockpit/?tour=all'),log)
 };
 launch(['--unknown'],false,/Use --restore/);
 launch([],false,/accepted a request/,'200');same(installed,previous);
 save(fixture(app),'uncommitted dashboard');
 // Even an edited matching pin cannot replace the Git HEAD check.
 save(fixture('app/dashboard.sha256'),hash('uncommitted dashboard')+'\n');
 launch([],false,/differs from the checked-in build/);same(installed,previous);
 assert(!existsSync(historyDir));
 save(fixture(app),current);
 save(fixture(lane),'uncommitted Memory Lane');
 launch([],false,/Memory Lane differs from the checked-in build/);same(installed,previous);
 save(fixture(lane),room);
 launch([],true,/Installed the cockpit/);same(installed,current);same(installedRoom,room);
 same(path.join(historyDir,hash(previous)+'.html'),previous);
 assert.equal(readFileSync(path.join(historyDir,hash(current)+'.previous'),'utf8').trim(),hash(previous));
 launch([],true,/already installed/);same(installed,current);
 save(installed,'local edits');
 launch([],false,/unrecognized or edited/);launch(['--restore'],false,/differs from this package/);
 same(installed,'local edits');
 save(installed,current);
 launch(['--restore'],true,/Restored the previous/,'000');same(installed,previous);assert(!existsSync(installedRoom));
 same(fixture('test home/.monosapiens/app/server/hud/index.html'),'original UI');
 console.log('PASS real Git checkout launcher, receipt-free setup upgrade, edit guards, repeated update and offline restore');

 // Simulate an extracted source ZIP with the actual, checked-in client.
 // No Git metadata or developer tools are available to the installer.
 const unpacked=file('GitHub ZIP with spaces'),inZip=(...parts)=>path.join(unpacked,...parts);
 const pin='app/dashboard.sha256',checkedIn=readFileSync(p('../..',app));
 const digest=readFileSync(p('../..',pin),'utf8').trim();
 assert.equal(hash(checkedIn),digest,'Refresh app/dashboard.sha256 after rebuilding the checked-in client');
 const shaFe='1596e43e846a71457e5349232c70375681be88a620e44c33e5f35b56f353d974';
 assert(source.includes(shaFe),'Missing fe11a2c recognition');
 const shaC925='a0c76e6e291275d14ef52cb380d73769bfdfc854c884eca4bbb6034d8c1bb42d';
 assert(source.includes(shaC925),'Missing c9252df recognition');
 let priorSetup=Buffer.from('<html>prior Setup installation</html>');
 if(process.argv[2]||existsSync(path.join(history,'.git'))){
  const old=spawnSync('git',['-C',history,'cat-file','blob','c9252df:'+app],
   {cwd:sandbox,env:gitEnv,windowsHide:true,maxBuffer:24*1024*1024,timeout:20000});
  if(old.status===0){priorSetup=old.stdout;assert.equal(hash(priorSetup),shaC925)}
 }
 const zipPage=inZip('test home/.monosapiens/app',app);
 const zipRoom=inZip('test home/.monosapiens/app',lane);
 const runZip=(args,ok,match,status)=>launch(args,ok,match,status,unpacked);
 save(inZip('.test-sandbox'),'temporary');save(inZip(wrapper),entry);
 save(inZip('ui/monosapien/planning/integration',installer),checkoutInstaller
  .replace(shaC925,hash(priorSetup)).replace('umask 077','umask 077\ngit() { exit 75; }'));
 save(inZip('test home/.monosapiens/app/server/server.py'),'fake server');
 save(inZip('test home/.monosapiens/app/server/hud/index.html'),'original UI');
 save(inZip(app),checkedIn);save(zipPage,priorSetup);
 runZip([],false,/Extract the complete source ZIP/);
 save(inZip(pin),'bad pin');runZip([],false,/does not match this source ZIP/);
 save(inZip(pin),digest+'\n');save(inZip(app),'edited package');
 runZip([],false,/does not match this source ZIP/);same(zipPage,priorSetup);
 save(inZip(app),checkedIn);save(inZip(lanePin),readFileSync(p('../..',lanePin)));
 save(inZip(lane),'modified room');runZip([],false,/Memory Lane does not match this source ZIP/);same(zipPage,priorSetup);
 save(inZip(lane),room);runZip([],false,/local API is offline/,'000');
 save(zipPage,'custom dashboard');runZip([],false,/unrecognized or edited/);same(zipPage,'custom dashboard');
 save(zipPage,priorSetup);runZip([],true,/Installed the cockpit/);same(zipPage,checkedIn);same(zipRoom,room);
 runZip([],true,/already installed/);
 runZip(['--restore'],true,/Restored the previous/,'000');same(zipPage,priorSetup);assert(!existsSync(zipRoom));
 console.log('PASS source ZIP launcher without Git, pinned bytes, setup upgrade, custom edits, tour URL and offline restore');

 // Exercise the root updater with a simulated installed Python and browser.
 // The worker's consent, backup and recovery are covered by test_pair_phone.py.
 const full='Update Monosapiens.command';
 const combined=readFileSync(p('../..',full),'utf8').replaceAll('\r\n','\n')
  .replace(/^\[\[ "\$\(uname -s\)".*$/m,'[[ -f .test-sandbox ]] || exit 72')
  .replace(/^python=.*$/m,'python=/bin/bash')
  .replace(/^"\$python" -I -B -X utf8 install\/pair_phone.py --voice$/m,
    'printf "TEST-WORKER\\n"\n(exit "$TEST_RESULT")')
  .replace(/^open '(http:\/\/localhost:8765\/hud\/cockpit\/)'$/m,"printf 'TEST-OPEN %s\\n' '$1'");
 assert(combined.includes('TEST-WORKER')&&combined.includes('TEST-OPEN')&&!combined.includes('$HOME')&&!/^open /m.test(combined));
 const inputs=combined.split('files=(')[1].split(')')[0].split(/\s+/);
 const service=['server/vault_api.py','server/entities.py','server/pages_api.py','server/server.py'];
 assert.deepEqual(inputs,['install/pair_phone.py','server/mac_actions.py','server/mac_pairing.py',
  ...service,'server/requirements.txt',lane,app],'Both Git and archive checks must cover all update inputs');
 const fullManifest=folder=>save(path.join(folder,'app/update.sha256'),inputs.map(input=>
  hash(readFileSync(path.join(folder,input)))+'  '+input+'\n').join(''));
 const rootLaunch=(folder,status,run,opens)=>{
  const result=spawnSync(bash,['--noprofile','--norc',path.relative(sandbox,path.join(folder,full)).replaceAll('\\','/')],{
   cwd:sandbox,env:{...gitEnv,BASH_ENV:'',ENV:'',TEST_RESULT:String(status)},windowsHide:true,encoding:'utf8',timeout:40000});
  if(result.error)throw result.error;
  const log=result.stdout+result.stderr;
  assert.equal(result.status===0,opens,log);
  assert.equal(log.includes('TEST-WORKER'),run,log);
  assert.equal(log.split('TEST-OPEN http://localhost:8765/hud/cockpit/').length,opens?2:1,log)
 };
 for(const folder of [unpacked,repo]){
  let shell=combined;
  if(process.platform==='win32')shell=shell.replace('set -eu','set -eu\nshasum() { shift 2; sha256sum "$@" | sed "s/ [*]/  /"; }')
   .replace('PATH=/usr/bin','PATH=/ucrt64/bin:/mingw64/bin:/cmd:/usr/bin');
  if(folder===unpacked)shell=shell.replace('set -eu','set -eu\ngit() { exit 74; }');
  save(path.join(folder,full),shell);
  for(const input of inputs)save(path.join(folder,input),readFileSync(p('../..',input)));
  if(folder===repo){
   git('add','--',...inputs,full);
   git('-c','user.name=Fixture','-c','user.email=fixture@example.invalid','commit','-qm','Isolated combined installer fixture')
  }else{
   rootLaunch(folder,0,false,false);
   save(inZip('app/update.sha256'),readFileSync(p('../../app/update.sha256')))
  }
  rootLaunch(folder,0,true,true);
  rootLaunch(folder,2,true,false);
  for(const input of [...service,lane]){
   const original=readFileSync(path.join(folder,input));
   save(path.join(folder,input),'local edits');
   if(folder===repo)fullManifest(folder); // A matching manifest cannot mask an edited checkout.
   rootLaunch(folder,0,false,false);
   save(path.join(folder,input),original)
  }
 }
 console.log('PASS combined Git and ZIP launcher, service and room edit guards, cancelled update and launch to Overview');

}finally{
 const checked=realpathSync(sandbox);
 if(path.dirname(checked)===temp&&path.basename(checked).startsWith('monosapien installer '))
  rmSync(checked,{recursive:true,force:true})
}
