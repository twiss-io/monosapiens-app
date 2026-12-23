// Short events shape a continuous pose. Never retain the words, audio or a history of user actions.
export interface Expression {
 turn:number
 tilt:number
 pitch:number
 breath:number
 reach:number
 weight:number
 wave:number
 strength:number
}
const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const ease=(n:number)=>{const v=clamp(n);return v*v*(3-2*v)};
const pulse=(age:number,rise:number,fall:number)=>age<rise?ease(age/rise):ease(1-(age-rise)/fall);
const damp=(v:number,target:number,dt:number,tau:number)=>v+(target-v)*(1-Math.exp(-dt/tau));

// Start at the neck and follow the real pauses and rises in the two envelopes.
// One turn gets one preferred shoulder, then the next turn changes the angle.
export function expressions(){
 const pose:Expression={turn:0,tilt:0,pitch:0,breath:0,reach:0,weight:0,wave:0,strength:0};
 const sides=[-1,.9,-.8,1];
 let index=0,side=sides[0],started=-10,phrase=-10,waiting=-10,answer=-10;
 let cueAt=-10,kind='plain',peakAt=-10,accent=0,average=0;
 let waveAt=-10,outward=false,power=0;
 function illuminate(now:number,reverse:boolean,value:number){
  // Reverse a fading sweep only at a genuine change of speaker.
  if(now-waveAt<(reverse===outward?1.85:.48))return;
  waveAt=now;outward=reverse;power=value
 }
 function cue(now:number,text:string){
  const line=text.trim();
  if(!line)return;
  cueAt=now;
  kind=/[?？][”"'’)]?$/.test(line)?'question':
   /^(?:hey|hi|hello|welcome|good (?:morning|afternoon|evening))\b/i.test(line)?'welcome':
   /[!！][”"'’)]?$/.test(line)?'bright':'plain'
 }
 return {
  cue,
  listen(now:number){
   side=sides[index++%sides.length];
   started=now;phrase=answer=cueAt=-10;
   illuminate(now,false,.34)
  },
  hear(now:number){
   phrase=now;
   // The first words replace the quieter invitation at the microphone.
   if(!outward&&now-waveAt<.48)power=.68;
   else illuminate(now,false,.72)
  },
  consider(now:number){waiting=now},
  speak(now:number){
   if(now-answer<.85)return;
   const first=now-answer>1.8;
   answer=now;peakAt=now;average=0;accent=.48;
   illuminate(now,true,first?.95:.62)
  },
  reset(){
   started=phrase=waiting=answer=cueAt=peakAt=waveAt=-10;
   average=accent=0;kind='plain'
  },
  step(now:number,dt:number,listen:number,heard:number,think:number,speech:number,reply:number,confirm:number){
   const onset=now-answer;
   const focus=listen*(.48+.27*pulse(now-started,.42,.94)+.34*pulse(now-phrase,.46,1.32)+.22*heard);
   const reflect=think*(.5+.5*pulse(now-waiting,.47,1.36));
   const voiced=now-cueAt<6;
   const curious=voiced&&kind==='question'?reply:0;
   const greeting=voiced&&kind==='welcome'?reply:0;
   const warm=voiced&&kind==='bright'?reply:0;
   // Let the first word lift the head. Strong syllables after a breath may
   // lead to a second, smaller emphasis. Never animate every audio packet.
   if(reply>.35&&speech>.37&&speech>average+.12&&now-peakAt>1.06){
    peakAt=now;accent=clamp(.25+speech-average);
    if(accent>.55)illuminate(now,true,.56)
   }
   average=damp(average,speech,dt,.43);
   const emphasis=accent*reply*pulse(now-peakAt,.21,.47);
   const answerArc=reply*pulse(onset,.4,1.17);
   // Greeting is a small bow and return. A question settles at a listening angle.
   // Shift the torso towards one shoulder as the head comes forward.
   // Reach governs depth, weight governs lateral balance. Keep the lean
   // through the silence after a phrase so the nod has a stable starting pose.
   const reach=listen*.78+.32*focus+.14*reflect+.18*curious;
   const weight=side*(.63*listen+.34*focus-.48*reflect-.34*answerArc+.3*curious);
   const turn=side*(.125*focus+.035*listen-.115*reflect-.096*answerArc+.084*curious+.06*confirm);
   const tilt=side*(.082*focus+.043*listen-.063*reflect+.082*curious-.04*answerArc+.022*emphasis);
   const pitch=.024*focus-.018*reflect-.044*answerArc-.028*curious-.028*warm+
    .129*greeting*pulse(onset,.48,.6)+.063*emphasis+.068*confirm;
   pose.reach=damp(pose.reach,reach,dt,.17);
   pose.weight=damp(pose.weight,weight,dt,.23);
   pose.turn=damp(pose.turn,turn,dt,.175);
   pose.tilt=damp(pose.tilt,tilt,dt,.155);
   pose.pitch=damp(pose.pitch,pitch,dt,.115);
   pose.breath=damp(pose.breath,.31*focus+.66*answerArc+.19*emphasis+.21*reflect,dt,.23);
   // Follow a curved seam across the existing material, in towards the
   // crown for speech heard, back over the shoulders for speech delivered.
   const time=clamp((now-waveAt)/1.18);
   pose.wave=outward?.045+.86*time:.9-.86*time;
   pose.strength=power*pulse(time,.34,.66);
   return pose
  }
 }
}
