import {names} from './roomData.js'
export function dashboardRequest(line,current=''){
 const text=line.trim().replace(/[.?!]+$/,'').replace(/\s+/g,' ').toLowerCase()
   .replace(/^(?:(?:can you|could you) )?(?:please )?/,'').replace(/ please$/,'')
 const find=text.match(/^(?:look up|search for|find|open|show)(?: me)? (.+?) (?:in|under|from) (?:my |the )?(\w+)(?: dashboard)?$/)
 const open=text.replace(/^(?:expand|open|show|view|maximi[sz]e|bring up|switch to)(?: me)? /,'')
   .replace(/^(?:a|the|this|my) /,'').replace(/^(?:full(?: screen)?|expanded) /,'')
   .match(/^(?:(\w+) )?(?:dashboard|table|spreadsheet|crm|data grid|panel)(?: view)?$/)
 if(!find&&!open)return
 let room=find?.[2]||open?.[1]||(/crm$/.test(text)?'people':current)
 if(room==='room')room=current
 if(names.some(n=>n.toLowerCase()===room))return {room,query:find?.[1]||''}
}
