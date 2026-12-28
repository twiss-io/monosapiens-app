// Open the user's daily journal for an invitation to reflect. Never use
// incidental mentions, quoted text or partial recognition to trigger a write.
export function dailyReflection(input:string){
 const line=input.toLowerCase().replace(/’/g,"'").replace(/[\s,]+/g,' ').replace(/[.!? ]+$/,'').trim();
 if(!line||line.length>160||/[\r\n<>]/.test(input))return false;
 return /^(?:(?:hey|hello|hi|so|ok(?:ay)?|please|monosapiens?) )*(?:(?:can|could|would|will) you (?:please )?)?(?:(?:i (?:want|need|would like) to|i'd like to|let'?s|let us|help me) )?(?:reflect(?: on (?:today|my day|the day))?|(?:(?:open|show(?: me)?|go to|take me to|pull up|start|do|talk about|time for) )?(?:(?:a|my|the|today'?s) )?(?:(?:daily|evening) )?reflections?(?: (?:panel|dashboard|for today))?)(?: please)?$/.test(line)
}

// Carry the person's timing through to the existing availability check.
// Restrict this shortcut to a single activity and familiar calendar words.
// Requests with exceptions, context or multiple priorities go to the assistant.
export function timedPriority(input:string){
 if(input.length>180||/[\r\n<>]/.test(input))return;
 const text=input.toLowerCase().replace(/’/g,"'").replace(/[\s,]+/g,' ').trim().replace(/[.!?]+$/,'');
 const request=text.replace(/^(?:(?:can|could|would|will) you |please |help me |let's |i (?:need|want|would like) (?:to )?|i'd like to |(?:set aside|make time for|schedule|block(?: out)?|find|reserve|plan|give me) )+/,'');
 const match=request.match(/\b(deep work|focus time|a walk|walk(?:ing)?|family time|time with (?:my )?(?:family|kids|children))\b/);
 if(!match)return;
 const timing=request.replace(match[0],' ');
 if(!/\b(?:today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|minutes?|mins?|hours?|hrs?)\b|\d\s*(am|pm)\b/.test(timing))return;
 const rest=timing.replace(/\b(?:today|tomorrow|next|monday|tuesday|wednesday|thursday|friday|saturday|sunday|morning|afternoon|evening|minutes?|mins?|hours?|hrs?|half|an?|one|two|five|ten|fifteen|twenty|thirty|forty|sixty|ninety|on|at|before|after|for|of|in|the|to|do|go|take|spend|please)\b|\b\d{1,3}(?::\d\d)?\s*(?:am|pm)?\b/g,'').trim();
 if(rest)return;
 if(match[0].includes('walk'))return {index:2,title:'Take a walk'};
 if(/family|kids|children/.test(match[0]))return {index:4,title:'Family time'};
 return {index:3,title:'Deep work'}
}

// Keep exact actions small. A long description, negative, or question
// about a subject stays conversational. Nothing here commits a change.
export function firstAction(input:string){
 const text=input.trim().replace(/[.!?]+$/,'').replace(/’/g,"'").replace(/\s+/g,' ');
 const plain=text.replace(/^(?:(?:can|could|would) you |please |help me |let's |i (?:need|want|would like) (?:to )?|i'd like to |make time for )+/i,'');
 if(/^(?:do |more |some )?(?:deep work|focus time)$/i.test(plain))return 'first-3';
 if(/^(?:(?:take|go for) )?(?:a )?(?:morning )?walk(?:ing)?$/i.test(plain))return 'first-2';
 if(/^(?:family time|(?:spend )?(?:more )?time with (?:my )?(?:family|kids|children))$/i.test(plain))return 'first-4';
 if(/^(?:get started|where (?:do|should) i start|i(?:'m| am) (?:lost|not sure where to start)|i (?:don't|dont) know (?:where|how) to (?:start|begin))$/i.test(plain))return 'first-help';
 return ''
}
