import {names} from './roomData.js'
export function dashboardRequest(line,current=''){
 const text=line.trim().replace(/[.?!]+$/,'').replace(/\s+/g,' ').toLowerCase()
   .replace(/^(?:(?:can you|could you) )?(?:please )?/,'').replace(/ please$/,'')
 // Only the top-level assistant turns an explicit pillar review into a
 // destination. A generic weekly recap continues to belong to Overview.
 if(!current){
   const review=text.match(/^(?:(?:show|open|start|give)(?: me)? )?(?:my |the )?(?:(\w+) weekly review|weekly review (?:in|of|for) (?:my )?(\w+)|review (?:my )?(\w+) (?:this week|for the week))$/)
   const pillar=review&&(review[1]||review[2]||review[3])
   if(pillar&&names.some(n=>n.toLowerCase()===pillar))return {room:pillar,query:'',review:'week'}
 }
 const find=text.match(/^(?:look up|search for|find|open|show)(?: me)? (.+?) (?:in|under|from) (?:my |the )?(\w+)(?: dashboard)?$/)
 const open=text.replace(/^(?:expand|open|show|view|maximi[sz]e|bring up|switch to)(?: me)? /,'')
   .replace(/^(?:a|the|this|my) /,'').replace(/^(?:full(?: screen)?|expanded) /,'')
   .match(/^(?:(\w+) )?(?:dashboard|table|spreadsheet|crm|data grid|panel)(?: view)?$/)
 if(!find&&!open)return
 let room=find?.[2]||open?.[1]||(/crm$/.test(text)?'people':current)
 if(room==='room')room=current
 if(names.some(n=>n.toLowerCase()===room))return {room,query:find?.[1]||''}
}
