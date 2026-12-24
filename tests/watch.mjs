import assert from 'node:assert/strict'
import {chromium,firefox,webkit} from 'playwright'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import {checkPolicy} from '../publisher.mjs'
const url=process.env.SITE||'http://127.0.0.1:9631/'
const local=process.env.SITE?null:spawn(process.execPath,['serve.mjs','9631'],{windowsHide:true})
const engines=process.env.ALL_ENGINES?[chromium,firefox,webkit]:[chromium]
async function run(engine,b){
 const errors=[],outside=[]
 const p=await b.newPage({viewport:{width:1280,height:720},reducedMotion:'reduce'})
 p.setDefaultTimeout(8000)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:'))outside.push(r.url())})
 const click=s=>p.locator(s).first().click()
 const text=s=>p.locator(s).first().innerText()
 const ask=async prompt=>{
  const n=await p.locator('#guide-log p').count()
  await p.fill('[data-agent-check=input]',prompt)
  await click('[data-agent-check=send]')
  return p.locator('#guide-log p').nth(n).innerText()
 }
 const size=async (width,height)=>{
  await p.setViewportSize({width,height})
  await p.waitForTimeout(100)
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow at '+width)
 }
 const form=async values=>{
   for(const [field,value] of Object.entries(values))await p.fill('#'+field,value)
   await click('#site .go')
 }
 await p.goto(url)
 await p.waitForSelector('#guide-form')
 await p.evaluate(()=>document.fonts.ready)
 assert.equal(await p.locator('#runs tr').count(),13)
 for(const [w,h] of [[1440,960],[1280,720],[820,840],[375,740],[320,650]]){
   await size(w,h)
   const target=await p.locator('[data-place=Halifax]').boundingBox()
   assert.ok(target&&target.y>=0&&target.y+target.height<h,'Halifax control below fold at '+w)
 }
 await click('[data-place=Halifax]')
 assert.match(await text('#answer'),/109 of 157/)
 assert.match(await text('#answer'),/02:09/)
 assert.match(await text('#answer'),/68 min/)
 assert.match(await text('#answer'),/27 min 33 s/)
 await size(375,740)
 await click('#answer button:has-text("Keep")')
 assert.equal(await p.locator('#head').textContent(),'27\u00a0min 33\u00a0s uncovered.')
 assert.match(await text('#answer'),/02:29/)
 await click('[data-place=Newfoundland]')
 await p.waitForSelector('#done:visible')
 assert.match(await text('#doneHead'),/Newfoundland/)
 assert.match(await text('#doneHead'),/Halifax/)
 await click('#again')
 await click('[data-place=Newfoundland]')
 await p.waitForSelector('#done:visible')
 assert.match(await text('#doneBody'),/157/)
 await click('#ahead')
 assert.ok(p.url().endsWith('#2027'))
 await form({name:'Tokyo',lat:'36',lon:'140',from:'18:00',to:'14:00'})
 assert.match(await text('#error'),/before/)
 await form({from:'14:00',to:'18:00'})
 await size(375,740)
 const [file]=await Promise.all([p.waitForEvent('download'),click('#answer button:has-text("Save")')])
 const offer=checkPolicy(JSON.parse(await readFile(await file.path(),'utf8'))).offer
 assert.equal(offer.event,'HD80606b-20270214')
 assert.deepEqual([offer.name,offer.start,offer.end],['Tokyo',360,600])
 await click('#answer button:has-text("Keep")')
 await form({name:'Alaska',lat:'64',lon:'-148',from:'08:00',to:'14:20'})
 await p.waitForTimeout(1100)
 assert.equal(await p.inputValue('#name'),'Alaska')
 assert.equal(await p.locator('#answer button:has-text("Save")').count(),1)
 await click('#answer button:has-text("Keep")')
 await form({name:'Ladakh',lat:'33',lon:'79',from:'17:40',to:'22:00'})
 assert.equal(await p.inputValue('#name'),'Ladakh')
 await click('#answer button:has-text("Keep")')
 assert.match(await text('#night'),/full|14 hours|840 minutes/i)
 assert.equal(await p.locator('#plan li button').count(),3)
 const [again]=await Promise.all([p.waitForEvent('download'),click('#plan button[aria-label="Save file, Tokyo"]')])
 assert.deepEqual(checkPolicy(JSON.parse(await readFile(await again.path(),'utf8'))).offer,offer)
 await click('[data-night="2021"]')
 await click('[data-night="2027"]')
 assert.equal(await p.locator('#plan li button').count(),3)
 await click('#plan button:has-text("Undo")')
 assert.equal(await p.inputValue('#name'),'Ladakh')
 assert.equal(await p.locator('#plan li button').count(),2)
 await size(320,650)
 await click('#ask-guide')
 assert.match(await ask('Where is the gap?'),/01:41:27.*03:37:37/)
 assert.match(await ask('Why does Halifax fall short?'),/109 of 157/)
 assert.match(await ask('Can Newfoundland take the rest?'),/68 of 68/)
 assert.match(await ask('What about 2027?'),/zero confirmed/i)
 assert.deepEqual(outside,[])
 assert.deepEqual(errors,[])
 await p.emulateMedia({reducedMotion:'no-preference'})
 await size(1024,650)
 await p.goto(url)
 await p.waitForSelector('[data-place=Halifax]:visible')
 await p.waitForTimeout(1000)
 await click('[data-place=Newfoundland]')
 await p.waitForSelector('#done:visible')
 await p.waitForTimeout(1400)
 assert.ok(await p.evaluate(()=>document.querySelector('#done').getBoundingClientRect().bottom<=document.querySelector('.below').getBoundingClientRect().top+1))
 await click('#again')
 await p.waitForTimeout(900)
 await p.locator('#map').click({position:{x:35,y:45}})
 assert.ok((await p.inputValue('#lat')).length>0)
 assert.deepEqual(errors,[])
 await p.goto(url+'?event=2027')
 await p.waitForSelector('#action:has-text("Tokyo")')
 assert.ok(p.url().includes('classic.html?event=2027'))
 console.log('PASS '+engine.name()+' · 13 runs, 2-site chain, reset, 2027 offer export, exact-fit drafts, local guide, privacy, responsive, classic deep link')
 await p.close()
}
try{
 if(local)await once(local.stdout,'data')
 for(const engine of engines){
  const b=await engine.launch(engine===chromium?{channel:'chrome'}:{})
  try{await run(engine,b)}finally{await b.close()}
 }
}finally{local?.kill()}
