// P2-b: the works that a person follows. The worker, the waits and the situations are the real ones; the page itself is in test/browser.mjs.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { brief, coverage, groupOf, GROUPS, isNothing, ordered, stateOf, STATES, toRead } from '../src/list.js'
import { watch } from '../src/signals.js'
import { covered, GROUP, inShort } from '../src/told.js'
import { of, orcaOf } from './orca.mjs'
import { clock, machine, panel } from './session.mjs'

const MINUTE = 60_000
const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8'))
let sawe, orca

/** Workspaces w1, w2…, each with a work of its number, and the first `followed` of them in the list. */
async function desk(count, followed = count) {
  orca = orcaOf({ sawe: sawe.program })
  orca.workspaces = Array.from({ length: count }, (_, n) => ({ id: `w${n + 1}`, name: `n${n + 1}`, path: `/w${n + 1}`, hostId: 'local' }))
  for (const { id } of orca.workspaces) {
    orca.focused = id
    await orca.associate({ ...of(await orca.view({})), profile: 'demo', target: `A/B#${id.slice(1)}` })
  }
  const page = panel(orca)
  await page.follow(...orca.workspaces.slice(0, followed).map(({ id }) => id))
  orca.focused = 'w1'
  return page
}
const work = (page, number) => page.list().works.find(({ target }) => target === `A/B#${number}`)
const asked = () => sawe.asked().map((one) => Number(one.split(' ')[1]))
const words = (one, more, now) => inShort(one, more, now).map(({ text }) => text).join('\n')

beforeEach(() => {
  sawe = machine()
  clock.start()
})
afterEach(() => {
  clock.stop()
  sawe.end()
})

test('D-P2-8: a person puts up to twelve works in the list and takes them away, and only profile and work go to the disk', async () => {
  const page = await desk(13, 0)
  const ids = orca.workspaces.map(({ id }) => id)
  assert.deepEqual(await page.follow(...ids), [...Array(12).fill('followed'), 'many'])
  assert.ok(orca.storage.get('followed').every((one) => Object.keys(one).join() === 'profile,target'))
  assert.deepEqual(await page.follow('w1'), ['followed']) // it is there already, and there is no other
  const { epoch, context } = await orca.view({})
  await page.openList()
  assert.equal(page.list().works.length, 12)
  assert.deepEqual(orca.storage.get('followed')[1], { profile: 'demo', target: 'A/B#2' })
  assert.doesNotMatch(JSON.stringify([...orca.storage]), /next_kind|action|began/)
  assert.ok(orca.storage.get('followed').every((one) => Object.keys(one).join() === 'profile,target'))
  await orca.follow({ epoch, context, on: false })
  assert.equal((await orca.followed({})).works.some(({ target }) => target === 'A/B#1'), false)
  assert.deepEqual(await orca.follow({ epoch: 'another', context, on: true }), { kind: 'stale' })
  await assert.rejects(orca.follow({ epoch, context, on: true, target: 'X/Y#1' }))
})

test('D-P2-8: two that are put at once are both there, and what is not a work on the disk is left out', async () => {
  await desk(2, 0)
  const found = []
  for (const id of ['w1', 'w2']) {
    orca.focused = id
    found.push(await orca.view({}))
  }
  orca.slow = true
  await Promise.all(found.map(({ epoch, context }) => orca.follow({ epoch, context, on: true })))
  assert.equal(orca.storage.get('followed').length, 2)
  orca.storage.set('followed', [{ profile: '../x', target: 'A/B#1' }, null, { profile: 'demo', target: 'A/B#2' }, { profile: 'demo', target: 'A/B#2' }, { profile: 'demo' }])
  assert.deepEqual((await orca.followed({})).works.map(({ target }) => target), ['A/B#2'])
  orca.storage.set('followed', 'x')
  assert.deepEqual((await orca.followed({})).works, [])
})

test('P2-03 and D-P2-12: opening reads the unread and then the old ones, two at a time, and not the ones of now', async () => {
  const page = await desk(12)
  for (const n of [1, 2, 3]) await orca.view(void (orca.focused = `w${n}`)).then((view) => orca.ask({ epoch: view.epoch, generation: view.generation, context: view.context, read: 'context' }))
  mock.timers.tick(6 * MINUTE)
  const view = await orca.view(void (orca.focused = 'w4'))
  await orca.ask({ epoch: view.epoch, generation: view.generation, context: view.context, read: 'context' })
  sawe.clear()
  for (const n of [5, 6]) sawe.put(`hold-${n}`)
  const all = page.openList()
  await page.until(() => asked().length === 2)
  for (const n of [5, 6]) sawe.take(`hold-${n}`)
  await all
  // Two go side by side: the last unread one and the first old one may begin in either order.
  assert.deepEqual([...asked()].sort((a, b) => a - b), [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12])
  assert.ok(asked().slice(0, 7).every((n) => n >= 5), String(asked())) // never read
  assert.ok(asked().slice(9).every((n) => n <= 3), String(asked())) // old
  assert.equal(sawe.most(), 2)
  assert.equal(covered(page.list().works), 'Lidos agora 12 de 12. Velhos: 0. Não lidos: 0.')
  sawe.clear()
  await page.openList()
  assert.equal(sawe.log().length, 0) // going through the list asks nothing
  await page.openList(true) // the button reads all of them
  assert.equal(asked().length, 12)
  assert.ok(sawe.most() <= 2)
})

test('D-P2-12: the person stops it: what had begun ends and is kept, and nothing else begins', async () => {
  const page = await desk(6)
  for (let n = 1; n <= 6; n += 1) sawe.put(`hold-${n}`)
  const all = page.openList()
  await page.until(() => asked().length === 2)
  page.halt()
  await new Promise(setImmediate)
  assert.equal(page.list().works.filter((one) => page.watching.reading(page.keyOfWork(one))).length, 2) // the others do not wait any more
  for (let n = 1; n <= 6; n += 1) sawe.take(`hold-${n}`)
  await all
  await page.pass(20 * MINUTE, 5000)
  assert.equal(asked().length, 2)
  assert.match(covered(page.list().works), /^Lidos agora 0 de 6\. Velhos: 2\. Não lidos: 4\.$/)
})

test('D-P2-12: stopped between the recognition and the reading, the reading does not begin', async () => {
  const page = await desk(1), { ask } = orca
  orca.ask = async (input, more) => {
    const found = await ask(input, more)
    if (input.read === 'whoami') page.halt()
    return found
  }
  await page.openList()
  assert.deepEqual([sawe.log().length, asked().length], [2, 0])
})

test('R13-03: stopped while one waits for its next try and another for its minute, nothing begins', async () => {
  const page = await desk(3)
  sawe.put('fail-1')
  await page.openList()
  await page.openList() // now the first has the time of its next try
  orca.agent('w2', 'done')
  await page.pass(3000)
  sawe.take('fail-1')
  sawe.clear()
  page.halt()
  await page.pass(20 * MINUTE, 5000)
  assert.deepEqual(asked(), [])
})

test('R13-04: one that was read just now and then failed is read at the end of its wait when the list opens, and not if the person left', async () => {
  for (const leaves of [false, true]) {
    sawe.clear()
    const page = await desk(2)
    await page.openList()
    sawe.put('fail-1')
    await page.openList(true)
    sawe.take('fail-1')
    sawe.clear()
    mock.timers.tick(10_000)
    await page.openList()
    const one = work(page, 1)
    assert.equal(page.watching.later(page.keyOfWork(one)), one.retry)
    orca.agent('w1', 'working')
    page.watching.signal(false, page.keyOfWork(one)) // another signal does not take that time away
    await page.pass(5000)
    assert.equal(page.watching.later(page.keyOfWork(one)), one.retry)
    assert.deepEqual(asked(), [])
    if (leaves) await page.leaveList()
    sawe.clear()
    await page.pass(50_000, 5000)
    assert.deepEqual(asked(), leaves ? [] : [1])
    page.close()
  }
})

test('R13-01: what another panel interrupts when it opens goes back to the line once, and the second time the list says it', async () => {
  for (const times of [1, 2]) {
    sawe.clear()
    const page = await desk(4)
    for (let n = 1; n <= 4; n += 1) sawe.put(`hold-${n}`)
    const reading = page.openList(), others = []
    let count = 0
    for (let n = 0; n < times; n += 1) {
      await page.until(() => asked().length === count + 2)
      count = asked().length
      const other = panel(orca)
      others.push(other)
      await other.request('view', { opening: true })
      if (n + 1 < times) for (const one of asked().slice(-2)) assert.ok(one)
    }
    for (let n = 1; n <= 4; n += 1) sawe.take(`hold-${n}`)
    await reading
    const { works } = page.list(), cut = works.filter((one) => page.watching.cut(page.keyOfWork(one)))
    assert.ok(works.filter(({ last }) => !last).length === cut.length, String(times))
    if (times === 1) assert.equal(covered(works), 'Lidos agora 4 de 4. Velhos: 0. Não lidos: 0.')
    for (const one of cut) assert.match(words(one, { cut: true }), /interrompida duas vezes/)
    page.close()
  }
})

test('R13-01: interrupted twice, it is told and not asked a third time; stopped or closed, it does not go back', async () => {
  for (const [name, then, count] of [['twice', async () => {}, 2], ['stopped', async (page) => page.halt(), 1], ['closed', async (page) => page.close(), 1]]) {
    sawe.clear()
    sawe.put('hold-1')
    const page = await desk(1), reading = page.openList()
    await page.until(() => asked().length === 1)
    await then(page)
    await orca.view({ opening: true })
    if (count === 2) {
      await page.until(() => asked().length === 2)
      await orca.view({ opening: true })
    }
    sawe.take('hold-1')
    await reading.catch(() => {})
    await page.pass(5 * MINUTE, 5000)
    assert.equal(asked().length, count, name)
    assert.equal(page.watching.cut(page.keyOfWork(work(page, 1))), name === 'twice', name)
    page.close()
    await new Promise(setImmediate)
  }
})

test('D-P2-12: stopped while the others still look at what there is, none of them begins nor is set for later', async () => {
  const retry = new Date(Date.now() + MINUTE).toISOString(), looks = [], read = []
  const works = { a: null, b: null, c: retry }
  const watching = watch({
    inSight: (key) => (key === undefined ? null : { key, context: key, last: null, retry: works[key] }),
    look: () => new Promise((resolve) => looks.push(resolve)), read: async (one) => { read.push(one.key) } })
  const all = Promise.all(Object.keys(works).map((key) => watching.settle(key)))
  looks[0]()
  await new Promise(setImmediate)
  assert.deepEqual(read, ['a'])
  watching.halt()
  for (const run of looks) run()
  await all
  for (let n = 0; n < 120; n += 1) { mock.timers.tick(1000); await new Promise(setImmediate) }
  assert.deepEqual([read, watching.later('c')], [['a'], null])
  watching.stop()
})

test('a signal that comes before another panel interrupts the reading is answered by the one that goes back to the line', async () => {
  for (const cuts of [1, 0]) {
    let last = null, count = 0
    const ends = [], watching = watch({
      inSight: () => ({ key: 'k', context: 'c', last, retry: null }), look: async () => {},
      read: async () => {
        const began = new Date().toISOString(), cut = (count += 1) <= cuts
        await new Promise((resolve) => ends.push(resolve))
        if (!cut) last = { at: new Date().toISOString(), began }
        return Object.assign(async () => {}, { cut })
      } })
    const step = async () => { mock.timers.tick(3000); for (let n = 0; n < 5; n += 1) await new Promise(setImmediate) }
    watching.ask(true, 'k')
    await step()
    watching.signal(true, 'k')
    for (let n = 0; n < 60; n += 1) { await step(); ends.shift()?.() }
    assert.equal(count, 2, String(cuts)) // the one under way, and one after the signal
    watching.stop()
  }
})

test('R13-01: while the list looks again after an interruption, stopping it takes the second try away, and a signal does not add another', async () => {
  for (const [name, then, count] of [['nothing', () => {}, 2], ['stopped', (one) => one.halt(), 1], ['a signal', (one) => one.signal(true, 'k'), 2]]) {
    let last = null, asks = 0, look = null
    const watching = watch({
      inSight: () => ({ key: 'k', context: 'c', last, retry: null }), look: async () => {},
      read: async () => {
        const began = new Date().toISOString(), cut = (asks += 1) === 1
        if (!cut) last = { at: new Date().toISOString(), began }
        return Object.assign(() => (cut ? new Promise((resolve) => { look = resolve }) : undefined), { cut })
      } })
    const reading = watching.ask(true, 'k')
    while (!look) await new Promise(setImmediate)
    mock.timers.tick(1000)
    then(watching)
    mock.timers.tick(1000)
    look()
    await reading
    for (let n = 0; n < 200; n += 1) { mock.timers.tick(1000); await new Promise(setImmediate) }
    assert.equal(asks, count, name)
    watching.stop()
  }
})

test('stopping the list does not cancel the reading of the work that was in sight', async () => {
  const page = await desk(3, 2)
  orca.focused = 'w3'
  await page.open()
  sawe.put('hold-3')
  mock.timers.tick(2000)
  await page.until(() => asked().length === 1)
  const list = page.openList()
  await page.until(() => asked().length === 2)
  page.halt()
  sawe.take('hold-3')
  await list
  await page.rest()
  orca.focused = 'w3'
  assert.equal((await orca.view({})).last.answer.result.asked.target, 'A/B#3')
})

test('P2-04: nothing of the list begins after the panel closed', async () => {
  const page = await desk(6)
  for (let n = 1; n <= 6; n += 1) sawe.put(`hold-${n}`)
  page.openList().catch(() => {})
  await page.until(() => asked().length === 2)
  orca.agent('w5', 'done')
  page.close()
  for (let n = 1; n <= 6; n += 1) sawe.take(`hold-${n}`)
  await page.pass(20 * MINUTE, 5000)
  assert.equal(asked().length, 2)
})

test('P2-05 and D-P2-6: one that fails delays and hides no other, keeps its old reading, and waits alone', async () => {
  const page = await desk(4)
  await page.openList()
  mock.timers.tick(6 * MINUTE)
  sawe.put('fail-2')
  sawe.put('hold-3')
  sawe.clear()
  const all = page.openList()
  await page.until(() => asked().length === 4) // 3 does not end, and the others go on
  sawe.take('hold-3')
  await all
  const one = work(page, 2)
  assert.deepEqual([one.brief.kind, stateOf(one), one.wrong.id], ['action', 'old', 'E-09'])
  assert.match(words(one), /Recomendação[^]*Leitura velha[^]*A última consulta não serviu[^]*REQUEST_FAILED[^]*volta a consultar|tentará/)
  assert.equal(covered(page.list().works), 'Lidos agora 3 de 4. Velhos: 1. Não lidos: 0.')
  // Opened again while it waits: it is skipped, the list says when, and it is tried then. The others have no wait.
  sawe.clear()
  await page.openList()
  assert.deepEqual(asked(), [])
  const key = page.keyOfWork(one)
  assert.equal(page.watching.later(key), one.retry)
  assert.match(words(one, { later: one.retry }), /O painel tentará de novo às/)
  for (const n of [1, 3, 4]) assert.equal(page.watching.later(page.keyOfWork(work(page, n))), null)
  sawe.take('fail-2')
  await page.pass(MINUTE + 2000)
  assert.deepEqual(asked(), [2])
  assert.equal(work(page, 2).wrong, null)
  // And the button does not wait.
  sawe.put('fail-2')
  await page.openList(true)
  sawe.clear()
  await page.openList(true)
  assert.ok(asked().includes(2))
})

test('D-P2-12 and D-P2-14: with the list open, an agent that stops makes only its work be read, and the others keep their waits', async () => {
  const page = await desk(4)
  await page.openList()
  sawe.clear()
  mock.timers.tick(30_000)
  for (let n = 0; n < 10; n += 1) orca.agent('w3', 'done')
  orca.agent('w2', 'working')
  await page.pass(20_000)
  assert.deepEqual(asked(), []) // less than a minute
  await page.pass(3 * MINUTE)
  assert.deepEqual(asked(), [3])
})

test('D-P2-14: an agent of a followed work that stops with the list closed asks nothing then, and is attended to when the list opens', async () => {
  const page = await desk(3, 2)
  await page.openList()
  orca.focused = 'w3'
  await page.leaveList()
  await page.pass(3000)
  sawe.clear()
  mock.timers.tick(2 * MINUTE)
  orca.agent('w2', 'done')
  await page.pass(2 * MINUTE)
  assert.deepEqual(asked(), [])
  assert.equal(coverage((await orca.followed({})).works).old, 0) // it is not old: only the agent asks for it
  await page.openList()
  assert.deepEqual(asked(), [2])
  await page.openList()
  await page.pass(3 * MINUTE)
  assert.deepEqual(asked(), [2])
})

test('no followed work leaves the memory because of the one in sight: they are thirteen, and without a list twelve', async () => {
  const page = await desk(14, 12)
  await page.openList()
  for (const id of ['w13', 'w14']) {
    orca.focused = id
    const view = await orca.view({})
    await orca.ask({ epoch: view.epoch, generation: view.generation, context: view.context, read: 'context' })
    const { works } = await orca.followed({})
    assert.ok(works.every(({ last }) => last), id)
    assert.ok((await orca.view({})).last, id)
  }
  // Nor are they more than thirteen: the one that was in sight before went as soon as the other came.
  orca.focused = 'w13'
  const before = await orca.view({})
  assert.equal(before.last, null)
  orca.focused = 'w14'
  await orca.view({}) // one look, and no more
  orca.focused = 'w13'
  assert.notEqual((await orca.view({})).context, before.context)
})

test('D-P2-1: twelve in memory, and thirteen only with twelve in the list and another in sight, whatever the person goes through', async () => {
  const page = await desk(16, 12), ids = new Map()
  const { epoch } = await orca.view({})
  const go = async (n) => {
    orca.focused = n ? `w${n}` : null
    const { context } = await orca.view({})
    if (context) ids.set(context, n)
  }
  const kept = async () => {
    const found = []
    for (const [context, n] of ids) if ((await orca.work({ epoch, context })).kind !== 'stale') found.push(n)
    return found.length
  }
  for (let n = 1; n <= 12; n += 1) await go(n)
  for (const n of [13, 14, 15, 13, 16, 14, 1, 15]) {
    await go(n)
    assert.equal(await kept(), n > 12 ? 13 : 12, String(n))
  }
  await go(null) // no workspace
  assert.equal(await kept(), 12)
  await go(15)
  const one = (await orca.followed({})).works[3]
  await orca.follow({ epoch, context: one.context, on: false })
  assert.equal(await kept(), 12)
  for (const n of [16, 14, 13]) {
    await go(n)
    assert.equal(await kept(), 12, String(n))
  }
  assert.equal((await orca.followed({})).works.length, 11)
  page.close()
})

test('D-P2-13: another state folder empties the list of what was read, and its works are read there', async () => {
  const page = await desk(2)
  await page.openList()
  orca.settings = { sawe: sawe.program, state: '/outra' }
  assert.ok((await orca.followed({})).works.every(({ last, brief: told }) => last === null && told === null))
  orca.settings = { sawe: sawe.program, state: 'relativa' }
  const { works, count, folders } = await orca.followed({})
  assert.deepEqual([works, count, folders], [[], 2, null])
})

test('a work of the list is read whole by its context, in any workspace, and one that is gone is stale', async () => {
  const page = await desk(3, 2)
  await page.openList()
  orca.focused = null // D-P2-15: with no workspace at all
  const { epoch } = page.list(), { context } = work(page, 2), view = await orca.work({ epoch, context })
  assert.deepEqual([view.association.target, view.last.answer.result.asked.target, view.listed, view.followed], ['A/B#2', 'A/B#2', true, true])
  assert.equal((await orca.followed({})).works.length, 2)
  assert.deepEqual(await orca.work({ epoch, context: 'c999' }), { kind: 'stale' })
  assert.deepEqual(await orca.work({ epoch: 'x', context }), { kind: 'stale' })
})

const T = Date.parse('2026-01-01T12:00:00Z')
const item = (kind, more = {}, last = {}) => ({ profile: 'p', target: `A/B#${kind}`, retry: null, wrong: null, last: { at: new Date(T).toISOString(), began: '', whole: true, ...last },
  brief: { next: 'merged', kind, why: null, impediments: 0, operations: 0, uncertain: 0, unproven: 0, decisions: [], journal: true, unread: [], issue: null, ...more } })
const unread = { profile: 'p', target: 'A/B#0', brief: null, last: null, wrong: null, retry: null }

test('P2-06: nothing is said to be pending only if all were read, whole and now, and ended with nothing left', () => {
  const done = item('terminal')
  assert.match(covered([done, done], T), /Lidos agora 2 de 2\. Velhos: 0\. Não lidos: 0\. Nada pendente no que o SAWE leu destes 2 trabalhos\.$/)
  for (const [name, one, now] of [['unread', unread], ['old', item('terminal', {}, { at: new Date(T - 6 * MINUTE).toISOString() })], ['failed after', { ...done, wrong: { id: 'E-03', codes: [] } }],
    ['partial', item('terminal', {}, { whole: false })], ['a recommendation', item('action')], ['a decision', item('terminal', { decisions: ['cleanup'] })], ['decisions not told', item('terminal', { decisions: null })],
    ['an operation', item('terminal', { operations: 1 })], ['an uncertain one', item('terminal', { uncertain: 1 })], ['one without a proof', item('terminal', { unproven: 1 })], ['operations unknown', item('terminal', { operations: null })], ['an impediment', item('terminal', { impediments: 1 })], ['impediments not told', item('terminal', { impediments: null })], ['an open issue', item('terminal', { issue: '3' })], ['time went by', done, T + 6 * MINUTE]]) {
    assert.doesNotMatch(covered([done, one], now ?? T), /pendente/i, name)
    assert.equal(isNothing([done, one], now ?? T), false, name)
  }
  assert.equal(isNothing([], T), false)
})

test('D-P2-10: the three numbers add up to all the works, and a partial one is told apart', () => {
  const works = [unread, item('action'), item('action', {}, { whole: false }), { ...item('action'), wrong: { id: 'E-11', codes: [] } }, item('action', {}, { at: new Date(T - 6 * MINUTE).toISOString() })]
  assert.equal(covered(works, T), 'Lidos agora 2 de 5. Velhos: 2. Não lidos: 1. Lidos em parte: 1.')
})

test('D-P2-11: the order is by what was received, a new kind goes with the unknown, and no work changes place in its group', () => {
  const works = ['terminal', 'nova', 'waiting', 'pending_stage', 'action', 'reconciliation', 'unknown'].map((kind) => item(kind))
  works.push(unread, { ...item('waiting', { decisions: ['merge'] }), target: 'A/B#9' })
  assert.deepEqual(ordered(works).map(({ target }) => target.split('#')[1]), ['reconciliation', '9', 'action', 'pending_stage', 'waiting', 'nova', 'unknown', '0', 'terminal'])
  assert.deepEqual(Object.keys(GROUP), GROUPS)
  assert.equal(groupOf(item('constructor')), 'unknown')
  // The word of the filter is in the item, but for what nobody knows.
  for (const one of works.filter((other) => groupOf(other) !== 'unknown')) assert.match(words(one, {}, T), new RegExp(GROUP[groupOf(one)]))
  assert.match(words(item('nova'), {}, T), /do tipo nova/)
})

test('toRead: the unread before the old, and those of which an agent stopped after', () => {
  const now = item('action'), old = item('action', {}, { at: new Date(T - 6 * MINUTE).toISOString() })
  assert.deepEqual(toRead([now, old, unread], () => false, T), [unread, old])
  assert.deepEqual(toRead([now, old, unread], () => true, T), [unread, old, now])
})

test('P2-13: an operation counts as what its state says, and one that was superseded as nothing', () => {
  const { result } = recorded('superseded'), counts = (one) => { const { operations, uncertain, unproven } = brief(one); return [operations, uncertain, unproven] }
  assert.deepEqual(result.operations.items.map((one) => [one.recorded_state, Boolean(one.superseded_by)]), [['worker_completed', true], ['committed', false]])
  assert.deepEqual(counts(result), [0, 0, 0])
  assert.deepEqual(counts(recorded('not-superseded').result), [0, 0, 1])
  // The recorded answer, with the operation that was not superseded in each state.
  const [superseded, one] = result.operations.items, of = (...states) => ({ ...result, operations: { ...result.operations, items: [superseded, ...states.map((state) => ({ ...one, recorded_state: state }))] } })
  const expected = { intended: [1, 0, 0], submitted: [1, 0, 0], uncertain: [0, 1, 0], worker_completed: [0, 0, 1], committed: [0, 0, 0], failed: [0, 0, 0], not_committed: [0, 0, 0], abandoned: [0, 0, 0] }
  assert.deepEqual(Object.keys(expected).sort(), Object.values(STATES).flat().sort())
  for (const [state, numbers] of Object.entries(expected)) assert.deepEqual(counts(of(state)), numbers, state)
  const all = of(...Object.keys(expected))
  assert.deepEqual(counts(all), [2, 1, 1])
  assert.match(words({ ...item('action'), brief: brief(all) }, {}, T), /Operações em andamento: 2\. De resultado incerto: 1\. Terminadas sem prova do efeito: 1\./)
  assert.deepEqual(counts(of('submitted', 'novo')), [null, null, null])
  for (const not of [null, '', undefined]) assert.deepEqual(counts({ ...result, operations: { ...result.operations, items: [{ ...superseded, superseded_by: not }] } }), [0, 0, 1])
  // Only what is left of the operations keeps a work that ended from having nothing pending.
  const ended = (state) => covered([{ ...item('terminal'), brief: { ...item('terminal').brief, ...Object.fromEntries(Object.entries(brief(of(state))).filter(([name]) => ['operations', 'uncertain', 'unproven'].includes(name))) } }], T)
  for (const state of [...Object.keys(expected), 'novo']) assert.equal(/Nada pendente/.test(ended(state)), STATES.ended.includes(state), state)
})

test('D-P2-9: of the answers of SAWE, what is told and what is not known', () => {
  const findings = brief(recorded('findings').result)
  assert.deepEqual([findings.kind, findings.operations, findings.decisions, findings.unread], ['action', null, ['follow_up'], []]) // that installation has no journal
  const pending = recorded('pending').result
  assert.equal(brief(pending).operations, 1)
  const [one] = pending.operations.items, of = (...states) => brief({ ...pending, operations: { status: 'recorded', items: states.map((state) => ({ ...one, recorded_state: state })) } }).operations
  assert.deepEqual([of('submitted', 'committed'), of('failed'), of('submitted', 'novo')], [1, 0, null])
  assert.deepEqual(brief(recorded('orca-unread').result).unread.map(([name]) => name), ['orca'])
  const none = brief({ now: { next_kind: 'terminal' }, work: { issue: { state: 'OPEN', number: 7 } } })
  assert.deepEqual([none.impediments, none.operations, none.decisions, none.issue], [null, null, null, '7'])
  // Without a journal, an empty list of operations says nothing, as in the whole work.
  const apart = brief({ ...recorded('findings').result, now: { next_kind: 'terminal', impediments: {} }, decisions: [], sources: { journal: { status: 'read', why: 'there is no journal yet' } } })
  assert.deepEqual([apart.operations, apart.journal], [null, false])
  assert.match(words({ ...item('terminal'), brief: apart }, {}, T), /Operações em andamento: não se sabe[^]*Não há journal nesta pasta de estado/)
  assert.equal(isNothing([{ ...item('terminal'), brief: apart }], T), false)
  const told = words({ ...item('terminal'), brief: none }, {}, T)
  assert.match(told, /A issue #7 continua aberta/)
  assert.match(told, /Impedimentos: não se sabe\. Decisões de uma pessoa: não se sabe\.\nOperações em andamento: não se sabe\. De resultado incerto: não se sabe\. Terminadas sem prova do efeito: não se sabe\./)
  assert.equal(JSON.stringify(brief({ now: { next: 'x'.repeat(3) }, findings: { items: ['segredo'] } })).includes('segredo'), false)
})

test('§4: an hour with the list open, twelve works and forty signals, and with one agent that stops every 20 s, under five hundred calls', async (t) => {
  const cost = Math.max(...Object.values(recorded('calls')))
  for (const [name, count, every, which] of [['forty agents, each of another work', 40, 90_000, (n) => `w${(n % 12) + 1}`], ['one agent every 20 s', 180, 20_000, () => 'w1']]) {
    sawe.clear()
    const page = await desk(12)
    await page.openList()
    for (let n = 1; n <= count; n += 1) {
      orca.agent(which(n), 'done')
      await page.pass(every, every === 90_000 ? 3000 : 1000)
    }
    const read = asked().length
    t.diagnostic(`${name}: ${read} readings, ${read * cost} calls`)
    assert.ok(read >= 50 && read * cost <= 500, name)
    page.close()
  }
})
