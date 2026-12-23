import type {Expression} from './expressions';

const clamp=(x:number,low:number,high:number)=>Math.max(low,Math.min(high,x));
const curve=(t:number)=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const arc=(t:number,rise:number,fall:number)=>t<rise?curve(t/rise):curve(1-(t-rise)/fall);

// Add small gaze and posture beats to the original artist's depth field.
// The renderer owns the clock, so a real pause freezes the movement. A
// question holds the camera but leaves the neck and shoulders responsive.
export function guideMovement(){
 let last='',phase='',attention='',entered=0,acted=0,focused=0;
 let turn=0,tilt=0,pitch=0,reach=0,weight=0,breath=0,active=false;
 const out:Expression={turn,tilt,pitch,reach,weight,breath,wave:0,strength:0};
 return (base:Expression,clock:number,dt:number,listening:boolean,writing:boolean,
  thinking:boolean,spoken:number,reply:number,confirm:number,nod:number)=>{
  const tour=document.getElementById('glide');
  const pane=tour||document.querySelector<HTMLElement>('.careerPanel:not([hidden])');
  if(!pane&&!active)return base;
  const scene=tour?.parentElement?.dataset.glide||(pane?'career-panel':'');
  const visit=tour?.classList.contains('visiting')?tour.querySelector<HTMLElement>('.glVisit'):null;
  const stage=visit?.dataset.phase||'';
  const n=Number(visit?.dataset.pillar||0);
  const mode=pane?.dataset.attention||(listening?'listen':writing?'typing':thinking?'think':'');
  if(scene!==last){entered=clock;last=scene;phase=''}
  if(stage!==phase){phase=stage;acted=clock}
  if(attention!==mode){attention=mode;focused=clock}
  const age=clock-entered,beat=clock-acted,asking=clock-focused;
  const portrait=innerWidth<=680&&innerHeight>innerWidth;
  const user=!!(mode||tour?.hasAttribute('data-interview'));
  const listen=mode==='listen',type=mode==='typing',think=mode==='think';
  // Look at the highlighted control first. The shoulders arrive a fraction
  // later. Turn back to the viewer as the example is written in the card.
  const indicate=stage==='show'?1:stage==='example'?1-curve((beat-.22)/.82):0;
  const side=visit?(portrait ? .18 : 1):scene==='memory'||scene==='day'?(portrait?-.14 : -1):0;
  const point=user?0:side*(visit ? .22+.78*indicate : 1);
  const weightShift=Math.sin(clock*1.23+.31)*.67+Math.sin(clock*.53-.45)*.33;
  const accent=stage==='example'&&!user?arc(beat-.04,.29,.51):0;
  const hello=scene==='hello'&&!mode?arc(age-.16,.35,.57):0;
  const settle=scene==='return'?arc(age-.46,.32,.66):0;
  const agree=mode==='confirm'?arc(asking,.29,.49):0;
  const speaker=reply*spoken;
  const lookDown=visit?indicate*(portrait ? .094 : .038):0;
  const direction=n%2===0?1:-1;
  const inclination=type ? .067 : listen ? .048 : think?-.05 : 0;
  const dip=(accent*(n%3===1 ? .069 : .096)+hello*.075+settle*.06+agree*.11)*
   (1-.85*Math.max(confirm,nod));
  // No words or audio are stored. The existing speech meter moves the
  // fabric. Only its slower emphasis reaches the posture of the head.
  const follow=(v:number,target:number,tau:number)=>v+((pane?target:0)-v)*(1-Math.exp(-dt/tau));
  turn=follow(turn,.129*point+.023*weightShift+direction*(inclination*.68+.028*speaker),.165);
  tilt=follow(tilt,.054*point+direction*(inclination*.72+.018*speaker)+.012*weightShift,.21);
  pitch=follow(pitch,dip+(user?0:lookDown)+inclination*.7+.032*speaker+.011*Math.sin(clock*.97),.106);
  reach=follow(reach,(listen ? .34 : type ? .5 : think ? .17 : user ? .11 : .05)+.12*indicate+.15*accent+.12*speaker,.255);
  weight=follow(weight,.46*point+.33*weightShift+direction*(type ? .36 : listen ? .25 : .14*speaker),.34);
  breath=follow(breath,.15*accent+.27*speaker+.11*indicate,.29);
  active=!!pane||Math.abs(turn)+Math.abs(tilt)+Math.abs(pitch)+Math.abs(weight)+Math.abs(reach)>.002;
  // Keep the normal conversation's larger lean and nod within the same
  // range as on Overview. Never feed the extra offsets back into its springs.
  out.turn=clamp(base.turn+turn,-.198,.198);
  out.tilt=clamp(base.tilt+tilt,-.138,.138);
  out.pitch=clamp(base.pitch+pitch,-.10,.168);
  out.reach=clamp(base.reach+reach,0,1.11);
  out.weight=clamp(base.weight+weight,-1.12,1.12);
  out.breath=base.breath+breath;out.strength=base.strength;out.wave=base.wave;
  return out
 }
}
