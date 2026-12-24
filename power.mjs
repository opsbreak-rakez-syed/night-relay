import {ActionBridgeClient} from './runtime/action-transport.js'
import {checkSchema, validateData} from './runtime/actions.js'

const base = 'https://kolesnichenko575-boop.github.io/svitlo-planner/'
const bridge = './bridge/action-bridge.html'
const action = 'estimate_outage'

async function checkManifest(signal) {
  const response = await fetch(base + 'agent-manifest.json', {
    credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', cache:'no-store', signal
  })
  if (!response.ok) throw Error()
  const {networks, actions} = await response.json()
  if (!Array.isArray(networks) || networks.length !== 1 ||
      networks[0].name !== 'svitlo_planner' || networks[0].front_man !== 'svitlo_planner_assistant' ||
      actions?.version !== 1 || actions.bridge !== bridge ||
      !Array.isArray(actions.agentTools) || !actions.agentTools.includes(action)) throw Error()
}

function checkCatalog(items, inputs) {
  const matches = items.filter(item => item.name === action)
  const item = matches[0]
  const empty = list => Array.isArray(list) && !list.length
  if (matches.length !== 1 || item.effect !== 'read' || item.availability !== 'bridge' ||
      !empty(item.slyData?.reads) || !empty(item.slyData?.writes)) throw Error()
  checkSchema(item.inputSchema)
  for (const args of inputs) validateData(item.inputSchema, args)
}

function checkEstimate(reply, args) {
  // The peer rounds usable energy to whole Wh and runtime to tenths of an hour.
  // Use its duration-specific verdict, rejecting impossible or contradictory values.
  const {ok, usableWh, lastsOutage, maxLoadForOutageW} = reply
  if (ok !== true || !Number.isSafeInteger(usableWh) || usableWh <= 0 || usableWh > 400 ||
      !Number.isSafeInteger(maxLoadForOutageW) || maxLoadForOutageW < 0 ||
      maxLoadForOutageW * args.outageHours > usableWh + 0.5 ||
      (maxLoadForOutageW + 1) * args.outageHours <= usableWh - 0.5 ||
      lastsOutage !== (args.loadW <= maxLoadForOutageW)) throw Error()
}

// Call once after the visitor approves both sample durations for the selected load.
export async function estimatePower(loadW = 80, shorter = 260, longer = 275) {
  if (loadW !== 80 && loadW !== 90) throw RangeError('Choose 80 W or 90 W.')
  if (![shorter,longer].every(t=>Number.isSafeInteger(t)&&t>0&&t<=840) || shorter >= longer)
    throw RangeError('Choose two distinct shift lengths in minutes.')
  const inputs = [shorter, longer].map(minutes => ({
    capacityWh:500, socPercent:100, minSocPercent:20, loadW, outageHours:minutes / 60
  }))
  const client = new ActionBridgeClient(new URL(bridge, base).href, 'Svitlo Planner')
  const controller = new AbortController()
  const timer = setTimeout(() => { controller.abort(); client.dispose() }, 15000)
  try {
    await checkManifest(controller.signal)
    controller.signal.throwIfAborted()
    await client.connect(false)
    checkCatalog(await client.request('catalog'), inputs)
    const replies = []
    for (const args of inputs) {
      const reply = await client.request('execute', {
        name:action, args, requestId:crypto.randomUUID(), slyData:{}
      })
      checkEstimate(reply, args)
      replies.push(reply)
    }
    const [short, full] = replies
    if (short.usableWh !== full.usableWh || (full.lastsOutage && !short.lastsOutage)) throw Error()
    return {short:short.lastsOutage, full:full.lastsOutage, usableWh:short.usableWh}
  } catch {
    throw Error('Svitlo Planner could not confirm both battery estimates.')
  } finally {
    clearTimeout(timer)
    client.dispose()
  }
}
