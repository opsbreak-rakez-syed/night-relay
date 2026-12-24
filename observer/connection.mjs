// This kit runs on the observer's own site. It needs only the browser
// runtime, never Night Relay's calculation modules or coordinator state.
import {ActionBridgeClient} from '../runtime/action-transport.js'
import {checkSchema, validateData} from '../runtime/actions.js'

export const relay = 'https://opsbreak-rakez-syed.github.io/night-relay/'

// One explicit decision covers one bounded visit. No automatic retries,
// embedded credentials, URL overrides from visitors or popup fallback.
export async function consult(visit, base = relay) {
  const url = new URL(base)
  if (base !== relay && !(location.hostname === '127.0.0.1' &&
      url.hostname === '127.0.0.1' && url.protocol === 'http:' &&
      !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash))
    throw Error('Unrecognized relay.')
  const controller = new AbortController()
  const client = new ActionBridgeClient(new URL('bridge/action-bridge.html',url).href, 'Night Relay')
  const timer = setTimeout(() => {controller.abort(); client.dispose()}, 18000)
  try {
    const response = await fetch(new URL('agent-manifest.json',url), {
      credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer',
      signal:controller.signal, redirect:'error'
    })
    if (!response.ok) throw Error('Manifest unavailable.')
    const m = await response.json()
    if (m.brand !== 'Night Relay' || m.actions?.version !== 1 ||
        m.actions.bridge !== './bridge/action-bridge.html') throw Error('Unexpected action bridge.')
    controller.signal.throwIfAborted()
    await client.connect(false,controller.signal)
    const catalog = await client.request('catalog')
    if (!Array.isArray(catalog) || catalog.length > 100) throw Error('Unexpected catalog.')
    const read = async (name,args) => {
      const items = catalog.filter(i=>i.name === name)
      const item = items[0]
      if (items.length !== 1 || item.effect !== 'read' || item.availability !== 'bridge' ||
          ![item.slyData?.reads,item.slyData?.writes].every(a=>Array.isArray(a)&&a.length===0))
        throw Error('Expected a public read with no shared storage.')
      checkSchema(item.inputSchema)
      validateData(item.inputSchema,args)
      controller.signal.throwIfAborted()
      return client.request('execute',{name,args,slyData:{},requestId:crypto.randomUUID()})
    }
    return await visit(read)
  } finally {
    clearTimeout(timer)
    client.dispose()
  }
}
