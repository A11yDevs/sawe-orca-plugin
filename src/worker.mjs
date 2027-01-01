// The worker of the plugin: it takes what the panel asks to `sawe`, and says of which context each answer is. It only reads.
import { createHash, randomUUID } from 'node:crypto'
import { kept } from './flow.js'
import { MOST, offers, pending } from './offers.js'
import { ask, bases, checkProfile, checkTarget, DIAGNOSE, Invalid, locate, tools } from './sawe.mjs'

// What the panel may ask for, with which field of its own and which value. It never says a command, a profile or the name of a capability.
const READS = {
  diagnose: { name: DIAGNOSE, value: () => ({}) },
  whoami: { name: 'host.whoami@1', value: () => ({}) },
  doctor: { name: 'host.doctor@1', value: () => ({}) },
  status: { name: 'workflow.status@1', value: () => ({}) },
  context: { name: 'workflow.context@1', field: 'target', value: ({ target }) => ({ target: checkTarget(target), compact: true }) },
  operation: { name: 'workflow.operation@1', field: 'operation', value: ({ operation }) => ({ operation: checkTarget(operation) }) },
}
const slotOf = (id) => `workspace.${createHash('sha256').update(id).digest('hex')}`
const isHere = (one) => !one.hostId || one.hostId === 'local' // null, of a row, is of this machine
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
    const { told, program, path, place } = await located()
    const folders = bases(told) // null, if one is relative: the panel says so
    const focused = await orca.host.call('workspace.readContext', {}), id = focused?.workspaceId ?? null
    let remote = null, folder = '', association = null, slot = null, name = text(focused?.displayName)
    if (id !== null) {
      const mine = (await orca.host.call('workspace.list', {})).workspaces.find((one) => one.id === id)
      // Without the row nobody can tell, and it is not asked.
      if (mine) remote = !isHere(mine)
      folder = text(mine?.path)
      name ||= text(mine?.name)
      slot = slotOf(id)
      association = (await orca.host.call('storage.get', { key: slot })).value ?? null
    }
    const is = JSON.stringify([told, program, id, remote, folder, association])
    if (is !== context) {
      context = is
      another()
    }
    return { id, name, slot, program, path, place, folders, remote, folder, association, generation }
  }
  // One at a time: an older look that ends later would bring the older context back.
  let queue = Promise.resolve()
  const here = () => (queue = queue.then(look, look))

  const view = (now) => ({
    epoch, generation, workspace: now.id !== null, name: now.name, remote: now.remote, program: now.program !== null, place: now.place, folders: now.folders,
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

  /** One thing at a time in each context, and nothing of it if the context is another when it ends, also with nobody to tell. */
  const alone = async (signal, run, keep = () => {}) => {
    if (running === generation) return { kind: 'busy' }
    const mine = running = generation
    try {
      const found = await run(AbortSignal.any([control.signal, ...(signal ? [signal] : [])]))
      await here()
      if (generation !== mine) return { kind: 'stale' }
      const told = { epoch, generation, at: new Date().toISOString(), ...found }
      keep(told)
      return told
    } finally {
      if (running === mine) running = null
    }
  }

  orca.panels.handle('ask', async (input, { signal } = {}) => {
    // The work is the one of the association: the panel tells only which operation of it.
    const given = only(input, ['epoch', 'generation', 'read', ...(input?.read === 'operation' ? ['operation'] : [])])
    if (!Object.hasOwn(READS, given.read)) throw new Invalid('invalid request')
    const now = await here()
    if (!current(given)) return { kind: 'stale' }
    const { name, value } = READS[given.read], { program, path, folders, place } = now
    // The diagnosis is of this machine, and serves whatever is in focus.
    if (name === DIAGNOSE) return alone(signal, async (until) => ({ place, ...await ask({ program, path, folders, name, value: value(), signal: until }) }))
    if (now.id === null || now.remote !== false || !folders || !now.association) throw new Invalid('nothing to ask about')
    const asked = value({ target: now.association.target, operation: given.operation })
    return alone(signal, (until) => ask({ program, path, folders, profile: now.association.profile, name, value: asked, signal: until }), (told) => {
      const good = told.answer?.status === 'ok'
      if (given.read === 'context' || (given.read === 'whoami' && !good)) last = kept(last, told.at, good ? told.answer.result : null)
    })
  })

  /** The works that the other workspaces of this machine already have. Their associations are only read. */
  const elsewhere = async (id, until) => {
    const { workspaces, truncated } = await orca.host.call('workspace.list', {})
    const near = workspaces.filter((one) => one.id !== id && isHere(one)), associated = []
    for (const one of near.slice(0, MOST.workspaces)) {
      if (until.aborted) break
      const { value } = await orca.host.call('storage.get', { key: slotOf(one.id) })
      if (value?.target == null) continue
      try {
        associated.push({ profile: checkProfile(value.profile), target: checkTarget(value.target), workspace: text(one.name) })
      } catch (error) {
        if (!(error instanceof Invalid)) throw error // what is not an association is of nobody
      }
    }
    return { associated, more: truncated === true || near.length > MOST.workspaces }
  }

  /** What this workspace may be associated with. The panel only asks for it: which profiles, and what is asked to each, is found here. */
  orca.panels.handle('options', async (input, { signal } = {}) => {
    const given = only(input, ['epoch', 'generation']), now = await here()
    if (!current(given)) return { kind: 'stale' }
    if (now.id === null || now.remote !== false || !now.folders || now.association) throw new Invalid('nothing to choose')
    return alone(signal, async (until) => {
      const { associated, more } = await elsewhere(now.id, until)
      if (until.aborted) return { kind: 'cancelled' }
      const { diagnosis, profiles } = await pending(async (name, profile, timeoutMs) => {
        try {
          return await ask({ program: now.program, path: now.path, folders: now.folders, profile, name, timeoutMs, signal: until })
        } catch (error) {
          if (!(error instanceof Invalid)) throw error
          return { kind: error.code } // the name of a file that is not one of a profile: it is told, and the others go on
        }
      }, { hostId: null, path: now.folder }) // of this machine, or nothing would have been asked
      if (until.aborted) return { kind: 'cancelled' }
      return { kind: 'options', place: now.place, diagnosis, profiles, more, options: offers(associated, profiles) }
    })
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
}
