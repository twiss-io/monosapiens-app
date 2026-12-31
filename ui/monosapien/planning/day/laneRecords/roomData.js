// Shared vocabulary for the daily composer and Memory Lane. Field keys are
// stable on disk. Each room needs only one line to start.
export const names=['Faith','Identity','Health','Time','People','Learning','Career','Brand','Work','Finance','Lifestyle','Legacy']
const types=[
 ['Identity','Private Atelier','Keep a principle','What do you want to stand for?','A principle or value','When did it guide a choice?',[['chapter','Chapter'],['example','Next time I’ll…'],['review','Reflect again on','date']]],
 ['Health','Private Wellness Club','Check in','How is your energy today?','How I feel','What helped or got in the way?',[['hours','Sleep · hours','number',0,24],['energy','Energy · 1 to 10','number',1,10],['training','Training session'],['duration','Minutes trained','number',1,1440],['milestone','Personal milestone']]],
 ['Time','Planning Studio','Plan a block','What deserves uninterrupted time?','Focus on','What would make this time well spent?',[['start','Start','time'],['minutes','Minutes','number',1,1440],['status','Status',['Planned','Done']]]],
 ['People','Private Salon','Remember someone','Who would you like to make time for?','Name','What matters to them?',[['group','Relationship or group'],['birthday','Birthday · month and day','text'],['favourite','Favourite dish'],['next','Reach out on','date'],['lastContact','Last in touch','date'],['promise','A promise to keep'],['hoursTogether','Time together · hours per year','number',0,8784],['budget','Yearly budget · include currency']]],
 ['Career','Sky Gallery','Add a milestone','Tell me about a company you built, a milestone or a new goal.','Goal or milestone','What changed?',[['company','Company'],['location','City or region'],['year','Milestone year','number',1000,9999],['role','Your role'],['stage','Stage',['Planned','In progress','Achieved']],['step','Next step'],['review','Review on','date']]],
 ['Brand','Creative Studio','Capture an idea','What do you want to say?','Idea or headline','The draft in your own words',[['audience','Who is this for?'],['channel','Where to share'],['status','Stage',['Idea','Draft','Ready','Published']],['review','Review draft on','date']]],
 ['Work','Boardroom','Add an entry','Tell me about a company or a decision. I’ll organise it by location.','Company, project or decision','Context or notes',[['company','Company'],['location','City or region'],['kind','Type',['Company','Decision','Opportunity','Project']],['role','Your role'],['year','Year','number',1000,9999],['owner','Owner'],['review','Review on','date'],['status','Stage',['Considering','Decided','Revisit','Closed']],['step','Next step']]],
 ['Finance','Private Wealth Office','Add financial entry','Which balance, transaction or goal should I record?','Entry name','Context or notes',[['kind','Entry type',['Goal','Asset','Liability','Inflow','Outflow']],['account','Account or category'],['currency','Currency · e.g. SGD'],['amount','Amount','number',0],['target','Goal target','number',.01],['review','Review on','date']]],
 ['Lifestyle','Lifestyle Lounge','Add experience','What would you love to do again?','Experience or favourite','What made it worth remembering?',[['activity','Collection',['Cycling','Movie nights','Food & dining','Travel','Other hobbies']],['place','Place or route'],['trip','Stage',['Wishlist','Planned','Enjoyed']],['planned','Planned for','date'],['with','Who joined you?'],['favourite','Favourite detail']]],
 ['Legacy','Family Archive','Keep a story','What would make your family smile?','Give this memory a title','A family story, recipe or letter',[['kind','Collection',['Family stories','Recipes','Letters','Lessons']],['to','For'],['revisit','Read again on','date']]]
]
import {profileFields} from './peopleProfile.js'
types.find(t=>t[0]==='People')[6].push(...profileFields)
export const catalog=Object.fromEntries(types.map(([name,place,action,prompt,label,description,fields])=>[name.toLowerCase(),{name,place,action,prompt,label,description,fields}]))
const concept=typeof document!=='undefined'&&document.documentElement?.hasAttribute('data-concept')
export function roomMapRequest(text){
 return concept&&/^(?:(?:show|open|bring up|take me to|see)(?: me)? )?(?:the |my )?(?:room map|(?:all )?(?:twelve|12) (?:rooms|pillars)|(?:weekly |room |pillar )overview|bird['’]?s[ -]eye view|command cent(?:re|er))$/i.test(text.trim().replace(/[.?!]+$/,'').replace(/^(?:please |can you |could you )/i,''))
}
if(concept){
 catalog.identity.place='Private Atelier'
 catalog.time.place='Time Observatory'
 catalog.people.place='The Dining Room'
 catalog.brand.place='Recording Studio'
 catalog.lifestyle.place='The Beach House'
}
export function parseRoom(text){
 const q=text.trim().replace(/^(?:(?:please|can you|could you) +)+/i,'')
 const verbs=[
  ['save',/^(?:save|log|record|note|add)(?: (?:this|a note))? (?:in |to |under |for )?(?:my )?([a-z]+)(?: (?:room|pillar))?(?:\s*[:,–-]\s*|\s+)(.+)$/is],
  ['list',/^(?:(?:show|find|see|review|read|open|pull up)(?: me)? )?(?:my |the )?([a-z]+) (?:notes?|entries|records?|archive|history|memories|collection)[.?!]*$/i],
  ['visit',/^(?:(?:show me|show|visit|open|take me to|walk to|enter|go to|bring me to|back to) )?(?:the |my )?([a-z]+)(?: (?:room|pillar|in (?:memory lane|(?:the )?atrium)))?[.?!]*$/i]
 ]
 for(const [action,pattern] of verbs){
   const hit=q.match(pattern)
   if(!hit)continue
   const key=hit[1].toLowerCase().replace(/^business$/,'work')
   if(action==='save'){
     if(!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(hit[2])||/^(?:room|pillar)[.?!]*$/i.test(hit[2].trim()))continue
     if(!/^(?:save|log|record|note|add)(?: (?:this|a note))? (?:in|to|under|for) /i.test(q)&&
        !/^(?:save|log|record|note|add) (?:my )?[a-z]+(?: room| pillar)?\s*:/i.test(q))continue
   }
   if(Object.hasOwn(catalog,key))return {action,key,name:catalog[key].name,text:(hit[2]||'').trim()}
 }
 return null
}
export function seed(key,text,date){
 const fields={},full=text.trim(),line=full.split(/[\n\r\u0085\u2028\u2029]/).find(x=>x.trim())?.trim()||''
 const hours=full.match(/\b(?:slept|sleep(?: for)?)\s+(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?\b/i)
 if(key==='health'&&hours&&+hours[1]<=24)fields.hours=hours[1]
 const energy=full.match(/\benergy(?: is| was| at)?\s+(\d+)\s*\/\s*10\b/i)
 if(key==='health'&&energy&&+energy[1]<=10&&+energy[1]>0)fields.energy=energy[1]
 const title=line.length>100?line.slice(0,99)+'…':line
 return {pillar:catalog[key].name,title,text:title===full?'':full,date,fields}
}
