import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { after, test } from 'node:test'
import { kept } from '../src/flow.js'
import activate from '../src/worker.mjs'

const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-'))
after(() => rmSync(folder, { recursive: true, force: true }))
const script = (name, body) => {
  writeFileSync(join(folder, name), `#!/bin/sh\n${body}\n`)
  chmodSync(join(folder, name), 0o755)
  return join(folder, name)
}
// It gives back what it was given, in the form of the contract, with the profile and the state folder of the call.
const ECHO = `printf '{"protocol":1,"capability":"%s","status":"ok","result":{"value":%s,"profile":"%s","state":"%s"}}' "$5" "$6" "$2" "$XDG_STATE_HOME"`
const program = script('sawe', ECHO)
// The same, only once somebody lets it go: "$2" is the profile.
const slow = script('slow', `echo x >> '${folder}/started'; while [ ! -e "${folder}/go-$2" ]; do sleep 0.02; done; ${ECHO}`)
const starts = () => (existsSync(`${folder}/started`) ? readFileSync(`${folder}/started`, 'utf8').length / 2 : 0)
const started = async (count) => {
  while (starts() < count) await wait(10)
}

/** Orca, as far as the worker asks it. What it holds may be changed by the test. */
function plugin(settings = { sawe: program }) {
  const handlers = {}, listeners = []
  const orca = {
    settings, storage: new Map(), focused: 'w1', calls: [],
    workspaces: [{ id: 'w1', path: '/segredo', hostId: 'local' }, { id: 'w2', path: '/x', hostId: null }, { id: 'far', path: '/y', hostId: 'ssh:h' }],
  }
  const answers = {
    'settings.get': () => ({ settings: orca.settings }),
    'workspace.readContext': () => (orca.focused ? { workspaceId: orca.focused, branch: 'segredo', displayName: 'x', terminals: [] } : null),
    'workspace.list': () => ({ workspaces: orca.workspaces, truncated: false }),
    'storage.get': ({ key }) => ({ value: orca.storage.get(key) ?? null }),
    'storage.set': ({ key, value }) => (orca.storage.set(key, value), { ok: true }),
    'storage.delete': ({ key }) => (orca.storage.delete(key), { ok: true }),
  }
  activate({
    api: { major: 1, minor: 10 }, host: { call: async (name, params) => (orca.calls.push(name), answers[name](params)) },
    panels: { handle: (name, run) => { handlers[name] = run } }, settings: { onDidChange: (run) => listeners.push(run) } })
  return Object.assign(orca, handlers, { changed: () => listeners.forEach((run) => run({ key: 'sawe' })) })
}
const of = ({ epoch, generation }) => ({ epoch, generation })
async function associated(orca, profile = 'demo', target = 'A/B#1') {
  return orca.associate({ ...of(await orca.view({})), profile, target })
}

test('each reading becomes its query, with the profile and the work of the workspace', async () => {
  const orca = plugin(), view = await associated(orca, 'demo', ' A/B#1 ')
  assert.deepEqual(view.association, { profile: 'demo', target: 'A/B#1' })
  const asked = {}
  for (const read of ['whoami', 'doctor', 'status', 'context', 'operation']) {
    const found = await orca.ask({ ...of(view), read, ...(read === 'operation' ? { operation: 'op_1' } : {}) })
    assert.deepEqual([found.kind, found.answer.result.profile, of(found)], ['answer', 'demo', of(view)])
    asked[found.answer.capability] = found.answer.result.value
  }
  assert.deepEqual(asked, { 'host.whoami@1': {}, 'host.doctor@1': {}, 'workflow.status@1': {}, 'workflow.context@1': { target: 'A/B#1', compact: true }, 'workflow.operation@1': { operation: 'op_1' } })
})

test('the panel chooses no capability, consumer, profile or option', async () => {
  const orca = plugin(), view = await associated(orca)
  for (const more of [{}, { read: 'workflow.context@1' }, { read: 'constructor' }, { read: 'whoami', name: 'x' }, { read: 'whoami', consumer: 'coordinator' },
    { read: 'whoami', mode: 'x' }, { read: 'context', target: 'x' }, { read: 'context', operation: 'op_1' }, { read: 'whoami', operation: 'op_1' }, { read: 'whoami', profile: 'x' }, { read: 'operation' }, { read: 'operation', operation: 'a\nb' }]) {
    await assert.rejects(orca.ask({ ...of(view), ...more }), { code: 'invalid_params' }, JSON.stringify(more))
  }
  for (const more of [{ profile: '--mode' }, { profile: '' }, { profile: 'demo', target: 'a\nb' }, { profile: 'demo', other: 1 }]) {
    await assert.rejects(orca.associate({ ...of(view), ...more }), { code: 'invalid_params' }, JSON.stringify(more))
  }
  await assert.rejects(orca.view({ profile: 'x' }), { code: 'invalid_params' })
})

test('nothing is asked about a workspace of another machine, one that is not known, or without a profile', async () => {
  const orca = plugin({ sawe: slow })
  assert.equal((await orca.view({})).association, null)
  await assert.rejects(orca.ask({ ...of(await orca.view({})), read: 'whoami' }), { code: 'invalid_params' })
  for (const [id, remote] of [['far', true], ['nowhere', null]]) {
    orca.focused = id
    const view = await associated(orca)
    assert.equal(view.remote, remote)
    await assert.rejects(orca.ask({ ...of(view), read: 'whoami' }), { code: 'invalid_params' })
  }
  orca.focused = null
  assert.equal((await orca.view({})).workspace, false)
  orca.focused = 'w2'
  assert.equal((await orca.view({})).remote, false) // a row that names no host is of this machine
  assert.equal(starts(), 0)
})

test('a relative base folder is told, and nothing is asked with it', async () => {
  const orca = plugin({ sawe: program, state: 'x' })
  const view = await associated(orca)
  assert.equal(view.folders, null)
  await assert.rejects(orca.ask({ ...of(view), read: 'whoami' }), { code: 'invalid_params' })
})

test('the association is of one workspace, stays, and has neither its id nor its path in the key', async () => {
  const orca = plugin()
  await associated(orca)
  assert.match([...orca.storage.keys()].join(), /^workspace\.[0-9a-f]{64}$/)
  orca.focused = 'w2'
  assert.equal((await orca.view({})).association, null)
  orca.focused = 'w1'
  const view = await orca.view({})
  assert.deepEqual(view.association, { profile: 'demo', target: 'A/B#1' })
  assert.equal((await orca.associate({ ...of(view), profile: null })).association, null)
  assert.equal(orca.storage.size, 0)
})

test('what was decided while looking at another workspace is not kept for this one', async () => {
  const orca = plugin(), seen = await orca.view({})
  orca.focused = 'w2'
  assert.deepEqual(await orca.associate({ ...of(seen), profile: 'demo', target: 'A/B#1' }), { kind: 'stale' })
  assert.equal(orca.storage.size, 0)
})

test('PN-05: the last reading is given again while the context is the same, also after the panel closed, and never in another', async () => {
  const orca = plugin(), view = await associated(orca)
  await orca.ask({ ...of(view), read: 'context' })
  const again = await orca.view({ opening: true })
  assert.equal(again.generation, view.generation + 1)
  assert.equal(again.last.answer.result.value.target, 'A/B#1')
  orca.settings = { ...orca.settings, state: '/other' }
  assert.equal((await orca.view({})).last, null)
  orca.settings = { sawe: program }
  assert.equal((await orca.view({})).last, null) // back to the first one, which begins again
  assert.equal([...orca.storage.values()].length, 1) // nothing of the reading went to the disk
})

test('a refusal does not take the place of the last good reading', async () => {
  const orca = plugin(), view = await associated(orca)
  await orca.ask({ ...of(view), read: 'context' })
  const { last } = await orca.view({})
  writeFileSync(program, readFileSync(program, 'utf8').replace('"status":"ok"', '"status":"denied"'))
  assert.equal((await orca.ask({ ...of(view), read: 'context' })).answer.status, 'denied')
  writeFileSync(program, `#!/bin/sh\n${ECHO}\n`)
  assert.deepEqual((await orca.view({})).last, { ...last, fresh: false }) // kept, and to be asked again
})

test('a reading with a source missing does not take the place of a whole one, and is never fresh', () => {
  const whole = { now: { next_kind: 'action' }, sources: { orca: { status: 'read' } } }
  const part = { now: { next_kind: 'action' }, sources: { orca: { status: 'unavailable' } } }, none = { now: { next_kind: 'unavailable' }, sources: {} }
  const first = kept(null, 't1', whole)
  assert.deepEqual(first, { at: 't1', answer: { result: whole }, whole: true, fresh: true })
  for (const later of [part, none, null]) assert.deepEqual(kept(first, 't2', later), { ...first, fresh: false })
  assert.equal(kept(kept(first, 't2', none), 't3', whole).at, 't3')
  for (const nothing of [none, null]) assert.equal(kept(null, 't1', nothing), null)
  const only = kept(null, 't1', part)
  assert.deepEqual([only.whole, only.fresh, kept(only, 't2', part).at, kept(only, 't2', none).at], [false, false, 't2', 't1'])
})

test('PN-04: in A, B, A the answer of the first A is not of the second, and its process ended', async () => {
  for (const change of ['settings', 'profile', 'workspace', 'panel']) {
    rmSync(join(folder, 'started'), { force: true })
    const orca = plugin({ sawe: slow }), first = await associated(orca, `a-${change}`)
    const late = orca.ask({ ...of(first), read: 'context' })
    await started(1)
    const there = {
      settings: async () => (orca.settings = { sawe: slow, state: '/b' }, orca.changed(), orca.settings = { sawe: slow }, orca.changed()),
      profile: async () => (await associated(orca, 'b'), associated(orca, `a-${change}`)),
      workspace: async () => (orca.focused = 'w2', await orca.view({}), orca.focused = 'w1'),
      panel: async () => orca.view({ opening: true }),
    }
    await there[change]()
    const now = await orca.view({})
    assert.ok(now.generation > first.generation, change)
    assert.equal((await late).kind, 'stale', change)
    assert.equal(now.last, null)
    writeFileSync(join(folder, `go-a-${change}`), '')
    assert.equal((await orca.ask({ ...of(first), read: 'context' })).kind, 'stale', change)
    assert.equal((await orca.ask({ ...of(now), read: 'context' })).kind, 'answer', change)
  }
})

test('a context that changed with nobody to tell is seen when the answer comes', async () => {
  const orca = plugin({ sawe: slow }), view = await associated(orca, 'quiet')
  rmSync(join(folder, 'started'), { force: true })
  const late = orca.ask({ ...of(view), read: 'context' })
  await started(1)
  orca.focused = 'w2'
  writeFileSync(join(folder, 'go-quiet'), '')
  assert.deepEqual(await late, { kind: 'stale' })
})

test('PN-03: one query at a time, and one that the panel gave up ends', async () => {
  rmSync(join(folder, 'started'), { force: true })
  const orca = plugin({ sawe: slow }), view = await associated(orca, 'one'), closing = new AbortController()
  const first = orca.ask({ ...of(view), read: 'context' }, { signal: closing.signal })
  await started(1)
  assert.deepEqual(await orca.ask({ ...of(view), read: 'whoami' }), { kind: 'busy' })
  assert.equal(starts(), 1)
  closing.abort()
  assert.equal((await first).kind, 'cancelled')
  writeFileSync(join(folder, 'go-one'), '')
  assert.equal((await orca.ask({ ...of(view), read: 'whoami' })).kind, 'answer')
})

test('the epoch is of the worker: one that starts again takes nothing of the one before', async () => {
  const one = plugin(), two = plugin(), view = await associated(one)
  assert.deepEqual(await two.ask({ ...of(view), read: 'whoami' }), { kind: 'stale' })
})

test('the measure has no value, path or branch', async () => {
  process.env.SAWE_TEST_VALUE = 'segredo'
  const orca = plugin({ sawe: program, folders: '/segredo' }), found = await orca.environment()
  assert.ok(found.variables.includes('SAWE_TEST_VALUE'))
  assert.deepEqual([found.sawe, found.settings, found.workspace], [true, { sawe: true, folders: true, config: false, state: false }, { focused: true, matched: true, remote: false }])
  assert.doesNotMatch(JSON.stringify(found), /segredo|\//)
  assert.deepEqual(Object.keys(orca).filter((one) => typeof orca[one] === 'function').sort(), ['ask', 'associate', 'changed', 'environment', 'view']) // nothing goes round `ask`
  const wrong = plugin({ sawe: program, config: 'relativa' })
  assert.deepEqual([(await wrong.environment()).folders, (await wrong.view({})).folders], [false, null])
})

test('nothing in the plugin records, uses the network or reads HTML', () => {
  const root = new URL('../src/', import.meta.url)
  for (const name of readdirSync(root)) {
    const source = readFileSync(new URL(name, root), 'utf8')
    assert.doesNotMatch(source, /--mode|execute|(next|register|track|associate|reconcile)@1|sqlite|journal\.db/i, name)
    assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|document\.write|\bfetch\(|XMLHttpRequest|WebSocket|shell:\s*true|https?:/i, name)
  }
})
