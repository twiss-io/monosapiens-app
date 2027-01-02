// Exercise the real weekly review component with a disposable, local data set.
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {meetingAgenda,weeklyDecisions} from '../day/laneRecords/weeklyDecisions.js'
const day='2027-01-02'
const records=[
 {id:'stale',date:'2024-08-20',pillar:'Work',title:'Old project',fields:{review:'2024-08-25'}},
 {id:'deal',date:day,pillar:'Work',title:'Singapore expansion',fields:{review:'2027-01-04'}},
 {id:'person',date:day,pillar:'People',title:'Sensitive name',fields:{next:'2027-01-04'}},
 {id:'today',date:day,pillar:'Brand',title:'Review launch',fields:{review:day}},
 {id:'time',date:'2026-12-31',pillar:'Time',fields:{status:'Done',minutes:55}},
 {id:'money',date:day,pillar:'Finance',title:'Hidden amount',fields:{review:day}},
 {id:'private',date:day,pillar:'Health',private:true,fields:{review:day}}
]
const agenda=meetingAgenda(weeklyDecisions(records,day))
assert.equal(agenda[0].id,'deal')
assert.equal(agenda[0].other.id,'person')
assert.equal(agenda[1].id,'today')
assert.equal(agenda.filter(d=>d.id==='deal').length,1)
assert.doesNotMatch(JSON.stringify(agenda),/Sensitive name|Hidden amount|private|stale/)
const base='https://local.invalid/'
const src=new URL('../day/laneRecords/',import.meta.url)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']})
try{
 for(const width of [320,390,768,1366]){
  const page=await browser.newPage({viewport:{width,height:width===320?620:860}})
  await page.route('**/*',async route=>{
   const path=route.request().url().slice(base.length)
   if(!path)return route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{background:#201f1e;--side:12px;--base:16px;--cap:16px}button{color:inherit;background:none;border:none}</style>'})
   if(!/^[a-zA-Z]+\.js$/.test(path))return route.abort()
   return route.fulfill({contentType:'text/javascript',body:await readFile(new URL(path,src))})
  })
  await page.goto(base)
  for(const file of ['roomExplore.css','comfort.css'])await page.addStyleTag({content:await readFile(new URL(file,src),'utf8')})
  await page.evaluate(async data=>{
   const {mindOverview}=await import('/mindOverview.js')
   window.review=mindOverview({emit(){},ask(){window.asked=true},go:(room,id)=>window.chosen=[room,id]})
   await review.show(async()=>data)
  },{day,records})
  assert.match(await page.locator('#mindFocus').innerText(),/Singapore expansion/)
  assert.match(await page.locator('.msPeriod').innerText(),/2026.*2027/)
  assert.doesNotMatch(await page.locator('#mindOverview').innerText(),/Sensitive name|Hidden amount/)
  assert(await page.evaluate(()=>[mindReport,mindFocus,mindMap,...document.querySelectorAll('.msBars, .msWeekChart, #mindMap button')].every(e=>e.scrollWidth<=e.clientWidth+1)))
  if(process.env.WEEKLY_SHOTS)await page.screenshot({path:process.env.WEEKLY_SHOTS+'/weekly-'+width+'.png'})
  await page.getByRole('button',{name:'Open People record'}).click()
  assert.deepEqual(await page.evaluate(()=>window.chosen),['people','person'])
  await page.evaluate(async()=>review.show(async()=>{throw Error('disconnected')}))
  assert.equal(await page.locator('#mindMap .recent').count(),0)
  assert.equal(await page.locator('#mindFocus').textContent(),'')
  await page.locator('#mindAsk').click()
  assert(await page.evaluate(()=>window.asked))
  await page.close()
  console.log('PASS weekly meeting, ranked commitments, privacy, navigation, loading recovery',width)
 }
}finally{await browser.close()}
