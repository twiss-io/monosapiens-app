// An explicit command to hang the attached certificate is already a decision.
// An inferred title, changed date or unsupported extra detail still needs review.
export const certificateCommand=/^(?:please )?(?:save|hang|file) (?:this|my|the) certificate\b/i
export function requestedCertificate(text,patch){
 const words=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()
 const said=' '+words(text)+' '
 if(!certificateCommand.test(text)||
    /[?？]|\b(?:not|don't|never|wait|draft|maybe|if|before|unless|only|instead|cancel|send|share|delete|private|ask|check first)\b/i.test(text.replaceAll('’',"'")))return false
 if(!patch.title||patch.kind&&patch.kind!=='certificate'||patch.date)return false
 const title=words(patch.title)
 const detail=said.trim().replace(certificateCommand,'').trim()
 const given=detail.match(/^(?:the title is|called|titled|named) (.+?)(?: (?:the skill is|i will) |$)/)
 if(!title||given?.[1]!==title)return false
 // Require the whole instruction to be accounted for, with each field in its
 // own role. Partial transcripts and extra model fields stay in review.
 if(Object.keys(patch).some(k=>!['kind','title','skill','apply'].includes(k)))return false
 const rest=detail.replace(/^(?:the title is|called|titled|named) /,'').slice(title.length).trim()
 const use=words(patch.apply).replace(/^i will /,'')
 return rest===[patch.skill?'the skill is '+words(patch.skill):'',use?'i will '+use:''].filter(Boolean).join(' ')
}
