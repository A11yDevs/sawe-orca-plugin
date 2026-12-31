// The worker of the plugin: it takes what the panel asks to `sawe`, and says of which context each answer is. It only reads.
import { createHash, randomUUID } from 'node:crypto'
import { ask, bases, checkProfile, checkTarget, Invalid, locate, tools } from './sawe.mjs'

// What the panel may ask for, with which field of its own and which value. It never says a command, a profile or the name of a capability.
const READS = {
  whoami: { name: 'host.whoami@1', value: () => ({}) },
  doctor: { name: 'host.doctor@1', value: () => ({}) },
  status: { name: 'workflow.status@1', value: () => ({}) },
  context: { name: 'workflow.context@1', field: 'target', value: ({ target }) => ({ target: checkTarget(target), compact: true }) },
  operation: { name: 'workflow.operation@1', field: 'operation', value: ({ operation }) => ({ operation: checkTarget(operation) }) },
}
const text = (value) => (typeof value === 'string' ? value : '')

function only(input, fields) {
  const given = input ?? {}
  if (typeof given !== 'object' || Object.keys(given).some((one) => !fields.includes(one))) throw new Invalid('invalid request')
  return given
}

export default function activate(orca) {
  // A generation is one context in which queries are asked. It only grows, and the epoch changes with the worker, whose memory is lost.
  const epoch = randomUUID()
  let generation = 0, control = new AbortController()
  let context = null, last = null, running = null // `last` is the last good reading, in memory only: it may quote a private repository

  const next = () => {
    generation += 1
    control.abort()
    control = new AbortController()
  }
  const another = () => {
    last = null
    next()
  }
  orca.settings.onDidChange(another)

  const located = async () => {
    const { settings } = await orca.host.call('settings.get', {})
    const told = Object.fromEntries(['sawe', 'folders', 'config', 'state'].map((key) => [key, text(settings[key])]))
    return { told, ...locate(told) }
  }

  const look = async () => {
    const { told, program, path } = await located()
    const folders = bases(told) // null, if one is relative: the panel says so
    const id = (await orca.host.call('workspace.readContext', {}))?.workspaceId ?? null
    let remote = null, association = null, slot = null
    if (id !== null) {
      const mine = (await orca.host.call('workspace.list', {})).workspaces.find((one) => one.id === id)
      // Null, of a row, is of this machine. Without the row nobody can tell, and it is not asked.
      if (mine) remote = Boolean(mine.hostId && mine.hostId !== 'local')
      slot = `workspace.${createHash('sha256').update(id).digest('hex')}`
      association = (await orca.host.call('storage.get', { key: slot })).value ?? null
    }
    const is = JSON.stringify([told, program, id, remote, association])
    if (is !== context) {
      context = is
      another()
    }
    return { id, slot, program, path, folders, remote, association, generation }
  }
  // One at a time: an older look that ends later would bring the older context back.
  let queue = Promise.resolve()
  const here = () => (queue = queue.then(look, look))

  const view = (now) => ({
    epoch, generation, workspace: now.id !== null, remote: now.remote, program: now.program !== null, folders: now.folders,
    association: now.association, last })
  const current = (given) => given.epoch === epoch && given.generation === generation

  /** Where the panel is. One that opens is of another generation: whatever the one that closed had asked is not for it. */
  orca.panels.handle('view', async (input) => {
    const { opening } = only(input, ['opening'])
    const now = await here()
    if (opening === true) next()
    return view(now)
  })

  /** Which profile, and which work, the workspace is about. It gives no authority: it only says what to ask. */
  orca.panels.handle('associate', async (input) => {
    const given = only(input, ['epoch', 'generation', 'profile', 'target'])
    const now = await here()
    if (!current(given)) return { kind: 'stale' } // the person was looking at another workspace
    if (now.id === null) throw new Invalid('no workspace')
    if (given.profile == null) await orca.host.call('storage.delete', { key: now.slot })
    else {
      const value = { profile: checkProfile(given.profile), target: given.target == null ? null : checkTarget(given.target) }
      await orca.host.call('storage.set', { key: now.slot, value })
    }
    return view(await here())
  })

  orca.panels.handle('ask', async (input, { signal } = {}) => {
    // The work is the one of the association: the panel tells only which operation of it.
    const given = only(input, ['epoch', 'generation', 'read', ...(input?.read === 'operation' ? ['operation'] : [])])
    if (!Object.hasOwn(READS, given.read)) throw new Invalid('invalid request')
    const now = await here()
    if (!current(given)) return { kind: 'stale' }
    if (now.id === null || now.remote !== false || !now.folders || !now.association) throw new Invalid('nothing to ask about')
    if (running === generation) return { kind: 'busy' }
    const { name, value } = READS[given.read]
    const asked = value({ target: now.association.target, operation: given.operation })
    const mine = running = generation
    try {
      const signals = [control.signal, ...(signal ? [signal] : [])]
      const found = await ask({
        program: now.program, path: now.path, folders: now.folders, profile: now.association.profile, name, value: asked, signal: AbortSignal.any(signals) })
      await here() // the context may have changed meanwhile, with nobody to tell
      if (generation !== mine) return { kind: 'stale' }
      const told = { epoch, generation, at: new Date().toISOString(), ...found }
      if (given.read === 'context' && found.answer?.status === 'ok') last = { at: told.at, answer: found.answer }
      return told
    } finally {
      if (running === mine) running = null
    }
  })

  // To measure an installation (tools/measure.py): names, yes and no, and versions. No value of a variable, and no path.
  orca.panels.handle('environment', async () => {
    const { told, program, path } = await located()
    const focused = await orca.host.call('workspace.readContext', {})
    const { workspaces } = await orca.host.call('workspace.list', {})
    const mine = workspaces.find((one) => one.id === focused?.workspaceId)
    return {
      api: orca.api, runtime: { node: process.versions.node ?? null, bun: process.versions.bun ?? null }, platform: process.platform,
      variables: Object.keys(process.env).sort(), settings: Object.fromEntries(Object.entries(told).map(([key, value]) => [key, value !== ''])),
      sawe: program !== null, folders: bases(told) !== null, tools: tools(path), workspace: { focused: focused !== null, matched: mine !== undefined, remote: Boolean(mine?.hostId && mine.hostId !== 'local') },
    }
  })
  orca.panels.handle('measure', async (input, { signal } = {}) => {
    if (!['whoami', 'doctor', 'context'].includes(input?.read)) throw new Invalid('invalid request')
    const { name, field, value } = READS[input.read]
    const given = only(input, ['read', 'profile', ...(field ? [field] : [])])
    const profile = checkProfile(given.profile), asked = value(given)
    const { told, program, path } = await located()
    return ask({ program, path, folders: bases(told), profile, name, value: asked, signal })
  })
}
