// A small engraving for each goal. No downloaded assets or personal data.
// Multiple panels may briefly coexist while turning between pillars.
let serial=0;
const pigments=[
 ['#ebb58b','#985c45'],['#d8d6bf','#738372'],['#c8dcad','#618870'],
 ['#f2d89e','#aa7e49'],['#f0c2ad','#a86a70'],['#cee1d2','#628988'],
 ['#cee2eb','#617f98'],['#ecba94','#c07155'],['#d6d7e2','#7b8090'],
 ['#d7dfae','#798f61'],['#bcdde6','#5e889c'],['#ecdaab','#90905f']
];
export function vignette(n:number):string{
 if(!Number.isInteger(n)||n<0||n>=pigments.length)return '';
 const [ink,hue]=pigments[n],id='psv'+(++serial);
 const ref=(s:string)=>'url(#'+id+s+')';
 const metal=ref('m'),silk=ref('s'),shade=ref('d'),halo=ref('h');
 const dark='#17191b',gold='#f3cd95',light='#fff2d7';
 const repeat=(count:number,f:(i:number)=>string)=>Array.from({length:count},(_,i)=>f(i)).join('');
 const p=(d:string,fill='none',opacity=1,stroke=ink,w=.75)=>
  `<path d="${d}" fill="${fill}" opacity="${opacity}" stroke="${stroke}" stroke-width="${w}"/>`;
 const group=(transform:string,art:string)=>`<g transform="${transform}">${art}</g>`;
 const ellipse=(x:number,y:number,rx:number,ry:number,fill='none',o=.5,stroke=ink)=>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" opacity="${o}" stroke="${stroke}"/>`;
 const sun=(x:number,y:number,r:number)=>ellipse(x,y,3*r,3*r,halo,.8,'none')+
  ellipse(x,y,r,r,metal,.95,light)+ellipse(x,y,r+4,r+4,'none',.33,gold);
 const glint=(x:number,y:number,k=1)=>group(`translate(${x} ${y}) scale(${k})`,
  ellipse(0,0,14,14,halo,.85,'none')+p('M0-9Q.7-.7 6 0Q.7.7 0 9Q-.7.7-6 0Q-.7-.7 0-9',light,1,light,.25));
 const water=(y:number,x:number)=>repeat(14,i=>{
  const w=5+(13-i)*Math.abs(Math.sin(i*4+1));
  return p(`M${x-w+Math.sin(i)*4} ${y+i*3}h${2*w}`,'none',.72-i*.045,i%3?ink:gold,.9)
 });
 const art=[
  // Faith — first light over a quiet valley.
  ()=>sun(90,60,23)+repeat(4,i=>ellipse(90,60,34+i*8,34+i*8,'none',.19-i*.04))+
   p('M4 87L24 72L33 75L58 55L79 75L92 72L119 47L154 75V103H4',shade,.85)+
   p('M36 73L58 55L69 66L59 61L55 68L52 64ZM97 68L119 47L132 59L116 54L112 62L110 58Z',silk,.78)+
   p('M1 62Q20 63 37 76T83 94Q107 85 128 70T164 63V104H1',shade,1,hue)+
   repeat(7,i=>p(`M6 ${68+4*i}C35 ${71+4*i} 53 98 89 ${96+i}S134 ${68+6*i} 161 ${68+5*i}`,'none',.34))+
   p('M10 104H156M47 108H80M115 113H145M24 119H67','none',.6,gold)+water(107,91),
  // Identity — looking through a sequence of stone arches.
  ()=>sun(86,84,13)+p('M42 104Q65 83 85 95T129 91V116H42',shade,.8,hue)+
   repeat(3,i=>{
    const x=62-i*16,w=22+i*16,y=82-i*4,b=110+7*i;
    return p(`M${x} ${b}V${y}a${w} ${w} 0 0 1 ${2*w} 0V${b}h-8V${y}a${w-8} ${w-8} 0 0 0 ${16-2*w} 0V${b}Z`,silk,.6+i*.15)+
     p(`M${x+3} ${b}V${y}a${w-3} ${w-3} 0 0 1 ${2*w-6} 0V${b}M${x-2} ${y}h12m${2*w-12} 0h12`,'none',.85,gold)
   })+
   repeat(15,i=>group(`translate(84 74) rotate(${i*12-84})`,p('M0-54v8','none',.75,dark)))+
   p('M34 124L61 109H107L134 124M70 110L48 143M98 110L120 143','none',.48)+
   repeat(6,i=>p(`M${58-i*9} ${112+i*6}h${52+i*18}`,'none',.87-i*.13,metal,1.4)),
  // Health — a sprig with individually veined leaves.
  ()=>ellipse(83,78,49,49,'none',.19)+ellipse(83,78,53,53,'none',.1)+
   p('M36 146C62 115 98 84 109 35','none',1,gold,1.75)+
   [[56,123,-48,1],[63,115,80,1.18],[80,94,-60,1.22],[87,83,71,1.05],[96,66,-32,1.09],[100,56,65,.84],[104,48,22,.9]].map(
    ([x,y,a,k],i)=>group(`translate(${x} ${y}) rotate(${a}) scale(${k})`,
     p('M0 0Q-2-6-2-11C-19-23-9-43 1-48C2-39 20-21-2-11',i%2?silk:shade,.97)+
     p('M-2-11Q-5-29 1-47Q4-21-2-11',silk,.85,gold,.48)+
     repeat(4,j=>p(`M-2 ${-16-j*5}l-7-9m7 9l8-5`,'none',.46,ink,.45))
    )).join('')+glint(68,49,.62),
  // Time — brass sundial on a foreshortened plinth.
  ()=>sun(44,37,12)+p('M46 51L118 91M55 45L134 89M35 53L86 92','none',.32,gold)+
   ellipse(83,120,61,19,shade,.65,hue)+
   p('M18 94v8a65 33 0 0 0 130 0v-8Z',silk,.86)+
   ellipse(83,94,65,33,shade,1,gold)+
   group('translate(83 94) scale(1 .5)',[58,54,25,7].map(r=>ellipse(0,0,r,r)).join('')+
    repeat(48,i=>group('rotate('+i*7.5+')',p(i%4?'M0-53v6':'M0-53v24','none',i%4?.53:.94,gold,1.15)))+
    p('M-42 0h84M0-42v84','none',.5))+
   p('M57 89L137 102L95 97Z',dark,.84,'none')+p('M56 88L101 41L95 97Z',silk,1,gold)+
   p('M95 97L101 41L104 44L99 96Z',metal,.9)+glint(101,41,.75),
  // People — swifts turning together in evening light.
  ()=>sun(109,59,29)+repeat(4,i=>p(`M9 ${115+i*6}Q57 ${125+i*6} 152 ${68+i*8}`,'none',.18))+
   [[94,46,12,.56],[64,85,-18,1],[112,118,-23,.54]].map(([x,y,a,k])=>
    group(`translate(${x} ${y}) rotate(${a}) scale(${k})`,
     p('M-12-1Q-2-20 27-42Q16-20 14-5L2 4Z',shade,.95)+
     p('M-42-1L-13-3Q-25-17-40-42Q-11-30 10-7Q21-10 24-5L32-3L21-1Q11 8-15 3L-38 13L-25 3Z',metal,1,light)+
     p('M-36-38Q-7-12 7-5L-12-3M-31-29L-18-10M-28 0L2 1Q12 1 17-3','none',.76,hue)
   )).join(''),
  // Learning — a hand-bound book, leaves opening.
  ()=>p('M17 63Q50 60 82 84Q113 63 148 63V120Q115 117 82 134Q49 118 17 120Z',shade,1,gold,1.5)+
   [1,-1].map(dir=>group(`translate(82 0) scale(${dir} 1)`,
    repeat(5,i=>p(`M0 ${130-i*2}Q25 ${112-4*i} ${61-i*2} ${116-4*i}v-53Q25 ${61-5*i} 0 ${79-i}Z`,shade,.95))+
    repeat(8,i=>p(`M8 ${74+i*5}q20-15 38-13`,'none',.39)))).join('')+
   p('M82 123Q91 100 111 88L106 27Q82 42 82 78Z',silk,.95)+
   p('M81 122Q73 93 53 88L56 24Q80 39 82 78Z',metal,.93)+
   p('M60 40Q71 47 77 63M60 46Q71 54 76 69M60 52Q71 60 76 75','none',.6,hue)+
   p('M113 117L122 115V140L117 135L113 142Z',silk,.9,gold)+glint(83,26,.78),
  // Career — a long path up a glaciated ridge.
  ()=>sun(64,57,19)+p('M4 105L43 68L64 86L121 57L151 94V125H4',shade,.75,hue)+
   p('M7 125L47 85L62 79L92 29L115 68L122 70L154 122Z',shade,.98)+
   p('M92 29L90 62L104 83L103 94L132 114L151 121L121 70L115 68Z',dark,.74)+
   p('M57 82L92 29L115 68L97 51L100 70L90 53L76 74L80 56L67 78Z',metal,.96)+
   repeat(8,i=>p(`M${73+i*2} ${72+i}l-7 12l${-16+i}-2l-26 30`,'none',.33))+
   p('M0 121Q48 98 90 110T159 100V149H0',shade,.95,'none')+
   p('M58 153Q37 138 88 130T89 119T86 107L100 97Q60 110 88 115T73 126Q18 137 58 153',metal,.82,gold)+glint(92,22,.8),
  // Brand — silk strands radiating from one voice.
  ()=>ellipse(83,80,51,51,'none',.18)+ellipse(83,80,45,45,'none',.24)+
   repeat(22,i=>p(`M6 ${82+i/3}C36 ${95-i*3} 45 ${-55+i*9} 83 80S132 ${60+i*2} 155 ${76-i/3}`,'none',.42+i*.018,i%4?ink:gold,.72))+
   repeat(9,i=>p(`M12 ${76-i}C39 ${74+i*2} 64 ${176-i*8} 91 79S138 ${70+i*2} 154 84`,'none',.53,metal,1.05))+
   glint(83,80,1.25),
  // Work — a stepped tower seen from the plaza.
  ()=>p('M17 121L100 146L158 122L75 98Z',shade,.8,hue)+
   repeat(6,i=>p(`M${14+i*11} ${123+i*3}l51-21M${96+i*10} ${144-i*4}l-61-18`,'none',.3))+
   [[80,41,34,76],[42,78,26,45],[103,89,23,38]].map(([x,y,w,h])=>
    group(`translate(${x} ${y}) scale(${w/30} 1)`,
     p(`M-30 0L0 11L30 0v${h}L0 ${h+11}L-30 ${h}Z`,shade)+
     p(`M-30 0L0 11v${h}l-30-11Z`,silk,.86)+
     repeat(7,i=>p(`M-30 ${(i+1)*h/8}l30 11l30-11`,'none',.52))+
     p('M-30 0L0-11L30 0L0 11Z',metal,.91)
    )).join('')+glint(80,30,.78),
  // Finance — a step-cut olive stone.
  ()=>group('translate(85 80) rotate(28)',repeat(3,i=>ellipse(0,0,56+5*i,56+5*i,'none',.16))+
   repeat(6,i=>{const x=43-i*5,y=55-i*5,r=14-i*1.4;
    return p(`M${r-x} -${y}H${x-r}l${r} ${r}V${y-r}l-${r} ${r}H${r-x}l-${r}-${r}V${r-y}Z`,i%2?silk:shade,.96)
   })+p('M-29-55L-10-30L11-30L29-55M-43-41L-18-23V23L-43 41M43-41L18-23V23L43 41M-29 55L-10 30H11L29 55','none',.78,gold)+
   p('M-43-41L-29-55L-10-30L-18-23ZM43 41L29 55L11 30L18 23Z',metal,.85)+glint(-29,-55)+glint(43,41,.68)),
  // Lifestyle — a sloop under a rising moon.
  ()=>sun(117,48,20)+p('M0 97Q23 89 46 96T90 95T162 89V110H0',shade,.6,hue)+
   p('M34 102Q80 110 139 98L119 114H52Z',silk,.92,gold)+
   p('M87 24V113M87 27L132 98M87 29L38 101','none',.92,gold,1.15)+
   p('M83 31Q61 74 44 94L83 99Q75 60 83 31',metal,.95)+
   p('M92 43Q124 67 126 94L92 98Z',silk,.98)+
   repeat(5,i=>p(`M${78-i*6} ${46+i*11}l${i*6+2} 4`,'none',.52,hue))+
   repeat(6,i=>p(`M0 ${109+i*6}q18 -5 37 0t39 0t39 0t41 0`,'none',.64-i*.09))+water(111,113),
  // Legacy — an old tree taking root.
  ()=>sun(105,58,23)+p('M24 133Q85 117 147 133M38 138Q74 128 124 138','none',.44)+
   p('M45 132Q87 121 77 89L41 72L73 82L60 49L82 80L90 39L89 86L129 58L109 80Q85 90 91 114Q93 124 124 131L89 126L83 137L78 126Z',silk,.98)+
   repeat(8,i=>p(`M${52+9*i} 131Q${78+i*2} 122 ${79+i} 98`,'none',.62,gold))+
   [[39,72,21],[55,49,22],[81,38,24],[119,54,23],[130,76,17],[96,65,21],[66,72,12]].map(([x,y,r],i)=>
    group(`translate(${x} ${y})`,ellipse(0,0,r,r*.8,i%2?silk:shade,.94,hue)+
     repeat(2,t=>p(repeat(16,j=>{
      const a=(2*j+t)*2.4,d=Math.sqrt((j+.3)/16)*r;
      return `M${Math.round(Math.cos(a)*d)} ${Math.round(Math.sin(a)*d*.85)}`+(t?'q0-5 6-5q-1 5-6 5':'q-1-5-7-4q2 5 7 4')
     }),t?ink:gold,t?.86:.58,hue,.4)))
   ).join('')
 ];
 return `<svg class="psVignette" aria-hidden="true" focusable="false" viewBox="0 0 160 160" fill="none" stroke-width=".75" stroke-linejoin="round" stroke-linecap="round" pointer-events="none">
 <defs><linearGradient id="${id}m" x2=".8" y2="1"><stop stop-color="${hue}"/><stop offset=".34" stop-color="${light}"/><stop offset=".7" stop-color="${ink}"/><stop offset="1" stop-color="${hue}"/></linearGradient>
 <linearGradient id="${id}s" x2=".75" y2="1"><stop stop-color="${ink}"/><stop offset=".47" stop-color="${hue}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
 <linearGradient id="${id}d" x2="0" y2="1"><stop stop-color="${hue}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
 <radialGradient id="${id}h"><stop stop-color="${ink}" stop-opacity=".7"/><stop offset="1" stop-color="${hue}" stop-opacity="0"/></radialGradient></defs>
 ${ellipse(84,81,78,78,halo,.29,'none')}${art[n]()}</svg>`
}
