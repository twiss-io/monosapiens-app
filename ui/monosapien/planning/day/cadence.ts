// Per-browser consent and a single coarse playback preference. No audio,
// transcript, pitch measurements or per-turn history go into storage.
const key='ms.voice.cadence.v1';
type Profile={enabled:boolean;count:number;shift:number};
let generation=0;
if(typeof window!=='undefined')window.addEventListener('storage',e=>{
 if(e.key===key||e.key===null)generation++
});
function read():Profile{
 try{
  const {enabled,count,shift}=JSON.parse(localStorage.getItem(key)||'{}');
  if(typeof enabled==='boolean'&&Number.isInteger(count)&&count>=0&&count<=12&&
     Number.isInteger(shift)&&Math.abs(shift)<=7&&(count||!shift))return {enabled,count,shift}
 }catch{}
 return {enabled:false,count:0,shift:0}
}
function write(profile:Profile){
 try{localStorage.setItem(key,JSON.stringify(profile));return true}catch{return false}
}
export function enableCadence(enabled:boolean){
 generation++;
 return write({...read(),enabled:enabled===true})
}
export function resetCadence(){
 generation++;
 try{localStorage.removeItem(key);return true}catch{return false}
}
export function cadenceState(){
 const {enabled,count,shift}=read();
 // Web Audio changes the tempo and pitch of the stock voice together.
 // Ease in over three messages. One unusual turn has limited influence.
 const rate=enabled?(100+Math.round(shift*Math.min(count,3)/3))/100:1;
 const summary=!enabled?(count?'Paused':'Off'):!count?'Waiting for a longer voice message':
  rate<1?'A little slower and lower':rate>1?'A little faster and higher':'Close to the original voice';
 return {enabled,count,rate,summary}
}

// Each 40 ms window votes for a broad vocal register. Look for the first
// strong repeat in the waveform. Silence and non-periodic sound have no vote.
function register(frame:Float32Array){
 let mean=0,energy=0;
 for(const x of frame)mean+=x/frame.length;
 for(let i=0;i<frame.length;i++){frame[i]-=mean;energy+=frame[i]*frame[i]}
 if(energy<frame.length*200**2)return;
 let previous=0;
 for(let lag=6;lag<=58;lag++){
  let dot=0,total=0;
  for(let j=lag;j<frame.length;j++){
   const a=frame[j-lag],b=frame[j];
   dot+=a*b;total+=a*a+b*b
  }
  const similarity=2*dot/total;
  if(previous>.68&&similarity<previous){
   if(lag<13)return;
   return lag>32?-1:lag<22?1:0
  }
  previous=similarity
 }
}

export function makeCadenceMeter(){
 const epoch=generation;
 if(!read().enabled)return {feed(_pcm:ArrayBuffer){},commit(_transcript:string){}};
 // Average groups of four 16 kHz samples into one short 4 kHz window.
 const frame=new Float32Array(160);
 let consumed=false,pos=0,sum=0,ticks=0,first=0,last=0,voiced=0,votes=0;
 function feed(pcm:ArrayBuffer){
  if(consumed||epoch!==generation||!pcm.byteLength||pcm.byteLength%2)return;
  const view=new DataView(pcm);
  for(let i=0;i<view.byteLength&&ticks<2250;i+=2){
   sum+=view.getInt16(i,true);
   if(++pos%4)continue;
   frame[pos/4-1]=sum/4;sum=0;
   if(pos!==640)continue;
   pos=0;ticks++;
   const vote=register(frame);
   frame.fill(0);
   if(vote===undefined)continue;
   if(!first)first=ticks;
   last=ticks;voiced++;votes+=vote
  }
 }
 // Only the final transcript of an explicitly sent voice chat can commit.
 function commit(transcript:string){
  if(consumed||epoch!==generation)return;
  consumed=true;frame.fill(0);
  const profile=read(),span=last-first+1;
  if(!profile.enabled||voiced<50||voiced<span*.25||typeof transcript!=='string')return;
  const words=transcript.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)*/gu)?.length||0;
  const pace=words*60/(span*.04);
  if(words<4||pace<40||pace>350)return;
  const tempo=pace<120?-1:pace>170?1:0;
  const tone=Math.abs(votes)>voiced*.45?Math.sign(votes):0;
  const target=tempo*5+tone*2;
  const count=Math.min(profile.count+1,12);
  const delta=(target-profile.shift)/Math.min(4,count);
  const shift=profile.shift+Math.sign(delta)*Math.ceil(Math.abs(delta));
  write({enabled:true,count,shift})
 }
 return {feed,commit}
}
