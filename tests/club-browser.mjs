import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {compile} from '../publisher.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
const site=process.argv[2]||process.env.SITE
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
const host=site?null:spawn(process.execPath,[fileURLToPath(new URL('../serve.mjs',import.meta.url)),'9437'],{windowsHide:true})
try{
 if(host)await once(host.stdout,'data')
 const page=await browser.newPage({permissions:['clipboard-read','clipboard-write']})
 page.setDefaultTimeout(4000)
 const errors=[]
 const checks=[]
 page.on('request',r=>checks.push({url:new URL(r.url()),method:r.method()}))
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')console.log(m.text())})
 await page.goto(new URL('club.html',site||'http://127.0.0.1:9437/').href)
 const field=id=>page.locator('#'+id)
 await page.waitForFunction(()=>document.getElementById('summary').textContent.includes('eligible'))
 console.log(await field('summary').textContent())
 for(const width of [1440,990,850,768,390,320]){
   await page.setViewportSize({width,height:900})
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
 }
 await page.setViewportSize({width:1200,height:930})
 if(process.env.CAPTURE)await page.screenshot({path:process.env.CAPTURE+'/club.png',fullPage:true})
 const trial=field('trial-result')
 const testSlot=field('test-slot')
 await page.evaluate(()=>{
   const original=MessagePort.prototype.postMessage
   window.trialCalls=[]
   MessagePort.prototype.postMessage=function(value,...rest){
     if(value?.type==='execute')window.trialCalls.push(value)
     return original.call(this,value,...rest)
   }
 })
 await field('start').fill('03:54')
 assert(!checks.some(r=>r.url.pathname.endsWith('/action-bridge.html')))
 const runTrial=async expected=>{
   await testSlot.click()
   await page.waitForFunction(()=>!document.getElementById('test-slot').disabled)
   assert.match(await trial.textContent(),expected)
   assert.equal(await page.locator('iframe').count(),0)
 }
 await runTrial(/840 of 840.*Handoff failed.*27 minutes/)
 const calls=await page.evaluate(()=>window.trialCalls)
 assert.equal(calls.length,1)
 assert.equal(calls[0].name,'test_replacement')
 assert.deepEqual(calls[0].slyData,{})
 assert.deepEqual(calls[0].args,{latitude:46,longitude:-72,startMinute:354,endMinute:632,minAltitude:30,clubOverlap:27})
 await field('start').fill('03:53')
 assert.equal(await trial.textContent(),'')
 await runTrial(/840 of 840.*relay connects/)
 await field('start').fill('05:00')
 await runTrial(/Gap at 04:20–05:00 UTC/)
 await field('start').fill('03:50')
 await field('filter').selectOption('R')
 assert(await testSlot.isDisabled())
 await field('filter').selectOption('V')
 await field('withdrawn').check()
 assert(await testSlot.isDisabled())
 await field('withdrawn').uncheck()
 assert(checks.some(r=>r.url.pathname.endsWith('/action-bridge.html')))
 assert(checks.every(r=>r.method==='GET'&&r.url.origin===new URL(page.url()).origin&&!r.url.search))
 await field('flex').fill('91')
 assert(await field('zip').isDisabled())
 assert(await testSlot.isDisabled())
 await field('flex').fill('20')
 await field('name').fill('Mont Soleil')
 await field('start').fill('23:55')
 assert.equal(await field('startDate').textContent(),'7 Dec')
 await field('copy').click()
 const policy=JSON.parse(await page.evaluate(()=>navigator.clipboard.readText()))
 assert.equal(policy.offer.start,115)
 const get=async id=>{
  const pending=page.waitForEvent('download')
  await field(id).click()
  return readFile(await (await pending).path())
 }
 const saved=await get('save')
 assert.deepEqual(JSON.parse(saved),policy)
 await page.reload()
 await field('file').setInputFiles({name:'policy.json',mimeType:'application/json',buffer:saved})
 await page.waitForFunction(()=>document.getElementById('name').value==='Mont Soleil')
 const archive=await get('zip')
 let i=0
 for(const [name,data] of Object.entries(compile(policy))){
   assert.equal(archive.readUInt32LE(i),0x04034b50)
   const length=archive.readUInt32LE(i+18),start=i+30+archive.readUInt16LE(i+26)
   assert.equal(archive.toString('utf8',i+30,start),name)
   assert.deepEqual(JSON.parse(archive.subarray(start,start+length)),data)
   const body=archive.subarray(start,start+length)
   await page.route('**/unpacked/'+name,route=>route.fulfill({contentType:'application/json',body}))
   i=start+length
 }
 assert.equal(archive.readUInt32LE(i),0x02014b50)
 await field('file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')})
 await field('error').waitFor({state:'visible'})
 assert.equal(await field('name').inputValue(),'Mont Soleil')
 await field('withdrawn').check()
 await page.waitForFunction(()=>document.getElementById('summary').textContent.startsWith('0 of'))
 const results=await page.evaluate(async()=>{
   const {contact}=await import('./network.js')
   const address=new URL('./unpacked/club',location.href).href
   const answers=[]
   for(const request of [{action:'offer'},{action:'propose',version:1,start:95},{action:'propose',version:1,start:94}]) {
     answers.push((await contact(address,request,validate)).answer)
   }
   return answers
 })
 assert.deepEqual(results,['OFFER','ACCEPT','DECLINE'])
 assert.deepEqual(errors,[])
 console.log('Club publisher browser checks passed')
}finally{host?.kill();await browser.close()}
