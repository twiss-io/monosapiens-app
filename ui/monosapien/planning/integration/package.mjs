// Build isolated release artifacts only. The installed client, relay and old package
// remain unchanged, even if compilation or integrity checks fail.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync,mkdtempSync,readFileSync,realpathSync,renameSync,rmSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {zipSync,strToU8,unzipSync} from '../../cockpit/node_modules/three/examples/jsm/libs/fflate.module.js';

const workspace=fileURLToPath(new URL('../../',import.meta.url));
const source=name=>path.join(workspace,name);
const digest=data=>createHash('sha256').update(data).digest('hex');
const args=process.argv.slice(2);
const custom=args[0]?.startsWith('--release-dir=')?args[0].slice('--release-dir='.length):'';
if(args.length&&(!path.isAbsolute(custom)||args.length!==1))throw Error('Use package.mjs [--release-dir=<absolute staging folder>].');
const folder=custom||source('planning/release-review');
mkdirSync(folder,{recursive:true});
const dest=realpathSync(folder);
if(lstatSync(folder).isSymbolicLink()||!path.relative(realpathSync(source('planning')),dest))
 throw Error('Choose a release folder separate from installed files.');
const stage=mkdtempSync(path.join(dest,'.package-'));
const clientName='Monosapiens-Connected.html';
const remoteName='Monosapiens-Remote.html';
const lanePath='server/hud/cockpit/memory-lane.html';
const zipName='Monosapien-Cockpit.zip';
const manifestName='package-manifest.json';
const output=file=>path.join(stage,file);
const inventory={};
function track(name,sha){
 if(Object.hasOwn(inventory,name))assert.equal(inventory[name],sha,'Source changed while building '+name);
 inventory[name]=sha;
}
function input(name){
 const bytes=readFileSync(source(name));
 track(name,digest(bytes));
 return bytes.toString('utf8').replaceAll('\r\n','\n')
}
function build(name,extra){
 execFileSync(process.execPath,[source('planning/day/build.mjs'),'--connected','--release',
  '--record-inputs','--release-dir='+stage,...extra],{stdio:'inherit'});
 const inputs=JSON.parse(readFileSync(output(name.replace('.html','.inputs.json')),'utf8'));
 for(const [file,sha] of Object.entries(inputs))track(file,sha);
 const bytes=readFileSync(output(name));
 const html=bytes.toString('utf8');
 assert(html.includes('<title>Monosapiens · Cockpit</title>'));
 assert.equal(html.includes('id="readerData"'),name===clientName,'Unexpected card reader mode');
 assert(html.includes("connect-src 'self'"));
 assert.equal(html.split('await fetch(').length,2,'Unexpected request hook count');
 assert.equal(html.split('new WebSocket(').length,2,'Unexpected voice hook count');
 const leak=html.match(/(View sample|sample day|sample data|demo day|trial workspace|trial vault|Local trial|Test vault|temporary vault|Maya Chen|Jeremy|Nora Vale|Simon Park|Adrian Lim|Bright Studio|phone prototype|17 December|"walkVoice":|"showcase":true|"guided":true)/i);
 if(leak)throw Error('Presentation content found in '+name+' at '+leak.index);
 return bytes
}
try{
 const client=build(clientName,[]);
 build(remoteName,['--remote']);
 const sha=digest(client);
 const lane=readFileSync(source('../../'+lanePath));
 track('../../'+lanePath,digest(lane));
 assert.equal(digest(lane),input('../../app/memory-lane.sha256').trim(),'Memory Lane is out of date');
 assert(lane.includes('ms-lane:ready')&&!lane.includes('<html lang="en" data-demo'),'Expected the connected room');
 const template=input('planning/integration/Open-Cockpit.command');
 const instructions=input('planning/integration/INSTALL.md');
 input('planning/integration/package.mjs');
 const setup=operation=>{
  const shell=template.replace('@COCKPIT_SHA256@',sha).replace('@COCKPIT_LANE_SHA256@',digest(lane)).replace('@COCKPIT_ACTION@',operation);
  assert.ok(shell.includes(sha)&&shell.includes("operation='"+operation+"'")&&!shell.includes('@COCKPIT_'));
  return strToU8(shell)
 };
 const bundle={
  'server/hud/cockpit/index.html':client,
  [lanePath]:lane,
  'Open-Cockpit.command':setup('install'),
  'Restore-Cockpit.command':setup('restore'),
  'INSTALL.md':strToU8(instructions)
 };
 // ZIP timestamps are local DOS calendar fields. Hold them fixed across machines.
 const files=Object.fromEntries(Object.entries(bundle).map(([file,data])=>[file,[data,{
  os:3,attrs:((file.endsWith('.command')?0o100755:0o100644)<<16)>>>0,mtime:new Date(2000,0,1)
 }]]));
 const payload=zipSync(files,{level:6});
 const check=unzipSync(payload);
 assert.deepEqual(Object.keys(check),Object.keys(bundle));
 for(const [file,bytes] of Object.entries(bundle))
  assert.equal(Buffer.compare(check[file],bytes),0,'Invalid ZIP entry '+file);
 writeFileSync(output(zipName),payload);
 const artifacts=[clientName,remoteName,zipName].map(artifact=>{
  const data=readFileSync(output(artifact));
  return {artifact,bytes:data.length,sha256:digest(data)}
 });
 for(const [file,hash] of Object.entries(inventory)){
  assert.equal(digest(readFileSync(source(file))),hash,'An input changed. Rebuild both clients.');
 }
 const tools={node:process.version};
 for(const dep of ['vite','three'])tools[dep]=JSON.parse(readFileSync(source('cockpit/node_modules/'+dep+'/package.json'))).version;
 const inputs=Object.fromEntries(Object.keys(inventory).sort().map(file=>[file,inventory[file]]));
 writeFileSync(output(manifestName),JSON.stringify({tools,artifacts,inputs},null,2)+'\n');
 // Only the four reviewed output names get published. The manifest goes last.
 for(const file of [clientName,remoteName,zipName,manifestName])renameSync(output(file),path.join(dest,file));
 for(const item of artifacts)console.log(item.artifact,item.sha256)
}finally{
 if(path.dirname(realpathSync(stage))===dest&&path.basename(stage).startsWith('.package-'))
  rmSync(stage,{recursive:true,force:true})
}
