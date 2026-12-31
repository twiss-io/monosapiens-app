import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs'
// Real origin-scoped IndexedDB, isolated browser profile, no live vault or microphone.
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 for(const width of [390,1380]){
  const context=await browser.newContext({viewport:{width,height:844}})
  await context.route('**/*',async route=>{
   const url=new URL(route.request().url())
   if(url.origin!=='https://initiative.invalid')return route.abort()
   if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Voice record test</title>'})
   if(!/^\/[a-zA-Z0-9_-]+\.js$/.test(url.pathname))return route.abort()
   const body=await readFile(new URL('../day/laneRecords'+url.pathname,import.meta.url))
   return route.fulfill({contentType:'application/javascript',body})
  })
  async function open(){
   const p=await context.newPage()
   await p.goto('https://initiative.invalid/')
   await p.evaluate(async()=>{
    const [{openRecords},{openArchive},{createDailyMemory}]=await Promise.all([import('/records.js'),import('/archive.js'),import('/dailyMemory.js')])
    const rooms=window.rooms=await openRecords(null)
    const memory=createDailyMemory({rooms,archive:openArchive(null),today:()=>'2026-12-30'})
    window.say=s=>memory.handle(s,{voice:true})
   })
   return p
  }
  let page=await open()
  const say=s=>page.evaluate(text=>window.say(text),s)
  assert((await say('Maya likes spicy noodles.')).saved)
  assert((await say('Review the lease for Forma tomorrow.')).saved)
  const [first]=await page.evaluate(()=>window.rooms.list('Work'))
  assert((await say('Actually, move it to Friday.')).saved)
  await page.close()
  page=await open()
  const rows=await page.evaluate(()=>window.rooms.list('Work'))
  assert.equal(rows.length,1)
  assert.equal(rows[0].id,first.id)
  assert.equal(rows[0].fields.review,'2027-01-01')
  assert.match((await say('What does Maya like?')).message,/spicy noodles/)
  assert.match((await say('What should I focus on this week?')).spoken,/lease.*1 January/i)
  assert((await say('I finished reading The Great Gatsby.')).saved)
  assert((await say('I will try writing a different ending.')).saved)
  const learning=()=>page.evaluate(async()=>{
   const db=await (await import('/archive.js')).openArchive(null)
   return Promise.all((await db.list()).map(item=>db.read(item)))
  })
  assert.equal((await learning()).length,1)
  assert.match((await learning())[0].apply,/different ending/)
  await say('Undo')
  assert(!(await learning())[0].apply)
  assert.equal((await say('Review my week')).entries.length,3)
  await context.close()
  console.log('PASS',width,'IndexedDB saves, edit in place, tab reopen, recall, priorities and undo')
 }
}finally{await browser.close()}
