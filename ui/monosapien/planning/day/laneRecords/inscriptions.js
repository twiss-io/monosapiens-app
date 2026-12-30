import * as T from 'three'

// Engraving is drawn directly into local wall textures. The letter, body of a
// note, and extended contact details stay inside the opened record.
const {PI,sin,cos}=Math,turn=2*PI
const gold='#edcc95',ivory='#fff5e1',muted='#bda987'
const subjects={
 Identity:['Principle','#384344'],Health:['Check-in','#244543'],Time:['Focus block','#303e51'],
 People:['Contact','#573e36'],Career:['Milestone','#30414c'],Brand:['Idea','#573633'],
 Business:['Decision','#343f47'],Finance:['Money goal','#253e36'],Lifestyle:['Moment','#274350'],
 Legacy:['Story','#645038']
}
const when=date=>/^\d{4}-\d\d-\d\d$/.test(date||'')&&!isNaN(Date.parse(date))
 ?new Date(date).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}):date
const present=v=>v!=null&&String(v).trim()!==''&&Number.isFinite(+v)
const clean=v=>String(v??'').trim().replace(/\s+/g,' ')
const join=(...values)=>values.filter(Boolean).join('  ·  ')

function engrave(g,name,row){
 const [subject,tint]=subjects[name],f=row?.fields||{}
 const title=clean(row?.title)||subject
 g.save()
 g.scale(g.canvas.width/640,g.canvas.width/640)
 g.lineJoin='round';g.lineCap='round'
 g.textAlign='center';g.textBaseline='middle'
 // Fit the actual glyph widths, including CJK and single, long words.
 function lines(text,y,size,limit=1,serif=false,colour=gold,w=510){
   const str=clean(text)
   if(!str)return
   g.fillStyle=colour
   g.font=size+(serif?'px Fraunces,Georgia,serif':'px Inter,sans-serif')
   const words=Array.from(str),out=[]
   while(words.length&&out.length<limit){
     let n=0,lastSpace=-1,line=''
     for(const ch of words){
       if(g.measureText(line+ch).width>w)break
       line+=ch
       if(ch===' ')lastSpace=n
       n++
     }
     if(n<words.length&&lastSpace>1&&out.length+1<limit)n=lastSpace+1
     const part=words.splice(0,Math.max(1,n))
     if(words.length&&out.length+1===limit){
       while(part.length&&g.measureText(part.join('')+'…').width>w)part.pop()
       part.push('…')
     }
     out.push(part.join('').trim())
   }
   out.forEach((s,i)=>g.fillText(s,320,y+(i-(out.length-1)/2)*size*1.16,w))
 }
 function stroke(points,w=3,col=gold){
   g.beginPath()
   for(const p of points)g.lineTo(...p)
   g.lineWidth=w;g.strokeStyle=col;g.stroke()
 }
 function arc(r,w=2,col=gold,start=0,amount=turn,x=320,y=212){
   if(amount<=0)return
   g.beginPath();g.arc(x,y,r,start,start+amount)
   g.strokeStyle=col;g.lineWidth=w;g.stroke()
 }
 function foil(x,y,r,col=gold){
   g.beginPath();g.arc(x,y,r,0,turn);g.fillStyle=col;g.fill()
 }
 const bg=g.createLinearGradient(0,0,430,787)
 bg.addColorStop(0,row?tint:'#3c3834');bg.addColorStop(.55,row?'#242526':'#232120');bg.addColorStop(1,'#201d1b')
 g.fillStyle=bg;g.fillRect(0,0,640,787)
 g.lineWidth=1.5;g.strokeStyle='#deb68380';g.strokeRect(21,21,598,744)
 g.lineWidth=.86;g.strokeStyle='#deb68351';g.strokeRect(28,28,584,730)
 g.save()
 g.translate(320,row?183:290);g.scale(.937,.937);g.translate(-320,-212)
 g.shadowColor='#080604';g.shadowOffsetY=2;g.shadowBlur=2
 let first,second
 switch(name){
   case 'Identity':{
     // Fingerprint ridges, with the distortion derived from the principle.
     let seed=0
     for(const ch of title)seed=(seed+ch.codePointAt(0))%41
     for(let i=0;i<10;i++){
       const pts=[],r=9+i*10
       for(let k=0;k<=66;k++){
         const a=.42+5.87*k/66
         pts.push([320+.79*r*sin(a)+9*sin(r*cos(a)*.044+seed),212-r*cos(a)])
       }
       stroke(pts,3,i%3?gold:ivory)
     }
     first=f.example
     break
   }
   case 'Health':{
     const haveEnergy=present(f.energy)
     for(let i=0;i<10;i++)arc(108,haveEnergy?9:3,haveEnergy&&i>=+f.energy?'#eecc9540':gold,-PI/2+i*turn/10,.508)
     g.beginPath();g.arc(320,212,66,-.85,1.33*PI)
     g.bezierCurveTo(252,235,339,270,363,162)
     g.closePath();g.fillStyle=ivory;g.fill()
     foil(348,195,5);foil(327,157,3)
     first=join(present(f.hours)&&f.hours+' h sleep',haveEnergy&&'Energy '+f.energy+'/10')
     break
   }
   case 'Time':{
     const start=/^([01]\d|2[0-3]):([0-5]\d)/.exec(f.start)
     const minutes=present(f.minutes)&&+f.minutes
     const stamp=(t,r)=>[320+sin(t*turn)*r,212-cos(t*turn)*r]
     arc(106)
     for(let i=0;i<12;i++)stroke([stamp(i/12,86),stamp(i/12,96)],3.5)
     if(start){
       const t=(+start[1]*60 + +start[2])/720
       if(minutes)arc(112,11,ivory,t*turn-PI/2,turn*Math.min(1,minutes/720))
       stroke([stamp(t,-11),stamp(t,55)],9)
       stroke([stamp(t*12,-15),stamp(t*12,77)],4,ivory)
     }else if(minutes)lines(String(minutes),210,47,1,true)
     if(start||!minutes)foil(320,212,7)
     first=join(f.start,minutes&&minutes+' min')
     break
   }
   case 'People':{
     arc(104,3);arc(114,1.2)
     for(let k=0;k<4;k++)foil(320+109*sin(k*PI/2),212+109*cos(k*PI/2),6)
     if(row){
       const words=title.split(' '),initials=Array.from(words[0])[0]+(words.length>1?Array.from(words.at(-1))[0]:'')
       lines(initials.toUpperCase(),217,87,1,true,ivory,162)
     }else for(const sign of [-1,1])arc(48,3,ivory,0,turn,320+31*sign)
     first=f.group
     second=f.next?'Reach out '+when(f.next):''
     break
   }
   case 'Career':{
     for(let i=0;i<7;i++){
       const x=215+i*28,y=295-i*19
       stroke([[x,y],[x+28,y],[x+28,y-19]],4)
       stroke([[x,y+7],[x,308]],1,muted)
     }
     stroke([[411,162],[411,92],[455,107],[411,124]],4,ivory)
     first=f.step&&'Next · '+f.step
     second=f.review&&'Review '+when(f.review)
     break
   }
   case 'Brand':{
     stroke([[105,107],[535,107]],3)
     stroke([[105,118],[535,118]],1)
     lines((f.channel||'The studio').toUpperCase(),168,39,1,true,ivory,398)
     stroke([[105,213],[535,213]],2)
     for(const x of [106,258,410])for(let i=0;i<6;i++){
       stroke([[x,238+i*13],[x+122-(i===5?37:0),238+i*13]],2,muted)
     }
     first=f.status
     second=f.audience&&'For '+f.audience
     break
   }
   case 'Business':{
     const closed=['Decided','Closed'].includes(f.status)
     stroke([[320,94],[393,176],[320,258],[247,176],[320,94]],3)
     stroke([[247,176],[185,176],[185,289],[243,289]],3)
     stroke([[393,176],[455,176],[455,289],[397,289]],3)
     foil(243,289,9);foil(397,289,9)
     if(closed)stroke([[291,174],[315,195],[349,154]],7,ivory)
     else foil(320,176,10)
     first=join(f.status,f.owner)
     second=f.review&&'Revisit '+when(f.review)
     break
   }
   case 'Finance':{
     const amount=present(f.amount),target=present(f.target)&&+f.target>0
     arc(103,9,'#e5ce9955')
     if(amount&&target){
       const share=Math.max(0,Math.min(1,f.amount/f.target))
       arc(103,11,gold,-PI/2,share*turn)
       lines(Math.floor(share*100)+'%',218,56,1,true,ivory,165)
     }else{
       for(let i=0;i<3;i++)stroke([[288+i*32,252],[288+i*32,221-i*29]],15)
     }
     first=join(amount&&[f.currency,f.amount].filter(Boolean).join(' ')+' saved')
     second=target&&'Target '+[f.currency,f.target].filter(Boolean).join(' ')
     break
   }
   case 'Lifestyle':{
     g.save();g.translate(320,212);g.rotate(-.12);g.translate(-320,-212)
     g.setLineDash([9,9]);g.lineWidth=4;g.strokeStyle=gold;g.strokeRect(165,109,310,206);g.setLineDash([])
     g.strokeRect(176,120,288,184)
     for(let i=0;i<4;i++){
       stroke(Array.from({length:41},(_,k)=>[192+k*6.4,235+i*15+4*sin(k*.48+i*.37)]),2)
     }
     arc(49,4,ivory,PI,PI,320,220)
     stroke([[191,220],[449,220]],2)
     g.restore()
     first=f.place;second=f.with&&'With '+f.with
     break
   }
   case 'Legacy':{
     stroke([[181,123],[459,123],[459,301],[181,301],[181,123]],3)
     stroke([[182,301],[294,207],[347,207],[458,301]],2)
     stroke([[183,124],[320,224],[457,124]],4)
     foil(320,223,31,'#9d6641');arc(25,2,ivory,0,turn,320,223)
     for(let i=0;i<6;i++){
       g.beginPath();g.ellipse(320,223,16,9,i*PI/6,0,turn);g.lineWidth=1.2;g.stroke()
     }
     first=f.to&&'For '+f.to;second=f.revisit&&'Read again '+when(f.revisit)
     break
   }
 }
 g.restore()
 if(row){
   const info=[first,second].filter(v=>v&&clean(v))
   lines(title,info.length?421:477,54,3,true,ivory)
   if(info.length===1)lines(info[0],580,32,2)
   else if(info.length===2){lines(info[0],558,32);lines(info[1],603,31)}
   stroke([[278,655],[362,655]],2,muted)
   lines(when(row.date),705,31,1,false,'#e2d8c9')
 }else{
   stroke([[278,455],[362,455]],2,muted)
   lines('New '+subject.toLowerCase(),528,49,1,true,ivory)
 }
 g.restore()
}

export function makeInscription(name,index){
 const canvas=document.createElement('canvas')
 canvas.width=896;canvas.height=1101
 const ink=new T.CanvasTexture(canvas)
 ink.colorSpace=T.SRGBColorSpace;ink.anisotropy=4
 const sweep={value:1}
 const material=new T.MeshBasicMaterial({map:ink,toneMapped:false})
 material.onBeforeCompile=shader=>{
   shader.uniforms.burnished=sweep
   shader.fragmentShader='uniform float burnished;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec2 p=vMapUv;
     float fibre=fract(52.982*fract(dot(floor(p*vec2(896.,1101.)),vec2(.06711,.005837))));
     outgoingLight=outgoingLight*(.94+.12*fibre)+.002*fibre;
     float edge=abs(p.x-.39*p.y+1.-2.5*burnished);
     float glint=exp(-edge*edge*30.)+.52*exp(-edge*edge*230.);
     outgoingLight+=glint*vec3(.92,.694,.359)*(.078+.37*outgoingLight.r);
     #include <opaque_fragment>
   `)
 }
 const plane=new T.Mesh(new T.PlaneGeometry(1.4,1.72),material)
 plane.userData.index=index
 const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches
 let token=0
 function paint(row,focus=false){
   const id=++token
   engrave(canvas.getContext('2d'),name,row)
   if(row?.photo){
     const image=new Image()
     image.onload=()=>{
       if(token!==id)return
       const ctx=canvas.getContext('2d')
       ctx.save()
       ctx.scale(canvas.width/640,canvas.width/640)
       const scale=Math.max(520/image.width,325/image.height)
       ctx.beginPath();ctx.rect(60,50,520,325);ctx.clip()
       ctx.drawImage(image,320-image.width*scale/2,212-image.height*scale/2,image.width*scale,image.height*scale)
       ctx.restore();ink.needsUpdate=true
       window.dispatchEvent(new Event('resize'))
     }
     image.src=row.photo
   }
   ink.needsUpdate=true
   sweep.value=focus&&!reduced?0:1
 }
 function update(dt){
   if(sweep.value>=1)return false
   sweep.value=Math.min(1,sweep.value+dt/2.4)
   return true
 }
 paint()
 return {plane,paint,update}
}
