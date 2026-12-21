import {emblemSVG} from '../../cockpit/src/cockpit/emblems';
export const $=(id:string)=>document.getElementById(id)!;
const paths={
 sound:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
 quiet:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
 camera:'M3 8q0-2 2-2h3l1-2h6l1 2h3q2 0 2 2v10q0 2-2 2H5q-2 0-2-2ZM8 13a4 4 0 1 0 8 0 4 4 0 0 0-8 0M18 9h.1',
 next:'M4 12h16m-7-7 7 7-7 7',back:'M20 12H4m7-7-7 7 7 7',chev:'m9 5 7 7-7 7',left:'m15 5-7 7 7 7',down:'m5 9 7 7 7-7',
 close:'M5 5l14 14M5 19 19 5',tick:'m4 13 5 5L20 6',edit:'M3 21l5-1L21 7l-4-4L4 16zM14 6l4 4M3 21l4-1',
 play:'M7 4 20 12 7 20Z',pause:'M8 5v14m8 0V5',stop:'M6 6h12v12H6z',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11v1a7 7 0 0 0 14 0v-1M12 19v3',
 calendar:'M4 7a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
 pen:'M12 20h8M4 20l4-1L20 7l-3-3-12 12zM14 7l3 3',
 note:'M5 4h14v17H5zM9 9h6m-6 4h6m-6 4h4M9 2v4m6-4v4',
 mail:'M3 5h18v14H3zM3 6l9 7 9-7',
 moon:'M20.6 15.4A9 9 0 0 1 8.4 3.3 9 9 0 1 0 20.6 15.4Z',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 0 0-10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
 rise:'M2 17h20M5 20h14M6 17a6 6 0 0 1 12 0M12 2v5m-2-3 2-2 2 2M3.5 8.5l2 2m13 0 2-2',
 dusk:'M2 16h20M5 19h14m-11 3h8M6 16a6 6 0 0 1 12 0M12 2v5m-2-2 2 2 2-2M3 8l2 2m14 0 2-2',
 check:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0m5 0 3 3 5-6',
 time:'M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0m9-6v6l4 2',
 chat:'M6 18.5a7.8 7.8 0 0 1-3-6.6c0-5 4-8.4 9-8.4s9 3.4 9 8.4c0 5-4 8.3-9 8.3-1 0-2-.14-2.9-.4L4 21.5zM8 10.5h8M8 14h5',
 star:'M12 1Q12 12 1 12Q12 12 12 23Q12 12 23 12Q12 12 12 1Z',
 plus:'M4 12h16M12 4v16',send:'M12 20V4M5 11l7-7 7 7',
 open:'M6 18 18 6M6 6h12v12',shield:'M12 2 4 5v6q0 7 8 11 8-4 8-11V5zM8.5 12l2.5 2.5 5-5',
 reset:'M4 11a8 8 0 1 1 2 7M4 4v7h7',
};
export const icon=(id:string,w=20)=>'<svg aria-hidden="true" class="ico" width="'+w+'" height="'+w+'" viewBox="0 0 24 24" fill="'+(['play','pause','stop'].includes(id)?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(id==='pause'?3:1.45)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[id]+'"/></svg>';
export const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy'];
export const titles=['Faith & Inner Compass','Identity & Life Vision','Health & Longevity','Time & Energy','People & Relationships','Learning & Development','Career & Profession','Branding & Authority','Work & Opportunity','Finance & Wealth','Lifestyle & Fulfilment','Legacy & Stewardship'];
const geometry=names.map((_,i)=>emblemSVG(i,[1.7,1.3,1.6,1.4,1.9,1.5,1.6,1.6,1.6,1.5,1.6,1.4][i]));
export const hues=['#ffdaa3','#d2b7ff','#6de2c0','#ffc075','#89c8ff','#98e4ea','#ffab8b','#ed9ac3','#b3b0ff','#e0c879','#a9dc9a','#e2ad88'];
export const gem=(i:number,w=33)=>'<svg class="gem g'+i+'" style="--jewel:'+hues[i]+'" width="'+w+'" height="'+w+'" viewBox="0 0 256 256" aria-hidden="true">'+geometry[i]+'</svg>';
const TAU=2*Math.PI;
export const mark='<svg viewBox="0 0 48 48" fill="none" width="36" height="36" stroke="currentColor" stroke-width=".95" aria-hidden="true">'+Array.from({length:12},(_,i)=>'<ellipse cx="24" cy="24" rx="10" ry="21.4" transform="rotate('+i*15+' 24 24)"/>').join('')+'</svg>';
export function spin(symbol?:(n:number)=>string){
 const ring=$('orbit');
 const pins=names.map((n,i)=>{
  const a=document.createElement('button');
  a.innerHTML=symbol?symbol(i):'<svg class="gem" width="72" height="72" viewBox="0 0 256 256" aria-hidden="true">'+geometry[i]+'</svg>';
  a.setAttribute('aria-label',n);
  a.style.setProperty('--sequence',String(i));
  a.dataset.act='pillar-'+i;
  ring.append(a);return a;
 });
 const reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const symbols=pins.map(a=>a.querySelector<HTMLElement|SVGElement>('.gem')!);
 const hover=matchMedia('(any-hover:hover)');
 let phase=.24,prev=0,visible=true,frame=0;
 function draw(){
  const w=ring.clientWidth,h=ring.clientHeight;
  // Render at twice the display size so fine lines stay sharp at the front.
  if(!w||!h)return;
  const rx=w/2-24,ry=h/2-11;
  // Perspective projection of a tilted circle. The lower arc comes towards
  // the viewer. Only the artwork scales, leaving the tap targets intact.
  const tilt=.215,span=Math.sqrt(1-tilt*tilt);
  for(let i=0;i<pins.length;i++){
   const t=phase+(i-3)*TAU/pins.length;
   const z=Math.sin(t),projection=1/(1-tilt*z);
   const x=Math.cos(t)*projection*span,y=(z-tilt)*projection;
   const near=(y+1)/2;
   // Keep the front arc just clear of the shoulders on portrait screens.
   const shoulder=Math.max(0,y);
   const px=x*rx*(1+.29*shoulder*shoulder),py=y*ry+4+x*3;
   pins[i].style.transform='translate3d('+px.toFixed(2)+'px,'+py.toFixed(2)+'px,0)';
   const focus=pins[i].classList.contains('dayFocus')&&!ring.closest('.inArrival');
   symbols[i].style.transform='scale('+(.315+.36*near+(focus?.098:0)).toFixed(3)+')';
   pins[i].style.opacity=(focus?.94:.395+.585*near).toFixed(3)
  }
 }
 function animate(time:number){
  frame=0;
  if(!visible||document.hidden||reduce.matches)return;
  frame=requestAnimationFrame(animate);
  if(prev&&time-prev<16)return;
  const dt=prev?Math.min(time-prev,64)/1000:0;prev=time;
  if((hover.matches&&ring.querySelector('button:hover'))||ring.querySelector('button:focus-visible'))return;
  phase=(phase+dt*TAU/118)%TAU;
  draw()
 }
 function sync(){
  cancelAnimationFrame(frame);prev=0;
  if(!visible||document.hidden)return;
  draw();
  if(!reduce.matches)frame=requestAnimationFrame(animate)
 }
 ring.addEventListener('bringforward',(ev:CustomEvent<number>)=>{
  phase=TAU/4-(ev.detail-3)*TAU/pins.length;
  sync()
 });
 new ResizeObserver(sync).observe(ring);
 document.addEventListener('visibilitychange',sync);
 reduce.addEventListener('change',sync);
 sync();
 return (v:boolean)=>{visible=v;sync()};
}

// A small, engraved landscape follows the selected hour on the viewing rail.
export function sky(index:number){
 const canvas=$('sky') as HTMLCanvasElement;
 const c=canvas.getContext('2d')!;
 let seed=106;const r=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
 c.clearRect(0,0,900,414);
 const x=[316,360,415,450,520,565,585,637,433][index],h=296;
 const y=[273,210,146,102,190,292,157,107,120][index],moon=index===6||index===7;
 const rad=moon?60:78;
 function line(x1,y1,x2,y2,a,w=1){c.lineWidth=w;c.strokeStyle='rgba(240,239,234,'+a+')';c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
 function glow(x,y,rx,ry,a){c.save();c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba(236,237,243,'+a+')');g.addColorStop(1,'rgba(224,226,238,0)');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()}
 c.save();c.beginPath();c.rect(0,0,900,h);c.clip();
 glow(x,y,254,217,moon?.12:.19);glow(x,h,390,62,.16);
 for(let j=0;j<66;j++){
  let sx=80+r()*750,sy=32+r()*237;
  if(Math.hypot(x-sx,y-sy)<rad+15)continue;
  glow(sx,sy,3,3,r()*.85);
 }
 c.beginPath();c.arc(x,y,rad,0,TAU);c.fillStyle='#ecedea';c.fill();
 if(moon){
  c.globalCompositeOperation='destination-out';c.beginPath();c.arc(x+23,y-18,rad,0,TAU);c.fill();c.globalCompositeOperation='source-over';
 }else{
  for(let i=0;i<165;i++){
   const t=TAU*i/165,R=rad+9,rr=R+9+42*(1+Math.cos(t*4))*.5;
   line(x+R*Math.cos(t),y+R*Math.sin(t),x+rr*Math.cos(t),y+rr*Math.sin(t),.11+r()*.18,1.2)
  }
  for(let j=0;j<14;j++){const dy=rad/5+j*4.1,dx=Math.sqrt(rad*rad-dy*dy);line(x-dx,y+dy,x+dx,y+dy,.4,1.3)}
 }
 for(let l=0;l<4;l++){
  const offset=l*23;
  function ridge(v){return Math.min(h,h-31+offset+Math.sin(v*.013+1.2*l)*14+Math.cos(v*.034+l*9)*6+Math.sin(v*.091)*1.7+Math.cos(v*.22)*1.1+Math.sin(v*.55)*.6-Math.pow(Math.abs(v-450)/450,1.5)*(110-l*6))}
  c.beginPath();c.moveTo(0,h);for(let v=0;v<=900;v+=2)c.lineTo(v,ridge(v));c.lineTo(900,h);c.closePath();c.fillStyle=['#323438','#232428','#131417','#0a0b0d'][l];c.fill();
  for(let v=1;v<=900;v+=3){let z=ridge(v),k=r()*20;line(v,z,v-k*.85,z+k,r()*.17,1.1)}
 }
 c.restore();line(0,h,900,h,.7,1);glow(x,h,195,8,.47);
 for(let i=0;i<690;i++){
  const fade=r(),sy=h+2+fade*108;
  const dx=(r()-.5)*(i%3===0?880:360*(1-fade)+76);
  const st=(1-fade)*Math.exp(-Math.abs(dx)/120);
  line(x+dx,sy,x+dx+r()*46,sy,st*.7,1+r()*.86)
 }
}
export function dial(minutes:number){
 const tick=Array.from({length:120},(_,i)=>{
  const big=i%10===0,y=big?15:i%2?6:9;
  return '<path transform="rotate('+i*3+' 130 130)" d="M130 8v'+y+'" stroke-width="'+(big?1.6:1)+'" opacity="'+(i<2*minutes?.95:big?.46:.22)+'"/>';
 }).join('');
 const t=minutes/60*TAU;
 return '<svg class="timer" viewBox="0 0 260 260" fill="none" stroke="currentColor" aria-hidden="true"><defs><linearGradient id="silver" x1="0%" y1="50%" x2="100%" y2="50%"><stop stop-color="#fff"/><stop offset=".52" stop-color="#85868a"/><stop offset=".86" stop-color="#ddd"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>'+tick+'<circle cx="130" cy="130" r="128" stroke-opacity=".17" stroke-width=".65"/><circle cx="130" cy="130" r="100" stroke-opacity=".15"/><circle cx="130" cy="130" r="94" stroke-opacity=".12" stroke-width=".7"/><circle cx="130" cy="130" r="100" stroke="url(#silver)" stroke-width="3.8" stroke-dasharray="'+(628*minutes/60)+' 629" transform="rotate(-90 130 130)"/><circle cx="'+(130+100*Math.sin(t))+'" cy="'+(130-100*Math.cos(t))+'" r="5.1" fill="#101012" stroke-width="2.2"/></svg>'
}
export function horizon(time:string){
 const [h,m]=time.split(':').map(Number),hour=h+m/60;
 const top=(a:number)=>60-38*Math.sin(Math.PI*(a-6)/17);
 const map=(a:number)=>15+(a-6)*18;
 const d='M'+Array.from({length:87},(_,j)=>map(6+j/5)+','+top(6+j/5).toFixed(2)).join(' L');
 let o='<svg viewBox="0 0 340 99" fill="none" class="horizon" aria-hidden="true"><defs><radialGradient id="dawn"><stop stop-color="#dadaee" stop-opacity=".18"/><stop offset="1" stop-color="#d8d8e8" stop-opacity="0"/></radialGradient></defs>';
 const x=map(hour),y=top(hour);
 o+='<path d="'+d+'" stroke="#6c6d74" stroke-width=".85"/><path d="M15 60H323" stroke="#ffffff36"/>';
 for(let j=0;j<=68;j++){
  const x=map(j/4+6);
  o+='<path d="M'+x+' 61v'+(j%4?3:7)+'" stroke="#fff" opacity="'+(j%4?.17:.46)+'"/>';
 }
 for(const a of [6,9,12,15,18,21])o+='<text x="'+map(a)+'" y="86" text-anchor="middle" fill="#b1b1b9" font-size="11">'+String(a).padStart(2,'0')+'</text>';
 for(const a of [9,12.17,16,19])o+='<circle cx="'+map(a)+'" cy="'+top(a)+'" r="2.6" fill="#999aa4"/>';
 return o+'<circle cx="'+x+'" cy="'+y+'" r="38" fill="url(#dawn)"/><path d="M'+x+' '+y+'V60" stroke="#eee" stroke-dasharray="2 2"/><circle cx="'+x+'" cy="'+y+'" r="6" fill="#faf9f5"/><circle cx="'+x+'" cy="'+y+'" r="10.5" stroke="white" stroke-width=".8" stroke-opacity=".6"/></svg>'
}
