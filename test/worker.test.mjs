import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, test } from 'node:test'
import activate from '../src/worker.mjs'
import { lines } from '../src/told.js'

const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-'))
after(() => rmSync(folder, { recursive: true, force: true }))
const program = join(folder, 'sawe')
// It gives back what it was given, in the form of the contract.
writeFileSync(program, `#!/bin/sh\nprintf '{"protocol":1,"capability":"%s","status":"ok","result":%s}' "$5" "$6"\n`)
chmodSync(program, 0o755)

function plugin(settings) {
  const handlers = {}
  const answers = {
    'settings.get': { settings }, 'workspace.readContext': { workspaceId: 'w1', branch: 'segredo', displayName: 'x', terminals: [] },
    'workspace.list': { workspaces: [{ id: 'w1', path: '/segredo', hostId: 'local' }] } }
  activate({ api: { major: 1, minor: 10 }, host: { call: async (name) => answers[name] }, panels: { handle: (name, run) => { handlers[name] = run } } })
  return handlers
}

test('each reading becomes its query', async () => {
  const { read } = plugin({ sawe: program })
  const found = await read({ read: 'context', profile: 'demo', target: ' A/B#1 ' }, {})
  assert.deepEqual([found.kind, found.answer.capability, found.answer.result], ['answer', 'workflow.context@1', { target: 'A/B#1', compact: true }])
  assert.ok(!Number.isNaN(Date.parse(found.at)))
  assert.equal((await read({ read: 'whoami', profile: 'demo' }, {})).answer.capability, 'host.whoami@1')
  const set = await plugin({ sawe: program, config: '/c', state: '/s' }).read({ read: 'whoami', profile: 'demo' }, {})
  assert.deepEqual(set.folders, { config: '/c', state: '/s' })
  // A preference that is wrong is not a request that is wrong.
  const wrong = plugin({ sawe: program, config: 'relativa' }), told = await wrong.read({ read: 'whoami', profile: 'demo' })
  assert.deepEqual([told.kind, told.folders, (await wrong.environment()).folders], ['misconfigured', null, false])
  assert.match(lines('whoami', told).join(), /caminhos completos/)
  assert.equal((await plugin({ sawe: '/nada' }).read({ read: 'whoami', profile: 'demo' }, {})).kind, 'absent')
})

test('the panel chooses no capability, consumer or option', async () => {
  const { read } = plugin({ sawe: program })
  for (const given of [null, {}, { read: 'workflow.context@1' }, { read: 'constructor' }, { read: 'whoami', name: 'x' }, { read: 'whoami', consumer: 'coordinator' },
    { read: 'whoami', mode: 'x' }, { read: 'whoami', target: 'A/B#1' }, { read: 'doctor', target: 'A/B#1' }, { read: 'context', profile: 'demo' }, { read: 'context', profile: 'demo', target: 'a\nb' }, { read: 'whoami', profile: '--mode' }]) {
    await assert.rejects(read(given && { profile: 'demo', ...given }, {}), { code: 'invalid_params' }, JSON.stringify(given))
  }
  // refused before anything is read of the machine
  const untouched = {}
  activate({ host: { call: () => assert.fail('it asked Orca') }, panels: { handle: (name, run) => { untouched[name] = run } } })
  await assert.rejects(untouched.read({ read: 'whoami', profile: 'a b' }), { code: 'invalid_params' })
})

test('the measure has no value, path or branch', async () => {
  process.env.SAWE_TEST_VALUE = 'segredo'
  const found = await plugin({ sawe: program, folders: '/segredo' }).environment()
  assert.ok(found.variables.includes('SAWE_TEST_VALUE'))
  assert.deepEqual([found.sawe, found.settings, found.workspace], [true, { sawe: true, folders: true, config: false, state: false }, { focused: true, matched: true, remote: false }])
  assert.doesNotMatch(JSON.stringify(found), /segredo|\//)
})

test('an unknown code is shown, and an error does not become an empty context', () => {
  const answer = (more) => ({ kind: 'answer', answer: { protocol: 1, ...more } })
  assert.deepEqual(lines('context', answer({ status: 'denied', reasons: [{ code: 'NOVO' }] })), ['Sem resposta (denied)', 'NOVO'])
  assert.match(lines('context', answer({ status: 'denied', reasons: [{ code: 'POLICY_UNAVAILABLE' }] }))[1], /opa/)
  assert.deepEqual(lines('context', answer({ status: 'ok', result: {} })), ['Próximo: desconhecido (desconhecido)', 'Operações: desconhecido', 'Lacunas: desconhecido'])
  const read = (status, journal = 'read') => lines('context', answer({ status: 'ok', result: { operations: { status, items: [] }, sources: { journal: { status: journal } } } })).join()
  assert.match(read('unknown', 'unavailable'), /Operações: desconhecido.*Fonte journal: não lida/) // PN-14
  assert.match(read('none_recorded'), /Operações: 0/)
  assert.deepEqual(lines('doctor', answer({ status: 'ok', result: { checks: [] } })), ['Nenhuma verificação veio na resposta'])
  const none = lines('context', { folders: { config: '/c', state: '/s' }, ...answer({ status: 'ok', result: { operations: { items: [] }, sources: { journal: { status: 'read', why: 'there is no journal yet' } } } }) })
  assert.match(none[0], /Não há journal.*\/s/)
  assert.ok(none.includes('Operações: desconhecido'))
  assert.match(lines('whoami', answer({ status: 'ok', result: { recognized: false, why: 'UNKNOWN_CONSUMER' } })).join(), /não reconhecido.*panel/)
  assert.deepEqual(lines('doctor', answer({ status: 'blocked', details: { checks: [{ check: 'gh-auth', ok: false }] } })), ['gh-auth: falhou'])
  for (const kind of ['absent', 'misconfigured', 'foreign', 'timeout', 'cancelled', 'outro']) assert.equal(lines('context', { kind }).length, 1)
})

test('nothing in the plugin records, uses the network or reads HTML', () => {
  const root = new URL('../src/', import.meta.url)
  for (const name of readdirSync(root)) {
    const text = readFileSync(new URL(name, root), 'utf8')
    assert.doesNotMatch(text, /--mode|execute|(next|register|track|associate|reconcile)@1|sqlite|journal\.db/i, name)
    assert.doesNotMatch(text, /innerHTML|insertAdjacentHTML|document\.write|\bfetch\(|XMLHttpRequest|WebSocket|shell:\s*true|https?:/i, name)
  }
})
