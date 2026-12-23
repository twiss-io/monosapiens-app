// The original POST owns the turn. A connection loss must never resend it.
// Only the terminal result confirms an answer or carries actionable metadata.
export const streamType='application/x-ndjson';
export async function typedReply(response:Response,preview:(draft:string)=>void){
 if(!response.body)throw Error('Missing reply stream.');
 const reader=response.body.getReader(),decode=new TextDecoder();
 let pending='',draft='',ended=false;
 try{
  for(;;){
   const {done,value}=await reader.read();
   ended=done;
   pending+=decode.decode(value,{stream:!done});
   const lines=pending.split('\n');
   pending=done?'':lines.pop()!;
   let changed=false;
   for(const line of lines){
    if(!line.trim())continue;
    const item=JSON.parse(line);
    if(item?.type==='done'&&typeof item.result?.text==='string')return item.result;
    if(item?.type!=='delta'||typeof item.text!=='string')throw Error('Reply interrupted.');
    if(draft.length<8192){
     draft+=item.text.slice(0,8192-draft.length);changed=true
    }
   }
   if(done)throw Error('Reply interrupted.');
   if(changed&&draft.trim())preview(draft)
  }
 }finally{
  if(!ended)void reader.cancel().catch(()=>{});
  reader.releaseLock()
 }
}
