import {chromium} from 'playwright'
import {readFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'

const base = process.env.SITE || 'http://127.0.0.1:9566/'
const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
const server = process.env.SITE ? null : spawn(process.execPath,
  [fileURLToPath(new URL('../serve.mjs',import.meta.url)),'9566'],{windowsHide:true})
try {
  if (server) await once(server.stdout,'data')
  const context = await browser.newContext({permissions:['clipboard-read','clipboard-write']})
  context.setDefaultTimeout(9000)
  const errors = [], requests = []
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)))
  context.on('request',request=>{
    const url = new URL(request.url())
    if (url.protocol === 'blob:') return
    requests.push(url.pathname)
    if (url.origin !== new URL(base).origin || url.search || request.method() !== 'GET')
      errors.push('Unexpected request ' + url.href)
  })
  const page = await context.newPage()
  const field = id => page.locator('#'+id)
  const checkWidths = async () => {
    for (const width of [1440,830,390,320]) {
      await page.setViewportSize({width,height:830})
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    }
  }
  const openQuestion = async mode => {
    await field('mode').selectOption(mode)
    await field('begin').click()
    assert.ok(await field('question').isVisible())
    assert.ok(await field('debrief').isHidden())
    assert.doesNotMatch(await page.locator('body').innerText(),/08:30/)
  }
  const record = async help => {
    await field('help').selectOption({index:help})
    await page.click('#question button')
    assert.ok(await field('question').isHidden())
    assert.ok(await field('answer').isVisible())
    return field('report').textContent()
  }
  await page.goto(new URL('pilot.html',base).href)
  await checkWidths()
  await field('begin').click()
  assert.ok(await field('question').isHidden())
  const popup = page.waitForEvent('popup')
  await page.click('.kit')
  const club = await popup
  await club.waitForLoadState()
  assert.equal(club.url(),new URL('club.html',base).href)
  await club.fill('#overlap','30')
  for (const [start,end,connected] of [
    ['03:51','08:32',false],['03:50','08:32',true],
    ['03:50','08:29',false],['03:49','08:29',false],['03:50','08:30',true]
  ]) {
    await club.fill('#start',start)
    await club.fill('#end',end)
    await club.click('#test-slot')
    await club.waitForFunction(()=>!document.querySelector('#test-slot').disabled)
    const message = await club.innerText('#trial-result')
    assert.match(message, /840 of 840/)
    assert.match(message,connected ? /relay connects/ : /Handoff failed/)
  }
  await club.close()
  const before = requests.length
  await openQuestion('pair')
  await field('choice').selectOption('end')
  await field('change').fill('24:70')
  await field('help').selectOption({index:1})
  await page.click('#question button')
  assert.ok(await field('debrief').isHidden())
  await checkWidths()
  await field('change').fill('08:30')
  await page.waitForFunction(()=>document.querySelector('#elapsed').textContent !== '0:00')
  const result = await record(1)
  assert.match(result,/Correct change\nHelp · None/)
  assert.match(result,/Private · no permission/)
  assert.doesNotMatch(result,/record · 0:00/)
  await checkWidths()
  await field('allow').check()
  const approved = await field('report').textContent()
  assert.match(approved,/approved by observer/)
  await field('copy').click()
  await page.waitForSelector('#feedback:text("Report copied.")')
  assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replaceAll('\r',''),approved)
  await field('allow').uncheck()
  assert.equal(await field('report').textContent(),result)
  assert.equal(requests.length,before)
  await page.reload()
  assert.ok(await field('debrief').isHidden())
  await openQuestion('solo')
  await field('choice').selectOption('start')
  await field('change').fill('03:49')
  const solo = await record(2)
  assert.match(solo,/03:49 UTC\nOutcome · Correct change not identified\nHelp · Hint/)
  assert.match(solo,/Private rehearsal/)
  assert.ok(await field('permission').isHidden())
  await page.click('a[href="./pilot.html"]')
  await openQuestion('pair')
  await field('choice').selectOption('stop')
  const unfinished = await record(3)
  assert.match(unfinished,/Unfinished\nHelp · Checked the answer first/)
  assert.match(unfinished,/Private · no permission/)
  const download = page.waitForEvent('download')
  await field('download').click()
  assert.equal(await readFile(await (await download).path(),'utf8'),unfinished)
  assert.deepEqual(errors,[])
  console.log('PASS: pilot stages, five publisher cases, local copy/download, permission, failure, unfinished, 320–1440px')
} finally {
  server?.kill()
  await browser.close()
}
