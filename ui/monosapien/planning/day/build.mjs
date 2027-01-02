import {build} from '../../cockpit/node_modules/vite/dist/node/index.js';
import {lstatSync,mkdirSync,readFileSync,writeFileSync as write} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
const here=fileURLToPath(new URL('.',import.meta.url));
process.chdir(here);
const lib=path.resolve('../../cockpit/node_modules/three').replaceAll('\\','/');
const site=process.argv.includes('--site');
const connected=process.argv.includes('--connected');
const showcase=connected&&process.argv.includes('--showcase');
const guided=process.argv.includes('--guided');
if(guided&&!showcase)throw Error('Guided tours require a standalone showcase.');
const remote=connected&&process.argv.includes('--remote');
const release=process.argv.includes('--release');
if(release&&(!connected||site||showcase||guided))throw Error('Use --connected --release only, optionally with --remote.');
const custom=process.argv.find(s=>s.startsWith('--release-dir='))?.slice('--release-dir='.length);
if(custom!==undefined&&(!release||!path.isAbsolute(custom)))throw Error('Use --release-dir=<absolute path> only with --release.');
const destination=path.resolve(custom??'../release-review');
if(release&&path.relative(path.resolve('..'),destination)==='')throw Error('Release staging must be separate from the installed preview.');
const inventory=release&&process.argv.includes('--record-inputs');
const inputs=new Set([fileURLToPath(import.meta.url),path.resolve('../../cockpit/package.json'),path.resolve('../../cockpit/package-lock.json')]);
function read(name,encoding){
 if(inventory)inputs.add(path.resolve(name));
 return readFileSync(name,encoding)
}
if(connected&&site)throw Error('The private preview and the connected build have separate destinations.');
const bundle=await build({configFile:false,root:here,publicDir:false,resolve:{alias:{three:lib}},
 define:{'import.meta.env.HOSTED':JSON.stringify(site||remote),__MS_RELEASE__:JSON.stringify(release)},
 plugins:[{name:'skip-device-permissions',enforce:'pre',transform(src,id){
  if(inventory&&!id.includes('/node_modules/')&&path.isAbsolute(id))inputs.add(path.resolve(id.split('?')[0]));
  if(id.endsWith('/livestate.ts'))return src.slice(0,src.indexOf("addEventListener('pointermove'"))+src.slice(src.indexOf('/** breathRate:'));
 }}],
 build:{write:false,target:'es2021',minify:true,lib:{entry:connected?'./connected.ts':'./day.ts',name:'MonoDay',formats:['iife']}}});
// Normalize indentation and trailing whitespace in bundled multiline GLSL.
const js=[bundle].flat()[0].output.find(f=>f.type==='chunk').code.replace(/[ \t]+(?=\r?\n)/g,'').replace(/^[ \t]* \t[ \t]*/gm,indent=>indent.replaceAll('\t','  '));
const asset=(p,t)=>'data:'+t+';base64,'+read('../../cockpit/public/'+p).toString('base64');
// Use the original, unmodified home sculpture for every state and fallback.
const pictures={'F-home.png':asset('figure/F-home.png','image/png')};
if(connected){
 if(showcase)pictures.showcase=true;
 if(guided){
  pictures.guided=true;
  pictures.walkVoice=[1,2,3,4].map(n=>read('demo-voice/'+n+'.mp3').toString('base64'));
 }
 pictures.horizon='data:image/png;base64,'+read('journey-horizon.png').toString('base64');
 pictures.wire=asset('figure/F-wire.png','image/png');
 pictures.encounter=read('encounter-warm.mp3').toString('base64');
 pictures.firstDay=read('firstDay.mp3').toString('base64');
 for(const cue of ['glideInvite','glideMemory','glideDay','glideGrowth','glideVisits','glideHealth'])pictures[cue]=read(cue+'.mp3').toString('base64');
 pictures.tourName=read('tourName.mp3').toString('base64');
 pictures.tourMac=read('tourMac.mp3').toString('base64');
 pictures.tourAsk=read('tourAsk.mp3').toString('base64');
 pictures.signatures=Array.from({length:12},(_,i)=>'data:image/webp;base64,'+read('signatures/'+String(i+1).padStart(2,'0')+'.webp').toString('base64'));
}
const css=['platinum','ui','welcome','card','meeting','memo','dining','desktop','insights','respond',...(connected?['connected','liveRecords','liveTools','lifeStudio','signature','innerPanels','growthPanels','outerPanels','workflows','mainChat','modelPicker','controlCenter','command','scenery','briefStage','arrival','presence','intake','recall','shortcuts','composer','awaken','dailyWelcome','timeline','strategy','workspaceLane','comfort','dayBrief']:[])].map(name=>read(name+'.css','utf8')).join('\n').replace(/@font\(([-\w]+)\)/g,(_,n)=>'url('+asset('fonts/'+n+'.woff2','font/woff2')+')');
let shell=read('shell.html','utf8');
if(connected)shell=shell.replace('</head>',()=>'<style>'+read('content.css','utf8')+'</style></head>');
let app=js;
if(release){
 shell=shell.replace('Monosapiens phone prototype','Monosapiens').replace('>A day in the life<','>Monosapiens<').replace('Thursday &nbsp; / &nbsp; 17 December','Today');
 // A bookmark for fictional data must never silently switch into a writable account.
 app=`if(new URLSearchParams(location.search).get('view')==='showcase'){
 document.body.innerHTML='<main style="max-width:28rem;margin:20vh auto;padding:24px;font:18px/1.5 system-ui;color:#eee"><h1>Monosapiens</h1><p>This link is no longer available.</p><a style="color:#d0d7df" href="./">Open my personal workspace</a></main>';
 }else{${js}}`;
}
const style=release?css.split('\n').filter(line=>!line.includes('[data-source="Test vault"]')&&!line.includes('[data-source="Local trial"]')).join('\n'):css;
const html=shell.replace('/*styles*/',()=>style+(guided?read('walkthrough.css','utf8'):'')).replace('/*data*/',()=>JSON.stringify(pictures)).replace('/*app*/',()=>app.replace(/<\/script/gi,'<\\/script'));
const notices=['../../cockpit/node_modules/three/LICENSE','../../cockpit/public/fonts/OFL-Fraunces.txt','../../cockpit/public/fonts/OFL-InstrumentSerif.txt','../../cockpit/public/fonts/OFL-Manrope.txt',...(connected?['../../cockpit/public/fonts/OFL-HankenGrotesk.txt','../../cockpit/public/fonts/OFL-NothingYouCouldDo.txt']:[]),'scan/NOTICE.txt','scan/LICENSE.txt'].map(f=>read(f,'utf8')).join('\n\n');
const reader=site||remote||showcase?'':'<script type="application/json" id="readerData">'+read('scan/pack.json','utf8')+'</script>';
const page=html.replace('</body>',()=>reader+'<script type="text/plain" id="licenses">'+notices+'</script></body>');
if(guided){
 write('../Monosapiens-Guided.html',page.replace('Monosapiens · A day in the life','Monosapiens · Guided demo'));
}else if(connected){
 const client=page.replace("connect-src 'none'","connect-src 'self'").replace("script-src 'unsafe-inline'","script-src blob: 'unsafe-inline'").replace("Monosapiens · A day in the life","Monosapiens · Cockpit");
 if(showcase)write('../Monosapiens-Gallery.html',page.replace('<script>window.pictures={','<script>window.pictures={"gallery":true,'));
 if(release){
  mkdirSync(destination,{recursive:true});
  if(lstatSync(destination).isSymbolicLink())throw Error('Use a direct folder for release staging.');
  const prefix=path.join(destination,'Monosapiens-'+(remote?'Remote':'Connected'));
  if(inventory){
   const workspace=path.resolve('../..');
   const records=[...inputs].map(file=>{
    const name=path.relative(workspace,file).replaceAll('\\','/');
    if(!name.startsWith('cockpit/')&&!name.startsWith('planning/day/'))throw Error('Unexpected build input '+name);
    return [name,createHash('sha256').update(readFileSync(file)).digest('hex')];
   }).sort(([a],[b])=>a<b?-1:a>b?1:0);
   write(prefix+'.inputs.json',JSON.stringify(Object.fromEntries(records),null,2)+'\n');
  }
  write(prefix+'.html',remote?client:client.replace("connect-src 'self'", "connect-src 'self'; frame-src 'self'"));
 }else write(showcase?'../Monosapiens-Showcase.html':remote?'../Monosapiens-Remote.html':'../Monosapiens-Connected.html',showcase?page:client);
}else if(site){
 const dist='../sites/monosapiens-day/dist/';
 write(dist+'index.html',page.replace("connect-src 'none'","connect-src 'self'"));
 write(dist+'reader.json',read('scan/pack.json'));
}else write('../Monosapiens-Day.html',page);
console.log(connected?'Connected cockpit':site?'Private day preview':'Standalone day preview', (html.length/1e6).toFixed(1)+' MB');
