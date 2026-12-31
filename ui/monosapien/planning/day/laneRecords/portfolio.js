import {locateWork} from './workLocations.js'

// On-device transcript drafts. No network, side effects or implicit writes.
// Keep the source clause on every draft and never manufacture a precise
// milestone date for “in 2021”. Year and capture date are separate facts.
const key=s=>s.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
const label=s=>s.trim().replace(/^[“"‘]|[”"’]$/g,'').replace(/^\p{Ll}/u,c=>c.toUpperCase())
const validName=s=>s&&s.length<=96&&/[\p{L}]/u.test(s)&&!/[<>{};?!\n]/.test(s)
const validDay=s=>/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
const shift=(s,n)=>new Date(Date.parse(s)+n*86400000).toISOString().slice(0,10)
const localDay=()=>{const d=new Date();return new Date(+d-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
const weekdays='sunday monday tuesday wednesday thursday friday saturday'.split(' ')
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const spokenNumbers='zero one two three four five six seven eight nine ten'.split(' ')
const monthPattern=/^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/

// A due date belongs to a decision, not to the company's founding year.
export function dueDate(source,today){
 source=source.replace(/, ((?:19|20)\d\d)$/,' $1')
 const hit=source.match(/(?:^| )(?:is )?(?:due )?(?:by |on |for )?(today|tomorrow|(?:this |next )?(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{4}-\d\d-\d\d|\d{1,2}(?:st|nd|rd|th)? [a-z]{3,9}(?: \d{4})?|[a-z]{3,9} \d{1,2}(?:st|nd|rd|th)?(?: \d{4})?)$/i)
 if(!hit)return {line:source}
 const value=key(hit[1])
 let review
 if(value==='today'||value==='tomorrow')review=shift(today,Number(value==='tomorrow'))
 else if(validDay(value))review=value
 else if(value.endsWith('day')){
   const days=weekdays.indexOf(value.split(' ').at(-1))-new Date(today).getUTCDay()
   review=shift(today,(days+7)%7||(value.startsWith('next ')?7:0))
 }else{
   const parts=value.match(/^(\d+)(?:st|nd|rd|th)? ([a-z]+)(?: (\d{4}))?$/)||value.replace(/^([a-z]+) (\d+)(?:st|nd|rd|th)?/,'$2 $1').match(/^(\d+) ([a-z]+)(?: (\d{4}))?$/)
   if(!parts||!monthPattern.test(parts[2]))return {line:source}
   const tail='-'+String(months.indexOf(parts[2].slice(0,3))+1).padStart(2,'0')+'-'+parts[1].padStart(2,'0')
   const year=today.slice(0,4)
   review=(parts[3]||(+year+Number(year+tail<today)))+tail
 }
 return {line:source.slice(0,hit.index).replace(/,$/,''),review:validDay(review)?review:''}
}

function eventYear(line,today){
 line=line.replace(/\b(one|two|three|four|five|six|seven|eight|nine|ten)(?= years? ago\b)/i,n=>spokenNumbers.indexOf(key(n)))
   .replace(/\b(in|since|by) (\w{3,9}) (?=(?:19|20)\d\d\b)/i,(all,prep,m)=>monthPattern.test(key(m))?prep+' ':all)
 const hit=line.match(/\b(?:(?:in|since|by|back in) )?((?:19|20)\d\d|(?:last|this|next) year|\d{1,2} years? ago)\b/i)
 if(!hit)return {line}
 const when=key(hit[1]),base=Number(today.slice(0,4))
 const offset=when.endsWith('ago')?-parseInt(when):when==='last year'?-1:when==='next year'?1:0
 const year=/^\d{4}$/.test(when)?when:String(base+offset)
 return {line:line.replace(hit[0],'').replace(/^ *, *| *, *$/g,'').replace(/\s+/g,' ').trim(),year}
}

const rolePattern=/(?:managing |general |limited |founding |senior |silent |minority )?(?:partner|owner|co-?owner|co-?founder|founder|CEO|CTO|CFO|COO|CMO|director|manager|investor|shareholder|advisor|adviser|chairman|chairperson|president|board member)/
const roleClause=new RegExp('^(?:became |joined as )?(?:a |an |the )?('+rolePattern.source+') (?:of|in|at|with|for) (.+)$','i')
const anotherRole=new RegExp('(?:, (?:and |plus )?| (?:and|plus) )(?=(?:also )?(?:a |an |the )?'+rolePattern.source+' (?:of|in|at|with|for) )','ig')
// Split at a new action rather than every “and” (e.g. the company name
// "Oak and Reed" or the branches "Singapore and Hong Kong"). ASR transcripts
// frequently omit all punctuation between actions.
function clauses(text){
 const sentence=text.replace(/[’]/g,"'").replace(/\s+/g,' ').trim().replace(/[.!]+$/,'')
 if(/^(?!i |we |at )[\p{L}’'& -]{1,48}? (?:expanded|opened) (?:in|into|to) [^,.;]+$/iu.test(sentence)&&!/\b(?:i|we|own|run|then)\b/i.test(sentence))return [sentence]
 const parts=sentence
   .replace(/((?:companies|businesses|ventures))\. (?=[^,]{1,60}? in )/i,'$1, ')
   .replace(anotherRole,(match,at,line)=>{
     // A list of people met (“Maya and the CEO of ...”) is not our career.
     const prior=line.slice(0,at).split(/[.;]/).at(-1).trim()
     return roleClause.test(prior.replace(/^(?:i|we)(?:'m|'re| am| are| was| were)? /i,''))?';':match
   })
   .replace(/,? (?:and |then |and then )(?=(?:(?:(?:now|also|just) )*(?:(?:plan(?:ning)?|hope|want|intend|aim|going) to|will) (?:expand|open|launch|join|acquire|co-?found|found|start|be promoted|get promoted)\b|(?:(?:was|got|just|recently|have|been|earned|received) )+(?:promoted|a promotion)\b))/ig,';')
   .replace(/,? (?:and |then )((?:(?:in |since )?\d{4}|(?:last|this|next) year),? )(?=(?:i|we|opened|expanded|founded|joined)\b)/ig,';$1')
   .split(/(?:;|\. +|,? (?:(?:and|then|and then) )?(?=(?:i|we|co-?founded|founded|joined|expanded|opened|started|became|acquired)\b)|,? (?:and|then) (?=(?:own|run|review|approve|renew|decide|consider|revisit|sign|set up|prepare|draft|send|schedule|compare|negotiate|choose)\b))/i)
 const result=[]
 let prefix=''
 for(let s of parts){
   s=prefix+s.trim().replace(/^(?:and |then |also )+/i,'')
   prefix=''
   // The year and subject preceding an action travel with the action.
   if(!/\b(?:expanded|opened)\b/i.test(s)&&/^(?:(?:(?:in |since )?\d{4}|(?:last|this|next) year|at [\p{L}' .-]{1,60}),? *)?(?:(?:i|we)(?: am| have| are|'ve|'m|'re)?(?: also| just| recently)?)?$/iu.test(s)){
     if(s)prefix=s+' '
     continue
   }
   const owned=s.match(/^((?:(?:i|we) )?(?:own|run|operate|manage|lead|have) )((?:\d+|two|three|four|multiple|several) (?:companies|businesses|ventures)[,:]? (?:called |named )?)?(.+)$/i)
   if(!owned){result.push(s);continue}
   const [,subject,count,names]=owned
   const has=/have $/i.test(subject)
   if(has&&(!count||/^(?:to|that|which|for|in|with|on|and|but|under|based) /i.test(names))){result.push(s);continue}
   // “Forma in Singapore and Cove in Dubai” is two firms; “Forma in
   // Singapore and London” is one firm with two locations.
   const list=count&&!/ in /i.test(names)
   const items=names.split(list?/, (?:and |plus )?| (?:and|plus) /i:/(?:, (?:and |plus )?| (?:and|plus) )(?=(?:(?! (?:and|plus) )[^,]){1,60}? in (?!\d{4}))/i)
   // “Have” establishes a company link without asserting an ownership role.
   if(has&&items.length<2)continue
   if(!list&&!/ in /i.test(items[0]))result.push(subject+names)
   else result.push(...items.map(item=>subject+(has?'a company called ':'')+item))
 }
 return result
}

const roleNames={ceo:'CEO',cto:'CTO',cfo:'CFO',coo:'COO',cmo:'CMO',cofounder:'Co-founder'}
const asRole=s=>s&&(roleNames[key(s)]||label(s))
const companyWords=/^(?:(?:my|our|the|a|an|this|that|his|her|their|new) )?(?:company|firm|business|startup|branch|office|studio|shop|restaurant|team|venture|city|region|project|store|market|role|job)s?$/i
const rejectName=/^(?:my|our|the|a|an|this|that|one|it|there|something|someone|he|she|they|him|her|we|you|us|your|at|in|into|by|to|and|or|with|for|on|over|some|another|more|less|here|their|every|today|tomorrow|yesterday)(?: |$)|^(?:walking|running|reading|training|sleeping|planning|working|learning|writing|thinking|cycling|yoga|daily|marathons?|errands|miles|km|[0-9]+ ?(?:hours?|hrs?|minutes?|km|k|miles?))\b/i
function splitLocation(s){
 const m=s.match(/^(.*?) (?:based in|headquartered in|out of|in|into|to|across|from) (.+)$/i)
 if(m)m[1]=m[1].replace(/(?: which)? is$/i,'')
 return m?[m[1].trim(),m[2].trim()]:[s.trim(),'']
}
function locations(place){
 if(!place)return ['']
 // "London, UK" identifies one office, not two separate locations.
 if(validName(place)&&place.includes(',')&&locateWork(place))return [label(place)]
 const result=place.split(/,\s*(?:and )?| (?:and|&) (?:in )?/i).map(label)
 return result.filter(s=>validName(s)&&!rejectName.test(s)&&!companyWords.test(s)&&!/\b(?:my|your|before|in|last|next|this|since|was|due|ago|until|which|who|for|with|will|went|came|has|is|can|on)\b/i.test(s))
}
function directory(rows,company){
 const companies=new Map(),places=new Map()
 const remember=(name,where)=>{
   if(typeof name!=='string'||!validName(name))return
   if(!companies.has(key(name)))companies.set(key(name),label(name))
   if(typeof where!=='string'||!validName(where))return
   const k=key(where)
   if(!places.has(k))places.set(k,new Set())
   places.get(k).add(companies.get(key(name)))
 }
 for(const row of rows)if(!row?.archived&&['Work','Career','Business'].includes(row?.pillar))remember(row.fields?.company,row.fields?.location)
 remember(company)
 return {remember,companies,places}
}

// Parse words that describe an actual relationship or a change. Deliberately
// avoid promoting “I opened my notes” or “I joined a gym” to career history.
function event(body,ctx){
 body=body.replace(/^(?:i|we) have (?:a |an )?(?:company|business|startup|venture|firm) (?:called|named) /i,'my company is ')
   .replace(/^at (.{1,60}?),? (?:we|i) (expanded|opened) /i,'$1 $2 ')
 let line=body.replace(/^(?:i|we)(?:'m|'ve|'re| am| are| have| was| were)? /i,'')
   .replace(/^(?:(?:also|just|recently|currently|now|then|already|have|still|been) )+/i,'')
 const intent=line.match(/^(?:plan(?:ning)? to|hope to|want to|intend to|will|going to|aim to|considering|thinking (?:of|about)) /i)
 if(intent)line=line.slice(intent[0].length)
 let kind='Milestone',verb='',role='',name='',place='',implicit=false
 const afterRole=line.match(/ as (?:a |an |the |its )?([^,]+?)\s*$/i)
 if(afterRole){
   const [title,where]=splitLocation(afterRole[1])
   role=asRole(title)
   line=line.slice(0,afterRole.index)+(where?' in '+where:'')
 }
 let m
 if((m=line.match(/^(?:(?:got|get|be|was|earned|received) )?(?:promoted|a promotion)(?: from .{1,60}?(?= to ))?(?: (to|at|with|for) (.+))?$/i))){
   let firm=''
   if(m[2]&&key(m[1])==='to'){
     // Prefer “at” over “of” so a Head of Product remains one job title.
     const details=m[2].match(/^(.+?) (?:at|with|for) (.+)$/i)||m[2].match(roleClause)
     if(details){role=details[1];firm=details[2]}
     else [role,place]=splitLocation(m[2])
   }else if(m[2]){
     const details=m[2].match(/^(.+?) to (.+)$/i)
     firm=details?details[1]:m[2];role=details?.[2]||role
   }
   if(firm)[name,place]=splitLocation(firm)
   else implicit=true
   if(!place&&/ in /i.test(role))[role,place]=splitLocation(role)
   role=asRole(role.replace(/^(?:the|a|an) /i,''))
   if(role&&!validName(role))return
   verb=(intent?'Promotion':'Promoted')+(role?' to '+role:'')+' at'
 }else if((m=line.match(roleClause))){
   role=asRole(m[1]);[name,place]=splitLocation(m[2])
   if(!/^(?:became|joined) /i.test(line))kind='Company'
   else verb='Joined'
 }else if((m=line.match(/^(.+?) (?:is )?(?:based|headquartered) in (.+)$/i))&&!/^(?:own|run|manage|operate|lead|work|found|start|launch)/i.test(line)){
   kind='Company';name=m[1];place=m[2]
 }else if((m=line.match(/^work in (.+?) (?:at|for) (.+)$/i))){
   kind='Company';name=m[2];place=m[1]
 }else if((m=line.match(/^(own|co-?own|run|manage|operate|lead|invested in|work for|work at|my company is|our company is|my business is|our business is) (.+)$/i))){
   if(intent)return
   kind='Company'
   role=({own:'Owner',coown:'Co-owner','co-own':'Co-owner','invested in':'Investor'})[key(m[1])]||role
   ;[name,place]=splitLocation(m[2])
   const stake=name.match(/^(\d{1,3}(?:\.\d+)?%|half|a share|a stake) (?:of|in) (.+)$/i)
   if(stake&&role==='Owner'){role='Owner · '+stake[1];name=stake[2]}
   if(!place&&!role&&!ctx.companies.has(key(name))&&!/company is|business is|work (?:for|at)/i.test(m[1]))return
 }else if((m=line.match(/^(co-?founded|co-?found|founded|found|incorporated|established|started|start|launched|launch|set up|joined|join|acquired|acquire|sold|sell|left|leave|exited) (.+)$/i))){
   ;[name,place]=splitLocation(m[2])
   const action=key(m[1])
   if(!intent&&/^(?:co-?found|found|start|launch|join|acquire|sell|leave)$/.test(action))return
   if(/^(?:it|this company|that company)$/i.test(name)){name='';implicit=true}
   if(/^(?:started|set up|launched|sold|left)$/.test(action)&&!place&&!ctx.companies.has(key(name))&&!ctx.year&&!role)return
   if(/^(?:co-?found|found)/.test(action))role=role||(action.startsWith('co')?'Co-founder':'Founder')
   verb=label(action)
 }else if((m=line.match(/^(expand(?:ed|ing)?|open(?:ed|ing)?) (.+)$/i))){
   const opening=/^open/i.test(m[1])
   if(!intent&&/^(?:expand|open)$/i.test(m[1]))return
   verb=intent?(opening?'Open':'Expand'):label(m[1])
   const dest=m[2].replace(/^(?:(?:a|an|our|my|the|its) )?(?:new )?(?:branch|office|location|studio|store|operations) (?:for )?/i,'')
   const branch=dest.match(/^(?:our|my|the) (?:new )?(.+) (?:office|branch|store)$/i)
   const forCompany=dest.match(/^(?:in|to|into) (.+) for (.+)$/i)
   if(branch){
     implicit=true;place=branch[1]
   }else if(forCompany){
     place=forCompany[1];name=forCompany[2]
   }else if(/^(?:in|into|to) /i.test(dest)){
     implicit=true;place=dest.replace(/^\w+ /,'')
   }else{
     ;[name,place]=splitLocation(dest)
     name=name.replace(/^(?:a |the )?new /i,'').replace(/(?:'s)? (?:new )?(?:office|branch|studio|store)$/i,'')
     // “Opened Forma London” can only be split once Forma is known.
     if(!place&&opening){
       const firm=Array.from(ctx.companies.values()).filter(s=>key(name).startsWith(key(s)+' ')).sort((a,b)=>b.length-a.length)[0]
       if(!firm)return
       place=name.slice(firm.length).trim();name=firm
     }
   }
 }else if((m=line.match(/^(.+?) (expanded|opened|is expanding|is opening) (?:a new office |a branch |an office )?(?:in|into|to) (.+)$/i))){
   name=m[1];place=m[3];verb=label(m[2])
 }else return
 const stage=intent||ctx.year>ctx.today.slice(0,4)?'Planned':/\b(?:opening|expanding)\b/i.test(line)?'In progress':'Achieved'
 return {name,place,kind,verb,role,implicit,stage}
}

function decision(body,ctx){
 const {line,review}=dueDate(body,ctx.today)
 const hire=line.match(/^(?:our|my) ([\p{L} .'-]{1,50}) (?:office|branch|team) at (.{1,60}?) needs (?:a |an |one )?(?:new )?(?:hire|employee|team member)$/iu)
 if(hire)return {name:hire[2],place:hire[1],kind:'Project',title:'Hire a team member',status:'Considering',review}
 const request=line.replace(/^(?:(?:i|we) (?:need|have|want|plan) to |remind me to |please )/i,'')
 const action=/^(?:(?:we|i) (?:have )?decided to |(?:decide|review|revisit|approve|choose|renew|sign|consider|evaluate|compare|negotiate|finalise|finalize|prepare|draft|send|follow up|schedule)\b)/i.test(request)
 if(!action&&!(review&&/\bdue\b/i.test(body)))return
 if(/^(?:review|revisit) (?:my |the )?(?:week|calendar|work|career|companies|notes|day|plans?|dashboard|decisions|goals|portfolio|milestones)\b/i.test(request))return
 let title=request,place='',name='',implicit=false
 const suffix=request.match(/ (?:for|at|with) (.+)$/i)
 const possessive=request.match(/^(\w+) (.+?)'s (.+)$/i)
 if(suffix){
   ;[name,place]=splitLocation(suffix[1]);title=request.slice(0,suffix.index)
   const branch=name.match(/^(.+?)'s (.+?) (?:branch|office|studio)$/i)
   if(branch){name=branch[1];place=branch[2]}
 }else if(possessive){
   name=possessive[2];[title,place]=splitLocation(possessive[1]+' '+possessive[3])
 }else{
   ;[title,place]=splitLocation(request)
   const matched=[...ctx.companies].filter(([k])=>(' '+key(title)+' ').includes(' '+k+' '))
   if(matched.length===1)name=matched[0][1]
   else implicit=true
 }
 const relevant=/\b(?:lease|contract|vendor|proposal|launch|office|branch|offer|investment|partnership|project|deal|studio|budget|supplier|hire|funding|acquisition|merger|revenue|client|hiring|delivery|team|terms|invoice|pitch|licence|license|quote)\b/i.test(request)
 if(!relevant&&!ctx.companies.has(key(name))&&!(ctx.inRoom&&ctx.active))return
 if(implicit&&!ctx.active&&!place&&!ctx.inRoom&&!ctx.companies.size)return
 const status=/ decided to /i.test(request)?'Decided':/^revisit /i.test(request)?'Revisit':'Considering'
 const kind=/^(?:prepare|draft|send|follow up|schedule) /i.test(request)?'Project':/^consider /i.test(request)?'Opportunity':'Decision'
 return {name,place,kind,implicit,title:label(title),status,review}
}

export function extractPortfolio(text,{today=localDay(),rows=[],company='',pillar=''}={}){
 if(typeof text!=='string'||text.length>2400||!validDay(today))return null
 const raw=text.trim().replace(/^(?:please )?(?:remember(?: that)?|make a note that|note that|save (?:in|to) (?:my )?(?:work|career):?)\s+/i,'')
 if(!raw||/[?？]|\b(?:never|not|cancel|ignore|undo|forget|delete|remove|unless|if|would|might|maybe|perhaps|instead)\b|n['’]t\b|^(?:how|why|can|do|did|what|when|where|who|which|show|find|tell|should|could|is|are|was|were)\b/i.test(raw))return null
 const ctx={today,...directory(rows,company),active:company,inRoom:/^(?:career|business|work)$/i.test(pillar)}
 const records=[]
 for(const source of clauses(raw)){
   const {line,year}=eventYear(source,today)
   ctx.year=year
   const found=event(line,ctx)||decision(source,ctx)
   if(!found)continue
   let {name,place,role,kind,stage,verb,status,review}=found
   name=name.replace(/^.{1,48}? (?:called|named) /i,'').replace(/^(?:(?:my|our|the|a|an) )?(?:company|business|startup|firm|venture)(?:,? )/i,'').replace(/,$/,'')
   if(found.implicit||companyWords.test(name)||/^(?:multiple|several|two|three|four|\d+) (?:companies|businesses|ventures)$/i.test(name)){
     const matches=ctx.places.get(key(place))
     const locationFirm=found.implicit&&matches?.size===1?[...matches][0]:''
     if(!company&&ctx.active&&locationFirm&&key(ctx.active)!==key(locationFirm)&&status)return {records,question:'Which company is this for?'}
     name=ctx.active||locationFirm
     if(!name)return {records,question:'Which company is this for?'}
   }
   if(!validName(name)||companyWords.test(name)||rejectName.test(name)||/\b(?:in|into|and i|and we|last week|last month)\b/i.test(name))continue
   name=ctx.companies.get(key(name))||label(name)
   for(const location of locations(place)){
     const milestone=kind==='Milestone'
     const fields={company:name,kind}
     if(location)fields.location=location
     if(role)fields.role=role
     if(milestone)fields.stage=stage
     if(year&&!status)fields.year=year
     if(status)fields.status=status
     if(review)fields.review=review
     const title=found.title||(kind==='Company'
       ?[name,role||location].filter(Boolean).join(' · ')
       :[verb,name,location&&(/expand/i.test(verb)?'to ':'in ')+location].filter(Boolean).join(' '))
     records.push({pillar:milestone?'Career':'Work',title:title.slice(0,320),text:source,date:today,fields})
     ctx.remember(name,location)
     ctx.active=name
   }
 }
 return records.length?{records}:null
}
