import {icon} from './craft';
import css from './pillarSaved.css?inline';

// The verified result lives on this visit to the real dashboard. Mount it
// outside .psView so loading the rest of the record cannot erase it.
export function showSavedGoal(index:number,goal:string,label:string,routine=''){
 const host=document.querySelector<HTMLElement>('#dialog .psSheet[data-pillar="'+index+'"]:not(.psEdit,.psPreview) .lsBody');
 if(!host)return;
 if(!document.getElementById('pillarSavedStyle')){
  const style=document.createElement('style');
  style.id='pillarSavedStyle';style.textContent=css;document.head.append(style)
 }
 host.querySelector('.psGoalSaved')?.remove();
 const receipt=document.createElement('section');
 receipt.className='psGoalSaved';
 const result=document.createElement('div');
 result.setAttribute('role','status');
 const heading=document.createElement('span');
 heading.innerHTML=icon('tick',17);heading.append(label);
 const entry=document.createElement('strong');
 entry.dir='auto';entry.textContent=goal;
 result.append(heading,entry);
 if(routine){
  const detail=document.createElement('p');
  detail.dir='auto';detail.textContent=routine;result.append(detail)
 }
 receipt.append(result);host.prepend(receipt);
 return receipt
}
