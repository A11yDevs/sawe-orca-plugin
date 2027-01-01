// The worker of the probe: it says what Orca does, and nothing else. No process, no file, no network, no storage.
// A workspace leaves this memory only as W1, W2…, except in `list`, which the script compares and never writes down.
import { randomUUID } from 'node:crypto'

const POSTS = ['roll', 'open', 'url', 'text', 'slow'] // what the script may ask the open panels for
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const invalid = () => Object.assign(new Error('invalid request'), { code: 'invalid_params' })

export default function activate(orca) {
  const epoch = randomUUID() // another one means another process
  const events = [], told = [], running = new Set(), panels = new Map(), letters = new Map(), contexts = new Map()
  const name = (map, prefix, key) => {
    if (!map.has(key)) map.set(key, `${prefix}${map.size + 1}`)
    return map.get(key)
  }
  const workspace = (id) => (id ? name(letters, 'W', id) : null)
  const may = (capability) => orca.grantedCapabilities.includes(capability)
  const ids = async () => new Set((await orca.host.call('workspace.list', {})).workspaces.map((one) => one.id))

  const record = (event, id, more = {}) => events.push({ event, id: id ?? null, ...more })
  if (may('workspace:read')) {
    let last = null // a terminal that opens is told too: the same context twice is another thing
    orca.events.on('workspace.changed', ({ context }) => {
      const now = JSON.stringify(context)
      record('changed', context?.workspaceId, { same: now === last })
      last = now
    })
    orca.events.on('workspace.created', (one) => record('created', one.workspaceListId ?? one.workspaceId))
    orca.events.on('workspace.removed', (one) => record('removed', one.workspaceListId ?? one.workspaceId))
  }
  if (may('agent:read')) orca.events.on('agent.status.changed', (one) => record('agent', one.workspaceListId ?? one.workspaceId, { state: one.state ?? null, agent: name(letters, 'A', `agent ${one.paneKey}`) }))

  const handlers = {
    who: () => ({ epoch, running: [...running], api: orca.api, platform: process.platform }),
    events: async ({ since = 0 }) => {
      const listed = events.length > since ? await ids() : new Set()
      return { epoch, count: events.length, events: events.slice(since).map(({ id, ...one }) => ({ ...one, workspace: workspace(id), listed: listed.has(id) })) }
    },
    focus: async () => ({ workspace: workspace((await orca.host.call('workspace.readContext', {}))?.workspaceId) }),
    list: async () => {
      const { workspaces, truncated } = await orca.host.call('workspace.list', {})
      return { truncated, workspaces: workspaces.map(({ kind, path, hostId }) => ({ kind, path, hostId })) }
    },
    post: ({ event, value = null }) => {
      if (!POSTS.includes(event)) throw invalid()
      if (event === 'roll') panels.clear()
      orca.panels.post(event, value)
      return {}
    },
    panels: () => ({ panels: [...panels.values()] }),
    told: () => ({ told }),
    notify: async ({ seconds, number }) => {
      await wait(seconds * 1000)
      const { delivered } = await orca.host.call('notifications.show', { title: `Teste ${number} de 2 do SAWE`, body: 'Só um teste. Pode fechar.' })
      return { delivered }
    },
    item: async () => {
      await orca.host.call('statusBar.update', { id: 'prova', text: 'Prova SAWE', visible: true })
      return {}
    },
    // From here on, only the page asks.
    slow: async ({ token }) => {
      running.add(token)
      await wait(20_000)
      running.delete(token)
      return { epoch }
    },
    here: ({ event, context }, panel) => {
      // A page is not told the id of every workspace, so here one is known by its name and branch.
      const known = (one) => (one ? name(contexts, 'N', JSON.stringify(one)) : null)
      panels.set(panel, { panel: name(letters, 'P', `panel ${panel}`), event: known(event), context: known(context) })
      return {}
    },
    tell: ({ about, ...more }, panel) => {
      told.push({ about, panel: name(letters, 'P', `panel ${panel}`), ...more })
      return {}
    },
  }
  for (const [request, run] of Object.entries(handlers)) {
    orca.panels.handle(request, async (input, { panel } = {}) => run(input ?? {}, typeof panel === 'object' ? panel?.id : panel))
  }
}
