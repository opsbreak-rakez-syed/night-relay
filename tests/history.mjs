import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import {runs, source} from '../campaign.mjs'

const base = process.env.SITE || 'http://127.0.0.1:9597/'
const url = new URL('campaign.html', base.endsWith('/') ? base : base + '/')
const doi = 'https://doi.org/10.3847/1538-3881/ac8dee'
const license = 'https://creativecommons.org/licenses/by/4.0/'
const errors = []
let host, browser

try {
  if (!process.env.SITE) {
    host = spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url)), '9597'], {windowsHide: true})
    await Promise.race([
      once(host.stdout, 'data'),
      once(host, 'exit').then(() => { throw Error('Could not start campaign server on port 9597') })
    ])
  }
  browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
  const page = await browser.newPage({viewport: {width: 1366, height: 800}, timezoneId: 'America/St_Johns'})
  page.on('pageerror', e => errors.push(e.message))
  const result = () => page.innerText('#test')
  const submit = () => page.locator('#site button[type=submit], #site button.primary').click()
  const omit = id => page.selectOption('#omit', id)
  const response = await page.goto(url.href)
  assert.equal(response.status(), 200)
  await page.locator('#test b').waitFor()
  const links = await page.locator('#source a').evaluateAll(nodes => nodes.map(a => a.href))
  for (const href of [source, doi, license]) assert.ok(links.includes(href), 'Missing attribution ' + href)
  assert.equal(await page.locator('#omit option').count(), 14)
  assert.equal(await page.locator('#rows .line').count(), 13)
  assert.match(await page.innerText('#gap'), /1 h 56 min 10 s.*01:41:27–03:37:37 UTC/s)
  assert.match(await result(), /157 of 157 minutes eligible.*01:21–03:58 UTC/s)
  await page.click('#west')
  assert.match(await result(), /109 of 157 minutes eligible.*02:09–03:58 UTC.*cannot cover/s)
  await page.click('#east')
  assert.match(await result(), /157 of 157 minutes eligible/)

  // Editing any input must retire the old calculation until it is recomputed.
  for (const [id, value] of [['lat', '47.5'], ['lon', '-53.5'], ['alt', '31'], ['min', '0']]) {
    await page.fill('#' + id, value)
    assert.doesNotMatch(await result(), /minutes eligible/)
    await submit()
    assert.match(await result(), /minutes eligible/)
  }
  assert.match(await result(), /of 117 minutes eligible.*01:41–03:38 UTC/s)
  await page.fill('#lat', '91')
  await submit()
  assert.ok(await page.locator('#lat:invalid').count())
  await omit('GDAI')
  assert.doesNotMatch(await result(), /minutes eligible/)
  await page.fill('#alt', '30')
  await page.fill('#min', '20')
  await page.click('#east')
  assert.match(await result(), /206 of 206 minutes eligible.*01:21–04:47 UTC/s)
  await omit('CCHD')
  assert.match(await page.innerText('#gap'), /gap stays the same/)
  assert.match(await result(), /157 of 157 minutes eligible/)

  await page.locator('details:has(#table) summary').click()
  const rows = await page.locator('#table tr').evaluateAll(trs => trs.map(tr => [...tr.cells].map(td => td.innerText)))
  assert.deepEqual(rows, runs.map(r => [r.label, r.start.slice(11, 19), r.end.slice(11, 19)]))
  await page.evaluate(() => document.fonts.ready)
  for (const width of [320, 390, 565, 566, 890, 891, 1024, 1440]) {
    await page.setViewportSize({width, height: 820})
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Overflow at ' + width)
  }

  // A counterfactual exclusion must never remove a row from the published CSV.
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('a[download][href$="runs.csv"]').click()])
  assert.equal(download.suggestedFilename(), 'runs.csv')
  const [header, ...records] = (await readFile(await download.path(), 'utf8')).trim().split(/\r?\n/)
  assert.match(header, /^id,facility,start_utc,end_utc,/)
  assert.equal(records.length, 13)
  for (const [i, {id, label, start, end}] of runs.entries()) {
    assert.ok(records[i].startsWith([id, label, start, end, ''].join(',')), 'Unexpected CSV row for ' + id)
    assert.ok(records[i].includes(doi) && records[i].includes(license), 'Missing CSV credit for ' + id)
  }

  const mobile = await browser.newPage({viewport: {width: 360, height: 740}, isMobile: true, hasTouch: true})
  mobile.on('pageerror', e => errors.push(e.message))
  await mobile.goto(url.href)
  await mobile.locator('#test b').waitFor()
  for (const [id, gap, east, west] of [
    ['3mh', /1 h 59 min 15 s.*01:38:22–03:37:37.*3 min 5 s/s, /160 of 160.*01:18–03:58/s, /109 of 160/],
    ['GDAI', /2 h 45 min 25 s.*01:41:27–04:26:52.*49 min 15 s/s, /206 of 206.*01:21–04:47/s, /158 of 206/]
  ]) {
    await mobile.selectOption('#omit', id)
    assert.equal(await mobile.innerText('#rows .removed'), id)
    assert.equal(await mobile.locator('#rows .rail i:not(.void)').count(), 12)
    assert.match(await mobile.innerText('#gap'), gap)
    assert.match(await mobile.innerText('#test'), east)
    await mobile.tap('#west')
    assert.match(await mobile.innerText('#test'), west)
    await mobile.tap('#east')
  }
  await mobile.selectOption('#omit', '')
  assert.equal(await mobile.locator('#rows .removed').count(), 0)
  assert.match(await mobile.innerText('#test'), /157 of 157/)
  assert.deepEqual(errors, [])
  console.log('PASS', url.href, '• published spans, reserve sites, input changes, CSV and mobile omissions')
} finally {
  await browser?.close()
  host?.kill()
}
