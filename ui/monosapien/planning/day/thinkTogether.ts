import {control} from './conversationRoom';
import type {ConversationRoom} from './conversationRoom';
import {topicId} from './seasonPlan';
import type {CoachApi} from './seasonPlan';

// Private pillar answers are never bundled into the prompt. A person chooses
// what to send to the model, and separately what to save in their pillar.
export function thinkTogether(room:ConversationRoom,api:CoachApi,e:(s:string)=>string,pillar:string,question:string,back:(draft:string)=>void){
 const draft=()=>room.get<HTMLTextAreaElement>('textarea').value.trim();
 const initial=draft();
 let topic='',messages=0;
 function ask(reply='',answer=''){
  const review=()=>{
   const followUp=draft();
   if(followUp&&followUp!==answer&&!window.confirm('Replace your unsent message with the suggested answer?'))return;
   back(answer)
  };
  room.ask({key:'conversation',group:pillar,kicker:'Monosapiens',pillar,
   prompt:reply||'Let’s think this through together.',
   intro:reply?'':question,
   content:(messages?'':'<p class="jrCaption">I’ll send this question and your message to your AI provider. The conversation stays in All chats. You decide what to save in this pillar.</p>')+
    (answer?'<div class="jrPlan"><small>An answer in your words</small><strong>'+e(answer)+'</strong></div>'+
    control('use','Review this answer','jrPrimary','next'):''),
   answer:async value=>{
    room.lock(true,'Thinking with you…');
    try{
     if(!topic){
      const result=await api('/api/chats','POST',{title:'Getting to know me · '+pillar});
      if(!room.active())return;
      if(!topicId(result?.id))throw Error();
      topic=result.id
     }
     const input='Help me explore this personal question in conversation. Question '+JSON.stringify(question)+
      '. My thought '+JSON.stringify(value)+'. Respond naturally in my language. Reflect one specific detail, then ask one small follow-up. '+
      'Keep your reply under 30 words. If I have shared enough to answer, add a separate final line starting DRAFT= with a concise first-person answer using only my facts. '+
      'Do not invent facts, use tools, save records or schedule anything.';
     const result=await api('/api/chats/'+topic+'/send','POST',{input});
     if(!room.active())return;
     if(typeof result?.text!=='string'||!result.text.trim())throw Error();
     const [body,suggestion]=result.text.trim().split(/(?:^|\n)\s*DRAFT\s*=\s*/i,2);
     room.remember(value);messages++;room.edit(false);
     ask(body.trim().replace(/\*\*/g,'')||'How does this sound?',suggestion?.trim())
    }catch{
     if(!room.active())return;
     room.lock(false);room.issue('I couldn’t confirm a reply. Check All chats or return to your question.')
    }
   },
   prefill:messages?'':initial,limit:1200,placeholder:messages?'Tell me more…':'I’m not quite sure yet…',
   respond:control('return','Back to my answer','jrLink','left'),back:()=>back(draft()||initial),
   actions:{return:()=>back(draft()||initial),use:review}
  })
 }
 ask()
}
