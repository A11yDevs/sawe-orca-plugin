import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { after, test } from 'node:test'
import { kept } from '../src/flow.js'
import { about, of, orcaOf } from './orca.mjs'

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
  for (const until = Date.now() + 10_000; starts() < count; await wait(10)) assert.ok(Date.now() < until, 'it did not start')
}

const plugin = (settings = { sawe: program }) => orcaOf(settings)
async function associated(orca, profile = 'demo', target = 'A/B#1') {
  return orca.associate({ ...of(await orca.view({})), profile, target })
}

test('each reading becomes its query, with the profile and the work of the workspace', async () => {
  const orca = plugin(), view = await associated(orca, 'demo', ' A/B#1 ')
  assert.deepEqual(view.association, { profile: 'demo', target: 'A/B#1' })
  const asked = {}
  for (const read of ['whoami', 'doctor', 'status', 'context', 'operation']) { // `diagnose` has no profile, and is apart
    const found = await orca.ask({ ...about(view), read, ...(read === 'operation' ? { operation: 'op_1' } : {}) })
    assert.deepEqual([found.kind, found.answer.result.profile, of(found)], ['answer', 'demo', of(view)])
    asked[found.answer.capability] = found.answer.result.value
  }
  assert.deepEqual(asked, { 'host.whoami@1': {}, 'host.doctor@1': {}, 'workflow.status@1': {}, 'workflow.context@1': { target: 'A/B#1', compact: true }, 'workflow.operation@1': { operation: 'op_1' } })
})

test('the panel chooses no capability, consumer, profile or option', async () => {
  const orca = plugin(), view = await associated(orca)
  for (const more of [{}, { read: 'workflow.context@1' }, { read: 'constructor' }, { read: 'whoami', name: 'x' }, { read: 'whoami', consumer: 'coordinator' },
    { read: 'whoami', mode: 'x' }, { read: 'context', target: 'x' }, { read: 'context', operation: 'op_1' }, { read: 'whoami', operation: 'op_1' }, { read: 'whoami', profile: 'x' }, { read: 'operation' }, { read: 'operation', operation: 'a\nb' }]) {
    await assert.rejects(orca.ask({ ...about(view), ...more }), { code: 'invalid_params' }, JSON.stringify(more))
  }
  for (const more of [{ profile: '--mode' }, { profile: '' }, { profile: 'demo', target: 'a\nb' }, { profile: 'demo', other: 1 }]) {
    await assert.rejects(orca.associate({ ...of(view), ...more }), { code: 'invalid_params' }, JSON.stringify(more))
  }
  await assert.rejects(orca.view({ profile: 'x' }), { code: 'invalid_params' })
})

test('nothing is asked about a workspace of another machine, one that is not known, or without a profile', async () => {
  const orca = plugin({ sawe: slow })
  assert.equal((await orca.view({})).association, null)
  await assert.rejects(orca.ask({ ...about(await orca.view({})), read: 'whoami' }), { code: 'invalid_params' })
  for (const [id, remote] of [['far', true], ['nowhere', null]]) {
    orca.focused = id
    const view = await associated(orca)
    assert.equal(view.remote, remote)
    await assert.rejects(orca.ask({ ...about(view), read: 'whoami' }), { code: 'invalid_params' })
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
  await assert.rejects(orca.ask({ ...about(view), read: 'whoami' }), { code: 'invalid_params' })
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
  await orca.ask({ ...about(view), read: 'context' })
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
  await orca.ask({ ...about(view), read: 'context' })
  const { last } = await orca.view({})
  writeFileSync(program, readFileSync(program, 'utf8').replace('"status":"ok"', '"status":"denied"'))
  assert.equal((await orca.ask({ ...about(view), read: 'context' })).answer.status, 'denied')
  writeFileSync(program, `#!/bin/sh\n${ECHO}\n`)
  assert.deepEqual((await orca.view({})).last, last) // kept, and marked because a later one failed
  assert.ok(Date.parse((await orca.view({})).retry) > Date.now())
})

test('a reading with a source missing does not take the place of a whole one, and is then the one of before itself', () => {
  const whole = { now: { next_kind: 'action' }, sources: { orca: { status: 'read' } } }
  const part = { now: { next_kind: 'action' }, sources: { orca: { status: 'unavailable' } } }, none = { now: { next_kind: 'unavailable' }, sources: {} }
  const first = kept(null, 't1', whole)
  assert.deepEqual(first, { at: 't1', began: 't1', answer: { result: whole }, whole: true })
  for (const later of [part, none, null]) assert.equal(kept(first, 't2', later), first)
  assert.equal(kept(kept(first, 't2', none), 't3', whole).at, 't3')
  assert.deepEqual([kept(first, 't3', whole, 't2').at, kept(first, 't3', whole, 't2').began], ['t3', 't2'])
  for (const nothing of [none, null]) assert.equal(kept(null, 't1', nothing), null)
  const only = kept(null, 't1', part)
  assert.deepEqual([only.whole, kept(only, 't2', part).at, kept(only, 't2', none).at], [false, 't2', 't1'])
})

test('PN-04: in A, B, A the answer of the first A is not of the second if the preferences changed or the panel opened, and its process ended', async () => {
  for (const change of ['settings', 'panel']) {
    rmSync(join(folder, 'started'), { force: true })
    const orca = plugin({ sawe: slow }), first = await associated(orca, `a-${change}`)
    const late = orca.ask({ ...about(first), read: 'context' })
    await started(1)
    const there = {
      settings: async () => (orca.settings = { sawe: slow, state: '/b' }, orca.changed(), orca.settings = { sawe: slow }, orca.changed()),
      panel: async () => orca.view({ opening: true }),
    }
    await there[change]()
    const now = await orca.view({})
    assert.ok(now.generation > first.generation, change)
    assert.equal((await late).kind, 'stale', change)
    assert.equal(now.last, null)
    writeFileSync(join(folder, `go-a-${change}`), '')
    if (change === 'settings') assert.equal((await orca.ask({ ...about(first), read: 'context' })).kind, 'stale')
    assert.equal((await orca.ask({ ...about(now), read: 'context' })).kind, 'answer', change)
  }
})

test('§2.1: another workspace, profile or work does not end the reading, and its answer is only of its own context', async () => {
  for (const change of ['profile', 'workspace', 'quiet']) {
    rmSync(join(folder, 'started'), { force: true })
    const orca = plugin({ sawe: slow }), first = await associated(orca, `c-${change}`)
    const late = orca.ask({ ...about(first), read: 'context' })
    await started(1)
    if (change === 'profile') await associated(orca, 'b')
    else orca.focused = 'w2'
    if (change === 'workspace') await orca.view({}) // and in the other, nobody is told
    writeFileSync(join(folder, `go-c-${change}`), '')
    const found = await late, now = await orca.view({})
    assert.deepEqual([found.kind, found.context, found.generation > first.generation], ['answer', first.context, true], change)
    assert.notEqual(now.context, first.context)
    assert.equal(now.last, null, change)
    if (change === 'profile') await associated(orca, `c-${change}`)
    else orca.focused = 'w1'
    const back = await orca.view({})
    assert.deepEqual([back.context, back.last.at], [first.context, found.at], change)
  }
})

test('PN-03: one query at a time, and one that the panel gave up ends', async () => {
  rmSync(join(folder, 'started'), { force: true })
  const orca = plugin({ sawe: slow }), view = await associated(orca, 'one'), closing = new AbortController()
  const first = orca.ask({ ...about(view), read: 'context' }, { signal: closing.signal })
  await started(1)
  assert.deepEqual(await orca.ask({ ...about(view), read: 'whoami' }), { kind: 'busy' })
  assert.equal(starts(), 1)
  closing.abort()
  assert.equal((await first).kind, 'cancelled')
  writeFileSync(join(folder, 'go-one'), '')
  assert.equal((await orca.ask({ ...about(view), read: 'whoami' })).kind, 'answer')
})

test('the epoch is of the worker: one that starts again takes nothing of the one before', async () => {
  const one = plugin(), two = plugin(), view = await associated(one)
  assert.deepEqual(await two.ask({ ...about(view), read: 'whoami' }), { kind: 'stale' })
})

test('the measure has no value, path or branch', async () => {
  process.env.SAWE_TEST_VALUE = 'segredo'
  const orca = plugin({ sawe: program, folders: '/segredo' }), found = await orca.environment()
  assert.ok(found.variables.includes('SAWE_TEST_VALUE'))
  assert.deepEqual([found.sawe, found.settings, found.workspace], [true, { sawe: true, folders: true, config: false, state: false }, { focused: true, matched: true, remote: false }])
  assert.doesNotMatch(JSON.stringify(found), /segredo|\//)
  assert.deepEqual(Object.keys(orca).filter((one) => typeof orca[one] === 'function').sort(), ['agent', 'ask', 'associate', 'changed', 'environment', 'follow', 'followed', 'options', 'seen', 'view', 'work']) // nothing goes round `ask`
  const wrong = plugin({ sawe: program, config: 'relativa' })
  assert.deepEqual([(await wrong.environment()).folders, (await wrong.view({})).folders], [false, null])
})

test('nothing in the plugin records, uses the network or reads HTML', () => {
  const root = new URL('../src/', import.meta.url)
  for (const name of readdirSync(root)) {
    const source = readFileSync(new URL(name, root), 'utf8')
    assert.doesNotMatch(source, /--mode|execute|(next|register|track|associate|reconcile)@1|sqlite|journal\.db/i, name)
    assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|document\.write|\bfetch\(|XMLHttpRequest|WebSocket|shell:\s*true/i, name)
    assert.doesNotMatch(source, name === 'out.js' ? /http:|https:\/\/\w/i : /https?:/i, name) // that one says which addresses are not opened
  }
})

// A sawe with the profiles of `folder/installed`: each has a file with what is pending, or with a refusal. It writes down what it was asked.
const many = script('many', `
echo "$*" >> '${folder}/many.log'
if [ "$1" = --consumer ]; then
  [ -e '${folder}/hold' ] && { echo x >> '${folder}/started'; while [ -e '${folder}/hold' ]; do sleep 0.02; done; }
  printf '{"protocol":1,"capability":"%s","status":"blocked","reasons":[],"details":{"checks":[{"check":"profile:b","ok":true},{"check":"profile:a","ok":true},{"check":"profile:x","ok":false,"detail":"d"}]}}' "$3"
elif [ "$2" = a ]; then printf '{"protocol":1,"capability":"%s","status":"ok","result":{"pending":[{"target":"A/B#1"},{"target":"A/B#2"}]}}' "$5"
else printf '{"protocol":1,"capability":"%s","status":"error","error":{"code":"UNKNOWN_CAPABILITY"}}' "$5"; fi`)
const placed = script('placed', `
if [ "$1" = --consumer ]; then printf '{"protocol":1,"capability":"%s","status":"ok","result":{"checks":[{"check":"profile:a","ok":true}]}}' "$3"
else printf '{"protocol":1,"capability":"%s","status":"ok","result":{"pending":[{"target":"A/B#1","resource":"orca/worktree/local:/segredo"}]}}' "$5"; fi`)
const log = () => (existsSync(`${folder}/many.log`) ? readFileSync(`${folder}/many.log`, 'utf8').trimEnd().split('\n') : [])

test('D-P1-4 and D-P1-7: the worker finds the profiles and the works of the other workspaces, and only reads them', async () => {
  rmSync(`${folder}/many.log`, { force: true })
  const orca = plugin({ sawe: many })
  await associated(orca, 'a', 'A/B#1')
  const before = [...orca.storage]
  orca.focused = 'far'
  await associated(orca, 'a', 'LONGE/B#9') // of another machine: never offered
  orca.focused = 'w2'
  const view = await orca.view({}), found = await orca.options(of(view))
  assert.deepEqual([found.kind, of(found)], ['options', of(view)])
  assert.deepEqual(found.options.map((one) => [one.kind, one.profile, one.target, one.workspaces]), [
    ['associated', 'a', 'A/B#1', ['um']], ['pending', 'a', 'A/B#2', []], ['profile', 'a', null, []], ['profile', 'b', null, []]])
  assert.deepEqual(found.profiles.map((one) => [one.profile, one.codes]), [['a', []], ['b', ['UNKNOWN_CAPABILITY']]])
  assert.deepEqual(log(), ['--consumer panel host.diagnose@1 {}', ...['a', 'b'].map((one) => `--profile ${one} --consumer panel workflow.status@1 {}`)])
  // Nothing was associated, no context changed, and the other workspace has what it had.
  const now = await orca.view({})
  assert.deepEqual([of(now), now.association], [of(view), null])
  for (const [key, value] of before) assert.deepEqual(orca.storage.get(key), value)
  orca.workspaces = orca.workspaces.filter((one) => one.id !== 'w1') // removed: its work is not offered any more
  assert.ok(!(await orca.options(of(now))).options.some((one) => one.kind === 'associated'))
})

test('P1-03: coordinator, worker and back, with one click', async () => {
  const orca = plugin({ sawe: many })
  await associated(orca, 'a', 'A/B#1')
  orca.focused = 'w2'
  const view = await orca.view({})
  assert.deepEqual([view.name, view.association], ['x', null])
  const [first] = (await orca.options(of(view))).options
  assert.deepEqual((await orca.associate({ ...of(view), profile: first.profile, target: first.target })).association, { profile: 'a', target: 'A/B#1' })
  orca.focused = 'w1'
  assert.deepEqual((await orca.view({})).association, { profile: 'a', target: 'A/B#1' })
})

test('P1-16 and D-P1-6: what is pending in the folder of this workspace is the first option, and only a click associates it', async () => {
  const orca = plugin({ sawe: placed }), view = await orca.view({}), found = await orca.options(of(view))
  assert.deepEqual(found.options.map((one) => [one.kind, one.target]), [['here', 'A/B#1'], ['profile', null]])
  const now = await orca.view({})
  assert.deepEqual([now.association, orca.storage.size], [null, 0])
  assert.doesNotMatch(JSON.stringify([view, found, now]), /segredo/) // the page needs no path to offer it
  orca.focused = 'w2'
  assert.equal((await orca.options(of(await orca.view({})))).options[0].kind, 'pending')
  orca.focused = 'w1'
  const shown = await orca.view({})
  orca.workspaces[0].path = '/outra' // the same workspace in another folder is another context
  assert.deepEqual(await orca.associate({ ...of(shown), profile: 'a', target: 'A/B#1' }), { kind: 'stale' })
  assert.equal((await orca.options(of(await orca.view({})))).options[0].kind, 'pending')
})

test('P1-04: an association made with the 0.1.0 is valid as it is, and is offered; what is not one is of nobody', async () => {
  const orca = plugin({ sawe: many }), { createHash } = await import('node:crypto')
  const key = (id) => `workspace.${createHash('sha256').update(id).digest('hex')}`
  orca.storage.set(key('w1'), { profile: 'antigo', target: 'A/B#7' })
  assert.deepEqual((await orca.view({})).association, { profile: 'antigo', target: 'A/B#7' })
  orca.focused = 'w2'
  assert.deepEqual((await orca.options(of(await orca.view({})))).options[0], { kind: 'associated', profile: 'antigo', target: 'A/B#7', workspaces: ['um'] })
  for (const value of [{ profile: '--mode', target: 'A/B#7' }, { profile: 'a', target: null }, 'texto', { profile: 'a', target: 7 }]) {
    orca.storage.set(key('w1'), value)
    assert.notEqual((await orca.options(of(await orca.view({})))).options[0].kind, 'associated', JSON.stringify(value))
  }
})

test('at most fifty workspaces are looked at, and the answer says that there are more', async () => {
  const orca = plugin({ sawe: many })
  for (const [extra, more] of [[0, false], [1, true]]) {
    orca.workspaces = [{ id: 'w1', hostId: null }, ...Array.from({ length: 50 + extra }, (_, n) => ({ id: `n${n}`, hostId: null }))]
    orca.calls.length = 0
    const view = await orca.view({}), reads = orca.calls.filter((one) => one === 'storage.get').length
    assert.equal((await orca.options(of(view))).more, more)
    assert.ok(orca.calls.filter((one) => one === 'storage.get').length - reads <= 50 + 4) // and, twice, the one of this workspace and the list
  }
})

test('P1-09: the page tells no profile, path, query or workspace to the worker', async () => {
  rmSync(`${folder}/many.log`, { force: true })
  const orca = plugin({ sawe: many }), view = await orca.view({})
  for (const more of [{ profile: 'a' }, { profiles: ['a'] }, { path: '/x' }, { read: 'status' }, { workspace: 'w2' }]) {
    await assert.rejects(orca.options({ ...of(view), ...more }), { code: 'invalid_params' }, JSON.stringify(more))
    await assert.rejects(orca.ask({ ...about(view), read: 'diagnose', ...more, ...(more.read ? { profile: 'a' } : {}) }), { code: 'invalid_params' }, JSON.stringify(more))
  }
  orca.focused = 'far'
  await assert.rejects(orca.options(of(await orca.view({}))), { code: 'invalid_params' })
  assert.deepEqual(log(), [])
})

test('P1-07: another workspace, another preference or a closed panel ends the options under way; in A, B, A those of the first A are of nobody', async () => {
  for (const change of ['workspace', 'settings', 'panel', 'signal']) {
    for (const one of ['started', 'many.log']) rmSync(join(folder, one), { force: true })
    writeFileSync(join(folder, 'hold'), '')
    const orca = plugin({ sawe: many }), first = await orca.view({}), closing = new AbortController()
    const late = orca.options(of(first), { signal: closing.signal })
    await started(1)
    assert.deepEqual(await orca.options(of(first)), { kind: 'busy' })
    assert.deepEqual(await orca.ask({ ...about(first), read: 'diagnose' }), { kind: 'busy' })
    await {
      workspace: async () => (orca.focused = 'w2', await orca.view({}), orca.focused = 'w1', orca.view({})),
      settings: async () => (orca.settings = { sawe: many, state: '/b' }, orca.changed(), orca.settings = { sawe: many }, orca.changed()),
      panel: async () => orca.view({ opening: true }), signal: async () => closing.abort(),
    }[change]()
    assert.equal((await late).kind, change === 'signal' ? 'cancelled' : 'stale', change)
    assert.equal(log().length, 1, 'no profile is asked afterwards')
    rmSync(join(folder, 'hold'))
  }
})

test('P1-07: a cancellation also ends the reading of the other workspaces, and then sawe is not asked', async () => {
  rmSync(`${folder}/many.log`, { force: true })
  const orca = plugin({ sawe: many })
  orca.workspaces = Array.from({ length: 50 }, (_, n) => ({ id: n ? `n${n}` : 'w1', hostId: null }))
  const view = await orca.view({}), closing = new AbortController(), { length } = orca.calls
  const late = orca.options(of(view), { signal: closing.signal })
  const reads = () => orca.calls.slice(length).filter((one) => one === 'storage.get').length
  while (reads() < 5) await null
  closing.abort()
  assert.equal((await late).kind, 'cancelled')
  assert.ok(reads() < 10, String(reads()))
  assert.deepEqual(log(), [])
})

test('P1-08: what was shown in another generation is not recorded', async () => {
  const orca = plugin({ sawe: many }), shown = await orca.view({})
  await orca.options(of(shown))
  orca.focused = 'w2'
  await orca.view({})
  orca.focused = 'w1' // the same workspace again, and still not the same context
  assert.deepEqual(await orca.associate({ ...of(shown), profile: 'a', target: 'A/B#1' }), { kind: 'stale' })
  assert.equal(orca.storage.size, 0)
})

test('D-P1-2: the diagnosis of this machine is there without an association, in a workspace of another machine, and without one', async () => {
  const orca = plugin({ sawe: many })
  for (const focused of ['w1', 'far', null]) {
    orca.focused = focused
    const found = await orca.ask({ ...about(await orca.view({})), read: 'diagnose' })
    assert.deepEqual([found.kind, found.answer.capability, found.place.program], ['answer', 'host.diagnose@1', many])
  }
  orca.settings = { sawe: many, state: 'relativa' }
  assert.equal((await orca.ask({ ...about(await orca.view({})), read: 'diagnose' })).kind, 'misconfigured')
  orca.settings = { sawe: '/nothing/sawe', folders: folder }
  const view = await orca.view({}), found = await orca.ask({ ...about(view), read: 'diagnose' })
  assert.deepEqual([view.program, found.kind, found.place.given, found.place.others.length], [false, 'absent', '/nothing/sawe', 1]) // DG-02
})
