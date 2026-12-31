// Keep only elapsed times for this tab. Never retain prompts, transcripts,
// audio, tool results or device identifiers in the speed panel.
type Times=Array<[string,number]>;
let typed:Times=[],spoken:Times=[];
export function clearSpeed(){typed=[];spoken=[]}
export function typedSpeed(begin:number,first:number|undefined){
 const end=performance.now();
 typed=[['First words',((first??end)-begin)/1000],['Complete reply',(end-begin)/1000]]
}
export function voiceSpeed(timing:Record<string,unknown>){
 spoken=[];
 for(const [key,label] of [
  ['stt_finalize_seconds','Finish transcription'],
  ['llm_time_to_first_token_seconds','Model starts replying'],
  ['time_to_first_tts_audio_byte_seconds','Prepare speech'],
  ['end_of_speech_to_first_audio_seconds','End of speech to first audio'],
  ['client_cue_play','Mic stop to scheduled cue'],
  ['client_first_play','Mic stop to scheduled reply']
 ]){
  const value=timing[key];
  if(typeof value==='number'&&Number.isFinite(value)&&value>=0)spoken.push([label,value])
 }
}
export function speedPanel(){
 const group=(name:string,items:Times)=>!items.length?'':'<h4>'+name+'</h4><dl>'+
  items.map(([label,value])=>'<div><dt>'+label+'</dt><dd>'+(value<.01?'&lt;0.01':value.toFixed(2))+' s</dd></div>').join('')+'</dl>';
 return '<details class="replySpeed"><summary>Reply speed</summary>'+
  (typed.length||spoken.length?group('Last typed reply',typed)+group('Last voice reply',spoken)+
   '<p>Text starts when you press Send. Voice timings come from the host and this device. A cue acknowledges the request. Playback times are scheduled estimates. Some steps overlap.</p>':
   '<p>Ask a question, then come back here to see how long the reply took.</p>')+
  '<p>Times stay in this tab until you reload or sign out.</p></details>'
}
