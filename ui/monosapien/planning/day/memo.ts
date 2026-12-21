import {icon} from './craft';

type Note = {text:string; source:string; audio?:Blob};
type Options = Note & {name:string; onSave:(note:Note)=>void; back:()=>void};
const limit=60000;
const clock=(seconds:number)=>[Math.floor(seconds/60),Math.floor(seconds%60)]
  .map(x=>String(x).padStart(2,'0')).join(':');

// Local text exports only. Never parse an imported file as HTML.
async function readNote(file:File, source:string) {
  if(file.size>2*1024*1024)throw Error('Choose a text export under 2 MB.');
  let text=(await file.text()).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  if(/\.json$/i.test(file.name)){
    let data;
    try { data=JSON.parse(text) } catch { throw Error('That JSON could not be read. Try a plain text export.') }
    const content=(v:any)=>typeof v==='string'?v:Array.isArray(v)?v.map(part=>{
      if(typeof part==='string')return part;
      if(typeof part?.text!=='string')return '';
      return (typeof part.speaker==='string'?part.speaker+' – ':'')+part.text;
    }).filter(Boolean).join('\n'):'';
    const raw=content(data?.transcript)||content(data?.segments)||content(data?.text)||content(data);
    const summary=content(data?.summary)||content(data?.notes);
    if(!raw&&!summary)throw Error('Choose JSON with transcript, text, segments or summary fields.');
    if(!raw||(source==='processed'&&summary)){text=summary;source='processed'}
    else {text=raw;source='raw'}
  } else if(/\.(vtt|srt)$/i.test(file.name)){
    source='raw';
    text=text.split(/\n[ \t]*\n+/).flatMap(cue=>{
      const lines=cue.split('\n');
      const i=lines.findIndex(line=>line.includes('-->'));
      if(i<0||/^(NOTE|STYLE|REGION)\b/.test(cue))return [];
      return lines.slice(i+1).join(' ').replace(/<v\s+([^>]+)>/g,'$1 – ').replace(/<[^>]*>/g,'')
        .replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&').trim();
    }).filter((line,index,list)=>line&&line!==list[index-1]).join('\n');
  } else if(!/\.txt$/i.test(file.name)||text.includes('\x00')){
    throw Error('Choose a TXT, VTT, SRT or JSON text export.');
  }
  text=text.trim();
  if(!text)throw Error('There’s no readable text in this file.');
  if(text.length>limit)throw Error('Choose a shorter section, up to 60,000 characters.');
  return {source,text};
}

// A quiet woven motif at rest. During capture the bars display actual mic
// levels when Web Audio is available. The motif is never used as a fake meter.
function draw(canvas:HTMLCanvasElement,levels:number[]=[],active=false) {
  const c=canvas.getContext('2d');
  if(!c)return;
  const W=canvas.width,H=canvas.height;
  c.clearRect(0,0,W,H);
  const ink=c.createLinearGradient(0,0,W,0);
  ink.addColorStop(0,'#bec4d000');ink.addColorStop(.23,'#caced8');
  ink.addColorStop(.5,'#fffdf8');ink.addColorStop(.78,'#e6d2ad');ink.addColorStop(1,'#dfc5a000');
  c.strokeStyle=ink;c.lineCap='round';
  for(let j=0;j<14;j++){
    c.beginPath();
    c.globalAlpha=active?.045:.16;
    c.lineWidth=1.2;
    for(let x=0;x<=W;x+=2){
      const u=x/W,p=j/13,k=(u-.5)*8;
      const envelope=Math.exp(-k*k*.23)*(.53+.47*Math.sin(k*2.1+p*1.1+.95));
      c.lineTo(x,H*(.5+.46*envelope*Math.sin(k*3.45+p*3.9+.3)));
    }
    c.stroke();
  }
  c.globalAlpha=1;
  c.lineWidth=3.5;
  for(let i=0;i<81;i++){
    const u=i/80,h=H*(.012+Math.min(.458,(levels[i]||0)*1.7));
    c.beginPath();c.moveTo(W*u,H/2-h);c.lineTo(W*u,H/2+h);c.stroke();
  }
}

export function memo({btn,main,escape,show,fig,connected=false}:any) {
  let dispose:(()=>void)|undefined;
  let dispatch:((action:string)=>void)|undefined;
  let draft:(()=>boolean)|undefined;
  function stop(){dispose?.();dispose=dispatch=draft=undefined}
  function open(note:Options){
    stop();
    let source=note.source==='processed'?'processed':'raw';
    let current=note.audio?.size?note.audio:undefined;
    let closed=false, importing=false, attempt=0, timer=0, started=0, url='';
    let state:'idle'|'asking'|'recording'|'finishing'='idle';
    let recorder:MediaRecorder|undefined, stream:MediaStream|undefined;
    let meter:AnalyserNode|undefined, context:AudioContext|undefined;
    let pending:{text:string;source:string}|undefined;
    const who=note.name.trim();
    show('What stood out?',
      '<canvas width="720" height="128" id="memoWave" aria-hidden="true"></canvas>'+
      '<div class="memoStrip"><span id="memoLabel" role="status"></span><time id="memoTime">00:00</time></div>'+
      '<div class="memoKeys">'+btn('memo-record',icon('mic')+'Record','memoRecord')+
        btn('memo-play',icon('play',15)+'Play','memoListen')+btn('memo-remove','Remove','memoRemove')+'</div>'+
      '<p class="memoHint" id="memoHint"></p>'+
      '<div class="memoTypes" role="group" aria-label="Type of note">'+
        btn('memo-raw','Raw transcript','memoType')+btn('memo-processed','Summary','memoType')+'</div>'+
      '<textarea id="memoText" aria-label="Meeting transcript or summary" maxlength="'+limit+'" rows="4"></textarea>'+
      '<div class="memoFile">'+btn('memo-import',icon('note',16)+'Import text','memoImport')+
       '<span>TXT · VTT · SRT · JSON</span></div>'+
      '<input hidden type="file" accept=".txt,.srt,.vtt,.json" id="memoFile">'+
      '<div id="memoReplace" hidden>Replace the text above with the imported note?'+
        '<div>'+btn('memo-replace','Replace','plain')+btn('memo-keep','Keep mine','plain')+'</div></div>'+
      '<div id="memoError" class="error" role="alert"></div>'+
      main('memo-save',connected?'Review before filing':'Use this note','tick')+btn('memo-back','Discard changes','plain'),
      who?escape(who.length>26?who.slice(0,25)+'…':who):'Meeting note','memoSheet');

    const sheet=document.querySelector<HTMLElement>('#dialog .memoSheet')!;
    const remote=connected&&!!(window as any).trialFetch;
    const byId=(id:string)=>sheet.querySelector<HTMLElement>('#memo'+id)!;
    const key=(action:string)=>sheet.querySelector<HTMLButtonElement>('[data-act="memo-'+action+'"]')!;
    const area=byId('Text') as HTMLTextAreaElement;
    area.value=note.text||'';
    draft=()=>!!(area.value.trim()||current||pending||importing||state==='recording'||state==='finishing');
    const file=byId('File') as HTMLInputElement;
    const canvas=byId('Wave') as HTMLCanvasElement;
    const error=(msg='')=>{byId('Error').textContent=msg};
    const label=(msg:string)=>{byId('Label').textContent=msg};
    const time=(seconds:number)=>{byId('Time').textContent=clock(seconds)};
    const player=new Audio();
    player.preload='metadata';
    function kind(type:string){
      source=type;
      area.placeholder=type==='raw'?'Paste a transcript or dictate with your keyboard…':'Who did you meet? What did you agree to do next?';
      for(const s of ['raw','processed']) key(s).setAttribute('aria-pressed',String(s===type));
    }
    function controls(){
      const busy=state!=='idle',live=state==='recording';
      key('record').innerHTML=live?icon('stop',16)+'Stop':state==='asking'?'Cancel':state==='finishing'?'Finishing…':icon('mic',18)+(current?'Re-record':'Record');
      key('record').disabled=state==='finishing';
      key('play').hidden=key('remove').hidden=busy||!current;
      key('save').disabled=busy||importing||!!pending;
      key('import').disabled=importing||!!pending;
      byId('Replace').hidden=!pending;
      sheet.classList.toggle('recording',live);
      byId('Hint').textContent=busy?'Only this browser captures audio. Tap Stop when you’re done.':
        remote?'Review to transcribe English audio on the Windows PC. Saved attachments can be up to 2 MB.':connected?'Review your recording before filing. You can also include written notes.':'Audio stays in this browser. Add text separately to use it in a plan.';
    }
    function playback(){
      if(closed||state!=='idle')return;
      key('play').innerHTML=player.paused?icon('play',14)+'Play':icon('pause',14)+'Pause';
      label(!current?'Private memo · 3 min max':player.paused?'Memo attached':'Playing memo');
      time(player.paused&&!player.currentTime&&Number.isFinite(player.duration)?player.duration:player.currentTime||0);
    }
    player.onplay=player.onpause=player.ontimeupdate=player.onloadedmetadata=playback;
    player.onerror=()=>{if(current&&!closed)error('This browser can’t play this audio. You can still keep the note.')};
    function resetPlayer(){
      player.pause();
      player.removeAttribute('src');
      player.load();
      if(url)URL.revokeObjectURL(url);
      url='';
    }
    function attach(blob?:Blob){
      resetPlayer();
      current=blob;
      if(blob)player.src=url=URL.createObjectURL(blob);
      playback();controls();draw(canvas);
    }
    function release(){
      if(stream){fig?.presence(0);fig?.react('idle')}
      clearInterval(timer);
      stream?.getTracks().forEach(t=>t.stop());
      stream=undefined;
      void context?.close().catch(()=>{});
      meter=undefined;context=undefined;
    }
    function cancel(){
      attempt++;
      if(recorder&&recorder.state!=='inactive')recorder.stop();
      recorder=undefined;release();state='idle';
      if(!closed){controls();playback();draw(canvas)}
    }
    function finish(){
      if(state!=='recording')return;
      state='finishing';controls();label('Finishing memo');
      if(recorder?.state==='recording')recorder.stop();
      release();
    }
    async function record(){
      player.pause();
      if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){
        error('Recording is unavailable here. You can import text or use keyboard dictation.');return;
      }
      const id=++attempt;
      state='asking';controls();label('Waiting for microphone');
      try{
        const input=await navigator.mediaDevices.getUserMedia({audio:true});
        if(closed||attempt!==id){input.getTracks().forEach(t=>t.stop());return}
        stream=input;
        const r=recorder=new MediaRecorder(input,remote?{audioBitsPerSecond:64000}:undefined);
        const parts:Blob[]=[];
        r.ondataavailable=e=>{if(attempt===id&&e.data.size)parts.push(e.data)};
        r.onerror=()=>{if(attempt===id){cancel();error('Recording stopped unexpectedly. Try again.')}};
        r.onstop=()=>{
          if(closed||attempt!==id)return;
          release();recorder=undefined;state='idle';
          if(parts.length)attach(new Blob(parts,{type:parts[0].type||r.mimeType}));
          else {cancel();error('No audio was captured. Try recording again.')}
        };
        // Some mobile browsers support recording but suspend analysis.
        try{
          context=new AudioContext();
          meter=context.createAnalyser();meter.fftSize=512;
          context.createMediaStreamSource(input).connect(meter);
          void context.resume().catch(()=>{});
        }catch{meter=undefined}
        r.start();state='recording';fig?.react('listen');controls();label('Recording');time(0);
        const samples=new Uint8Array(512),levels=new Array(81).fill(0);
        started=performance.now();
        timer=window.setInterval(()=>{
          const age=(performance.now()-started)/1000;
          time(age);
          if(age>=180){finish();return}
          if(meter){
            meter.getByteTimeDomainData(samples);
            let n=0;
            for(const v of samples)n+=((v-128)/128)**2;
            levels.shift();levels.push(Math.sqrt(n/samples.length));
            fig?.presence(Math.min(1,levels[80]*8));
            draw(canvas,levels,true);
          }
        },65);
      }catch{
        if(closed||attempt!==id)return;
        cancel();error('The microphone couldn’t start. Check access or add a transcript instead.');
      }
    }
    function accept(result:{text:string;source:string}){
      area.value=result.text;kind(result.source);area.scrollTop=0;
      pending=undefined;controls();
    }
    file.onchange=async()=>{
      const f=file.files?.[0];file.value='';
      if(!f)return;
      error();importing=true;controls();
      try{
        const imported=await readNote(f,source);
        if(closed)return;
        if(area.value.trim()&&area.value.trim()!==imported.text)pending=imported;
        else accept(imported);
      }catch(e){if(!closed)error(e instanceof Error?e.message:'That file could not be read.')}
      finally{importing=false;if(!closed)controls()}
    };
    area.onpaste=e=>{
      const pasted=e.clipboardData?.getData('text/plain')||'';
      if(pasted.length+area.value.length-(area.selectionEnd-area.selectionStart)>limit){
        e.preventDefault();error('Paste a shorter section, up to 60,000 characters.');
      }
    };
    function background(){
      if(!document.hidden)return;
      player.pause();
      if(state==='asking')cancel();else finish();
    }
    document.addEventListener('visibilitychange',background);
    window.addEventListener('pagehide',stop);
    dispose=()=>{
      closed=true;
      document.removeEventListener('visibilitychange',background);
      window.removeEventListener('pagehide',stop);
      cancel();resetPlayer();
    };
    dispatch=action=>{
      error();
      switch(action){
        case 'memo-record':
          if(state==='asking')cancel();
          else if(state==='recording')finish();
          else if(state==='idle'&&(!connected||!current||window.confirm('Replace your recording with a new one?')))void record();
          break;
        case 'memo-play':
          if(current&&player.paused)void player.play().catch(()=>{if(!closed)error('This clip can’t play in this browser.')});
          else player.pause();
          break;
        case 'memo-remove':
          if(!connected||!current||window.confirm('Remove the recording from this meeting?'))attach();
          break;
        case 'memo-raw':kind('raw');break;
        case 'memo-processed':kind('processed');break;
        case 'memo-import':file.click();break;
        case 'memo-replace':if(pending)accept(pending);break;
        case 'memo-keep':pending=undefined;controls();break;
        case 'memo-back':stop();note.back();break;
        case 'memo-save':{
          const text=area.value.trim();
          if(state!=='idle'||pending||importing)return;
          if(text.length>limit){error('Keep the note under 60,000 characters.');return}
          if(!text&&!current){error('Add a recording or a few words first.');return}
          stop();note.onSave({text,source,audio:current});break;
        }
      }
    };
    kind(source);attach(current);
  }
  return {open,handle:(action:string)=>dispatch?.(action),stop,unsaved:()=>!!draft?.()};
}
