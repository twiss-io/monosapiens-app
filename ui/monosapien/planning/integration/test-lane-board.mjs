// Exercise the actual built Overview and Memory Lane. Network traffic is intercepted
// so no board, note, chat message or session can reach a personal workspace.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {createInterface} from 'node:readline'
import {fileURLToPath} from 'node:url'
import {chromium} from '../../cockpit/node_modules/playwright/index.mjs'

const root=process.env.MONOSAPIENS_COCKPIT_ROOT||fileURLToPath(new URL('../../../../server/hud/cockpit/',import.meta.url))
const shell=readFileSync(resolve(root,'index.html'))
const room=readFileSync(resolve(root,'memory-lane.html'))
// Optionally run the packaged server's FastAPI handlers over stdio. Only a fresh
// temporary vault is ever used. No port is opened and no authorization is needed.
function temporaryVault(){
 const code=`
import base64,json,sys,tempfile
from pathlib import Path
from fastapi import FastAPI
from fastapi.testclient import TestClient
sys.path.insert(0,'server')
if sys.platform=='win32':
    sys.path.insert(0,'ui/monosapien/planning/integration')
    import native_host
    native_host.windows_lock()
import life,pages_api
with tempfile.TemporaryDirectory() as folder:
    root=Path(folder)
    app=FastAPI()
    app.include_router(pages_api.make_router(lambda:root))
    with TestClient(app) as api:
        for line in sys.stdin:
            p=json.loads(line)
            if p['method']=='SEED':
                import entities
                entities.upsert(root,p['body']['type'],p['body']['name'],p['body']['fields'],source='you')
                print(json.dumps({'ok': True}))
                continue
            if p['path']=='/api/life':
                for _,name,_,_ in life.PILLARS:
                    (root/'pillars'/name).mkdir(exist_ok=True,parents=True)
                print(json.dumps({'pillars':[dict(id=id,folder=f,title=t) for id,f,t,_ in life.PILLARS]}))
                continue
            if p['path'].startswith('/api/vault/upload?'):
                r=api.request(p['method'],p['path'],content=base64.b64decode(p['body']))
            else:
                r=api.request(p['method'],p['path'],json=p.get('body'))
            print(json.dumps({'status':r.status_code,'data':r.json()}))
`
 const child=spawn(process.env.MONOSAPIENS_TEST_PYTHON||'python3',['-B','-I','-u','-X','utf8','-c',code],
   {cwd:resolve(root,'../../..'),stdio:['pipe','pipe','inherit'],windowsHide:true})
 const pending=[]
 createInterface({input:child.stdout}).on('line',line=>pending.shift().resolve(JSON.parse(line)))
 child.on('exit',code=>pending.forEach(p=>p.reject(Error('Test server exited '+code))))
 return {
  send:(method,path,body)=>new Promise((resolve,reject)=>{
   pending.push({resolve,reject})
   child.stdin.write(JSON.stringify({method,path,body})+'\n')
  }),
  close:()=>child.stdin.end()
 }
}
const pillars='Faith Identity Health Time People Learning Career Brand Work Finance Lifestyle Legacy'.split(' ').map((title,n)=>{
 const id=String(n+1).padStart(2,'0')
 return {id,title,folder:id+'-'+title.toLowerCase(),answered:0,total:5,pct:0,parts:{card:0}}
})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--enable-webgl']})
try{
 const phone=process.argv.includes('--phone')
 const origin=phone?'https://test.example.ts.net:8443':'http://localhost'
 for(const mac of phone?[true]:[true,false]){
  const platform=phone?'paired phone':mac?'Mac':'Windows'
  const page=await browser.newPage({offline:true,hasTouch:phone,isMobile:phone,deviceScaleFactor:phone?1.5:1,viewport:phone?{width:390,height:844}:{width:1360,height:860},reducedMotion:!mac&&process.argv.includes('--filing')?'no-preference':'reduce'})
  page.setDefaultTimeout(13500)
  const errors=[],notes=[],attempts=[],unexpected=[],boards=[]
  let vault=process.argv.includes('--real-vault')?temporaryVault():null
  const headers=phone?{'X-Monosapiens-Pairing':'phone'}:mac
   ?{'X-Monosapiens-Pairing':'desktop','X-Monosapien-Workspace':'mac-v1-'+'a'.repeat(64)}
   :{'X-Monosapiens-Native':'windows','X-Monosapien-Session':'local','X-Monosapien-Workspace':'a'.repeat(24),
     'X-Monosapien-Settings':'local','X-Monosapien-Expires':String(Date.now()+3600000)}
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript(()=>localStorage.setItem('monosapiens.arrival.v1','seen'))
  await page.route('**/*',async route=>{
   const request=route.request(),url=new URL(request.url()),path=url.pathname,method=request.method()
   if(url.origin!==origin){unexpected.push(url.origin);return route.abort()}
   if(phone&&path==='/api/pairing/status')return route.fulfill({json:{ok:true,status:'paired'}})
   if(path==='/hud/cockpit/')return route.fulfill({contentType:'text/html',body:shell})
   if(path==='/hud/cockpit/memory-lane.html')return route.fulfill({contentType:'text/html',body:room})
   const responseHeaders=path==='/api/life'?headers:mac?{}:{'X-Monosapiens-Native':'windows'}
   const reply=(data={},status=200)=>route.fulfill({headers:responseHeaders,status,json:{ok:status===200,...data}})
   if(vault&&path==='/api/life'){
    const actual=await vault.send(method,path)
    actual.pillars.forEach((entry,i)=>Object.assign(pillars[i],entry))
   }
   if(vault&&path.startsWith('/api/vault/')){
    const row=method==='GET'?undefined:path==='/api/vault/upload'?request.postDataBuffer().toString('base64'):request.postDataJSON()
    if(method==='POST'&&path==='/api/vault/notes'){
     attempts.push(row.folder)
     if(mac&&attempts.length===2)return reply({message:'Retry saving the second item.'},503)
    }
    const {status,data}=await vault.send(method,path+url.search,row)
    if(status===200&&method==='POST'&&path==='/api/vault/notes'){
     notes.push((await vault.send('GET',path+'/'+data.id)).data)
    }
    if(status===200&&method==='PUT'&&path==='/api/vault/boards'){
     boards.push((await vault.send('GET',path)).data.boards[0])
    }
    return reply(data,status)
   }
   if(method==='POST'&&path==='/api/vault/notes'){
    const row=request.postDataJSON()
    attempts.push(row.folder)
    // A failure partway through a multi-card save must not duplicate the first note.
    if(mac&&attempts.length===2)return reply({message:'Retry saving the second item.'},503)
    const slug=row.title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60).replace(/^-|-$/g,'')
    const saved={...row,id:row.folder+'/'+slug,body:row.body+'\n',version:'v'+notes.length}
    notes.push(saved)
    return reply({id:saved.id})
   }
   if(path==='/api/vault/boards'){
    if(method==='GET')return reply({boards})
    if(method==='PUT'){
     const layout=request.postDataJSON()
     const valid=layout.nodes?.length&&layout.nodes.every(node=>notes.some(note=>note.id===node.id))
     if(!valid)return reply({message:'Unknown board record'},400)
     boards.push(layout)
     return reply()
    }
   }
   if(method!=='GET'){unexpected.push(method+' '+path);return reply({},405)}
   if(path==='/api/life')return reply({person:{alias:'Sam',timezone:'Asia/Singapore'},today:'2026-12-29',pillars,activity:[]})
   if(path==='/api/vault/notes')return reply({notes:notes.map(({id,folder,title})=>({id,folder,title,updated:'2026-12-29'}))})
   if(path.startsWith('/api/vault/notes/')){
    const row=notes.find(note=>path==='/api/vault/notes/'+note.id)
    return row?reply(row):reply({},404)
   }
   if(path==='/api/vault/journal')return reply({days:[]})
   if(path==='/api/chats')return reply({main:{id:'main',title:'Main',messages:0},chats:[]})
   if(path==='/api/chats/main/messages')return reply({messages:[]})
   return reply()
  })
  try{
   await page.goto(origin+'/hud/cockpit/')
   const composer=page.locator('#dcInput')
   const command=async text=>{
    await composer.fill(text)
    if(phone)await page.locator('#dcSend').tap();else await composer.press('Enter')
   }
   const board=page.locator('#ideaBoard[open]')
   const frame=page.frameLocator('#memoryLane iframe')
   const laneBoard=frame.locator('#ideaBoard[open]')
   await page.locator('[data-act="memory-lane"]:visible').first().waitFor()
   if(phone&&process.argv.includes('--room-taps')){
    const safe=process.argv.includes('--safe')
    if(safe){
     await page.setViewportSize({width:440,height:956})
     const cdp=await page.context().newCDPSession(page)
     await cdp.send('Emulation.setSafeAreaInsetsOverride',{insets:{top:59,bottom:34,left:0,right:0}})
    }
    for(const {title,id} of pillars){
     await command('Visit my '+title+' room')
     const views=id==='06'?'.lwViews':'.rvViews'
     const toggle=frame.locator(views+' [aria-label="Insights"]')
     await frame.locator('#loading').waitFor({state:'hidden'})
     await toggle.tap()
     await frame.locator('body.roomInsights,body.learningInsights').waitFor({state:'attached'})
     if(id==='01')await frame.locator('#reading').waitFor()
     const scene=frame.locator('#space')
     const point=await scene.evaluate(canvas=>{
      for(let y=100;y<690;y+=18)for(const x of [195,90,295]){
       if(document.elementFromPoint(x,y)===canvas)return {x,y}
      }
     })
     assert(point,'Dashboard needs a clear path back to '+title)
     await scene.tap({position:point})
     await frame.locator(views+' [aria-label="Insights"][aria-pressed=false]').waitFor({state:'attached'})
     await toggle.tap()
     if(safe&&id==='01')assert((await frame.locator('#reading').boundingBox()).y>=(await frame.locator('#expandDesk').boundingBox()).y+44,'Reading options cover Records')
     await frame.locator('#expandDesk').tap()
     const sheet=frame.locator('#roomWorkspace[open]')
     await sheet.waitFor()
     const box=await sheet.boundingBox()
     assert(box.y>=24,'Room backdrop too small')
     if(safe){
      const offset=await sheet.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--host-top'))
      assert.equal(offset.trim(),'59px')
      assert(box.y>=70&&box.y+box.height<=907&&box.x>=19&&box.x+box.width<=421,'Safe area for '+title+' '+JSON.stringify(box))
     }
     await page.touchscreen.tap(160,box.y/2)
     await sheet.waitFor({state:'hidden'})
     await frame.locator('#home').tap()
     await page.locator('#memoryLane').waitFor({state:'hidden'})
     console.log('PASS paired phone dashboard and Records dismissal',title)
    }
    assert.deepEqual(errors,[])
    assert.deepEqual(unexpected,[])
    continue
   }
   if(process.argv.includes('--sync')){
    assert(vault)
    const earn=async name=>vault.send('SEED','certificate',{type:'credential',name,fields:{kind:'certificate',date:'2026-12-30'}})
    await earn('Negotiation certificate')
    await command('Show my certificates')
    await page.locator('.laneLink:has-text("Negotiation certificate")').last().click()
    await frame.locator('#page[open]:has-text("Negotiation certificate")').waitFor()
    await frame.locator('#page .close').click()
    await frame.getByRole('button',{name:'Dashboard',exact:true}).click()
    await frame.locator('#expandDesk').click()
    await frame.locator('.wsSelect:has-text("Negotiation certificate")').waitFor()
    await frame.locator('.wsSelect:has-text("Negotiation certificate")').click()
    if(!phone){
     const grip=frame.getByRole('separator',{name:'Resize record details'})
     const panel=frame.locator('.wsSide')
     const start=(await panel.boundingBox()).width
     await grip.press('ArrowLeft')
     assert((await panel.boundingBox()).width>start)
     await grip.press('Enter')
     const {x,y}=await grip.boundingBox()
     await page.mouse.move(x+6,y+78)
     await page.mouse.down()
     await page.mouse.move(x-62,y+78,{steps:4})
     await page.mouse.up()
     assert((await panel.boundingBox()).width>start+20)
     await grip.press('Enter')
     assert(Math.abs((await panel.boundingBox()).width-start)<1)
     console.log('PASS',platform,'Records divider drag, keyboard and reset')
    }
    await earn('New live certificate')
    if(phone){
     // A live update must not force a reader back to the list.
     await frame.locator('.wsSelect:has-text("New live certificate")').waitFor({state:'attached',timeout:21000})
     await frame.locator('.wsReturn:visible').tap()
    }
    await frame.locator('.wsSelect:has-text("New live certificate")').waitFor({timeout:21000})
    assert.deepEqual(errors,[])
    console.log('PASS simulated',platform,'Hermes certificate → Chat → wall → live directory update')
    continue
   }
   if(process.argv.includes('--people')){
    assert(vault)
    const prompt="At the KL founders dinner, Maya Lim introduced me to Alex Tan from Northstar. He's into cycling and wants to open a design school. I promised to send him the deck by Friday."
    const draft=page.locator('.filingGlass[data-live]')
    const profiles=async()=> (await vault.send('GET','/api/vault/people?view=room')).data.profiles
    await command(prompt)
    await draft.locator('.filingContents:has-text("Northstar")').waitFor()
    assert.equal((await profiles()).length,0)
    await draft.getByText('Save',{exact:true}).click()
    await page.locator('.filingSaved').waitFor()
    const people=await profiles()
    assert.equal(people.length,1)
    const [person]=people
    assert.equal(person.title,'Alex Tan')
    assert.equal(person.fields.introducedBy,'Maya Lim')
    assert.equal(person.fields.recreation,'cycling')
    assert.match(person.fields.promise,/deck/)
    const ask=async text=>{
     const input=page.locator('.mainComposer textarea')
     await input.fill(text)
     if(phone)await page.locator('.mainComposer [type=submit]').tap();else await input.press('Enter')
    }
    await ask('Who was the cyclist Maya introduced me to in KL?')
    await page.getByText(/Alex Tan · Via Maya Lim/).first().waitFor()
    await ask('What did I owe him?')
    await page.getByText(/Alex Tan · send him the deck by Friday/).first().waitFor()
    await page.locator('.wfLog .laneLink').last().click()
    const brief=frame.locator('#page[open] .peopleBrief')
    await brief.waitFor()
    await brief.locator('.ppPrivate button').first().click()
    await brief.locator('[name=health]').fill('Private test detail')
    await brief.locator('.ppPrivate form button').click()
    await brief.locator('.ppPrivate button:has-text("Saved")').waitFor()
    assert(!JSON.stringify(await profiles()).includes('Private test detail'))
    await brief.locator('.ppPrivate button').first().click()
    assert.equal(await brief.locator('[name=health]').inputValue(),'Private test detail')
    assert.deepEqual(errors,[])
    assert.deepEqual(unexpected,[])
    console.log('PASS simulated',platform,'Overview → confirmed introduction → person → private details')
    continue
   }
   if(process.argv.includes('--filing')){
    const prompt='Save in Learning: workshop on Delegation. I learned to listen first. I will let Amir lead the next review.'
    const draft=page.locator('.filingGlass[data-live]')
    await command(prompt)
    const camera=draft.locator('.roomWindow video')
    await camera.waitFor()
    if(mac)assert(await camera.evaluate(v=>v.poster.startsWith('data:image/')&&!v.hasAttribute('src')))
    else await page.waitForFunction(()=>document.querySelector('.filingGlass[data-live] video')?.currentTime>0)
    await draft.getByText('Discard',{exact:true}).click()
    await draft.waitFor({state:'hidden'})
    assert.equal(attempts.length,0)
    const input=page.locator('#dialog textarea:visible, #dialog input:visible').last()
    await input.fill(prompt)
    if(phone)await page.locator('.mainComposer [type=submit]').tap();else await input.press('Enter')
    await draft.locator('.filingChange').click()
    await draft.getByLabel('Original words').fill('Amir')
    await draft.getByLabel('Replace with').fill('Mia')
    await draft.getByText('Update draft').click()
    await draft.locator('.filingContents:has-text("Mia")').waitFor()
    assert.equal(attempts.length,0)
    await draft.getByText('Save',{exact:true}).click()
    await page.locator('.filingSaved').waitFor()
    assert.equal(notes.length,1)
    assert.match(notes[0].body,/Mia/)
    assert.doesNotMatch(notes[0].body,/Amir/)
    assert.deepEqual(unexpected,[])
    assert.deepEqual(errors,[])
    console.log('PASS simulated',platform,'discard, edit, confirm, one corrected Learning record')
    continue
   }
   await command('Open my board')
   await board.locator('.tbSource').fill('Nina Lim is my friend. Her birthday is 4 April. She loves laksa. I slept 7 hours.')
   await board.locator('.ibCard:has-text("Nina Lim")').click()
   assert.equal(await board.locator('.ibCard').count(),2)
   const dish=board.locator('[data-key=dish]')
   assert.equal(await dish.inputValue(),'laksa')
   await dish.fill('Katong laksa')
   const clipped=await board.evaluate(el=>[el,...el.querySelectorAll('.ibHead,.ibSource,.ibEdit,.ibFoot')]
    .filter(part=>part.scrollWidth>part.clientWidth+2).map(part=>part.className))
   assert.deepEqual(clipped,[])
   assert.deepEqual(attempts,[])
   assert.equal(boards.length,0)
   await board.locator('.ibSave').click()
   if(mac){
    await board.locator('.tbStatus:has-text("Saved cards are kept")').waitFor()
    assert.deepEqual(attempts,['05-people','03-health'])
    assert.equal(notes.length,1)
    assert.equal(boards.length,0)
    await board.locator('.ibSave').click()
   }
   await board.locator('.tbStatus:has-text("Board saved")').waitFor()
   assert.deepEqual(notes.map(n=>n.folder),['05-people','03-health'])
   assert.equal(boards.length,1)
   assert.deepEqual(boards[0].nodes.map(n=>n.id),notes.map(n=>n.id))
   assert.match(notes[0].body,/Katong laksa/)
   assert.match(notes[0].body,/04-04/)
   assert.match(notes[1].body,/hours\n> 7\b/)
   const layouts=await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes('conversationBoards')).map(k=>localStorage[k]))
   assert.deepEqual(layouts,[])
   await board.locator('.ibCard:has-text("Nina Lim")').click()
   await board.getByRole('button',{name:/Open in People/}).click()
   await frame.locator('#page[open] #pageTitle:has-text("Nina Lim")').waitFor()
   assert.match(await frame.locator('#page .roomFacts').innerText(),/Katong laksa/)
   const testPhoto=vault&&process.argv.includes('--photo')
   if(testPhoto){
    await frame.getByRole('button',{name:'Edit entry',exact:true}).click()
    const jpeg=await page.evaluate(()=>document.createElement('canvas').toDataURL('image/jpeg').split(',')[1])
    await frame.locator('#page .imagePicker input').setInputFiles({name:'test.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')})
    await frame.locator('#page .imagePicker img').waitFor()
    await frame.getByRole('button',{name:'Save changes',exact:true}).click()
    await frame.locator('#page').waitFor({state:'hidden'})
    const changed=await vault.send('GET','/api/vault/notes/'+notes[0].id)
    assert.match(changed.data.body,/Photo copy · inbox\/files\/study-[0-9a-f]{32}\.jpg/)
   }else await frame.locator('#page .close').click()
   await frame.getByRole('button',{name:'Dashboard',exact:true}).click()
   await frame.locator('#expandDesk').click()
   await frame.locator('.wsSelect:has-text("Nina Lim")').waitFor()
   // No text from moving rows may be visible through a sticky heading.
   assert(await frame.locator('.wsGrid th').first().evaluate(el=>{
     const style=getComputedStyle(el)
     return style.position==='sticky'&&(style.backgroundImage!=='none'||style.backgroundColor.startsWith('rgb('))
   }))
   await frame.locator('.wsMap').click()
   await laneBoard.locator('.ibHistory').selectOption({index:1})
   await laneBoard.locator('.ibCard:has-text("7 hours")').waitFor()
   await laneBoard.locator('.ibCard:has-text("Nina Lim")').waitFor()
   assert.equal(await laneBoard.locator('.ibCard').count(),2)
   await laneBoard.locator('.ibClose').click()
   await frame.locator('.wsExit').click()
   await frame.locator('#home').click()
   await page.locator('#memoryLane').waitFor({state:'detached'})
   await composer.waitFor()
   assert.equal(notes.length,2)
   if(testPhoto){
    await command('Open my board')
    await board.locator('.ibHistory').selectOption({index:1})
    await board.locator('.ibCard:has-text("Nina Lim")').click()
    await board.getByRole('button',{name:/Open in People/}).click()
    const print=frame.locator('#page[open] img.print')
    await print.waitFor()
    assert.ok(await print.evaluate(async img=>{await img.decode();return img.naturalWidth>0}))
    await frame.locator('#page .close').click()
    await frame.locator('#home').click()
    await page.locator('#memoryLane').waitFor({state:'detached'})
    console.log('PASS saved JPEG retrieved from a fresh Memory Lane session')
   }
   if(vault&&process.argv.includes('--all-rooms')){
    const lines=['I am grateful for a slow morning.','My core value is honesty.',
     'I slept 8 hours.','Block 20 minutes at 10am tomorrow for design.',
     'Jamie is my friend.','I want to learn pottery.',
     'My career goal is to lead a studio.','My brand idea is a podcast.',
     'We decided to launch the product.','I want to save SGD 500 for travel.',
     'We watched Casablanca.','My legacy is an art library.']
    await command('Open my board')
    await board.locator('.tbSource').fill(lines.join('\n'))
    assert.deepEqual(await board.locator('.ibCard').evaluateAll(nodes=>nodes.map(n=>Number(n.dataset.pillar))),lines.map((_,i)=>i))
    await board.locator('.ibSave').click()
    await board.locator('.tbStatus:has-text("Board saved")').waitFor()
    assert.equal(boards.length,2)
    assert.deepEqual(boards[1].nodes.map(n=>n.id.split('/')[0]),pillars.map((p,i)=>i?p.folder:'journal'))
    await board.locator('.ibClose').click()
    await command('Open my board')
    await board.locator('.ibHistory').selectOption({index:1})
    await board.locator('.ibCard').nth(11).waitFor({state:'attached'})
    assert.equal(await board.locator('.ibCard:has-text("Unavailable")').count(),0)
    await board.locator('.ibClose').click()
    console.log('PASS new board across all twelve real pillar folders, saved and reopened')
   }
   // Another signed-in account using this browser must never see the board.
   headers['X-Monosapien-Workspace']=mac?'mac-v1-'+'b'.repeat(64):'b'.repeat(24)
   notes.length=boards.length=0
   if(vault){vault.close();vault=temporaryVault()}
   await page.reload()
   await page.locator('[data-act="memory-lane"]:visible').first().waitFor()
   await command('Open Miro board')
   await board.locator('.ibHistory option').first().waitFor({state:'attached'})
   assert.equal(await board.locator('.ibHistory option').count(),1)
   assert.deepEqual(unexpected,[])
   assert.deepEqual(errors,[])
   console.log('PASS simulated',platform,vault?'real vault handlers':'mock vault','Overview → command → edited board → two notes → People → room board history → Overview')
  }catch(e){
   console.error({platform,attempts,errors,unexpected,dialogs:await page.locator('dialog[open]').allInnerTexts()})
   throw e
  }finally{vault?.close();await page.close()}
 }
}finally{await browser.close()}
