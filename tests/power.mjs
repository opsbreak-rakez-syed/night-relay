// node tests/power.mjs runs local fixtures. LIVE_POWER=1 or SITE also runs live reads.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'

const base = 'https://kolesnichenko575-boop.github.io/svitlo-planner/'
const manifest = base + 'agent-manifest.json'
const bridge = base + 'bridge/action-bridge.html'
const site = (process.env.SITE || 'http://127.0.0.1:9598').replace(/\/?$/, '/')
const live = process.env.LIVE_POWER === '1' || !!process.env.SITE
const name = 'estimate_outage'
const headers = {'access-control-allow-origin':'*'}
let host, browser

// The fixture uses a real cross-origin iframe and MessageChannel.
function frame(mode) {
  const fields = ['capacityWh', 'socPercent', 'minSocPercent', 'loadW', 'outageHours']
  const item = {
    name, availability:'bridge', effect:mode === 'write' ? 'write' : 'read',
    slyData:{reads:mode === 'private' ? ['secret'] : [], writes:[]},
    inputSchema:{type:'object', additionalProperties:false,
      properties:Object.fromEntries(fields.map(k => [k, {type:'number'}]))}
  }
  if (mode === 'schema') delete item.inputSchema.properties.outageHours
  return `<script>
    parent.postMessage({protocol:'nsdeploy-actions-v1', type:'ready'}, '*')
    onmessage = ({ports:[port]}) => {
      port.onmessage = ({data:{id,type,args}}) => {
        let value = [${JSON.stringify(item)}]
        if (type === 'execute') {
          const maxLoadForOutageW = Math.floor(360 / args.outageHours)
          value = {ok:true, usableWh:360, maxLoadForOutageW, lastsOutage:args.loadW <= maxLoadForOutageW}
          if (id === 3 && '${mode}' === 'malformed') value.lastsOutage = 'false'
          if (id === 3 && '${mode}' === 'conflict') value.usableWh = 361
          if (id === 3 && '${mode}' === 'contradiction') value.lastsOutage = true
        }
        port.postMessage({id, ok:true, value})
      }
    }
  </script>`
}

try {
  if (!process.env.SITE) {
    host = spawn(process.execPath, [fileURLToPath(new URL('../serve.mjs', import.meta.url)), '9598'], {windowsHide:true})
    await Promise.race([once(host.stdout, 'data'), once(host, 'exit').then(() => { throw Error('Server unavailable') })])
  }
  browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'})
  const page = await browser.newPage()
  const errors = [], requests = []
  let mode = 'fixture'
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', async route => {
    const request = route.request()
    const url = request.url()
    if (url.startsWith(site)) return route.continue()
    requests.push(url)
    if (!url.startsWith(base) || request.method() !== 'GET') {
      errors.push('Unexpected request ' + url)
      return route.abort()
    }
    if ((url === manifest || url === bridge) && request.headers().referer) errors.push('Referrer sent')
    if (mode === 'live') return route.continue()
    if (url === manifest) {
      if (mode === 'offline') return route.abort()
      if (mode === 'redirect') return route.fulfill({status:302, headers:{...headers, location:base + 'other'}})
      return route.fulfill({headers, json:{
        networks:[{name:'svitlo_planner', front_man:'svitlo_planner_assistant'}],
        actions:{version:1, agentTools:[name], bridge:mode === 'path' ? './other.html' : './bridge/action-bridge.html'}
      }})
    }
    if (url === bridge) return route.fulfill({contentType:'text/html', body:frame(mode)})
    errors.push('Unexpected path ' + url)
    return route.abort()
  })
  await page.goto(site+'classic.html')
  await page.evaluate(async () => {
    const {ActionBridgeClient} = await import('./runtime/action-transport.js')
    const send = ActionBridgeClient.prototype.request
    ActionBridgeClient.prototype.request = function(type, payload) {
      if (type === 'execute') window.sent.push({payload, sandbox:this.frame.sandbox.value})
      return send.call(this, type, payload)
    }
    window.checkPower = (await import('./power.mjs')).estimatePower
  })
  assert.deepEqual(requests, [], 'Import must not contact the peer')
  async function run(scenario, loadW) {
    mode = scenario
    requests.length = 0
    const result = await page.evaluate(async load => {
      window.sent = []
      try { return {value:await window.checkPower(load), sent:window.sent} }
      catch (e) { return {error:e.message, sent:window.sent} }
    }, loadW)
    assert.equal(await page.locator('iframe[title="Site action bridge"]').count(), 0)
    assert.equal(page.url(), site+'classic.html')
    assert.equal(page.context().pages().length, 1)
    return result
  }
  for (const load of [79, '80', null]) {
    assert.match((await run('fixture', load)).error, /80 W or 90 W/)
    assert.deepEqual(requests, [])
  }
  for (const scenario of ['offline', 'redirect', 'path', 'write', 'private', 'schema', 'malformed', 'conflict', 'contradiction']) {
    const {error, sent} = await run(scenario, 80)
    assert.match(error, /could not confirm/, scenario)
    assert.equal(sent.length, ['malformed', 'conflict', 'contradiction'].includes(scenario) ? 2 : 0)
    assert.deepEqual(requests, ['offline', 'redirect', 'path'].includes(scenario) ? [manifest] : [manifest, bridge])
  }
  for (const scenario of live ? ['fixture', 'live'] : ['fixture']) {
    for (const watts of [80, 90]) {
      const {value, sent, error} = await run(scenario, watts === 80 ? undefined : watts)
      assert.equal(error, undefined)
      assert.deepEqual(value, {short:watts === 80, full:false, usableWh:360})
      assert.deepEqual(requests.slice(0, 2), [manifest, bridge])
      assert.equal(sent.length, 2)
      assert.notEqual(sent[0].payload.requestId, sent[1].payload.requestId)
      for (const [i, {payload, sandbox}] of sent.entries()) {
        assert.equal(sandbox, 'allow-scripts allow-same-origin')
        const {requestId, ...body} = payload
        assert.match(requestId, /^[a-f0-9-]{36}$/)
        assert.deepEqual(body, {name, slyData:{}, args:{
          capacityWh:500, socPercent:100, minSocPercent:20, loadW:watts, outageHours:[260, 275][i] / 60
        }})
      }
    }
  }
  await page.route('https://raw.githubusercontent.com/opsbreak-rakez-syed/night-relay/main/clubs/**', async route => {
    if (process.env.SITE) return route.continue()
    const path = new URL(route.request().url()).pathname.split('/main/')[1]
    assert.match(path,/^clubs\/[a-z]+\/(agent-manifest|club\.network)\.json$/)
    return route.fulfill({headers, contentType:'application/json', body:await readFile(new URL('../'+path,import.meta.url))})
  })
  const click = s => page.locator(s).first().click()
  const text = s => page.locator(s).innerText()
  const shot = async name => {
    if(process.env.CAPTURE) await page.screenshot({path:process.env.CAPTURE+'/'+name+'.png'})
  }
  const allow = async () => {
    await click('#allow')
    await page.waitForFunction(() => !document.querySelector('#consent').onclose && !document.querySelector('main').inert)
  }
  requests.length=0
  await page.setViewportSize({width:1366,height:768})
  await click('#switch')
  await page.waitForSelector('#action:has-text("Tokyo")')
  await shot('10-february')
  await click('#action'); await allow()
  assert.match(await text('#problem'), /Tokyo.*35 min/)
  await click('#action'); await click('#consent button[value=cancel]')
  assert.deepEqual(requests, [])
  mode='offline'
  await click('#action'); await allow()
  assert.match(await text('#msg'), /Only timing/)
  assert.equal(await page.isVisible('#energy'),false)
  mode=live?'live':'fixture'
  await click('#action'); await allow()
  assert.match(await text('#energy'),/275 min fail.*260 min pass/)
  assert.match(await text('#problem'),/Alaska → Tokyo \(20 min\).*Ladakh \(20 min\)/)
  await shot('11-power')
  const d=page.waitForEvent('download')
  await click('#action')
  const ics=await readFile(await (await d).path(),'utf8')
  assert.match(ics,/DTSTART:20270214T140000Z/)
  assert.match(ics,/DTEND:20270214T182000Z/)
  assert.doesNotMatch(ics,/183500Z/)
  await click('#power');await page.selectOption('#watts','90');await allow()
  assert.match(await text('#energy'), /Neither shift/)
  assert.match(await text('#head'),/220 minutes/)
  assert.equal(await page.isVisible('#timing'),false)
  assert.match(await text('#action'),/Import/)
  await shot('12-power-limit')
  await click('#action');await allow()
  assert.match(await text('#problem'),/Seoul/)
  assert.match(await text('#energy'),/Tokyo is outside.*Seoul/)
  assert.equal(await page.isVisible('#power'),false)
  await click('#reset')
  assert.equal(await page.isVisible('#energy'),false)
  await click('details:has(#limit) > summary')
  await page.selectOption('#limit','25')
  await click('#action');await allow()
  await click('#action')
  assert.match(await text('#context'),/280 and 270 minutes/)
  await allow()
  assert.match(await text('#energy'), /280 min fail.*270 min pass/)
  assert.match(await text('#problem'), /25 min.*25 min/)
  await click('#reset')
  await page.fill('[data-agent-check=input]','What if Tokyo is knocked out by rain?')
  await click('[data-agent-check=send]')
  await page.waitForSelector('#guide-log p:has-text("220 minutes uncovered")')
  await page.setViewportSize({width:375,height:740})
  await click('[aria-label="Withdraw Tokyo"]')
  assert.match(await text('#notice'),/14:20–18:00/)
  const importFile = async (version,withdrawn=false,event='HD80606b-20270214')=>{
    const offer={name:'Osaka',lat:35,lon:135,start:350,end:632,minAlt:30,overlap:30,filter:'V',version,withdrawn,event}
    await click('#add')
    await page.setInputFiles('#file',{name:'osaka.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({offer,flex:0}))})
    await allow()
  }
  await importFile(1)
  assert.match(await text('#head'),/Handoffs work/)
  await importFile(2,true)
  assert.match(await text('#notice'), /v2 withdrawn.*14:20/)
  assert.match(await text('#action'),/Import/)
  await shot('13-revision')
  await importFile(1)
  assert.match(await text('#notice'),/newer version/)
  assert.match(await text('#head'),/220 minutes/)
  await importFile(3,false,'HD80606b-20211207')
  assert.match(await text('#head'),/220 minutes/)
  await click('#trace')
  assert.match(await text('#events'),/WITHDRAWN/)
  await click('#history button')
  await importFile(3)
  assert.match(await text('#head'),/Handoffs work/)
  for(const width of [320,375,700,920,1150]){
    await page.setViewportSize({width,height:800})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow at '+width)
  }
  console.log('PASS February UTC, consent, real planner decision, calendar, backup, guide, revision, withdrawal, narrow layouts')
  assert.deepEqual(errors, [])
  console.log('PASS ' + site + ' • battery bridge, two durations, 80/90 W, failure handling, cleanup' + (live ? ', live Svitlo Planner' : ', local fixtures only'))
} finally {
  await browser?.close()
  host?.kill()
}
