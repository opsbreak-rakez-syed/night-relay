// Launch from any working directory. Only the planner and the generated club
// receive HTTP traffic. Requests for the bundled remote examples use fixtures.
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {randomUUID} from 'node:crypto'
import {crc32} from 'node:zlib'

// Read the kit's uncompressed ZIP central directory and check each local record.
// Do not import the compiler or use its in-memory policy to populate the host.
function unpack(bytes) {
  const files = new Map()
  const end = bytes.length-22
  assert.equal(bytes.readUInt32LE(end),0x06054b50)
  assert.equal(bytes.readUInt16LE(end+10),3)
  let p=bytes.readUInt32LE(end+16)
  for (let n=0;n<3;n++) {
    assert.equal(bytes.readUInt32LE(p),0x02014b50)
    assert.equal(bytes.readUInt16LE(p+10),0)
    const nameSize=bytes.readUInt16LE(p+28)
    const name=bytes.toString('utf8',p+46,p+46+nameSize)
    const offset=bytes.readUInt32LE(p+42)
    assert.equal(bytes.readUInt32LE(offset),0x04034b50)
    assert.equal(bytes.toString('utf8',offset+30,offset+30+nameSize),name)
    const start=offset+30+nameSize+bytes.readUInt16LE(offset+28)
    const data=bytes.subarray(start,start+bytes.readUInt32LE(p+24))
    assert.equal(crc32(data),bytes.readUInt32LE(p+16))
    JSON.parse(data)
    files.set(name,data)
    p+=46+nameSize+bytes.readUInt16LE(p+30)+bytes.readUInt16LE(p+32)
  }
  assert.equal(p,end)
  assert.deepEqual([...files.keys()].sort(),['agent-manifest.json','club.network.json','links.json'])
  return files
}

const origin='http://127.0.0.1:9451'
const folder='/'+randomUUID()+'/'
const visits=[],errors=[]
let files=new Map()
const server=createServer((req,res)=>{
  const name=req.url.slice(folder.length)
  visits.push([req.method,req.headers.origin,req.url])
  if(req.method!=='GET'||!req.url.startsWith(folder)||!files.has(name)){
    res.writeHead(404).end()
    return
  }
  res.writeHead(200,{'Content-Type':'application/json','Access-Control-Allow-Origin':origin,'Cache-Control':'no-store'})
  res.end(files.get(name))
})
const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'chrome'})
const planner=spawn(process.execPath,[fileURLToPath(new URL('../serve.mjs',import.meta.url)),'9451'],{windowsHide:true})
try {
  await once(planner.stdout,'data')
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const peer='http://127.0.0.1:'+server.address().port
  const context=await browser.newContext({serviceWorkers:'block'})
  context.setDefaultTimeout(12000)
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)))
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url())
    if([origin,peer].includes(url.origin))return route.continue()
    const fixture=url.href.match(/^https:\/\/raw\.githubusercontent\.com\/opsbreak-rakez-syed\/night-relay\/main\/(clubs\/[a-z]+\/(?:agent-manifest|club\.network)\.json)$/)
    if(fixture)return route.fulfill({body:await readFile(new URL('../'+fixture[1],import.meta.url)),contentType:'application/json',headers:{'access-control-allow-origin':origin}})
    errors.push('Blocked unexpected request '+url.href)
    await route.abort()
  })
  const kit=await context.newPage()
  await kit.goto(origin+'/club.html')
  await kit.fill('#name','Mont Soleil')
  await kit.fill('#start','03:48')
  await kit.fill('#end','08:34')
  await kit.fill('#overlap','24')
  async function publish() {
    const download=kit.waitForEvent('download')
    await kit.click('#zip')
    const zip=await download
    files=unpack(await readFile(await zip.path()))
    console.log(zip.suggestedFilename(),[...files.keys()].join(', '))
  }
  await publish()
  const manifest=JSON.parse(files.get('agent-manifest.json'))
  assert.equal(manifest.brand,'Mont Soleil')
  const network=manifest.networks[0]
  const address=peer+folder+network.name
  const pair=[['GET',origin,folder+'agent-manifest.json'],['GET',origin,new URL(network.hocon,address).pathname]]
  const p=await context.newPage()
  const text=id=>p.locator(id).innerText()
  const approve=async()=>{
    await p.click('#allow')
    await p.waitForFunction(()=>document.querySelector('#consent').onclose===null && !document.querySelector('main').inert)
  }
  await p.goto(origin+'/classic.html')
  await p.click('[aria-label="Withdraw Halifax"]')
  assert.match(await text('#head'),/220 minutes missing/)
  console.log('Halifax withdrawn:',await text('#problem'))
  await p.click('#add')
  await p.fill('#url',address)
  await p.click('#consent button[value=cancel]')
  await p.waitForSelector('#msg:has-text("Canceled")')
  assert.deepEqual(visits,[])
  await p.click('#add')
  await p.fill('#url',address)
  assert.deepEqual(visits,[])
  await approve()
  assert.deepEqual(visits,pair)
  assert.match(await text('#head'),/Handoffs work/)
  assert.match(await text('#problem'),/Prague → Mont Soleil .*Mont Soleil → Boise/)
  assert.match(await p.locator('#clubLinks').textContent(),/Mont Soleil v1/)
  console.log('No requests before consent. Discovery at',address,visits.map(v=>v[2]))
  console.log('Restored:',await text('#problem'))
  await kit.fill('#version','2')
  await kit.check('#withdrawn')
  await publish()
  await p.click('#check')
  assert.ok((await text('#destinations')).includes(address))
  assert.deepEqual(visits,pair)
  assert.match(await text('#head'),/Handoffs work/)
  await approve()
  assert.deepEqual(visits,[...pair,...pair])
  assert.match(await text('#head'),/220 minutes missing/)
  assert.match(await p.locator('#clubLinks').textContent(),/Mont Soleil v2/)
  assert.match(await p.locator('.site').filter({hasText:'Mont Soleil'}).innerText(),/withdrawn by club/i)
  assert.match(await text('#msg'),/Checked all offers/)
  assert.deepEqual(errors,[])
  console.log('PASS: Recheck reads Mont Soleil v2, withdrawn by club.',await text('#problem'))
} finally {
  await browser.close()
  server.close()
  server.closeAllConnections()
  planner.kill()
}
