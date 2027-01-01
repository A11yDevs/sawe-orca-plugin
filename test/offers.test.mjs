// Who is asked, for how long, and what stays told when somebody does not answer.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { inPlace, MOST, offers, pending } from '../src/offers.js'

const answer = (answer) => ({ kind: 'answer', answer })
const diagnosis = (names) => answer({ status: 'blocked', details: { checks: names.map((name) => ({ check: `profile:${name}`, ok: !name.startsWith('x') })) } })
const rows = (...targets) => answer({ status: 'ok', result: { pending: targets.map((target) => ({ target })) } })

/** Each query takes what it is given, up to its limit. */
async function gathered(names, { takes = {}, given = {}, place = { hostId: null, path: '/w/pr-1' } } = {}) {
  const asked = []
  let clock = 0
  const found = await pending(async (name, profile, limit) => {
    asked.push([name, profile, limit])
    const ms = takes[profile ?? 'diagnosis'] ?? 0
    clock += Math.min(ms, limit)
    if (ms >= limit) return { kind: 'timeout' }
    return name === 'host.diagnose@1' ? diagnosis(names) : given[profile] ?? rows()
  }, place, () => clock)
  return { ...found, asked, clock }
}

test('the valid profiles, in order, one query each, and the diagnosis without a profile', async () => {
  const { asked, profiles } = await gathered(['b', 'xbad', 'a'], { given: { a: rows('A/B#1', 'A/B#1', 'A/B#2') } })
  assert.deepEqual(asked.map(([name, profile]) => [name, profile]), [['host.diagnose@1', undefined], ['workflow.status@1', 'a'], ['workflow.status@1', 'b']])
  assert.deepEqual(profiles[0], { profile: 'a', asked: true, codes: [], targets: ['A/B#1', 'A/B#2'], here: [] })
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
  assert.deepEqual(offers([], [{ profile: 'a', codes: [], targets: [], here: [] }]), [{ kind: 'profile', profile: 'a', target: null, workspaces: [] }])
})

test('P1-16: a place is the machine and the path, compared exactly', () => {
  const here = { hostId: null, path: '/w/a:b' }
  for (const [resource, place, is] of [
    ['orca/worktree/local:/w/a:b', here, true], ['orca/worktree/local:/w/a:b', { ...here, hostId: 'local' }, true], ['orca/worktree/:/w/a:b', here, true],
    ['orca/worktree/ssh%3Ah:/w/a:b', here, false], ['orca/worktree/local:/w/a:b', { ...here, hostId: 'ssh:h' }, false], // another machine, with the same path
    ['orca/worktree/ssh%3Ah:/w/a:b', { ...here, hostId: 'ssh:h' }, true], ['orca/worktree/ssh%253Ah:/w/a:b', { ...here, hostId: 'ssh:h' }, false],
    ['orca/worktree/local:/w/a%3Ab', here, false], // only the machine is encoded
    ['orca/worktree/local:/w/a:b/', here, false], ['orca/worktree/local:/x/w/a:b', here, false], ['orca/worktree/local:/w/a', here, false], ['orca/worktree/local:/W/a:b', here, false],
    ['orca/worktree/%E0%A4%A:/w/a:b', here, false], ['orca/worktree/', here, false], ['orca/worktree//w/a', { ...here, path: '/w/a' }, false], ['orca/terminal/local:/w/a:b', here, false],
    ['orca/worktree/local:', { ...here, path: '' }, false], [null, here, false], [undefined, here, false], [7, here, false]]) {
    assert.equal(inPlace(resource, place), is, `${resource} ${JSON.stringify(place)}`)
  }
})

const work = (target, path, more = {}) => ({ target, resource: path && `orca/worktree/local:${path}`, ...more })
const status = (...pending) => answer({ status: 'ok', result: { pending } })

test('P1-16: the works of this place, each once, of the profile that answered; one without a place is among the others, and is no error', async () => {
  const { profiles } = await gathered(['a', 'b'], { given: {
    a: status(work('A/B#1', null), { target: 'A/B#2' }, work('A/B#3', '/w/pr-1', { profile: 'outro' }), work('A/B#3', '/w/pr-1'), work('A/B#4', '/w/pr-2'), work('A/B#5', '/w/pr-2'), work('A/B#5', '/w/pr-1')),
    b: status(work('A/B#3', '/w/pr-1')) } })
  assert.deepEqual(profiles.map((one) => [one.codes, one.here]), [[[], ['A/B#3', 'A/B#5']], [[], ['A/B#3']]])
  const found = offers([{ profile: 'a', target: 'A/B#5', workspace: 'um' }, { profile: 'a', target: 'A/B#1', workspace: 'dois' }], profiles)
  assert.deepEqual(found.map((one) => [one.kind, one.profile, one.target, one.workspaces.join()]), [
    ['here', 'a', 'A/B#3', ''], ['here', 'a', 'A/B#5', 'um'], ['here', 'b', 'A/B#3', ''], ['associated', 'a', 'A/B#1', 'dois'],
    ['pending', 'a', 'A/B#2', ''], ['pending', 'a', 'A/B#4', ''], ['profile', 'a', null, ''], ['profile', 'b', null, '']])
})

test('P1-16: a branch or a title of the same name is no place', async () => {
  const { profiles } = await gathered(['a'], { given: { a: status(work('A/B#1', '/w/outro', { branch: 'pr-1', worktree: 'id:repo::/w/pr-1', unit_id: '/w/pr-1' })) } })
  assert.deepEqual(profiles[0].here, [])
})

test('P1-16: the answer that SAWE itself gives says the place', async () => {
  const given = { p: answer(JSON.parse(readFileSync(new URL('./answers/status.json', import.meta.url), 'utf8'))) }
  assert.deepEqual((await gathered(['p'], { given })).profiles[0].here, ['A11yDevs/acessilia#999999'])
  assert.deepEqual((await gathered(['p'], { given, place: { hostId: null, path: '/w/pr-2' } })).profiles[0].here, [])
})
