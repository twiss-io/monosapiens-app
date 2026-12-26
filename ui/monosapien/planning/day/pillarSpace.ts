import css from './pillarSpace.css?inline';

// The glass gallery and the room use the same light. The engraving remains
// the single live artwork (including the original clock and motion controls).
const light=[
 ['229,200,173','154,99,81','146,129,120'],  // dawn clay
 ['214,209,193','125,117,103','115,136,126'],// limestone
 ['185,207,183','87,117,93','163,160,124'],   // sage
 ['221,198,163','140,110,75','143,144,132'],  // brushed brass
 ['226,190,182','145,90,96','178,147,117'],   // tea rose
 ['195,208,198','90,116,115','154,153,131'],  // sea glass
 ['194,205,212','101,119,132','179,155,129'], // slate
 ['227,193,168','157,96,76','144,108,99'],    // terracotta
 ['199,202,207','97,100,112','136,136,125'],  // graphite
 ['190,204,180','90,105,78','160,146,112'],   // olive
 ['195,208,214','82,115,128','165,132,111'],  // mist
 ['218,204,170','122,121,88','155,127,101']   // parchment
];
function install(){
 if(document.getElementById('pillarSpaceStyle'))return;
 const s=document.createElement('style');s.id='pillarSpaceStyle';
 s.textContent=css+light.map(([ink,hue,glow],n)=>
  '#phone #dialog .psSheet.psSpace[data-pillar="'+n+'"],.brPlate[data-card="'+n+'"]{--shine:'+ink+';--hue:'+hue+';--glow:'+glow+'}').join('');
 document.head.append(s)
}
if(typeof document!=='undefined')install();

const repeat=(n:number,f:(i:number)=>string)=>Array.from({length:n},(_,i)=>f(i)).join('');
function landscape(n:number){
 const path=(d:string,o=.28,w=.78)=>'<path d="'+d+'" opacity="'+o+'" stroke-width="'+w+'"/>';
 const circle=(x:number,y:number,r:number,o=.27)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" opacity="'+o+'"/>';
 const fan=(count:number,f:(i:number)=>string)=>repeat(count,i=>path(f(i),.05+.16*Math.pow(Math.sin(Math.PI*i/count),2)));
 // The central engraving sits at the origin. Fine lines continue outside
 // the panel and under the workspace, without framing the image itself.
 const hills=(dy:number)=>fan(32,i=>'M-850 '+(dy+i*6)+' Q-420 '+(dy-190+i*8)+' -55 '+(dy+48+i*2)+' T850 '+(dy-130+i*7));
 const art=[
  ()=>repeat(11,i=>circle(0,10,165+i*22,.19-i*.012))+hills(125),
  ()=>repeat(25,i=>'<ellipse transform="rotate('+(-32+i*.8)+')" rx="'+(172+i*9)+'" ry="'+(240+i*9)+'" opacity="'+(.21-i*.007)+'"/>'),
  ()=>fan(44,i=>'M-860 -205 C-420 '+(-320+i*8)+' -290 '+(289-i*5)+' 0 '+(162-i*1.4)+' S380 '+(-205+i*5)+' 880 -25')+
   fan(32,i=>'M-820 135 Q-100 '+(-510+i*5)+' 320 '+(35-i*4)+' T850 0'),
  ()=>repeat(4,i=>circle(0,0,[220,239,277,332][i]))+repeat(120,i=>{
   const a=i*Math.PI/60,x=Math.cos(a),y=Math.sin(a),r=i%10?239:226;
   return path('M'+x*r+' '+y*r+'L'+x*247+' '+y*247,i%10?.24:.63)
  })+path('M-650 220L650 -220',.3),
  ()=>repeat(14,i=>'<g transform="rotate('+(i-17)+')">'+circle(-158,0,287+i*6,.1)+circle(158,0,287+i*6,.12)+'</g>'),
  ()=>repeat(33,i=>path('M-720 '+(-420+i*8)+' Q-212 '+(-335+i*10)+' 0 '+(142+i*.9)+' Q232 '+(-335+i*10)+' 720 '+(-420+i*8),.1+i*.002)),
  ()=>repeat(27,i=>path('M'+(-1200+i*94)+' 920 L100 -91 L'+(-1030+i*94)+' -1100',i%4?.11:.25))+
    repeat(13,i=>{const k=55*Math.pow(1.25,i);return path('M'+(100-k)+' -990 V'+(k-91)+' H'+(100+k)+' V-990',.16)}),
  ()=>repeat(92,i=>{const a=i*Math.PI/46,r=185+115*Math.abs(Math.sin(i*77));return path('M'+Math.sin(a)*r+' '+Math.cos(a)*r+'L'+Math.sin(a)*1200+' '+Math.cos(a)*1200,i%5?.1:.28)}),
  ()=>repeat(36,i=>path('M-925 '+(-850+i*44)+' l925 375 925 -375',i%4?.11:.3))+path('M0 -920V920',.24),
  ()=>fan(42,i=>'M-800 '+(166+i*4)+' S-380 '+(28+i*8)+' -160 '+(182+i*2)+' S225 '+(154-i*4)+' 407 '+(-120-i*4)+' S630 -390 900 -456'),
  ()=>fan(42,i=>'M-860 '+(40+i*5)+' C-530 '+(-35+i*6)+' -145 '+(123+i*7)+' 124 '+(78+i*3)+' S370 '+(106+i*2)+' 810 '+(-71+i*8))+circle(56,-75,238),
  ()=>hills(114)+repeat(8,i=>circle(0,100,290+i*18,.14))
 ][n]();
 const stars=repeat(152,i=>{
  const x=Math.round(Math.sin(i*78.76)*(364+Math.cos(43*i)*270));
  const y=Math.round(Math.cos(i*2.98)*(605+Math.sin(i*2)*446));
  return '<circle cx="'+x+'" cy="'+y+'" r="'+(i%15?.95:2.1)+'" opacity="'+(.36+.26*Math.sin(i*14))+'"/>'
 });
 return '<div class="psSky" aria-hidden="true"><svg viewBox="-900 -900 1800 1800" fill="none"><g stroke="currentColor">'+art+'</g><g fill="currentColor">'+stars+'</g></svg></div>'
}

export function pillarSpace(sheet:HTMLElement,n:number,expanded:boolean){
 sheet.classList.add('psSpace');
 const rail=sheet.querySelector<HTMLElement>('.psRail')!;
 rail.insertAdjacentHTML('afterbegin',landscape(n));
 const toggle=document.createElement('button');
 toggle.type='button';toggle.className='psEnlarge';
 const set=(on:boolean)=>{
  sheet.toggleAttribute('data-art-open',on);
  toggle.setAttribute('aria-pressed',String(on));
  toggle.setAttribute('aria-label',on?'Return to dashboard':'View full-screen artwork');
  toggle.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="'+(on?'M3 9h6V3m6 0v6h6M3 15h6v6m12-6h-6v6':'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6')+'"/></svg>'+(on?'Dashboard':'')
 };
 let previousTop=0;
 toggle.onclick=()=>{
  const on=sheet.hasAttribute('data-art-open');
  if(!on)previousTop=sheet.scrollTop;
  set(!on);sheet.scrollTop=on?previousTop:0;
 };
 rail.append(toggle);
 set(expanded)
}
