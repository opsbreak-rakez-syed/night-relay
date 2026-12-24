import {chromium} from 'playwright'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const url=process.env.SITE||'http://127.0.0.1:9571/'
const host=process.env.SITE?null:spawn(process.execPath,['serve.mjs','9571'],{windowsHide:true})
let b
try{
 if(host)await once(host.stdout,'data')
 b=await chromium.launch({channel:'chrome'})
 const p=await b.newPage({viewport:{width:1440,height:960}})
 p.setDefaultTimeout(7000)
 const issues=[],requests=[]
 p.on('pageerror',e=>issues.push(e.message))
 p.on('console',e=>{if(e.type()==='error')issues.push(e.text())})
 p.on('request',r=>requests.push(r.url()))
 const capture=async n=>{if(process.env.SHOTS)await p.screenshot({path:process.env.SHOTS+'/'+n+'.png'})}
 for(const [urlPart,id] of [['','01-coverage'],['campaign.html','07-history'],['pilot.html','09-pilot'],['audit.html','08-private']]){
   await p.goto(url+(urlPart||'classic.html'));await p.evaluate(()=>document.fonts.ready)
   if(!urlPart)await p.waitForSelector('#action:has-text("Halifax")')
   if(urlPart==='audit.html')await p.selectOption('#omit','Halifax')
   await capture(id)
 }
 assert.match(await p.innerText('#decision'),/260 min/)
 const before=requests.length
 const original=await p.inputValue('#sheet')
 const check=async text=>{
   await p.fill('#sheet',text);assert.equal(await p.isVisible('#report'),false)
   await p.click('#entry .primary')
 }
 await check(original.replace('Halifax','Case-119').replace('04:00','04:15'))
 assert.match(await p.innerText('#decision'),/840 of 840.*[\s\S]*04:00/)
 for(const width of [320,375,768,919,1024,1400]){
   await p.setViewportSize({width,height:940})
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width)
 }
 const [download]=await Promise.all([p.waitForEvent('download'),p.click('#save')])
 const text=await readFile(await download.path(),'utf8')
 assert.match(text,/Case-119/);assert.doesNotMatch(text,/-64/)
 await p.fill('#limit','0')
 await check('A,90,0,2021-12-07 22:00,2021-12-07 22:40,V,0,0\nB,90,0,2021-12-07 22:20,2021-12-07 23:15,V,0,30\nC,90,0,2021-12-07 22:41,2021-12-08 12:00,V,0,0')
 assert.match(await p.innerText('#decision'),/1 min gap/)
 await check(original.replace('Prague','<img>'))
 assert.match(await p.innerText('#error'),/Row 2/)
 assert.ok(!await p.isVisible('#report'))
 await p.click('#clean')
 assert.equal(await p.inputValue('#sheet'),'')
 await p.click('#example')
 assert.match(await p.innerText('#verdict'),/Handoffs work/)
 assert.deepEqual(requests.slice(before),[])
 assert.deepEqual(issues,[])
 console.log('PASS private sheet, invalidation, no requests after edits, 320–1400px, report and clear')
}finally{await b?.close();host?.kill()}
