import type {PillarRecord} from './pillarGoal';

// Chapter order is independent of the permanent vault IDs and orbit positions.
export const chapterOrder=[1,2,3,4,5,6,7,8,9,10,0,11];

// A partly answered chapter takes priority over the next blank one.
// Both the invitation and the course use the same rule and ignore missing data.
export type ChapterStatus={count:number,total:number,complete:boolean};
export function nextChapter(stats:(ChapterStatus|undefined)[]){
 const open=chapterOrder.filter(i=>stats[i]?.total&&!stats[i]?.complete);
 return open.find(i=>stats[i]!.count>0)??open[0]??-1
}

// The overview can be visible to other people. Show a benefit, never quote an answer.
export const invitation=[
 'Shall we make room for a quiet moment in your day?',
 'Tell me what matters to you, so we can plan around it.',
 'Let’s find a routine that fits how you feel this week.',
 'When do you feel sharpest? Let’s plan around that.',
 'Let’s leave more time for the people you love.',
 'Let’s make time to practise something you care about.',
 'Where would you like your next project to take you?',
 'Let’s find the words for what you want to be known for.',
 'Let’s decide which project deserves your best hour.',
 'Let’s connect a money goal to one step this week.',
 'What would make this week feel a little more yours?',
 'Let’s make room for something you’d like to pass on.'
];

// Only soften known template questions. User-authored prompts stay intact.
const prompts=new Map([
 ["Write who you will be as 'I am…' declarations, one per area of life.",'When you picture the person you’re becoming, how would you finish “I am…”?'],
 ['Which assessments describe you (MBTI, Enneagram, DISC)?','Has a personality assessment ever helped you understand yourself?'],
 ['Tell the chapters of your life so far: where you came from and what each taught you.','What’s one moment in your life that shaped who you are today?'],
 ['What roles do you hold now, and which are you growing into?','Which roles in your life matter most as you grow?'],
 ['How are your sleep, energy and training right now?','How have you been feeling lately, from sleep to workouts?'],
 ['Any conditions, injuries or medication to track?','Is there anything about your health you’d like me to keep in mind?'],
 ['What sport or training have you done in the past, and what now?','What kinds of movement have you enjoyed over the years?'],
 ['Which numbers do you want to improve (weight, blood pressure, VO2 max)?','What change would tell you your health is improving?'],
 ['Of your 168 hours a week, how much goes to sleep and health that nobody else can do for you?','How much time in a usual week goes to sleep and taking care of yourself?'],
 ['Who would be at your wedding, and who at your funeral?','Who would you want beside you on the biggest days of your life?'],
 ['Who do you see weekly, monthly, a few times a year, once a year?','How often do you get to see the people you care about?'],
 ['What do you do faster or more easily than others (your gifting)?','What comes so naturally to you that other people ask for your help?'],
 ['Which skill should you pick up next, and what sits upstream or downstream of your main one?','Which skill would you love to learn next?'],
 ['Which opportunities are live, and who decides on each?','Which opportunities are you waiting to hear back about?'],
 ['What do basic needs cost you a month (tier 1)?','Roughly how much goes towards essentials each month?'],
 ['What do lifestyle and holidays cost (tier 3)?','How much do you usually spend on fun and travel?'],
 ['What do you own and owe (net worth)?','Would you like to share a rough picture of what you own and owe?'],
 ['Do you practise a religion or faith? Which one?','Is there a faith or belief you’d like me to understand?'],
 ['What are you stewarding for others today, and who should carry it on?','What are you looking after that you’d love someone to carry forward?']
]);
export const conversational=(q:string)=>prompts.get(q)||q;

export const opening=[
 'Your beliefs are personal. We can skip any of these.',
 'Let’s begin with you. One sentence is enough.',
 'Think about an ordinary day this week. Share only what feels right.',
 'Let’s find out where your week goes.',
 'Let’s make space for the people who matter to you.',
 'I’d love to know how you learn.',
 'Let’s talk about what you’re building towards.',
 'How others know you starts with your own words.',
 'Let’s start with what’s on your plate.',
 'A rough figure is plenty. Keep account details private.',
 'Let’s make room for things you look forward to.',
 'Let’s look a little further ahead.'
];

// Leave a small, usable lesson in every recap.
export const lesson=[
 'You can open your journal at the end of the day to reflect on what felt right.',
 'Tell me what’s on your mind from Overview. You can always reopen this chapter as things change.',
 'You can turn a movement goal into a weekly plan and check in from your Health plan.',
 'Ask me to plan your day. You’ll get to review the times before anything goes on your calendar.',
 'Next time you meet someone, you can add their details in People or attach a photo of their card in chat.',
 'You can turn the skill you want to learn into a short practice session this week.',
 'Open your journal after a win. A few words today can help you remember it at your next review.',
 'In chat, ask me to turn a story from your week into a first draft.',
 'Try giving me one project to break down into this week’s tasks.',
 'You can turn a monthly income goal into a weekly action and track it in your plan.',
 'Choose something you enjoy and ask me to find time for it this week.',
 'Open Long-term goals in All tools when you want to revisit the bigger picture.'
];

// Suggest words already volunteered in an aspirational answer only. Never
// repurpose a private contact, financial balance, health condition or example.
const signals=[
 ['Which practices keep you grounded'],
 ['Write who you will be as'],
 ['Which numbers do you want to improve','What does your ideal training week'],
 [],[],['Which skill should you pick up next'],['Where do you want your career'],
 ['What do you want to be the go-to person for','What would you post about every week'],
 ['What do you need from your next deal'],[],
 ['What would make this year feel fulfilling','Where do you want to travel next'],
 ['What do you want to leave behind','Which causes do you support']
];
export function suggestedGoal(n:number,d:PillarRecord){
 if(d.goals.trim()){
  const entries=d.goals.split(' • ');
  return (entries.findLast(v=>v.startsWith('Season ('))||entries[0]).replace(/^Season \([^)]+\): “(.+)”$/,'$1').trim()
 }
 for(const start of signals[n]){
  const a=d.onboarding.find(v=>v.q.startsWith(start))?.a?.trim();
  if(a&&a.length<=240&&!/^(no|none|n\/a|unsure|not sure|skip|pass|nothing|none yet|prefer not to say)\.?$/i.test(a))return a
 }
 return ''
}
