import {release} from './release';

// Respect the device preference. A viewer on a remote desktop can opt in
// without changing the host's accessibility settings.
const pref=matchMedia('(prefers-reduced-motion: reduce)');
let enabled=false;
const listeners=new Set<()=>void>();
export const motionAllowed=()=>!pref.matches||enabled;
export function onVisualMotion(change:()=>void){listeners.add(change)}
function notify(){
 document.body.classList.toggle('artMotion',motionAllowed());
 listeners.forEach(fn=>fn())
}
export function motionControl(){
 if(release){
  // No play icon in the header. Offer a temporary, explicit opt-in only
  // when the device's motion preference would otherwise keep the art still.
  pref.addEventListener('change',()=>{enabled=false;syncMotionOption();notify()});
  notify();return
 }
 const bar=document.querySelector('#desktop .dcTools');
 if(!bar)return;
 const button=document.createElement('button');
 button.id='playArt';button.type='button';button.className='dcIcon';
 const paint=()=>{
  button.hidden=!pref.matches;
  button.setAttribute('aria-pressed',String(enabled));
  button.title=enabled?'Pause sculpture and pillar motion':'Animate sculpture and pillars';
  button.setAttribute('aria-label',button.title);
  button.innerHTML='<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.45"><circle cx="12" cy="12" r="9.25"/>'+(enabled?'<path d="M10 9v6m4-6v6"/>':'<path d="m10 8 6 4-6 4Z" fill="currentColor" stroke-width=".5"/>')+'</svg>';
 };
 button.onclick=()=>{enabled=!enabled;paint();notify()};
 bar.prepend(button);
 pref.addEventListener('change',()=>{enabled=false;paint();notify()});
 paint();notify()
}

export function syncMotionOption(){
 const b=document.querySelector<HTMLButtonElement>('.personalSpace [data-motion]');
 if(!b)return;
 b.hidden=!pref.matches;
 b.setAttribute('aria-checked',String(enabled));
 b.onclick=()=>{
  if(!pref.matches)return;
  enabled=!enabled;
  b.setAttribute('aria-checked',String(enabled));
  notify()
 }
}
