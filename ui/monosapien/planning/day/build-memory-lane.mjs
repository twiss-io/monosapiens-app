import {geistCss} from './laneRecords/contentStyle.mjs'
import { rolldown } from '../../cockpit/node_modules/rolldown/dist/index.mjs'
import { readFileSync,writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const root=fileURLToPath(new URL('./laneRecords/',import.meta.url))
const base=path.join(root,'../../../cockpit')
const from=name=>{
 const src=readFileSync(path.join(root,name),'utf8')
 // Standalone pages use their own safe area. Full-screen child views also
 // respect the parent viewport, including rotations and changes to Safari UI.
 return name.endsWith('.css')?src.replace(/env\(safe-area-inset-(top|right|bottom|left)(?:,\s*0px)?\)/g,
  (_,edge)=>'max(var(--host-'+edge+',0px),env(safe-area-inset-'+edge+',0px))'):src
}
const three=path.join(base,'node_modules/three')
const bundle=await rolldown({
 input:path.join(root,'main.js'),
 plugins:[{name:'local-three',resolveId(spec){
 if(spec==='three')return path.join(three,'build/three.module.js')
 if(spec.startsWith('three/addons/'))return path.join(three,'examples/jsm',spec.slice(13))
 }}]
})
const {output}=await bundle.generate({format:'iife',minify:true})
await bundle.close()
const marks=Array.from({length:12},(_,i)=>'data:image/webp;base64,'+readFileSync(path.join(root,'../signatures/'+String(i+1).padStart(2,'0')+'.webp')).toString('base64'))
const valley=readFileSync(path.join(root,'assets/valley.webp'))
const asset=(n)=>'data:font/woff2;base64,'+readFileSync(n==='Inter-400'?path.join(root,'assets/Inter-400.woff2'):path.join(base,'public/fonts/'+n+'.woff2')).toString('base64')
const bust=readFileSync(path.join(root,'assets/bust.webp'))
let html=from('template.html').replace('/*STYLE*/',()=>from('../platinum.css')+'\n'+from('style.css'))
 .replace('FONT_SERIF',asset('Fraunces-300')).replace('FONT_SANS',asset('Inter-400'))
 .replace('SILK_BUST','data:image/webp;base64,'+bust.toString('base64'))
 .replace('DOOR_ART',()=>JSON.stringify(marks))
 .replace('VALLEY_ART','data:image/webp;base64,'+valley.toString('base64'))
 .replace('MEDITATION_AUDIO','data:audio/mpeg;base64,'+readFileSync(path.join(root,'assets/still-water.mp3')).toString('base64'))
 .replace('/*LANE*/',()=>from('lane.css')+'\n'+from('studio.css')+'\n'+from('tour.css')+'\n'+from('workspace.css')+'\n'+from('ideaBoard.css')+geistCss+from('pillarBrief.css'))
 .replace('/*BUNDLE*/',()=>output[0].code.replaceAll('</script','<\\/script').replace(/[ \t]+(?=\r?\n)/g,'').replace(/^[ \t]*\t[ \t]*/gm,ws=>ws.replaceAll('\t','  ')))
html=html.replace('<!--LICENSES-->',()=>['node_modules/three/LICENSE','public/fonts/OFL-Fraunces.txt','public/fonts/OFL-Inter.txt'].map(f=>'<!--\n'+readFileSync(f.endsWith('OFL-Inter.txt')?path.join(root,'assets/OFL-Inter.txt'):path.join(base,f),'utf8').replaceAll('--','- -')+'\n-->').join('\n'))
html=html.replace('<html lang="en">','<html lang="en" data-concept data-standalone>')
 .replace('</style>',()=>from('concept.css')+'</style>')
html=html.replace('</style>',()=>from('roomScene.css')+from('roomInstruments.css')+from('pearl.css')+from('cardForms.css')+from('timeDial.css')+from('dashboardOverview.css')+from('detailGlass.css')+from('arrivalPolish.css')+from('learningWall.css')+from('learningDesk.css')+from('roomExplore.css')+from('roomDesk.css')+from('comfort.css')+'</style>')
writeFileSync(path.join(root,'../../../../../server/hud/cockpit/memory-lane.html'),html.trimEnd()+'\n')
writeFileSync(path.join(root,'../content.css'),from('ideaBoard.css')+'\n'+geistCss)
