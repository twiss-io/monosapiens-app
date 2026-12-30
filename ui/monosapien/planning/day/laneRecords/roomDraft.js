// Local suggestions only. A matching sentence is never permission to save.
import {personCapture} from './peopleProfile.js'
import {catalog,seed} from './roomData.js'

const unsafe=/[?？]|\b(?:not|never|no|cannot|cancel|ignore|undo|forget|delete|remove|maybe|perhaps|might|unless|whether|if|instead|either|or)\b|n['’]t\b|^(?:could|should|would|can|will|may|do|does|did|am|is|are|was|were|what|when|where|why|how|who|which)\b/i
const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ')
const month=/^(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)$/i
function birthday(value){
 const m=value.match(/^(\d\d?)(?:st|nd|rd|th)? ([a-z]+)$/i)||value.replace(/^([a-z]+) (\d\d?)(?:st|nd|rd|th)?$/i,'$2 $1').match(/^(\d\d?) ([a-z]+)$/i)
 if(!m||!month.test(m[2]))return
 const index=months.indexOf(m[2].toLowerCase().slice(0,3))
 if(+m[1]>0&&+m[1]<=[31,29,31,30,31,30,31,31,30,31,30,31][index])return Number(m[1])+' '+m[2][0].toUpperCase()+m[2].slice(1).toLowerCase()
}
const person=/^([\p{L}][\p{L}’'-]*(?: [\p{L}][\p{L}’'-]*){0,2}?)(?:['’]s birthday is (?:on )?(.+?)(?:(?:,? and |, )(?:she|he|they) (?:likes?|loves?) (.+))?| (?:likes|loves) (.+)|['’]s favou?rite (?:dish|food) is (.+))$/iu
// Keep unfamiliar preferences in the person's own words. An interest in
// jazz, for example, must never populate the favourite dish field.
const meal=/\b(?:laksa|nasi lemak|char kway teow|bak kut teh|satay|prata|roti|rice|noodles?|ramen|sushi|sashimi|curry|pizza|pasta|steak|sea bass|salmon|dumplings?|dim sum|chilli crab|biryani|pho|tacos?|burgers?|salad|soup|cake|ice cream)\b/i
function timeBlock(line,today){
 const m=line.match(/^block (\d{1,4}) (minutes?|mins?|hours?|hrs?) (?:at |from )?(\d{1,2})(?::(\d\d))? *(am|pm)?(?: (today|tomorrow))? for (.+)$/i)
 if(!m)return
 const minutes=Number(m[1])*(/^h/i.test(m[2])?60:1)
 let h=Number(m[3])
 if(minutes<1||minutes>1440||(!m[4]&&!m[5])||Number(m[4])>59||h>23)return
 if(m[5]){
   if(h<1||h>12)return
   h=h%12+(m[5].toLowerCase()==='pm'?12:0)
 }
 const date=m[6]?.toLowerCase()==='tomorrow'?new Date(Date.parse(today)+86400000).toISOString().slice(0,10):today
 return {key:'time',date,title:m[7],fields:{start:String(h).padStart(2,'0')+':'+(m[4]||'00'),minutes:String(minutes)}}
}
function matchLine(line,date){
 const interests=[
   [/^(?:we|i) (?:cycled|rode (?:our|my) bikes?) (.+)$/i,'Cycling'],
   [/^(?:we|i) watched (.+)$/i,'Movie nights'],
   [/^(?:my|our) favou?rite restaurant is (.+)$/i,'Food & dining'],
   [/^(?:we|i) (?:ate|had dinner|had lunch) at (.+)$/i,'Food & dining']
 ]
 for(const [rx,activity] of interests){
   const hit=line.match(rx)
   if(hit)return {key:'lifestyle',title:hit[1],fields:{activity,trip:'Enjoyed'}}
 }
 let m=person.exec(line)
 if(m&&!/^(?:i|he|she|it|they|we|you|my|his|her|our|your|their|the|a|an|someone|everyone)\b/i.test(m[1])){
   const fields={}
   if(m[2]){
     fields.birthday=birthday(m[2])
     if(!fields.birthday)return
   }
   const food=m[3]||m[4]||m[5]
   if(food){
     if(!m[5]&&(/\b(?:to|and|but|\w+ing)\b/i.test(food)||food.length>60))return
     if(m[5]||meal.test(food))fields.favourite=food
   }
   return {key:'people',title:m[1],fields:{...fields,profileKind:'person'}}
 }
 if(/^block /i.test(line))return timeBlock(line,date)
 if(/^(?:i slept \d|(?:my )?energy(?: is| was| at)? \d)/i.test(line)){
   if(!/^(?:i slept \d{1,2}(?:\.\d+)? *(?:hours?|hrs?|h)(?: last night)?(?:,? (?:and )?)?)?(?:(?:my )?energy(?: is| was| at)? \d{1,2}\s*\/\s*10)?$/i.test(line))return
   const {fields}=seed('health',line,date)
   if((/slept/i.test(line)&&!fields.hours)||(/energy/i.test(line)&&!fields.energy))return
   return {key:'health',fields}
 }
 if((m=line.match(/^i (?:want|plan|need) to save (SGD|USD|GBP|AUD|EUR|CAD|MYR|HKD)\s*(\d{1,3}(?:,\d{3})+|\d+)(\.\d{1,2})? for (.+)$/i))){
   const target=m[2].replaceAll(',','')+(m[3]||'')
   if(Number(target)>0&&Number(target)<=Number.MAX_SAFE_INTEGER)return {key:'finance',title:m[4],fields:{target,currency:m[1].toUpperCase()}}
 }
 const patterns=[
   ['career',/^my career goal is (?:to )?(.+)$/i],
   ['work',/^we(?: have)? decided to (.+)$/i,{status:'Decided'}],
   ['identity',/^my (?:core value|guiding principle|personal principle) is (.+)$/i],
   ['brand',/^(?:my |a )?(?:post|content|brand) idea(?: is |: )(.+)$/i,{status:'Idea'}],
   ['lifestyle',/^(?:i|we) (?:visited|travelled to|traveled to) ([\p{L} .’-]{1,70})$/iu],
   ['legacy',/^(?:my |a )?letter to ([\p{L} ’'-]{1,50}): .+$/iu]
 ]
 for(const [key,pattern,fields] of patterns){
   m=line.match(pattern)
   if(!m)continue
   if(key==='legacy')return {key,title:'Letter to '+m[1],fields:{to:m[1],kind:'Letters'}}
   if(key==='lifestyle')return {key,title:m[1],fields:{place:m[1],activity:'Travel',trip:'Enjoyed'}}
   return {key,title:m[1],fields}
 }
}
export function suggestRoom(text,todayISO){
 if(typeof text!=='string'||text.length>1200||!/^\d{4}-\d\d-\d\d$/.test(todayISO)||!Number.isFinite(Date.parse(todayISO)))return null
 const contact=personCapture(text,todayISO)
 if(contact)return contact
 const full=text.trim()
 if(!full||unsafe.test(full)||/[\r\n;]|[.!]\s|\band (?:i|we|my)\b(?! energy)/i.test(full))return null
 const line=full.replace(/[.!]+$/,'').replace(/\s+/g,' ')
 const hit=matchLine(line,todayISO)
 if(!hit)return null
 const row=seed(hit.key,full,hit.date||todayISO)
 if(hit.title){
   if(hit.title.length>240||!/[\p{L}\p{N}]/u.test(hit.title))return null
   row.title=hit.title
   row.text=full
 }
 if(hit.fields)row.fields=hit.fields
 return row
}
// Only an explicit, unambiguous filing instruction should take this path.
// The named pillar always wins, even when a sentence fits another one.
export function directRoom(room,todayISO){
 if(room?.action!=='save'||!Object.hasOwn(catalog,room.key)||!room.text?.trim()||unsafe.test(room.text.trim()))return null
 const proposed=suggestRoom(room.text,todayISO)
 return proposed?.pillar===catalog[room.key].name?proposed:seed(room.key,room.text,todayISO)
}
