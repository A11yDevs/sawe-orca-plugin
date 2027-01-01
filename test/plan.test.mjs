// What the worker asks for the stages and for a plan (P4-b), over a `sawe` that writes down what it is asked and answers what the test says.
import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import { situation } from '../src/flow.js'
import { blocks } from '../src/told.js'
import { about, of, orcaOf } from './orca.mjs'
import { clock, machine, panel } from './session.mjs'

const folders = []
after(() => folders.forEach((one) => rmSync(one, { recursive: true, force: true })))
const TAKES = { input: { schema: { properties: { target: {}, compact: {}, stages: {} } } } }, NOT = { input: { schema: { properties: { target: {}, compact: {} } } } }
const CONTEXT = { now: { next_kind: 'action' }, sources: {} }
const ok = (result) => ({ status: 'ok', result }), error = (code, more = {}) => ({ status: 'error', error: { code, ...more } })

/** An Orca with a work in `w1`. `says(name, answer)`: what that query answers from now on. */
async function desk() {
  const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-')), program = join(folder, 'sawe'), log = join(folder, 'log')
  folders.push(folder)
  // "$2" is the profile, "$5" the query and "$6" its value. A context with the stages has an answer of its own, if there is one.
  writeFileSync(program, `#!/bin/sh
cd '${folder}'
echo "$2 $5 $6" >> log
case "$6" in *stages*) [ -e "$5+" ] && exec cat "$5+";; esac
exec cat "$5"
`)
  chmodSync(program, 0o755)
  const says = (name, answer, file = name) => writeFileSync(join(folder, file), JSON.stringify({ protocol: 1, capability: name, ...answer }))
  says('host.whoami@1', ok({ recognized: true }))
  says('reflect.describe@1', ok(TAKES))
  says('workflow.context@1', ok(CONTEXT))
  says('workflow.plan@1', ok({ status: 'plan_found', steps: [] }))
  says('workflow.status@1', ok({ pending: [] }))
  const orca = orcaOf({ sawe: program })
  const view = await orca.associate({ ...of(await orca.view({})), profile: 'demo', target: 'A/B#1' })
  /** What was asked since the last time, without the profile. */
  const asked = () => {
    const found = existsSync(log) ? readFileSync(log, 'utf8').trimEnd().split('\n') : []
    rmSync(log, { force: true })
    return found.map((one) => one.slice(one.indexOf(' ') + 1)).filter((one) => !one.startsWith('host.whoami'))
  }
  const read = async (now = view, more = {}) => situation(now, (read) => orca.ask({ ...about(now), read, ...more }))
  return { orca, view, says, asked, read }
}
const DESCRIBE = 'reflect.describe@1 {"capability":"workflow.context@1"}', WITH = 'workflow.context@1 {"target":"A/B#1","compact":true,"stages":true}', WITHOUT = 'workflow.context@1 {"target":"A/B#1","compact":true}'

test('P4-02: sawe is asked once what it takes, and the stages only if it takes them, until the preferences change or the panel opens again', async () => {
  const { orca, view, asked, read, says } = await desk()
  assert.equal((await read()).stages, 'yes')
  assert.deepEqual(asked(), [DESCRIBE, WITH])
  await read()
  assert.deepEqual(asked(), [WITH])
  assert.equal((await orca.view({})).last.stages, 'yes')
  says('reflect.describe@1', ok(NOT))
  const again = await orca.view({ opening: true })
  assert.equal(again.context, view.context)
  assert.equal((await read(again)).stages, 'no')
  assert.deepEqual(asked(), [DESCRIBE, WITHOUT])
  await read(again)
  assert.deepEqual(asked(), [WITHOUT])
  says('reflect.describe@1', ok(TAKES))
  orca.changed()
  await read(await orca.view({}))
  assert.deepEqual(asked(), [DESCRIBE, WITH])
})

test('P4-02: if it does not say what it takes, nothing is supposed, and it is asked again with the next reading', async () => {
  const { asked, read, says } = await desk()
  for (const answer of [error('UNKNOWN_CAPABILITY'), ok({}), { protocol: 9 }]) {
    says('reflect.describe@1', answer)
    const found = await read()
    assert.deepEqual([found.id, found.stages], ['E-13', 'unknown'])
    assert.deepEqual(asked(), [DESCRIBE, WITHOUT])
  }
})

test('P4-02: a program that changed meanwhile and refuses the stages is asked once more without them, and it is no failure of the work', async () => {
  const { orca, view, asked, read, says } = await desk()
  says('workflow.context@1', error('INVALID_INPUT', { property: 'stages' }), 'workflow.context@1+')
  const found = await read()
  assert.deepEqual([found.id, found.stages], ['E-13', 'no'])
  assert.deepEqual(asked(), [DESCRIBE, WITH, WITHOUT])
  const { retry, last } = await orca.view({})
  assert.deepEqual([retry, last.stages], [null, 'no'])
  says('reflect.describe@1', ok(NOT))
  await read()
  assert.deepEqual(asked(), [DESCRIBE, WITHOUT]) // what was known is thrown away
  const signal = await desk() // after a signal too: a failure would make the second one wait
  signal.says('workflow.context@1', error('INVALID_INPUT', { property: 'stages' }), 'workflow.context@1+')
  assert.equal((await signal.read(signal.view, { seen: null })).id, 'E-13')
  for (const other of [error('INVALID_INPUT', { property: 'target' }), error('REQUEST_FAILED'), { status: 'denied', reasons: [{ code: 'POLICY_UNAVAILABLE' }] }]) {
    const next = await desk()
    next.says('workflow.context@1', other, 'workflow.context@1+')
    assert.ok(!(await next.read()).result)
    assert.deepEqual(next.asked(), [DESCRIBE, WITH])
    assert.ok(Date.parse((await next.orca.view({})).retry) > Date.now())
  }
  assert.equal((await orca.view({})).context, view.context)
})

test('R14-01: two panels with the same signal say the same of a domain that does not tell its stages, and only one of them asks', async () => {
  const { view, asked, read } = await desk()
  for (const query of [[DESCRIBE, WITH], []]) {
    const found = await read(view, { seen: null })
    assert.deepEqual(blocks(found, view).find((one) => one.title === 'Fluxo do trabalho').items, [{ text: 'Este domínio não informa as etapas' }])
    assert.deepEqual(asked(), query)
  }
})

test('P4-04 and P4-06: a plan is one query, of the work of the context; one that fails is no failure of the work, and the next one does not wait', async () => {
  const { orca, view, asked, read, says } = await desk()
  await read()
  asked()
  const before = await orca.view({})
  const plan = (more = {}) => orca.ask({ ...about(view), read: 'plan', ...more })
  const found = await plan()
  assert.deepEqual([found.kind, found.context, found.answer.result.status], ['answer', view.context, 'plan_found'])
  says('workflow.plan@1', error('REQUEST_FAILED'))
  for (let n = 0; n < 2; n += 1) assert.equal((await plan()).answer.error.code, 'REQUEST_FAILED')
  assert.deepEqual(asked(), Array(3).fill('workflow.plan@1 {"target":"A/B#1"}'))
  assert.deepEqual(await orca.view({}), before)
  // A signal says which reading it knows: it cannot ask for a plan. Nor does the page say which work, goal or limit.
  for (const more of [{ seen: null }, { target: 'x' }, { goal: 'x' }, { stages: true }]) await assert.rejects(plan(more), { code: 'invalid_params' })
  assert.deepEqual(asked(), [])
  assert.equal(orca.storage.size, 1) // the association, and nothing that was read
})

test('P4-17: SAWE gets the number of the PR of the last reading, and is asked nothing if there is none', async () => {
  const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8')).result
  const { orca, view, asked, read, says } = await desk() // the work is A/B#1, here an issue
  const reads = async (answer) => { says('workflow.context@1', answer); await read(); asked() }
  const plan = async () => { const found = await orca.ask({ ...about(view), read: 'plan' }); return [found.kind, found.why ?? found.pr, asked()] }
  const query = (number) => [`workflow.plan@1 {"target":"A/B#${number}"}`]
  assert.deepEqual(await plan(), ['unasked', 'unread', []])
  await reads(error('REQUEST_FAILED')) // it is still not known
  assert.deepEqual(await plan(), ['unasked', 'unread', []])
  await reads(ok(recorded('issue-without-pr')))
  assert.deepEqual(await plan(), ['unasked', 'none', []])
  const answer = recorded('findings')
  await reads(ok(answer))
  assert.deepEqual(await plan(), ['answer', 999999, query(999999)])
  await reads(error('REQUEST_FAILED')) // it does not take away what is known
  assert.deepEqual(await plan(), ['answer', 999999, query(999999)])
  const another = structuredClone(answer) // the same answer, with another PR
  another.work.pr.number = 7
  await reads(ok(another))
  assert.deepEqual(await plan(), ['answer', 7, query(7)])
  // In part, without Orca, and with one more PR: the whole one of before is kept, and the plan is of the PR that is known now
  const part = recorded('orca-unread')
  part.work.pr.number = 8
  await reads(ok(part))
  const now = await orca.view({})
  assert.deepEqual([now.last.answer.result.work.pr.number, now.plan], [7, { target: 'A/B#8', pr: 8 }])
  assert.deepEqual(await plan(), ['answer', 8, query(8)])
  await reads(ok(recorded('github-unread')))
  assert.deepEqual(await plan(), ['answer', 8, query(8)])
  await reads(error('REQUEST_FAILED'))
  assert.deepEqual(await plan(), ['answer', 8, query(8)])
  another.work.pr.number = '9","x":"' // it is no number, and answers nothing about the PR
  await reads(ok(another))
  assert.deepEqual(await plan(), ['answer', 8, query(8)])
  await reads(ok(recorded('issue-without-pr')))
  assert.deepEqual(await plan(), ['unasked', 'none', []])
  await reads(ok(recorded('documents')))
  assert.deepEqual(await plan(), ['answer', null, query(1)])
  assert.equal((await orca.view({})).association.target, 'A/B#1')
  orca.changed() // what was known of the PR goes away with the rest
  orca.settings = { ...orca.settings, news: false }
  assert.deepEqual((await orca.view({})).plan, { why: 'unread' })
  // Without GitHub from the start, nobody knows, and the number that was asked is not taken for a PR.
  const blind = await desk()
  blind.says('workflow.context@1', ok(recorded('github-unread')))
  await blind.read()
  assert.deepEqual((await blind.orca.view({})).plan, { why: 'unknown' })
})

test('P4-04: opening, another workspace, an agent that stops and the list ask for no plan; a click asks for one', async () => {
  clock.start()
  const sawe = machine()
  try {
    const orca = orcaOf({ sawe: sawe.program })
    for (const [id, target] of [['w2', 'A/B#2'], ['w1', 'A/B#1']]) {
      orca.focused = id
      await orca.associate({ ...of(await orca.view({})), profile: 'demo', target })
    }
    const one = panel(orca), plans = () => sawe.log().filter((line) => line.startsWith('start') && line.includes('workflow.plan@1')).length
    await one.open()
    await one.pass(3000)
    await one.go('w2')
    await one.pass(3000)
    await one.go('w1')
    await one.pass(120_000)
    orca.agent('w1', 'done')
    await one.pass(120_000)
    await one.follow('w1', 'w2')
    await one.openList()
    await one.openList(true)
    await one.leaveList()
    await one.pass(3000)
    assert.deepEqual(sawe.asked().slice(0, 3), ['demo 1', 'demo 2', 'demo 1']) // it opened, another workspace, an agent
    assert.equal(sawe.asked().length, 5) // and the list
    assert.equal(plans(), 0)
    await one.watching.hold(async () => {
      await one.request('ask', { ...about(one.view()), read: 'plan' })
    })
    assert.equal(plans(), 1)
  } finally {
    clock.stop()
    sawe.end()
  }
})
