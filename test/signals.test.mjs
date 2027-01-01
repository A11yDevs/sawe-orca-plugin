// P2: what is kept of each work, and when it is asked again. The worker, the signals and the situations are the real ones.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { due, waits } from '../src/flow.js'
import { inTurns, line, MOST, watch } from '../src/signals.js'
import { age, saved, signals, waiting } from '../src/told.js'
import { about, of, orcaOf } from './orca.mjs'
import { clock, machine, panel } from './session.mjs'

const MINUTE = 60_000
let sawe, orca
const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8'))
const work = (profile, number) => ({ profile, target: `A/B#${number}` })

/** Workspaces w1, w2…, each with its work. */
async function desk(works, more, how) {
  orca = orcaOf({ sawe: sawe.program }, more)
  orca.workspaces = [...works.map((_, n) => ({ id: `w${n + 1}`, name: `n${n + 1}`, path: `/w${n + 1}`, hostId: 'local' })), { id: 'far', name: 'longe', path: '/far', hostId: 'ssh:h' }, { id: 'none', name: 'nada', path: '/none', hostId: null }]
  for (const [n, one] of works.entries()) {
    orca.focused = `w${n + 1}`
    await orca.associate({ ...of(await orca.view({})), ...one })
  }
  orca.focused = 'w1'
  return panel(orca, how)
}
const target = (view) => view.last?.answer.result.asked.target

beforeEach(() => {
  sawe = machine()
  clock.start()
})
afterEach(() => {
  clock.stop()
  sawe.end()
})

test('P2-01: A, B, A shows the reading of A, with its time, and a late answer of B is only of B', async () => {
  const page = await desk([work('demo', 1), work('demo', 2)])
  await page.open()
  await page.pass(3000)
  const { at } = page.view().last
  assert.equal(target(page.view()), 'A/B#1')
  sawe.put('hold-2')
  await page.go('w2')
  assert.equal(page.view().last, null) // nothing of A is in B
  mock.timers.tick(2000)
  await page.until(() => sawe.asked().length === 2)
  await page.go('w1') // B goes on
  assert.deepEqual([target(page.view()), page.view().last.at], ['A/B#1', at])
  mock.timers.tick(61_000)
  assert.match(age(page.view().last.at).text, /^Lido há 1 min, às /)
  sawe.take('hold-2')
  await page.until(() => sawe.log().some((one) => one.startsWith('end') && one.endsWith('context@1 2')))
  await page.rest()
  await page.look()
  assert.equal(target(page.view()), 'A/B#1')
  await page.go('w2')
  assert.equal(target(page.view()), 'A/B#2')
  assert.equal([...orca.storage.values()].length, 2) // and nothing of it went to the disk
  assert.doesNotMatch(JSON.stringify([...orca.storage.values()]), /next_kind/)
})

test('D-P2-1: two workspaces with the same work are one context, and the reading of one serves the other', async () => {
  const page = await desk([work('demo', 1), work('demo', 1)])
  await page.open()
  await page.pass(3000)
  const { context, last } = page.view()
  await page.go('w2')
  assert.deepEqual([page.view().context, page.view().last, page.view().name], [context, last, 'x'])
  await page.pass(5000)
  assert.equal(sawe.asked().length, 1)
})

test('D-P2-1: twelve readings are kept, and the one used longest ago goes', async () => {
  const page = await desk(Array.from({ length: 13 }, (_, n) => work('demo', n + 1)))
  await page.open()
  for (let n = 1; n <= 12; n += 1) {
    await page.go(`w${n}`)
    await page.pass(3000)
  }
  await page.go('w1') // used again: now the oldest is the second
  assert.equal(target(page.view()), 'A/B#1')
  await page.go('w13')
  await page.pass(3000)
  for (const [n, kept] of [[1, true], [3, true], [12, true], [2, false]]) {
    await page.go(`w${n}`)
    assert.equal(page.view().last !== null, kept, String(n))
  }
})

test('P2-02: the same work in two profiles, or in two environments, is not the same context', async () => {
  const page = await desk([work('um', 1), work('dois', 1)])
  await page.open()
  await page.pass(3000)
  await page.go('w2')
  assert.equal(page.view().last, null)
  await page.pass(3000)
  assert.equal(page.view().last.answer.result.profile, 'dois')
  orca.settings = { sawe: sawe.program, state: '/outra' } // D-P2-13
  await page.look()
  assert.equal(page.view().last, null)
  await page.pass(3000)
  assert.equal(page.view().last.answer.result.state, '/outra')
  orca.settings = { sawe: sawe.program }
  for (const one of ['w1', 'w2']) {
    await page.go(one)
    assert.equal(page.view().last, null, one) // nor is the one of before when the first folder is back
  }
})

test('PN-04: an answer that was asked before the preferences changed, or the panel opened again, is not kept', async () => {
  for (const change of [async () => { orca.settings = { sawe: sawe.program, state: '/b' }; orca.changed(); orca.settings = { sawe: sawe.program }; orca.changed() }, () => orca.view({ opening: true })]) {
    sawe.clear()
    await desk([work('demo', 1)])
    sawe.put('hold-1')
    const late = orca.ask({ ...about(await orca.view({})), read: 'context' })
    await panel(orca).until(() => sawe.asked().length === 1)
    await change()
    sawe.take('hold-1')
    assert.equal((await late).kind, 'stale')
    assert.equal((await orca.view({})).last, null)
  }
})

test('P2-03: a hundred signals in five seconds are at most two readings, also if one was under way', async () => {
  for (const held of [false, true]) {
    sawe.clear()
    const page = await desk([work('demo', 1)])
    if (held) sawe.put('hold-1')
    await page.open()
    if (held) {
      mock.timers.tick(2000)
      await page.until(() => sawe.asked().length === 1)
    }
    for (let n = 0; n < 100; n += 1) {
      orca.agent('w1', 'done')
      mock.timers.tick(50)
      if (n === 50) sawe.take('hold-1')
      if (!held || n > 50) await page.rest()
    }
    await page.pass(3 * MINUTE, 5000)
    assert.equal(sawe.asked().length, held ? 2 : 1)
  }
})

test('D-P2-4: two seconds of silence, and ten at most', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(1900, 100)
  assert.equal(sawe.asked().length, 0)
  await page.pass(200, 100)
  assert.equal(sawe.asked().length, 1)
  mock.timers.tick(2 * MINUTE)
  for (let n = 0; n < 11; n += 1) { // one a second, without silence
    assert.equal(sawe.asked().length, n < 11 ? 1 : 2, String(n))
    page.watching.signal()
    if (n < 10) await page.pass(n === 9 ? 900 : 1000, 100)
  }
  await page.pass(200, 100)
  assert.equal(sawe.asked().length, 2)
})

test('D-P2-4: signals that never stop do not read without end', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  sawe.put('hold-1')
  mock.timers.tick(2 * MINUTE)
  page.watching.signal()
  for (let n = 2; n <= 3; n += 1) { // one comes during the reading, and another during the one that it left
    mock.timers.tick(2000)
    await page.until(() => sawe.asked().length === n)
    page.watching.signal()
    sawe.take('hold-1')
    await page.rest()
    sawe.put('hold-1')
  }
  await page.pass(30_000)
  assert.equal(sawe.asked().length, 3)
})

test('P2-03: with twelve old works, never more than two processes, and the one in sight goes before', async () => {
  const page = await desk(Array.from({ length: 12 }, (_, n) => work('demo', n + 1)))
  const order = [], inLine = line(MOST.queries, (key) => key === 7)
  const turns = inTurns(page.request), before = orca.heard
  orca.heard = (...told) => { before(...told); if (told[0] === 'free') turns.free() }
  const views = []
  for (let n = 1; n <= 12; n += 1) {
    orca.focused = `w${n}`
    views.push(await orca.view({}))
  }
  /** All of them at once, with the first ones held until as many as may be are there. */
  const together = async (each) => {
    sawe.clear()
    for (let n = 1; n <= 12; n += 1) sawe.put(`hold-${n}`)
    const all = Promise.all(views.map(each))
    await page.until(() => sawe.log().length === 2)
    for (let n = 1; n <= 12; n += 1) sawe.take(`hold-${n}`)
    return all
  }
  await together((view, n) => inLine(n + 1, async () => {
    order.push(n + 1)
    await turns.asker(view)('context')
  }))
  assert.deepEqual([order.slice(0, 3), order.length], [[1, 2, 7], 12])
  assert.equal(sawe.most(), 2)
  const all = await together((view) => turns.asker(view)('context')) // and if nobody puts them in line, the worker does
  assert.ok(all.every((one) => one.kind === 'answer'))
  assert.deepEqual([sawe.asked().length, sawe.most()], [12, 2])
})

test('D-P2-5: operations, options and the diagnosis count too', async () => {
  const page = await desk([work('demo', 1), work('demo', 2)])
  for (const name of ['hold-1', 'hold-2']) sawe.put(name)
  const views = []
  for (const one of ['w1', 'w2', 'none']) {
    orca.focused = one
    views.push(await orca.view({}))
  }
  const late = [orca.ask({ ...about(views[0]), read: 'operation', operation: 'op#1' }), orca.ask({ ...about(views[1]), read: 'context' })]
  await page.until(() => sawe.log().length === 2)
  assert.deepEqual(await orca.options(of(views[2])), { kind: 'full' })
  assert.deepEqual(await orca.ask({ ...about(views[2]), read: 'diagnose' }), { kind: 'full' })
  assert.deepEqual(await orca.ask({ ...about(views[0]), read: 'context' }), { kind: 'busy' })
  for (const name of ['hold-1', 'hold-2']) sawe.take(name)
  await Promise.all(late)
  assert.notEqual((await orca.options(of(views[2]))).kind, 'full')
})

test('P2-04: closing the panel ends the queries, and none begins after', async () => {
  const page = await desk([work('demo', 1)])
  sawe.put('hold-1')
  await page.open()
  mock.timers.tick(2000)
  await page.until(() => sawe.asked().length === 1)
  orca.agent('w1', 'done') // one more would be asked when this one ends
  await page.until(() => orca.posted.some(([name]) => name === 'signal'))
  page.close()
  sawe.take('hold-1')
  await page.rest()
  assert.ok(!sawe.log().some((one) => one.startsWith('end') && one.includes('context'))) // it did not end: it was ended
  const before = sawe.log().length
  orca.agent('w1', 'done')
  await page.pass(20 * MINUTE, MINUTE)
  assert.equal(sawe.log().length, before)
  const { last, retry } = await orca.view({})
  assert.deepEqual([last, retry], [null, null]) // nothing of what was given up is kept, and it is not a failure
})

test('P2-04: a signal that was waiting when the panel closed asks the worker nothing', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  sawe.put('fail-1')
  for (const fails of [false, true]) { // the silence, and the time after a failure
    mock.timers.tick(2 * MINUTE)
    const mine = fails ? panel(orca) : page
    if (fails) {
      await mine.open()
      await mine.watching.ask()
      mine.watching.signal()
      await mine.pass(3000)
      assert.notEqual(mine.watching.later(), null)
    } else mine.watching.signal()
    mine.close()
    const { length } = orca.calls
    await mine.pass(20 * MINUTE, MINUTE)
    assert.equal(orca.calls.length, length, String(fails))
  }
})

test('P2-04: an answer that came as the panel closed is not kept', async () => {
  await desk([work('demo', 1)])
  const closing = new AbortController(), view = await orca.view({}), { calls } = orca
  let looks = 0
  orca.calls = { push: (name) => { if (name === 'settings.get' && (looks += 1) === 2) closing.abort() } } // the look after the process ended
  assert.equal((await orca.ask({ ...about(view), read: 'context' }, { signal: closing.signal })).kind, 'cancelled')
  orca.calls = calls
  assert.ok(sawe.log().some((one) => one.startsWith('end') && one.includes('context')))
  assert.equal((await orca.view({})).last, null)
})

test('P2-05 and D-P2-6: one that fails keeps its old reading, marked, delays no other, and signals wait 1, 2, 4, 8 and 15 minutes', async () => {
  const page = await desk([work('demo', 1), work('demo', 2)])
  await page.open()
  await page.pass(3000)
  const { at } = page.view().last
  sawe.put('fail-1')
  let count = 1
  for (const minutes of [1, 2, 4, 8, 15, 15]) {
    // The first failure is of a signal of its own. Each of the others is of the signal that waited for the time of the one before.
    if (count === 1) mock.timers.tick(MINUTE + 1)
    if (count === 1) page.watching.signal()
    await page.pass(6000)
    count += 1
    assert.equal(sawe.asked().length, count, `after ${minutes}`)
    const { retry, last } = page.view()
    assert.ok(Math.abs(Date.parse(retry) - Date.now() - minutes * MINUTE) < 6000)
    assert.equal(last.at, at)
    assert.match(saved({ ...page.view(), folders: { state: '/s' } })[0].title, /^Leitura velha/)
    // A signal waits for that time, and is then one reading; without one, that time asks nothing (D-P2-3).
    page.watching.signal()
    await page.pass(2000)
    assert.equal(page.watching.later(), retry)
    await page.pass(Date.parse(retry) - Date.now() - 2000, MINUTE)
    assert.equal(sawe.asked().length, count, `before ${minutes}`)
  }
  await page.go('w2')
  await page.pass(3000)
  assert.equal(target(page.view()), 'A/B#2') // that one never waited for the other
  await page.go('w1')
  sawe.take('fail-1')
  await page.watching.ask() // the button does not wait
  assert.deepEqual([page.view().retry, page.view().last.at > at], [null, true])
  sawe.put('fail-1')
  await page.watching.ask()
  assert.ok(Date.parse(page.view().retry) - Date.now() <= MINUTE) // a success began again from one
})

test('D-P2-3: nothing is asked in an interval, not even after a failure', async () => {
  const page = await desk([work('demo', 1)])
  for (const name of [null, 'fail-1']) {
    if (name) {
      sawe.put(name)
      await page.watching.ask()
    } else await page.open()
    await page.pass(3000)
    const { length } = sawe.asked()
    await page.pass(120 * MINUTE, MINUTE)
    assert.equal(sawe.asked().length, length)
  }
})

test('D-P2-3: a signal asks only if the reading has more than sixty seconds, and the button always', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(2000)
  const { last } = page.view(), since = (ms) => Date.parse(last.at) + ms
  assert.deepEqual([due(null), due(last, since(60_000)), due(last, since(60_001))], [true, false, true])
  await page.pass(40_000, 10_000)
  page.watching.signal()
  await page.pass(3000)
  assert.equal(sawe.asked().length, 1)
  await page.watching.ask()
  assert.equal(sawe.asked().length, 2)
  await page.pass(MINUTE, 10_000)
  page.close()
  const again = panel(orca)
  await again.open() // D-PN-8: opening too
  await again.pass(3000)
  assert.equal(sawe.asked().length, 3)
})

test('a reading with a source missing does not take the place of a whole one, and makes signals wait', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  const { at } = page.view().last
  sawe.put('part-1')
  await page.watching.ask()
  assert.equal(page.shown.at(-1).id, 'E-12')
  assert.deepEqual([page.view().last.at, page.view().retry !== null], [at, true])
})

test('a signal that finds an operation or the diagnosis under way is attended to after it', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  mock.timers.tick(2 * MINUTE)
  let end
  page.watching.signal()
  const held = page.watching.hold(() => new Promise((resolve) => { end = resolve }))
  assert.equal(await page.watching.hold(() => {}), false)
  await page.pass(3000)
  assert.equal(sawe.asked().length, 1)
  end()
  await held
  assert.equal(sawe.asked().length, 2)
})

test('the diagnosis or an operation does not take away the time at which a signal will be attended to', async () => {
  const page = await desk([work('demo', 1)])
  sawe.put('fail-1')
  await page.open()
  await page.pass(3000)
  page.watching.signal()
  await page.pass(3000)
  const { retry } = page.view(), { length } = sawe.asked()
  assert.equal(page.watching.later(), retry)
  await page.watching.hold(async () => {})
  assert.equal(page.watching.later(), retry)
  await page.pass(MINUTE)
  assert.equal(sawe.asked().length, length + 1)
  // and if that time comes while one is under way, the signal is attended to after it
  page.watching.signal()
  await page.pass(3000)
  let end
  const held = page.watching.hold(() => new Promise((resolve) => { end = resolve }))
  await page.pass(3 * MINUTE)
  assert.equal(sawe.asked().length, length + 1)
  end()
  await held
  assert.equal(sawe.asked().length, length + 2)
})

test('the button answers the signals of before it, also if it fails, and also without a work', async () => {
  const page = await desk([work('demo', 1), { profile: 'demo', target: null }])
  sawe.put('fail-1')
  await page.open()
  await page.watching.ask() // within the two seconds
  await page.pass(30 * MINUTE, 5000)
  assert.equal(sawe.asked().length, 1)
  await page.go('w2')
  const { length } = sawe.log()
  await page.watching.ask()
  await page.pass(MINUTE)
  assert.deepEqual(sawe.log().slice(length).filter((one) => one.startsWith('start')).length, 3) // whoami, status and the diagnosis, once
})

test('the time set for one work is not told of another, and goes away with it', async () => {
  const told = [], page = await desk([work('demo', 1), work('demo', 2)], undefined, { changed: (watching) => told.push(watching.later()) })
  await page.go('w2')
  await page.pass(3000)
  sawe.put('fail-1')
  sawe.put('fail-2')
  await page.go('w1')
  await page.pass(3000)
  page.watching.signal()
  await page.pass(3000)
  assert.notEqual(page.watching.later(), null)
  await page.go('w2')
  assert.deepEqual([page.watching.later(), told.at(-1)], [null, null]) // and the page was told
  await page.watching.ask()
  await page.pass(3000)
  assert.deepEqual([page.view().retry !== null, page.watching.later()], [true, null])
  await page.go('w1')
  await page.pass(3000)
  await page.go('far') // known without asking: nothing of the one before goes on
  const { length } = orca.calls
  await page.pass(30 * MINUTE, 5000)
  assert.equal(orca.calls.length, length)
})

test('P2-04: one that waits for its turn when the panel closes gives it up', async () => {
  for (const wakes of [(turns) => turns.free(), () => mock.timers.tick(121_000), () => {}]) {
    const asked = [], turns = inTurns(async (name) => (asked.push(name), { kind: 'full' }))
    const late = turns.asker({ epoch: 'e', generation: 1, context: 'c1' })('context')
    await new Promise(setImmediate)
    turns.stop()
    wakes(turns)
    assert.deepEqual([await late, asked.length], [{ kind: 'cancelled' }, 1])
    assert.deepEqual([await turns.asker({ epoch: 'e' })('context'), asked.length], [{ kind: 'cancelled' }, 1]) // nor does the next query of a reading begin
  }
})

test('P2-04: a reading that ends after the panel closed is not followed by anything', async () => {
  let end, after = 0
  const watching = watch({ inSight: () => ({ key: 'k', context: 'c1', last: null, retry: null }), look: async () => {}, read: () => new Promise((resolve) => { end = () => resolve(() => { after += 1 }) }) })
  const late = watching.ask()
  watching.stop()
  end()
  await late
  assert.equal(after, 0)
})

test('P2-08: a worker that starts again has nothing, and the panel goes back to not read', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  const old = about(page.view()), { storage, workspaces } = orca, { heard } = orca
  const another = orcaOf({ sawe: sawe.program })
  Object.assign(another, { storage, workspaces, heard })
  for (const name of ['view', 'ask', 'options', 'associate', 'agent']) orca[name] = another[name]
  assert.deepEqual(await orca.ask({ ...old, read: 'context' }), { kind: 'stale' })
  orca.agent('w1', 'done') // that worker was never looked at, and the page still has the one of before
  await page.until(() => another.posted.length)
  await page.rest()
  assert.deepEqual([page.view().epoch === old.epoch, page.view().last], [false, null])
  await page.pass(3000)
  assert.equal(target(page.view()), 'A/B#1')
  assert.equal(sawe.asked().length, 2)
})

test('P2-10 and D-P2-2: the age goes on, and after five minutes it is old', () => {
  const at = '2026-01-01T12:00:00.000Z', after = (ms) => age(at, Date.parse(at) + ms)
  for (const [ms, words, old] of [[-5000, 'há menos de 1 min'], [59_999, 'há menos de 1 min'], [3 * MINUTE, 'há 3 min'], [5 * MINUTE, 'há 5 min'], [5 * MINUTE + 1, 'há 5 min', true], [119 * MINUTE, 'há 1 h', true], [49 * 60 * MINUTE, 'há 2 dias', true]]) {
    assert.equal(after(ms).old, old ?? false, String(ms))
    assert.ok(after(ms).text.includes(words), after(ms).text)
    assert.equal(/velha/.test(after(ms).text), old ?? false)
  }
  const view = { last: { at, answer: recorded('findings') }, retry: null, folders: { state: '/s' } }, title = (ms, more) => saved({ ...view, ...more }, Date.parse(at) + ms)[0].title
  assert.equal(title(5 * MINUTE), 'Próximo passo')
  assert.match(title(5 * MINUTE + 1), /^Leitura velha/)
  assert.match(title(0, { retry: waits(1) }), /^Leitura velha/)
  assert.deepEqual(saved({ last: null }), [])
  assert.match(waiting(at, true), /tentará de novo às/)
  assert.match(waiting(at, false), /se houver um sinal/)
})

test('P2-07: a work that ended with its issue still open says both', () => {
  const last = (more) => { const answer = recorded('findings'); Object.assign(answer.result.now, { next: 'merged', next_kind: 'terminal' }); Object.assign(answer.result.work, more); return answer }
  const text = (more) => saved({ last: { at: new Date().toISOString(), answer: last(more) }, folders: { state: '/s' } })[0].items.map((one) => one.text).join('\n')
  assert.match(text({ issue: { number: 643, state: 'OPEN' } }), /Acabou: mesclado[^]*A issue #643 continua aberta/)
  for (const issue of [{ number: 643, state: 'CLOSED' }, null]) assert.doesNotMatch(text({ issue }), /continua aberta/)
})

test('P2-12 and D-P2-14: only an agent that stops, in a workspace of this machine with the work in sight, makes it ask', async () => {
  const page = await desk([work('demo', 1), work('demo', 2), work('demo', 1)])
  for (const id of ['far']) { // of another machine, with the same work
    const { createHash } = await import('node:crypto')
    orca.storage.set(`workspace.${createHash('sha256').update(id).digest('hex')}`, work('demo', 1))
  }
  await page.open()
  await page.pass(3000)
  mock.timers.tick(2 * MINUTE)
  for (const [id, state] of [['w1', 'working'], ['w1', 'novo'], ['w1', undefined], ['w1', null], ['w2', 'done'], ['none', 'done'], ['far', 'done'], ['nowhere', 'done'], [undefined, 'done']]) {
    orca.agent(id, state)
    await page.pass(3000)
    assert.equal(sawe.asked().length, 1, `${id} ${state}`)
  }
  for (const [n, [id, state]] of [['w1', 'done'], ['w1', 'blocked'], ['w3', 'waiting']].entries()) { // w3 is another workspace of the same work
    for (let agent = 0; agent < 10; agent += 1) orca.agent(id, state)
    await page.pass(3000)
    assert.equal(sawe.asked().length, n + 2, state)
    mock.timers.tick(2 * MINUTE)
  }
  assert.doesNotMatch(JSON.stringify(orca.posted), /done|blocked|waiting|A\/B/) // the page is told when to ask, and no more
})

test('R12-01: an agent that stops in the minute after a reading makes one more when that minute ends', async () => {
  const page = await desk([work('demo', 1), work('demo', 2)])
  await page.open()
  await page.pass(3000)
  const since = () => Date.now() - Date.parse(page.view().last.at)
  const stops = async () => { // ten of them, and the silence after
    for (let n = 0; n < 10; n += 1) orca.agent('w1', 'done')
    await page.pass(3000)
  }
  await stops()
  await page.pass(60_000 - since())
  assert.equal(sawe.asked().length, 1)
  await page.pass(1000)
  assert.equal(sawe.asked().length, 2)
  await page.pass(5 * MINUTE, 5000)
  assert.equal(sawe.asked().length, 2) // one, and nothing after it

  await page.watching.ask() // the button meanwhile answers it
  await stops()
  await page.watching.ask()
  await page.pass(5 * MINUTE, 5000)
  assert.equal(sawe.asked().length, 4)

  await stops() // that reading is old by now
  await stops()
  await page.go('w2') // no longer in sight: only the other work is read
  await page.pass(5 * MINUTE, 5000)
  assert.deepEqual(sawe.asked().slice(4), ['demo 1', 'demo 2'])
  await page.go('w1')
  await page.pass(3000)
  page.watching.signal() // and a signal that is not of an agent still is not kept
  await page.pass(5 * MINUTE, 5000)
  assert.equal(sawe.asked().length, 7)
})

test('R12-01: with the panel closed it asks nothing, a failure makes it wait longer, and a reading of another panel answers it', async () => {
  let page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  orca.agent('w1', 'blocked')
  await page.pass(3000)
  page.close()
  const { length } = orca.calls
  await page.pass(5 * MINUTE, 5000)
  assert.equal(orca.calls.length, length)

  page = panel(orca)
  await page.open()
  await page.pass(3000)
  sawe.put('fail-1')
  for (let n = 0; n < 2; n += 1) await page.watching.ask() // two failures: two minutes, and the reading has less than one
  const { retry } = page.view(), before = sawe.asked().length
  orca.agent('w1', 'waiting')
  await page.pass(3000)
  assert.equal(page.watching.later(), retry)
  await page.pass(Date.parse(retry) - Date.now() - 1000, 5000)
  assert.equal(sawe.asked().length, before)
  sawe.take('fail-1')
  await page.pass(2000)
  assert.equal(sawe.asked().length, before + 1)

  const two = panel(orca)
  await two.look()
  orca.agent('w1', 'done')
  await page.pass(3000)
  await two.watching.ask()
  await page.pass(5 * MINUTE, 5000)
  assert.equal(sawe.asked().length, before + 2)
})

test('D-P2-14: a reading that fails does not answer the agent: one waits for the end of each wait, the panel says when, and a success ends it', async () => {
  const page = await desk([work('demo', 1)])
  await page.open()
  await page.pass(3000)
  orca.agent('w1', 'done')
  await page.pass(3000)
  sawe.put('fail-1')
  await page.pass(MINUTE)
  assert.equal(sawe.asked().length, 2)
  assert.equal(page.watching.later(), page.view().retry)
  await page.pass(MINUTE + 2000)
  assert.equal(sawe.asked().length, 3)
  assert.equal(page.watching.later(), page.view().retry)
  await page.watching.ask() // the button, and it fails too: the agent still waits
  assert.equal(sawe.asked().length, 4)
  assert.equal(page.watching.later(), page.view().retry)
  sawe.take('fail-1')
  await page.pass(5 * MINUTE, 5000) // the third failure: four minutes
  assert.equal(sawe.asked().length, 5)
  assert.deepEqual([page.watching.later(), page.view().retry], [null, null])
  await page.pass(30 * MINUTE, 5000)
  assert.equal(sawe.asked().length, 5)
})

test('D-P2-14: what an agent asked for goes away with the panel and with another preference, and waits while another work is in sight', async () => {
  for (const [name, leave, more] of [
    ['closed', async (page) => page.close(), 0],
    ['another state folder', async (page) => { orca.settings = { sawe: sawe.program, state: '/outra' }; orca.changed(); await page.look() }, 1], // the one of the new place
    ['another work', async (page) => page.go('w2'), 0],
  ]) {
    sawe.clear()
    const page = await desk([work('demo', 1), work('demo', 2)]), asked = () => sawe.asked().filter((one) => one === 'demo 1').length
    await page.open()
    await page.pass(3000)
    sawe.put('fail-1')
    orca.agent('w1', 'done')
    await page.pass(MINUTE + 3000)
    assert.equal(asked(), 2)
    sawe.take('fail-1')
    await leave(page)
    await page.pass(20 * MINUTE, 5000)
    assert.equal(asked(), 2 + more, name)
    if (name === 'another work') {
      await page.go('w1')
      await page.pass(20 * MINUTE, 5000)
      assert.equal(asked(), 3) // it is in sight again, and one is enough
    }
    page.close()
  }
})

test('D-P2-14: a place in which nothing can be read does not ask without end', async () => {
  const at = { key: 'k', context: 'c1', last: null, retry: null }
  let count = 0
  const watching = watch({ inSight: () => at, look: async () => {}, read: async () => { count += 1 } })
  watching.signal(true)
  for (let n = 0; n < 100; n += 1) {
    mock.timers.tick(1000)
    await new Promise(setImmediate)
  }
  watching.stop()
  assert.equal(count, 1)
})

test('R12-01: an agent that stops during the second reading is not lost either', async () => {
  const page = await desk([work('demo', 1)], undefined, { lasts: 7000 })
  await page.open()
  await page.pass(3000)
  orca.agent('w1', 'done')
  await page.pass(8000) // the first ended, and the second is under way
  assert.equal(sawe.asked().length, 2)
  orca.agent('w1', 'done')
  await page.pass(50_000)
  assert.equal(sawe.asked().length, 2)
  await page.pass(5 * MINUTE, 5000)
  assert.equal(sawe.asked().length, 3)
})

test('R12-04: an agent that stops while a slow reading is under way is not lost', async () => {
  const ended = (count) => () => sawe.log().filter((one) => one.startsWith('end') && one.includes('context@1')).length === count
  for (const second of [false, true]) {
    sawe.clear()
    const page = await desk([work('demo', 1)])
    sawe.put('hold-1')
    await page.open()
    mock.timers.tick(2000)
    await page.until(() => sawe.asked().length === 1)
    mock.timers.tick(1000)
    orca.agent('w1', 'done')
    await page.look() // and by then the page knows it
    mock.timers.tick(2000)
    if (second) {
      sawe.take('hold-1')
      await page.until(ended(1))
      sawe.put('hold-1')
      await page.until(() => sawe.asked().length === 2)
      mock.timers.tick(1000)
      orca.agent('w1', 'done')
      await page.look()
      mock.timers.tick(3000)
    }
    sawe.take('hold-1')
    await page.until(ended(2))
    await page.rest()
    await page.pass(50_000, 5000)
    assert.equal(sawe.asked().length, 2, String(second)) // one after the one that was under way
    await page.pass(5 * MINUTE, 5000)
    assert.equal(sawe.asked().length, second ? 3 : 2)
    page.close()
  }
})

test('R12-04: a reading of another panel answers an agent only if it began after', async () => {
  for (const before of [true, false]) {
    sawe.clear()
    const page = await desk([work('demo', 1)])
    await page.look()
    page.watching.leave() // the signal of that
    const stop = async () => {
      orca.agent('w1', 'done')
      await page.look()
      mock.timers.tick(1000)
    }
    sawe.put('hold-1')
    if (!before) await stop()
    const other = orca.ask({ ...about(page.view()), read: 'context' })
    await page.until(() => sawe.asked().length === 1)
    if (before) await stop()
    sawe.take('hold-1')
    await other
    await page.pass(50_000, 5000)
    assert.equal(sawe.asked().length, 1)
    await page.pass(5 * MINUTE, 5000)
    assert.equal(sawe.asked().length, before ? 2 : 1, String(before))
    page.close()
  }
})

test('R12-04: the reading that the worker gives instead of another one has the moment in which it began', async () => {
  const page = await desk([work('demo', 1)])
  await page.look()
  page.watching.leave()
  const view = page.view(), seen = view.last?.at ?? null
  sawe.put('hold-1')
  const other = orca.ask({ ...about(view), read: 'context' })
  await page.until(() => sawe.asked().length === 1)
  mock.timers.tick(5000)
  sawe.take('hold-1')
  const { at } = await other, given = await orca.ask({ ...about(view), read: 'context', seen })
  assert.equal(given.at, at)
  const { last } = await orca.view({})
  assert.equal(Date.parse(last.at) - Date.parse(last.began), 5000)
  assert.equal(sawe.asked().length, 1)
})

test('R12-03: a context that is being read does not leave the memory when the thirteenth comes', async () => {
  const page = await desk(Array.from({ length: 14 }, (_, n) => work('demo', n + 1)))
  sawe.put('hold-1')
  const first = await orca.view({}), late = orca.ask({ ...about(first), read: 'context' })
  await page.until(() => sawe.asked().length === 1)
  for (let n = 2; n <= 14; n += 1) {
    orca.focused = `w${n}`
    await orca.view({})
  }
  sawe.take('hold-1')
  const { at } = await late
  orca.focused = 'w1'
  const back = await orca.view({})
  assert.deepEqual([back.context, back.last?.at], [first.context, at])
})

test('D-P2-14: without the permission, or in an Orca without that event, everything else works, and the help says so', async () => {
  for (const more of [{ capabilities: undefined, events: false }, { capabilities: ['workspace:read'] }, { events: false }]) {
    sawe.clear()
    const page = await desk([work('demo', 1)], more.capabilities === undefined && 'capabilities' in more ? { capabilities: null, events: false } : more)
    await page.open()
    await page.pass(3000)
    assert.equal(sawe.asked().length, 1)
    assert.equal(page.view().agents, false)
    mock.timers.tick(2 * MINUTE)
    orca.agent('w1', 'done')
    await page.pass(3000)
    assert.equal(sawe.asked().length, 1)
  }
  assert.match(signals(false), /não avisa o painel quando um agente para: falta a permissão agent:read/)
  assert.match(signals(true), /quando um agente deste trabalho para[^]*não prova que algo terminou/)
  for (const told of [signals(true), signals(false)]) assert.match(told, /merge feito fora do Orca pode não aparecer/) // D-P2-7
})

test('D-P2-15: two panels of the same workspace make one reading of a signal', async () => {
  const one = await desk([work('demo', 1)])
  await one.open()
  await one.pass(3000)
  const two = panel(orca)
  await two.look()
  await two.pass(3000)
  mock.timers.tick(2 * MINUTE)
  for (const fails of [false, true]) {
    const { length } = sawe.asked()
    if (fails) sawe.put('fail-1')
    orca.agent('w1', 'done')
    await one.pass(3000)
    await two.rest()
    assert.equal(sawe.asked().length, length + 1, String(fails))
    await Promise.all([one.look(), two.look()])
    assert.deepEqual(one.view().last, two.view().last)
    mock.timers.tick(2 * MINUTE)
  }
  assert.ok(Date.parse(one.view().retry) - Date.now() <= 0) // one failure, and not two
})

/** §4: an hour with twelve works and forty signals, and how many times GitHub is asked. What one reading costs was recorded over the simulators of SAWE. */
test('§4: an hour with twelve works, and forty signals or an agent that stops every 20 s, asks GitHub less than five hundred times', async (t) => {
  const costs = recorded('calls'), cost = Math.max(...Object.values(costs)), told = {}
  const stops = async () => orca.agent('w1', 'done')
  for (const [name, count, every, lasts, signal] of [
    // Each signal is of another work than the one before, and all its readings are old: no signal is spared.
    ['a switch every 90 s', 40, 90_000, 0, (page, n) => page.go(`w${(n % 12) + 1}`)],
    // The coordinator stays in one work, and its agents stop.
    ['an agent that stops every 90 s', 40, 90_000, 0, stops],
    ['an agent that stops every 20 s', 180, 20_000, 0, stops],
    ['an agent that stops every 20 s, with readings of 5 s', 180, 20_000, 5000, stops],
    ['an agent that stops every 20 s, and every reading fails', 180, 20_000, 0, stops],
    ['a switch every 90 s, and every reading fails', 40, 90_000, 0, (page, n) => page.go(`w${(n % 12) + 1}`)],
  ]) {
    sawe.clear()
    const fails = name.endsWith('fails')
    for (let n = 1; n <= 12; n += 1) (fails ? sawe.put : sawe.take)(`fail-${n}`)
    const page = await desk(Array.from({ length: 12 }, (_, n) => work('demo', n + 1)), undefined, { lasts })
    await page.open()
    await page.pass(5000)
    for (let n = 1; n <= count; n += 1) {
      await signal(page, n)
      await page.pass(every, every === 90_000 ? 3000 : 1000)
    }
    told[name] = sawe.asked().length
    page.close()
  }
  t.diagnostic(`calls to GitHub of one reading: ${JSON.stringify(costs)}`)
  for (const [name, count] of Object.entries(told)) {
    t.diagnostic(`${name}: ${count} readings, ${count * cost} calls`)
    assert.ok(count >= (name.endsWith('fails') ? 6 : 39), name) // it did read
    assert.ok(count * cost <= 500, name)
  }
})
