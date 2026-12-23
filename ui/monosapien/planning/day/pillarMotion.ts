import {inner} from './motionInner';
import {growth} from './motionGrowth';
import {outer} from './motionOuter';
import {motionAllowed,onVisualMotion} from './visualMotion';

// Orbit symbols, cards and full scenes share one clock. Only visible
// pieces have a running canvas. Distant cards sample it less often.
const visible=new Set<Artwork>();
let request=0,epoch=0,last=0;
function wake(){
 if(!request&&visible.size&&!document.hidden&&motionAllowed())request=requestAnimationFrame(paint)
}
function paint(ms:number){
 request=0;
 if(document.hidden||!motionAllowed())return;
 if(last)epoch+=Math.min(100,ms-last)/1000;
 last=ms;
 // A tour keeps the carousel mounted while the guide is inside a pillar.
 // Spend those frames on the portrait and the visible dashboard only.
 const tour=document.getElementById('glide');
 const covered=tour&&document.getElementById('briefRow')?.style.opacity==='0';
 if(!tour?.classList.contains('glPaused')){
  for(const art of visible){
   if(covered&&art.closest('.brPlate'))continue;
   art.paint(ms,epoch)
  }
 }
 if(!visible.size)last=0;
 wake()
}
const viewport=new IntersectionObserver(entries=>{
 for(const entry of entries){
  const el=entry.target as Artwork;
  if(entry.isIntersecting&&el.isConnected){visible.add(el);el.due=0}
  else visible.delete(el)
 }
 wake()
});
document.addEventListener('visibilitychange',()=>{last=0;wake()});
onVisualMotion(()=>{last=0;wake()});

class Artwork extends HTMLElement{
 due=0;
 private n=0;
 private hero=false;
 private card:HTMLElement|null=null;
 private pin:HTMLButtonElement|null=null;
 private ctx:CanvasRenderingContext2D|null=null;
 private failed=false;
 connectedCallback(){
  this.n=Number(this.dataset.n);
  this.hero=this.parentElement?.classList.contains('psScene')||this.classList.contains('brFlying');
  this.card=this.closest('.brPlate');
  this.pin=this.closest('#orbit button');
  viewport.observe(this);
 }
 disconnectedCallback(){viewport.unobserve(this);visible.delete(this)}
 paint(ms:number,t:number){
  if(this.failed||ms<this.due)return;
  const art=this.firstElementChild as HTMLImageElement;
  if(!art?.naturalWidth||!art.complete)return;
  const a=Number((this.pin||this.card)?.style.opacity||1);
  // Covered symbols keep their last frame. The same engraving is now
  // being drawn on a card or in the open pillar.
  if(this.pin){
   if(!document.getElementById('dialog')?.hidden||this.pin.closest('.inBrief,.dcWriting,.asleep,.inArrival:not(.arrOrbit)')){
    this.due=ms+180;return
   }
   // All twelve images are present on first paint. Distribute the
   // initial canvas work across frames instead of blocking the portrait.
   if(!this.ctx&&!this.due){this.due=ms+1+this.n*15;return}
  }
  // The cover already contains the high-resolution original. Give the
  // first frames to the 3D transition before painting animated textures.
  if(this.card?.closest('.brArriving')){this.due=ms+70;return}
  const focus=this.hero||this.card?.classList.contains('brNow')||this.pin?.matches(':hover,:focus-visible')||this.matches(':hover');
  if(a<.04){this.due=ms+100;return}
  this.due=ms+(this.pin?(focus?42:a>.78?68:a>.55?98:148):focus?29:a>.58?58:115);
  if(!this.ctx){
   const canvas=document.createElement('canvas');
   canvas.setAttribute('aria-hidden','true');
   canvas.width=this.pin?240:this.hero?(this.closest('.glVisit')?480:1080):this.card?600:420;canvas.height=canvas.width*7/15;
   this.ctx=canvas.getContext('2d',{alpha:false});
   if(!this.ctx){this.failed=true;return}
   this.append(canvas);
  }
  const c=this.ctx;
  try{
   c.save();
   c.setTransform(c.canvas.width/600,0,0,c.canvas.height/280,0,0);
   c.clearRect(0,0,600,280);
   (this.n<4?inner:this.n<8?growth:outer)(c,this.n,t,art,!!this.hero);
   c.restore();
  }catch(error){
   this.failed=true;c.canvas.remove();console.warn('Static engraving',this.n,error)
  }
 }
}
if(!customElements.get('ms-art'))customElements.define('ms-art',Artwork);
export const engraving=(n:number)=>'<ms-art data-n="'+n+'"><img alt="" draggable="false" width="1200" height="560" src="'+(window as any).pictures.signatures[n]+'"></ms-art>';
export const orbitEngraving=(n:number)=>'<span class="gem orbitArt" aria-hidden="true">'+engraving(n)+'</span>';
