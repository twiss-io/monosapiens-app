// Real release page, in-memory calendar, synthetic WAV and no live writes.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {dayBrief,exampleBrief} from '../day/dayBrief.ts'
const base='https://founder.invalid',today='2026-12-23'
const data={today,now:'07:00',events:[],tasks:[],timeFor:v=>v.start,taskState:'',calendarState:'Calendar'}
const meeting=(start,end,title)=>({start,end,title})
const events=[meeting('09:00','09:45','Investor call'),meeting('09:15','09:45','Team update'),meeting('09:45','10:00','Break'),meeting('11:30','12:15','Partner lunch')]
const check=overrides=>dayBrief({...data,events,...overrides})
assert.equal(exampleBrief().lead,'30 min overlap')
assert.equal(check({}).gap,'10:00 – 11:30')
assert.equal(check({now:'09:30'}).clash.length,2)
assert.equal(check({now:'09:45'}).clash.length,0)
assert.equal(check({calendarState:'Cached schedule'}).signal,'')
assert.equal(check({events:[...events,{all_day:true}]}).gap,'')
assert.equal(check({events:[...events,{start:'10:30'}]}).gap,'')
assert.equal(check({events:[events[0],{...events[1],declined:true}]}).clash.length,0)
assert.equal(check({events:[events[2],events[0]]}).clash.length,0)
assert.doesNotMatch(JSON.stringify(check({events:[events[0],{...events[1],private:true}]})),/Team update/)
assert.equal(check({tasks:[{due:today,text:'Unverified'}],taskState:'Unavailable'}).priority.length,0)
const html=await readFile(new URL('../release-review/Monosapiens-Connected.html',import.meta.url))
const pillars='Faith Identity Health Time People Learning Career Brand Work Finance Lifestyle Legacy'.split(' ').map((title,n)=>{
 const id=String(n+1).padStart(2,'0')
 return {id,folder:id+'-'+title.toLowerCase(),title,total:5,answered:0,pct:0,parts:{card:0}}
})
const wav=Buffer.alloc(16044)
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16)
wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28)
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(16000,40)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio','--enable-unsafe-swiftshader']})
try{
 for(const width of [390,1366,320,768]){
  const mobile=width<500
  const page=await browser.newPage({viewport:{width,height:width===320?590:width===390?844:880},timezoneId:'Asia/Singapore',isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce',serviceWorkers:'block'})
  const errors=[],audio=[]
  let empty=true
  const stamp=s=>today+'T'+s+':00+08:00'
  const schedule=events.map((ev,index)=>({...ev,id:'item-'+index,start:stamp(ev.start),end:stamp(ev.end)}))
  const endpoints={
   '/api/life':{today,person:{alias:'Jeremy',timezone:'Asia/Singapore'},pillars,activity:[]},
   '/api/vault/doc/current-season':{version:'1',body:''},'/api/vault/people':{people:[]},
   '/api/chat/approvals':{approvals:[]},'/api/chats':{main:{id:'main',title:'Main'},chats:[]},'/api/chats/main/messages':{messages:[]},
   '/api/entities':{entities:[]},'/api/vault/journal':{days:[]},'/api/vault/notes':{notes:[],roomRows:[
    {date:today,readOnly:true,pillar:'Work',title:'Partnership terms',fields:{review:today},id:'hermes/review'},
    ...['2026-12-17','2026-12-18','2026-12-18','2026-12-20','2026-12-21','2026-12-21','2026-12-21','2026-12-22'].map((date,n)=>({id:'hermes/time'+n,date,readOnly:true,pillar:'Time',fields:{minutes:30,status:'Done'},title:'Focus block'})),
    {date:today,readOnly:true,pillar:'People',title:'Hidden name',fields:{next:today},id:'hermes/family'}]}
  }
  page.setDefaultTimeout(7000)
  page.on('pageerror',e=>errors.push(String(e)))
  await page.routeWebSocket(/.*/,ws=>{errors.push('Unexpected socket');ws.close()})
  await page.route('**/*',r=>{
   const req=r.request(),{pathname:p,origin}=new URL(req.url())
   if(origin===base&&req.method()==='GET'){
    if(p==='/hud/cockpit/')return r.fulfill({contentType:'text/html;charset=utf-8',body:html})
    if(p==='/favicon.ico')return r.fulfill({status:204})
    if(p==='/api/calendar')return r.fulfill({json:{ok:true,connected:true,events:empty?[]:schedule}})
    if(p==='/api/vault/tasks')return r.fulfill({json:{ok:true,version:'1',tasks:empty?[]:[
     {id:1,text:'Decide on the Singapore lease',tags:['on-'+today],star:true},{id:2,text:'Send revised terms to Maya',tags:['on-2026-12-22']}]}})
    if(endpoints[p])return r.fulfill({headers:p==='/api/life'?{'X-Monosapiens-Pairing':'desktop'}:{},json:{ok:true,...endpoints[p]}})
   }
   if(origin===base&&req.method()==='POST'&&p==='/api/learning/say'){
    audio.push(req.postDataJSON());return r.fulfill({body:wav,contentType:'audio/wav'})
   }
   errors.push(req.method()+' '+p);return r.abort()
  })
  const $=q=>page.locator(q),click=q=>mobile?$(q).tap():$(q).click()
  const shot=async name=>{
   if(!process.env.MS_MAC_SHOTS)return
   await page.evaluate(()=>document.fonts.ready)
   await page.waitForTimeout(480)
   await page.screenshot({path:join(process.env.MS_MAC_SHOTS,'day-'+width+'-'+name+'.jpg'),quality:95})
  }
  const fit=async()=>{
   const panel=$('.dayBrief')
   // Catch a missing shared palette or a return to the old warm tint.
   const tint=await panel.locator('.dbStamp span').first().evaluate(el=>getComputedStyle(el).color)
   const [red,green,blue]=tint.match(/\d+/g).map(Number)
   assert(red>150&&red<green&&green<blue&&blue-red<24,'Brief needs a legible platinum accent: '+tint)
   assert(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Horizontal overflow')
   assert(await panel.evaluate(el=>Array.from(el.querySelectorAll('button,.dbRow,summary')).every(item=>item.getBoundingClientRect().right<=innerWidth+1)),'Clipped control')
  }
  await page.clock.setFixedTime(new Date(stamp('07:00')))
  await page.goto(base+'/hud/cockpit/')
  await $('.dcLine[data-act=daily-example]').waitFor()
  await shot('welcome')
  await click('.dcLine')
  await fit();await click('.dbAdvice summary')
  await shot('example')
  await click('[data-act=brief-try]')
  assert.equal(await $('#dcInput').inputValue(),'')
  empty=false
  await page.reload()
  await $('.dayAsk[data-act=daily-brief]').waitFor()
  assert.match(await $('.dayAsk').innerText(),/overlap at 09:15/)
  await shot('overview')
  await click('.dayAsk')
  await fit();await shot('decision')
  assert.match(await $('.dbDiscuss').evaluate(el=>getComputedStyle(el).backgroundImage),/linear-gradient/)
  assert.equal(await $('.dbTrack').count(),2)
  await click('.dbListen')
  await page.waitForFunction(()=>!document.querySelector('.dbListen.isReading'))
  assert.equal(audio.length,1)
  assert.match(audio[0].text,/Investor call/)
  assert.doesNotMatch(await $('.dayBrief').innerText(),/Couldn’t play/)
  await click('.dbHero [data-act=event-0]')
  await $('#sheetTitle').filter({hasText:'Investor call'}).waitFor()
  await click('[data-act=sheet-back]')
  await click('.dbDiscuss')
  assert.match(await $('.mainComposer textarea').inputValue(),/Investor call.*Team update/)
  await $('.mainComposer textarea').fill('Unsent draft')
  await click('#dialog .sheetTop [data-act=close]')
  await click('.dayAsk')
  await click('.dbDiscuss')
  assert.equal(await $('.mainComposer textarea').inputValue(),'Unsent draft')
  await $('.mainComposer textarea').fill('')
  await click('#dialog .sheetTop [data-act=close]')
  await click('.dayAsk')
  await click('.dbWeek')
  await $('.weeklyChat').waitFor()
  const bars=await $('.msWeekChart .msBars i').evaluateAll(nodes=>nodes.map(n=>getComputedStyle(n).backgroundImage))
  assert(bars.length>1&&bars.every(v=>v.includes('gradient'))&&bars.at(-1)!==bars[0],'Keep the current day distinct')
  assert.doesNotMatch(await $('.weeklyChat').innerText(),/Hidden name/)
  await shot('weekly')
  assert.deepEqual(errors,[])
  console.log('PASS first visit, conflict, playback, back, draft, weekly review',width)
  await page.close()
 }
}finally{await browser.close()}
