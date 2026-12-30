// All audio stays inside the room document. Nothing plays on entering Faith.
// Unlock the device during the user's gesture, then fade in once seated.
export function quietSession({el,btn,notify,reflect,nav}){
 let audio,source,gain,clock,timer,requested=false,stopped=true,loading=false,paused=false
 let deadline,remaining,display,pauseButton,musicButton,level
 const volume=()=>Number(level?.value||0)/100
 function fade(target,seconds=.35){
  if(!gain||!audio)return
  const t=audio.currentTime
  gain.gain.cancelScheduledValues(t)
  gain.gain.setValueAtTime(gain.gain.value,t)
  gain.gain.linearRampToValueAtTime(target,t+seconds)
 }
 function silence(){
  if(source){source.stop();source.disconnect();source=null}
  if(audio){audio.close().catch(()=>{});audio=null}
  gain=null;loading=false
 }
 function stop(){
  stopped=true;paused=false;requested=false
  clearInterval(timer);timer=null
  clock?.remove();clock=level=musicButton=null
  document.body.classList.remove('meditating')
  silence()
 }
 function sync(){
  if(!musicButton)return
  musicButton.textContent=requested?'Music on':'Music off'
  musicButton.setAttribute('aria-pressed',String(requested))
  level.hidden=!requested
 }
 async function play(){
  if(loading||stopped||!requested)return
  let ctx
  try{
   if(!window.AudioContext)throw Error('No audio support')
   ctx=audio??=new AudioContext()
   loading=true
   await ctx.resume()
   if(audio!==ctx||stopped)return
   if(!source){
    const data=document.getElementById('stillWater').content.textContent.split(',')[1]
    const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    const buffer=await ctx.decodeAudioData(bytes.buffer)
    if(audio!==ctx||stopped)return
    gain=ctx.createGain();gain.gain.value=0;gain.connect(ctx.destination)
    source=ctx.createBufferSource();source.buffer=buffer;source.loop=true
    source.connect(gain);source.start()
   }
   if(requested&&!paused)fade(volume(),1.6)
  }catch{
   if(ctx&&audio!==ctx)return
   silence();requested=false;sync()
   notify('The music couldn’t play. Your timer still works.')
  }finally{if(audio===ctx)loading=false}
 }
 function tick(){
  if(stopped||paused)return
  remaining=Math.max(0,deadline-performance.now())
  const seconds=Math.ceil(remaining/1000)
  display.textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')
  if(remaining<=3000&&requested)fade(0,remaining/1000)
  if(!remaining){stop();notify('Your quiet time is complete.','Reflect',()=>reflect(),14000)}
 }
 function pause(){
  if(stopped||paused)return
  tick()
  if(stopped)return
  paused=true
  pauseButton.textContent='Resume'
  fade(0,.15)
 }
 function resume(){
  if(!paused)return
  paused=false;deadline=performance.now()+remaining
  pauseButton.textContent='Pause'
  if(requested)void play()
  tick()
 }
 function start(minutes,withMusic=false){
  stop()
  nav.rest(()=>{
   remaining=60000*minutes;deadline=performance.now()+remaining
   stopped=false;requested=withMusic
   clock=el('section',document.body,'','clock');clock.id='countdown'
   clock.setAttribute('aria-label','Meditation')
   display=el('span',clock);display.setAttribute('role','timer')
   pauseButton=btn(clock,'Pause',()=>paused?resume():pause())
   musicButton=btn(clock,'Music off',()=>{
    requested=!requested;sync()
    if(requested&&!paused)void play()
    else fade(0)
   })
   level=el('input',clock)
   level.type='range';level.min='0';level.max='100';level.value='35'
   level.setAttribute('aria-label','Music volume')
   level.oninput=()=>{if(!paused&&requested)fade(volume(),.06)}
   sync();document.body.classList.add('meditating')
   if(requested)void play()
   timer=setInterval(tick,250);tick()
   if(document.hidden)pause()
  })
  // A suspended context may require the user's next explicit tap in Safari.
  if(withMusic&&!audio&&window.AudioContext){
   try{audio=new AudioContext();audio.resume().catch(()=>{})}catch{}
  }
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()})
 window.addEventListener('pagehide',stop)
 return {start,stop,get active(){return !stopped||!!audio}}
}
