import type {Season} from './seasonPlan';

export const guides:Record<string,[string,string,string,string,string]>={
 Faith:['What practice feels grounding to you?','When do you already make space for it?','Quiet moments a week','Attach a short practice to a familiar moment','How did that moment feel?'],
 Identity:['What would you like to handle differently?','How do you respond today?','Deliberate choices a week','Practise one new response in a low-pressure situation','What choice felt true to you?'],
 Health:['How are you feeling these days?','What do you do now for movement, food or rest?','Home-cooked meals a week','Notice one pattern in your routine for a week','What did you eat or do, and how did it feel?'],
 Time:['Where does your time actually go?','When do you have the most energy to focus?','Focused minutes a day','Compare one planned block with the time you actually had','What did you finish? What pulled you away?'],
 People:['Who would you like to feel closer to?','How often do you connect now?','Conversations a month','Make one invitation and notice what felt natural','What would you like to remember from that conversation?'],
 Learning:['What can you already do without help?','How do you practise now?','Minutes speaking without notes','Demonstrate the skill without help and ask for feedback','What could you do without looking it up?'],
 Career:['What role or responsibility do you want?','What have you tried so far?','Portfolio pieces reviewed','Get feedback from someone who knows the role','What feedback changed your approach?'],
 Brand:['Who are you reaching today?','What do you share, and how often?','Replies from the right audience','Test one idea with the people you want to reach','Which message prompted a useful response?'],
 Work:['Where does the project stand?','What are you already doing to move it forward?','Paying customers','Test the biggest uncertainty with one person','What did you learn from the test?'],
 Finance:['What does this number represent?','Where does that money come from today?','Monthly income in SGD','Compare actual results with the assumption you made','What actually came in? What changed?'],
 Lifestyle:['What feels missing from an ordinary week?','Where do you already find enjoyment or rest?','Free evenings a week','Try a smaller version that fits this week','What left you feeling restored?'],
 Legacy:['Who should benefit from this work?','What contribution are you already making?','Mentoring sessions','Ask the intended recipient what would help','What difference did the other person notice?']
};
export const guideFor=(s:Season)=>guides[s.pillar]||guides.Identity;
export const amount=(s?:string)=>s?.trim()&&/^-?\d+(\.\d+)?$/.test(s.trim())&&Number.isFinite(Number(s))?Number(s):undefined;
const num=(n:number)=>n.toLocaleString('en-US',{maximumFractionDigits:2});
export function distance(s:Season){
 const start=amount(s.from),goal=amount(s.to),rate=amount(s.rate);
 if(start===undefined||goal===undefined)return '';
 const gap=goal-start;
 if(!gap)return 'You’re already at that number. Is maintaining it the goal?';
 let text=(s.measure||'Your goal')+' · '+num(start)+' → '+num(goal)+'.';
 if(s.pillar==='Finance'&&rate&&rate>0&&gap>0)text+=' If your current income continues, the gap is '+num(gap)+'. At '+num(rate)+' per sale, you’d need '+num(Math.ceil(gap/rate))+' more sales in the same period. Can you deliver that many?';
 return text
}
export function checkpoint(s:Season){
 const history=s.history||[];
 const entries=history.map(line=>{const [day,reading,...note]=line.split(' | ');return {day,value:amount(reading),note:note.join(' | ')}});
 const points=entries.flatMap(row=>row.value===undefined?[]:[row.value]);
 const base=amount(s.from),target=amount(s.to),last=points.at(-1);
 const label=s.measure||'Progress';
 let read='Add your first observation to see what changes.';
 if(last!==undefined){
  read=label+' · '+num(last)+'. ';
  if(target!==undefined&&base!==undefined&&base!==target){
   if((last-base)/(target-base)>=1)read+='You reached the number you set.';
   else if(last===base)read+='At your starting point. What could you try differently?';
   else if((last-base)/(target-base)<0)read+='The gap has grown. Try a smaller step or revisit the plan.';
   else read+=num(Math.abs(last-target))+' to your target. What helped this time?'
  }else if(points.length>1)read+='Previous reading '+num(points.at(-2)!)+'.'
 }else if(entries.length)read='You’ve logged '+entries.length+(entries.length===1?' observation.':' observations.')+' What pattern do you notice?';
 return {entries,read,points:base===undefined?points:[base,...points]}
}
