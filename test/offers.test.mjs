// Who is asked, for how long, and what stays told when somebody does not answer.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MOST, offers, pending } from '../src/offers.js'

const answer = (answer) => ({ kind: 'answer', answer })
const diagnosis = (names) => answer({ status: 'blocked', details: { checks: names.map((name) => ({ check: `profile:${name}`, ok: !name.startsWith('x') })) } })
const rows = (...targets) => answer({ status: 'ok', result: { pending: targets.map((target) => ({ target })) } })

/** Each query takes what it is given, up to its limit. */
async function gathered(names, { takes = {}, given = {} } = {}) {
  const asked = []
  let clock = 0
  const found = await pending(async (name, profile, limit) => {
    asked.push([name, profile, limit])
    const ms = takes[profile ?? 'diagnosis'] ?? 0
    clock += Math.min(ms, limit)
    if (ms >= limit) return { kind: 'timeout' }
    return name === 'host.diagnose@1' ? diagnosis(names) : given[profile] ?? rows()
  }, () => clock)
  return { ...found, asked, clock }
}

test('the valid profiles, in order, one query each, and the diagnosis without a profile', async () => {
  const { asked, profiles } = await gathered(['b', 'xbad', 'a'], { given: { a: rows('A/B#1', 'A/B#1', 'A/B#2') } })
  assert.deepEqual(asked.map(([name, profile]) => [name, profile]), [['host.diagnose@1', undefined], ['workflow.status@1', 'a'], ['workflow.status@1', 'b']])
  assert.deepEqual(profiles[0], { profile: 'a', asked: true, codes: [], targets: ['A/B#1', 'A/B#2'] })
})

test('P1-05: one that hangs leaves time for the others, and everything ends in 60 seconds', async () => {
  const { profiles, clock } = await gathered(['a', 'b', 'c'], { takes: { a: 1e9, b: 1e9 }, given: { c: rows('A/B#1') } })
  assert.deepEqual(profiles.map((one) => [one.codes, one.targets]), [[['E-03'], []], [['E-03'], []], [[], ['A/B#1']]])
  assert.ok(clock <= MOST.ms)
  const all = await gathered(Array.from('abcdefgh'), { takes: Object.fromEntries(['diagnosis', ...'abcdefgh'].map((one) => [one, 1e9])) })
  assert.ok(all.clock <= MOST.ms)
  assert.deepEqual(all.profiles, []) // without the diagnosis nobody knows which there are
})

test('at most eight are asked, and the others are told', async () => {
  const { asked, profiles } = await gathered(Array.from('abcdefghij'))
  assert.equal(asked.length, 9)
  assert.deepEqual(profiles.filter((one) => !one.asked).map((one) => one.profile), ['i', 'j'])
})

test('a refusal, and an answer that is not whole, are told with their code', async () => {
  const { profiles } = await gathered(['a', 'b', 'c', 'd'], { given: {
    a: answer({ status: 'error', error: { code: 'UNKNOWN_CAPABILITY' } }), b: answer({ status: 'ok', result: {} }), c: rows('A/B#1', null), d: { kind: 'invalid_params' } } })
  assert.deepEqual(profiles.map((one) => [one.codes, one.targets]), [[['UNKNOWN_CAPABILITY'], []], [['E-04'], []], [['E-04'], ['A/B#1']], [['invalid_params'], []]])
})

test('a name told twice is asked once, and one that is not of a profile is told and not offered', async () => {
  const { asked, profiles } = await gathered(['a', 'com espaço', 'a'], { given: { 'com espaço': { kind: 'invalid_params' } } })
  assert.equal(asked.length, 3)
  assert.deepEqual(profiles.map((one) => one.codes), [[], ['invalid_params']])
  assert.deepEqual(offers([], profiles).map((one) => one.profile), ['a'])
})

test('P1-07: once cancelled, no other profile is asked', async () => {
  const { asked, profiles } = await gathered(['a', 'b', 'c'], { given: { a: { kind: 'cancelled' } } })
  assert.equal(asked.length, 2)
  assert.ok(profiles.every((one) => !one.asked))
})

test('D-P1-6: one option alone is still an option', () => {
  assert.deepEqual(offers([], [{ profile: 'a', codes: [], targets: [] }]), [{ kind: 'profile', profile: 'a', target: null, workspaces: [] }])
})
