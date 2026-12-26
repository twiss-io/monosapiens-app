import {stages} from './growthEvidence';

const marks=['Seed','Sprout','Sapling','Canopy','In bloom'];
export const treeName=(level:number)=>marks[level];
let sequence=0;

// Each stage keeps the same root, horizon and branch directions. Seeded
// geometry makes every visit reproducible and needs no canvas or idle loop.
export function growthTree(level:number,earned:boolean,reveal=false){
 const uid='tree'+(++sequence);
 let seed=211;
 const rand=()=>((seed=Math.imul(seed,16807)>>>0) % 10007)/10007;
 const f=(v:number)=>Number(v.toFixed(1));
 const parts:string[]=[],buds:string[]=[],flowers:string[]=[];
 const colour=earned?'#d9bf92':'currentColor';
 const path=(d:string,width:number,alpha:number,stroke=colour)=>
  '<path d="'+d+'" stroke="'+stroke+'" stroke-width="'+f(width)+'" opacity="'+f(alpha)+'"/>';
 const dot=(x:number,y:number,r:number,c:string,a=1)=>'<circle cx="'+f(x)+'" cy="'+f(y)+'" r="'+f(r)+'" fill="'+c+'" opacity="'+f(a)+'"/>';
 const shine=(x:number,y:number,r:number)=>dot(x,y,r*3.4,'url(#'+uid+'light)')+dot(x,y,r,'#f3e2c3');
 function leaf(x:number,y:number,size:number,a:number){
  return '<path transform="translate('+f(x)+' '+f(y)+') rotate('+f(a)+') scale('+size.toFixed(2)+')" d="M0 0 Q-7 -6 0 -13 Q7 -6 0 0" fill="'+(rand()>.63?'#e4d4b6':earned?'#bdb68e':'#afbba3')+'" opacity="'+f(.32+rand()*.67)+'"/>'
 }
 function twig(x:number,y:number,a:number,len:number,w:number,depth:number){
  const endX=f(x+Math.sin(a)*len),endY=f(y-Math.cos(a)*len);
  const bend=(rand()-.5)*len*.44;
  parts.push(path('M'+x+' '+y+'q'+f((endX-x)*.42+bend)+' '+f((endY-y)*.5+Math.sin(a)*len*.22)+' '+f(endX-x)+' '+f(endY-y),w,.87));
  if(depth){
   for(const side of [-1,1])twig(endX,endY,a*.78+side*(.26+rand()*.65),len*(.57+rand()*.28),w*.63,depth-1);
   return
  }
  const density=level>=3?6:3;
  for(let j=0;j<density;j++){
   const t=rand()*6.28,r=rand()*(level===4?20:13);
   buds.push(leaf(endX+r*Math.cos(t),endY+r*Math.sin(t),(.5+rand()*.65)*(level===2?.8:1),t*57));
  }
  if(level===4&&rand()>.74){
   const petals=Array.from({length:5},(_,i)=>leaf(0,0,.46,i*72)).join('');
   flowers.push('<g transform="translate('+endX+' '+endY+')">'+petals+shine(0,0,1.6)+'</g>')
  }
 }
 // Trunk and roots are fine individual fibres, echoing the sculpture.
 let roots='',dust='',horizon='';
 const radius=[48,70,110,142,162][level];
 const rings='<circle cx="260" cy="'+(315-radius)+'" r="'+radius+'" opacity=".13" stroke="'+colour+'" stroke-width=".7"/>';
 for(let j=0;j<22;j++)dust+=dot(40+rand()*440,32+rand()*272,rand()*1.26+.3,colour,rand()*.65+.14);
 for(let j=0;j<18;j++){
  const s=j%2?-1:1;
  roots+=path('M260 302 C'+f(257+s*9)+' 325 '+f(260+s*rand()*46)+' 316 '+f(260+s*(20+rand()*99))+' '+f(319+rand()*34),.7,.25+rand()*.4)
 }
 for(let j=0;j<4;j++)horizon+='<ellipse cx="260" cy="316" rx="'+(38+j*31)+'" ry="'+(3+j*3)+'" stroke="'+colour+'" stroke-width=".65" opacity="'+(.4-j*.05)+'"/>';
 if(level<2){
  parts.push('<path d="M260 308 Q235 295 260 267 Q284 295 260 308" fill="url(#'+uid+'gold)"/>',shine(260,294,5));
  if(level){
   parts.push(path('M260 293Q243 248 269 207',3.3,1),leaf(255,255,3.9,-53),leaf(255,241,3.4,53),leaf(265,217,2.1,18),shine(270,206,2))
  }
 }else{
  const base=level===2?228:193;
  for(let i=-7;i<=7;i++)parts.push(path('M'+(260+i*3)+' 316 C'+(215+i*1.4)+' 308 '+(298+i*1.2)+' 255 '+(257+i*.44)+' '+base,1.5,.8-Math.abs(i)*.06,i%3?colour:'#ece0cb'));
  const spread=level===2?.58:level===3?.89:1;
  const depth=level===2?2:level===3?3:4;
  for(const d of [-1,1]){
   twig(260,base+43,d*1.41,70*spread,4.8,depth);
   twig(263,base+24,d*1.02,66*spread,5.4,depth);
   twig(257,base,d*.48,53*spread,4.8,depth)
  }
  twig(257,base,-.06,53*spread,4,depth)
 }
 const jewels=level>=3?[[122,197],[188,121],[276,87],[342,135],[402,193],[250,181],[313,209]]:level===2?[[180,238],[262,176],[336,234]]:[[260,level?192:266]];
 const medal=earned?jewels.map(([x,y],i)=>'<g class="gtJewel" style="--lag:'+(i*88)+'ms">'+shine(x,y,4)+'<path d="M'+x+' '+(y-11)+'v22m-9 -11h18" stroke="#e2c9a3" opacity=".56"/></g>').join(''):'';
 return '<svg class="gtTree'+(reveal?' gtReveal':'')+'" viewBox="0 0 520 390" fill="none" aria-hidden="true" stroke-linecap="round">'+
  '<defs><radialGradient id="'+uid+'light"><stop stop-color="#f8ead4"/><stop offset=".25" stop-color="#d8ba8a" stop-opacity=".7"/><stop offset="1" stop-color="#bea375" stop-opacity="0"/></radialGradient>'+
  '<linearGradient id="'+uid+'gold"><stop stop-color="'+colour+'" stop-opacity=".3"/><stop offset=".45" stop-color="#fff6d6"/><stop offset="1" stop-color="'+colour+'"/></linearGradient></defs>'+
  '<g class="gtOrbit">'+rings+dust+'</g>'+horizon+roots+'<g class="gtCrown">'+parts.join('')+buds.join('')+flowers.join('')+'</g>'+medal+shine(260,314,3)+'</svg>'
}

// This meter shows an evidence stage. A marked target is independent of level.
export function stageMeter(level:number,goal:number){
 return '<div class="gtMeter" role="img" aria-label="Current stage '+(stages[level-1]||'no dated evidence')+(goal?', goal '+stages[goal-1]:'')+'">'+stages.map((s,i)=>
  '<span class="'+(i<level?'gtLit ':'')+(i+1===goal?'gtAim':'')+'"><i></i>'+s+'</span>').join('')+'</div>'
}
