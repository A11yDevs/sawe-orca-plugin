// The worker of the plugin: it takes what the panel asks to `sawe`, and says of which context each answer is. It only reads.
import { createHash, randomUUID } from 'node:crypto'
import { failure, kept, planAfter, planFor, reading, RECENT_MS, refusesStages, supportOf, waits } from './flow.js'
import { brief, FOLLOWED, groupOf } from './list.js'
import { compare, isFit, isToMark } from './news.js'
import { MOST, offers, pending } from './offers.js'
import { checked } from './out.js'
import { ask, bases, checkProfile, checkTarget, CONTEXT, DESCRIBE, DIAGNOSE, Invalid, locate, tools, usual } from './sawe.mjs'

// What the panel may ask for, with which field of its own and which value. It never says a command, a profile or the name of a capability.
const READS = {
  diagnose: { name: DIAGNOSE, value: () => ({}) },
  whoami: { name: 'host.whoami@1', value: () => ({}) },
  doctor: { name: 'host.doctor@1', value: () => ({}) },
  status: { name: 'workflow.status@1', value: () => ({}) },
  describe: { name: DESCRIBE, value: () => ({ capability: CONTEXT }) },
  context: { name: CONTEXT, field: 'target', value: ({ target, stages }) => ({ target: checkTarget(target), compact: true, ...(stages ? { stages } : {}) }) },
  plan: { name: 'workflow.plan@1', field: 'target', value: ({ target }) => ({ target: checkTarget(target) }) },
  operation: { name: 'workflow.operation@1', field: 'operation', value: ({ operation }) => ({ operation: checkTarget(operation) }) },
}
// What is kept, and how many processes there are at a time, for all the panels together.
const KEPT = 12, QUERIES = 2
const LIST = 'followed' // where the works that the person follows are: a profile and a work of each, and nothing that was read
const ENDED = ['done', 'blocked', 'waiting'] // the states in which an agent stopped. Any other says nothing
const slotOf = (id) => `workspace.${createHash('sha256').update(id).digest('hex')}`
const isHere = (one) => !one.hostId || one.hostId === 'local' // null, of a row, is of this machine
const text = (value) => (typeof value === 'string' ? value : '')

function only(input, fields) {
  const given = input ?? {}
  if (typeof given !== 'object' || Object.keys(given).some((one) => !fields.includes(one))) throw new Invalid('invalid request')
  return given
}

export default function activate(orca) {
  // A generation is one place in which something is chosen: a workspace, with what it is associated with. It only grows, and the epoch changes
  // with the worker, whose memory is lost. A context is a profile and a work, whatever the workspace, and what is read is of it.
  const epoch = randomUUID()
  let generation = 0, chosen = new AbortController(), asked = new AbortController() // of a generation, and of everything
  let environment = null, there = null, names = 0, follows = [], sight = null // the works that the person follows, and the one of the workspace
  let notices = true, readings = 0 // whether what changed is told, and how many readings there were to compare
  const contexts = new Map() // the one used longest ago first. In memory only: a reading may quote a private repository
  const running = new Set()
  const support = new Map() // by profile, whether this `sawe` takes `stages`: `yes`, `no`, or `refused`, if it said so and then did not take them

  const next = () => {
    generation += 1
    chosen.abort()
    chosen = new AbortController()
  }
  const stop = () => {
    asked.abort()
    asked = new AbortController()
    next()
  }
  const forget = () => {
    contexts.clear()
    support.clear()
    stop()
  }
  orca.settings.onDidChange(forget)

  /** The context of an association. Its name says nothing, and is never given to another one. */
  const contextOf = ({ profile, target }) => {
    const key = JSON.stringify([profile, target])
    const one = contexts.get(key) ?? { id: `c${names += 1}`, profile, target, last: null, plan: planFor(target, null), failures: 0, retry: null, wrong: null, seen: null, fit: null, unfit: null }
    contexts.delete(key)
    contexts.set(key, one)
    return one
  }
  /** Twelve, and thirteen only with a full list and another work in sight: those of the list and the one in sight stay, and so does what is being read. */
  const trim = () => {
    for (const [key, one] of contexts) {
      if (contexts.size <= KEPT) break
      if (one !== sight && !running.has(one.id) && !isFollowed(one)) contexts.delete(key)
    }
  }
  const isFollowed = (one) => follows.some(({ profile, target }) => profile === one.profile && target === one.target)
  /** The list, as it is on the disk. What is not a work there is of nobody. */
  const followed = async () => {
    const { value } = await orca.host.call('storage.get', { key: LIST }), found = new Map()
    for (const one of Array.isArray(value) ? value : []) {
      try {
        const work = { profile: checkProfile(one?.profile), target: checkTarget(one?.target) }
        found.set(JSON.stringify([work.profile, work.target]), work)
      } catch (error) {
        if (!(error instanceof Invalid)) throw error
      }
    }
    return [...found.values()].slice(0, FOLLOWED)
  }

  const located = async () => {
    const { settings } = await orca.host.call('settings.get', {})
    const told = Object.fromEntries(['sawe', 'folders', 'config', 'state'].map((key) => [key, text(settings[key])]))
    return { told, notices: settings.news !== false, ...locate(told) }
  }

  const look = async () => {
    const { told, notices: on, program, path, place } = await located()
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
    const installed = JSON.stringify([told, program, on]), is = JSON.stringify([id, remote, folder, association])
    if (installed !== environment) forget()
    else if (is !== there) next()
    environment = installed
    notices = on
    there = is
    follows = await followed()
    const context = sight = id !== null && remote === false && folders && association ? contextOf(association) : null
    trim()
    return { id, name, slot, program, path, place, folders, remote, folder, association, context, generation }
  }
  // One at a time: an older look that ends later would bring the older context back.
  let queue = Promise.resolve()
  const here = () => (queue = queue.then(look, look))

  const common = (now) => ({ epoch, generation, program: now.program !== null, place: now.place, folders: now.folders && { ...now.folders, usual: usual(now.folders) }, agents })
  const view = (now) => ({
    ...common(now), workspace: now.id !== null, name: now.name, remote: now.remote, association: now.association, context: now.context?.id ?? null,
    last: now.context?.last ?? null, plan: now.context?.plan ?? null, retry: now.context?.retry ?? null, news: newsOf(now.context), followed: now.context ? isFollowed(now.context) : false })
  /** What changed in a work since the reading that the person has seen, and until which one. Null if nothing is compared. */
  const newsOf = (one) => {
    if (!one?.seen) return null
    const found = compare(one.seen.result, one.fit.result, (result) => groupOf({ brief: brief(result) }) === 'person')
    return { since: one.seen.at, marked: one.seen.marked === true, from: one.seen.id, id: one.fit.id, at: one.fit.at, unfit: one.unfit, toMark: isToMark(found, one.fit.result), ...found }
  }
  const current = (given) => given.epoch === epoch && given.generation === generation
  const post = (event, value = null) => orca.panels.post?.(event, value)

  /** Where the panel is. One that opens is of another generation: whatever the one that closed had asked is not for it. */
  orca.panels.handle('view', async (input) => {
    const { opening } = only(input, ['opening'])
    const now = await here()
    if (opening === true) {
      support.clear()
      stop()
    }
    return view(now)
  })

  /** The works that the person follows, whatever the workspace is: of each, what SAWE answered, in short. */
  orca.panels.handle('followed', async (input) => {
    only(input, [])
    const now = await here(), works = now.folders ? follows.map(contextOf) : []
    return { ...common(now), count: follows.length, works: works.map((one) => ({
      context: one.id, profile: one.profile, target: one.target, brief: one.last && brief(one.last.answer.result),
      last: one.last && { at: one.last.at, began: one.last.began, whole: one.last.whole }, retry: one.retry, wrong: one.wrong, news: newsOf(one) })) }
  })

  /** One work of the list, whole: a view like the one of a workspace, and of none. */
  orca.panels.handle('work', async (input) => {
    const given = only(input, ['epoch', 'context']), now = await here(), one = [...contexts.values()].find(({ id }) => id === given.context)
    if (given.epoch !== epoch || !one || !now.folders) return { kind: 'stale' }
    return { ...common(now), listed: true, workspace: true, name: '', remote: false, association: { profile: one.profile, target: one.target }, context: one.id,
      last: one.last, plan: one.plan, retry: one.retry, news: newsOf(one), followed: isFollowed(one) }
  })

  /** The person has seen what changed until one reading, and that one is what the next are compared to. If there is a newer one, nothing is marked. */
  orca.panels.handle('seen', async (input) => {
    const given = only(input, ['id'])
    await here()
    const one = typeof given.id === 'string' && [...contexts.values()].find(({ fit }) => fit?.id === given.id)
    if (!one) return { kind: 'stale' }
    one.seen = { ...one.fit, marked: true }
    post('seen')
    return { kind: 'seen' }
  })

  /** Puts a work in the list, or takes it away. The page tells only which context: the worker knows of which work it is. */
  let writing = Promise.resolve()
  orca.panels.handle('follow', async (input) => {
    const given = only(input, ['epoch', 'context', 'on'])
    if (typeof given.on !== 'boolean') throw new Invalid('invalid request')
    await here()
    const one = given.epoch === epoch && [...contexts.values()].find(({ id }) => id === given.context)
    if (!one) return { kind: 'stale' }
    if (!one.target) throw new Invalid('no work')
    const write = async () => {
      const list = await followed(), others = list.filter(({ profile, target }) => profile !== one.profile || target !== one.target)
      if (given.on && others.length >= FOLLOWED) return { kind: 'many' }
      // One that is already there keeps its place.
      const next = !given.on ? others : others.length < list.length ? list : [...others, { profile: one.profile, target: one.target }]
      await orca.host.call('storage.set', { key: LIST, value: next })
      follows = next // the next look takes away what is then too much
      return { kind: 'followed', on: given.on }
    }
    return (writing = writing.then(write, write)) // two in a row would write over each other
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

  /**
   * One process at a time for each context, and no more than two in all. `until` is of whatever it is bound to: if that is over when it ends,
   * also with nobody to tell, nothing of it is given or kept. `keep` is told of what ended well.
   */
  const alone = async ({ key, until, signal, context = null }, run, keep = () => {}) => {
    if (running.has(key)) return { kind: 'busy' }
    if (running.size >= QUERIES) return { kind: 'full' }
    running.add(key)
    const began = new Date().toISOString()
    try {
      const found = await run(AbortSignal.any([until, ...(signal ? [signal] : [])]))
      await here()
      if (until.aborted) return { kind: 'stale' }
      if (signal?.aborted) return { kind: 'cancelled' }
      const told = { at: new Date().toISOString(), began, ...found }
      if (found.kind !== 'cancelled') keep(told)
      return { epoch, generation, context, ...told }
    } finally {
      running.delete(key)
      post('free') // whoever was told `busy` or `full` may ask again
    }
  }
  /** What a context keeps of an answer. Only a reading that serves ends the wait; a failure makes it longer. */
  const note = (one, read, told) => {
    const good = failure(told) === null, { result } = told.answer ?? {}, before = one.last
    if (read === 'context') one.last = kept(before, told.at, good ? result : null, told.began)
    if (read === 'context' && good && result.now) one.plan = planAfter(one.plan, one.target, result)
    if (one.last !== before) one.last.stages = told.stages
    const serves = { whoami: good && result.recognized === true, status: good && Array.isArray(result.pending), context: one.last !== before }[read]
    const { now } = good && read === 'context' ? result : {}
    // Of the last thing that was asked: why the reading that is kept is not of now, or why there is none.
    one.wrong = serves ? (read === 'whoami' ? one.wrong : null) : failure(told) ?? (read === 'whoami' ? { id: 'E-06', codes: [String(result.why ?? 'unknown')] } : { id: now ? reading(result) : 'E-04', codes: [] })
    one.failures = serves ? (read === 'whoami' ? one.failures : 0) : one.failures + 1
    one.retry = one.failures ? (serves ? one.retry : waits(one.failures)) : null
    if (!notices) return
    if (read === 'context' && good && isFit(result)) {
      one.fit = { id: `${epoch} ${one.id} ${readings += 1}`, at: told.at, result } // two may end at the same time of the clock
      one.seen ??= one.fit
      one.unfit = null
    } else if (read === 'context' || (read === 'whoami' && !serves)) one.unfit = { at: told.at, ...(good && read === 'context' ? { id: now?.next_kind === 'unavailable' ? 'E-11' : 'E-04', codes: [] } : one.wrong) }
  }

  orca.panels.handle('ask', async (input, { signal } = {}) => {
    // Only a person asks for a plan, and never a signal. One that fails says nothing of the work, and is not counted.
    // The work is the one of the context: the panel tells only which operation of it. `seen`, only of a signal: the last reading that it knows.
    const given = only(input, ['epoch', 'generation', 'context', 'read', ...(input?.read === 'plan' ? [] : ['seen']), ...(input?.read === 'operation' ? ['operation'] : [])])
    if (!Object.hasOwn(READS, given.read)) throw new Invalid('invalid request')
    const { program, path, folders, place } = await here(), { read } = given, { name, value } = READS[read]
    const one = given.context == null ? null : [...contexts.values()].find(({ id }) => id === given.context)
    if (given.epoch !== epoch || one === undefined || (!one && given.generation !== generation)) return { kind: 'stale' }
    // The diagnosis is of this machine, and serves whatever is in focus.
    const plan = read === 'plan' && one ? one.plan : null
    if (plan?.why) return { kind: 'unasked', why: plan.why, about: plan, epoch, generation, context: one.id, at: new Date().toISOString() }
    const taken = one && support.get(one.profile), stages = taken === 'yes'
    const run = async (until) => {
      const found = await ask({ program, path, folders, name, value: value({ target: plan ? plan.target : one?.target, operation: given.operation, stages }), signal: until, ...(name === DIAGNOSE ? {} : { profile: one.profile }) })
      if (plan) return { ...found, pr: plan.pr ?? null, about: plan }
      return read !== 'context' ? found : { ...found, ...(found.answer ? { answer: checked(found.answer) } : {}), stages: { yes: 'yes', no: 'no', refused: 'no' }[taken] ?? 'unknown' }
    }
    const at = { key: one?.id ?? `g${generation}`, until: one ? asked.signal : chosen.signal, signal, context: one?.id }
    if (name === DIAGNOSE) return alone(at, async (until) => ({ place, ...await run(until) }))
    if (!one) throw new Invalid('nothing to ask about')
    if (read === 'describe') {
      if (['yes', 'no'].includes(taken)) return { kind: 'known', epoch, generation, context: one.id }
      return alone(at, run, (told) => (supportOf(told) === 'unknown' ? support.delete(one.profile) : support.set(one.profile, supportOf(told))))
    }
    const counts = ['whoami', 'status', 'context'].includes(read)
    if (counts && given.seen !== undefined) {
      // Another panel got the same signal, and has already read it, or failed to.
      const { last, retry } = one
      if (read === 'context' && last && last.at !== given.seen && Date.now() - Date.parse(last.at) <= RECENT_MS) {
        return { kind: 'answer', epoch, generation, context: one.id, at: last.at, stages: last.stages, answer: { status: 'ok', ...last.answer } }
      }
      if (Date.parse(retry ?? '') > Date.now()) return { kind: 'later' }
    }
    return alone(at, run, counts ? (told) => {
      // It is asked again at once without them, and that one counts.
      if (stages && read === 'context' && refusesStages(told)) support.set(one.profile, 'refused')
      else note(one, read, told)
    } : undefined)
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
    return alone({ key: `g${generation}`, until: chosen.signal, signal }, async (until) => {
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

  // An agent that stops says when to ask, and nothing else: of what Orca tells, only the workspace and the state are read.
  const stopped = async ({ workspaceListId, workspaceId, state }) => {
    if (!ENDED.includes(state)) return
    const id = workspaceListId ?? workspaceId, { context, folders } = await here()
    if (typeof id !== 'string' || !folders || (!context?.target && !follows.length)) return
    const row = (await orca.host.call('workspace.list', {})).workspaces.find((one) => one.id === id)
    if (!row || !isHere(row)) return
    const { value } = await orca.host.call('storage.get', { key: slotOf(id) })
    // Only who shows that work asks. With the panel closed, nobody does.
    if (!value?.target) return
    const mine = value.profile === context?.profile && value.target === context.target
    if (mine || isFollowed(value)) post('signal', { epoch, context: (mine ? context : contextOf(value)).id })
  }
  let agents = false // whether that signal comes: without the permission, or in an Orca that does not have it, the panel works without it
  if (orca.grantedCapabilities?.includes('agent:read')) {
    try {
      orca.events.on('agent.status.changed', (told) => stopped(told ?? {}).catch(() => {}))
      agents = true
    } catch {} // this Orca has no such event
  }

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
