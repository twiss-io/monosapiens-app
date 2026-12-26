type Axis={label:string,start:number|null,now:number|null,goal:number|null};
const stages=['Learning','Practice','Applied','Repeated'];
const layers=['start','now','goal'] as const;
const legend={start:'Start',now:'Now',goal:'Goal'};
const stage=(n:number|null)=>n!=null && Number.isInteger(n) ? stages[n-1] : undefined;
const point=(i:number,r:number)=>{
 const angle=i*Math.PI/3;
 return [Math.sin(angle)*r,-Math.cos(angle)*r].map(n=>+n.toFixed(2));
};

// No missing value is drawn at the origin. Only neighbours with observations
// in the same layer are joined, and only a complete series encloses an area.
export function mountGrowthWeb(host:HTMLElement,axes:Axis[],selected:number,onPick:(index:number)=>void):void{
 const restore=host.contains(document.activeElement);
 const root=document.createElement('div');
 root.className='gwWeb';
 root.setAttribute('role','group');
 root.setAttribute('aria-label','Growth by skill. Rings from the centre show learning, practice, applied and repeated use.');
 const compass=document.createElement('div');
 compass.className='gwCompass';
 const plot=document.createElement('div');
 plot.className='gwPlot';
 plot.setAttribute('aria-hidden','true');
 compass.append(plot);
 const labels=axes.map(({label,now},i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.className='gwAxis';
  button.dataset.axis=String(i);
  button.setAttribute('aria-label',[label,...layers.map(k=>legend[k]+' '+(stage(axes[i][k])||(k==='goal'?'not set':'unknown')))].join(', '));
  const name=document.createElement('span'),value=document.createElement('small');
  name.textContent=label;
  value.textContent=stage(now)||'—';
  button.append(name,value);
  button.onclick=()=>choose(i);
  button.onkeydown=event=>{
   if(event.altKey||event.ctrlKey||event.metaKey)return;
   const next=event.key==='ArrowRight'||event.key==='ArrowDown' ? (i+1)%axes.length :
    event.key==='ArrowLeft'||event.key==='ArrowUp' ? (i+axes.length-1)%axes.length : null;
   if(next==null)return;
   event.preventDefault();
   labels[next].focus({preventScroll:true});
   choose(next);
  };
  compass.append(button);
  return button;
 });
 const outline=(r:number)=>axes.map((_,i)=>point(i,r)).join(' ');
 const grid=[1,2,3,4].map(n=>'<polygon points="'+outline(n*23)+'"/>').join('')+
  axes.map((_,i)=>'<path d="M0 0L'+point(i,92)+'"/>').join('');
 const paths:string[]=[],marks:string[]=[],keys:string[]=[];
 for(const k of layers){
  const dots=axes.map((a,i)=>stage(a[k])?point(i,a[k]!*23):null);
  if(!dots.some(Boolean))continue;
  keys.push('<span class="gw-'+k+'"><i></i>'+legend[k]+'</span>');
  const d=dots.map((p,i)=>{
   if(!p)return '';
   const q=dots[(i+1)%dots.length];
   const marker=k==='goal'?'<path d="M0 -9L9 0 0 9 -9 0Z"/>' :
    k==='start'?'<circle r="4.9"/>' : '<circle r="3.1"/>';
   marks.push('<g class="gw-'+k+'" transform="translate('+p+')">'+marker+'</g>');
   return q?'M'+p+'L'+q:'';
  }).join('');
  if(d)paths.push('<path class="gw-'+k+'" d="'+d+'"/>');
  if(k==='now'&&dots.every(Boolean))paths.unshift('<polygon class="gwArea" points="'+dots.join(' ')+'"/>');
 }
 if(axes.some(a=>!stage(a.now)))keys.push('<span>— &nbsp;No stage yet</span>');
 // Whole sectors make sparse points and small markers tappable. Their
 // equivalent keyboard controls carry every layer's value in plain text.
 const sectors=axes.map((_,i)=>'<path data-axis="'+i+'" d="M'+point(i-.5,10)+'L'+point(i-.5,120)+'L'+point(i+.5,120)+'L'+point(i+.5,10)+'Z"/>').join('');
 plot.innerHTML='<svg viewBox="-108 -108 216 216" fill="none">'+
  '<g class="gwGrid">'+grid+'</g><path class="gwRay"/>'+paths.join('')+
  '<g class="gwPoints">'+marks.join('')+'</g><g class="gwTargets">'+sectors+'</g></svg>';
 plot.onclick=event=>{
  const index=(event.target as Element).getAttribute('data-axis');
  if(index!=null)choose(Number(index));
 };
 const key=document.createElement('div');
 key.className='gwKey';
 key.innerHTML=keys.join('');
 root.append(compass,key);
 host.replaceChildren(root);
 const initial=labels[selected]?selected:0;
 highlight(initial);
 if(restore)labels[initial]?.focus({preventScroll:true});
 function highlight(i:number){
  labels.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
  plot.querySelector('.gwRay')!.setAttribute('d','M0 0L'+point(i,100));
 }
 function choose(i:number){
  highlight(i);
  onPick(i);
 }
}
