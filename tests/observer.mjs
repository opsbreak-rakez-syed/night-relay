import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
const hosts=[]
async function serve(port){
  const h=spawn(process.execPath,['serve.mjs',String(port)],{windowsHide:true})
  hosts.push(h)
  await once(h.stdout,'data')
  return 'http://127.0.0.1:'+port+'/'
}
const b=await chromium.launch({channel:'chrome'})
try{
 const here=await serve(9625), there=process.env.SITE||await serve(9626)
 const p=await b.newPage({viewport:{width:1280,height:720}})
 const external=[],errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('request',r=>{if(!r.url().startsWith(here))external.push(r.url())})
 p.setDefaultTimeout(15000)
 const click=selector=>p.locator(selector).click()
 const text=selector=>p.innerText(selector)
 const shot=async file=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+file+'.png'})}
 await p.goto(here+'observer/'+(process.env.SITE?'':'?pair'))
 assert.equal(await text('#source'),there)
 assert.deepEqual(external,[])
 await click('#send')
 await p.waitForSelector('#send:enabled')
 console.log(await text('#result'))
 assert.match(await text('#title'),/1 minute short/)
 assert.match(await text('#state'),/157 of 157/i)
 assert.match(await text('#body'),/19 minutes/)
 assert.ok(external.some(u=>u===there+'bridge/action-bridge.html'))
 assert.ok(external.every(u=>u.startsWith(there)&&!u.includes('?')))
 const calls=JSON.parse(await p.textContent('#record pre'))
 assert.deepEqual(calls.map(c=>c.name),['read_vacancy','test_vacancy','test_vacancy'])
 assert.equal(calls[2].args.shiftTo,'2021-12-08T02:29Z')
 assert.equal(calls[1].result.nextShifts[0].minutes,68)
 assert.ok(!JSON.stringify(calls.map(c=>c.args)).includes('02:28'))
 assert.equal(await p.locator('iframe').count(),0)
 await shot('club-before')
 const n=external.length
 await click('#adjust')
 assert.equal(await p.inputValue('#end'),'02:29')
 assert.match(await text('#title'),/connect/)
 await shot('club-after')
 await p.fill('#end','02:08')
 assert.match(await text('#title'),/uncovered/)
 await p.fill('#end','22:91')
 assert.match(await text('#title'),/valid/)
 assert.equal(external.length,n)
 await p.setViewportSize({width:320,height:740})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
 await p.route(there+'agent-manifest.json',r=>r.abort())
 await click('#send')
 await p.waitForSelector('#send:enabled')
 assert.match(await text('#state'),/No verified result/i)
 assert.ok(!await p.isVisible('#record'))
 assert.deepEqual(errors,[])
 console.log('PASS observer kit from a separate origin · consent, three real reads, private time edits, one-minute repair and offline invalidation')
}finally{await b.close();hosts.forEach(h=>h.kill())}
