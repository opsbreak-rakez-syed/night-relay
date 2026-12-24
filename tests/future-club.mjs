import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {compile} from '../publisher.mjs'

const event='HD80606b-20270214'
const examples=[
  ['Alaska',64,-148,0,380,0],
  ['Tokyo',36,140,375,635,20],
  ['Ladakh',33,79,600,840,0],
  ['Seoul',37,127,345,630,0]
]
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
const base=process.env.SITE||'http://127.0.0.1:9459/'
const server=process.env.SITE?null:spawn(process.execPath,[fileURLToPath(new URL('../serve.mjs',import.meta.url)),'9459'],{windowsHide:true})
try {
  if(server)await once(server.stdout,'data')
  const page=await browser.newPage()
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.setDefaultTimeout(12000)
  const field=id=>page.locator('#'+id)
  const save=async id=>{
    const pending=page.waitForEvent('download')
    await field(id).click()
    const download=await pending
    assert.match(download.suggestedFilename(),/^night-relay-2027-02-14-osaka-v/)
    return readFile(await download.path())
  }
  const load=buffer=>field('file').setInputFiles({name:'offer.json',mimeType:'application/json',buffer})
  await page.goto(new URL('club.html?event=2027',base).href)
  await page.waitForSelector('#summary:has-text("282 of 282")')
  assert.equal(await field('return').getAttribute('href'),'./?event=2027')
  assert.equal(await field('start').inputValue(),'13:50')
  assert.equal(await field('end').inputValue(),'18:32')
  assert.match(await field('test-slot').innerText(),/Tokyo/)
  for (const width of [1280,850,390,320]) {
    await page.setViewportSize({width,height:800})
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
  }
  const trial=async expected=>{
    await field('test-slot').click()
    await page.waitForFunction(()=>!document.getElementById('test-slot').disabled)
    assert.match(await field('trial-result').innerText(),expected)
  }
  await field('start').fill('13:54')
  await trial(/840 of 840.*Handoff failed.*27 minutes.*13:53/)
  await field('start').fill('13:53')
  await trial(/840 of 840.*relay connects/)
  await field('start').fill('07:59')
  assert.ok(await field('save').isDisabled())
  assert.match(await field('error').innerText(),/08:00 and 22:00 UTC/)
  await field('start').fill('13:50')
  const saved=await save('save')
  const policy=JSON.parse(saved)
  assert.deepEqual(policy,{offer:{name:'Osaka',lat:35,lon:135,event,start:350,end:632,minAlt:30,
    overlap:27,filter:'V',version:1,withdrawn:false},flex:0})
  const zip=await save('zip')
  let offset=0
  for (const [name,data] of Object.entries(compile(policy))) {
    assert.equal(zip.readUInt32LE(offset),0x04034b50)
    const start=offset+30+zip.readUInt16LE(offset+26)
    assert.equal(zip.toString('utf8',offset+30,start),name)
    offset=start+zip.readUInt32LE(offset+18)
    assert.deepEqual(JSON.parse(zip.subarray(start,offset)),data)
  }
  assert.equal(zip.readUInt32LE(offset),0x02014b50)
  await page.reload()
  await load(saved)
  await page.waitForSelector('#feedback:has-text("loaded")')
  await field('withdrawn').check()
  assert.equal(await field('version').inputValue(),'2')
  assert.ok(await field('test-slot').isDisabled())
  const withdrawn=await save('save')
  assert.deepEqual(JSON.parse(withdrawn),{...policy,offer:{...policy.offer,withdrawn:true,version:2}})
  // A second isolated browser context has no shared storage or open club session.
  const coordinator=await browser.newPage({viewport:{width:375,height:760}})
  coordinator.setDefaultTimeout(12000)
  coordinator.on('pageerror',e=>errors.push(e.message))
  await coordinator.goto(new URL('?event=2027',base).href)
  await coordinator.click('[aria-label="Withdraw Tokyo"]')
  const importFile=async buffer=>{
    await coordinator.click('#add')
    await coordinator.setInputFiles('#file',{name:'osaka.json',mimeType:'application/json',buffer})
    await coordinator.click('#allow')
    await coordinator.waitForFunction(()=>document.querySelector('#consent').onclose===null&&!document.querySelector('main').inert)
  }
  await importFile(saved)
  assert.match(await coordinator.innerText('#problem'),/Alaska → Osaka .*Osaka → Ladakh/)
  await importFile(withdrawn)
  assert.match(await coordinator.innerText('#head'),/220 minutes/)
  assert.match(await coordinator.innerText('#notice'),/Osaka v2 withdrawn.*14:20–18:00/)
  await importFile(saved)
  assert.match(await coordinator.innerText('#head'),/220 minutes/)
  assert.match(await coordinator.innerText('#msg'),/newer version/)
  await coordinator.close()
  await field('bump').click()
  assert.equal(await field('version').inputValue(),'3')
  await load(Buffer.from(JSON.stringify({...policy,offer:{...policy.offer,event:'HD80606b-20211207'}})))
  await page.waitForSelector('#error:has-text("2021 replay")')
  assert.equal(await field('version').inputValue(),'3')
  for (const [name,lat,lon,start,end,flex] of examples) {
    const folder='clubs/'+name.toLowerCase()+'/'
    const offer={name,lat,lon,start,end,event,minAlt:30,overlap:0,filter:'V',version:1,withdrawn:false}
    for (const [file,expected] of Object.entries(compile({offer,flex}))) {
      const response=await page.request.get(new URL(folder+file,base).href)
      assert.deepEqual(await response.json(),expected)
    }
    const result=await page.evaluate(async folder=>{
      const {contact}=await import('./network.js')
      const request=args=>contact(new URL(folder+'club',location.href).href,args,validate)
      const {offer}=await request({action:'offer'})
      const allow=await request({action:'propose',version:1,start:offer.start-15})
      return {offer,answer:allow.answer}
    },folder)
    assert.deepEqual(result,{offer,answer:flex>=15?'ACCEPT':'DECLINE'})
  }
  await field('switch').click()
  await load(saved)
  await page.waitForSelector('#error:has-text("14 Feb 2027")')
  assert.equal(await field('name').inputValue(),'Laurentides')
  assert.deepEqual(errors,[])
  console.log('PASS: 2027 publisher, one-minute handoff threshold, revisions, ZIP, four sample networks and event isolation')
} finally {
  server?.kill()
  await browser.close()
}
