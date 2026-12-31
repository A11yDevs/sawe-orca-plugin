// The real queries, over the document example of SAWE and without Orca. SAWE_REPO: a clone; SAWE_PYTHON: a Python with it installed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { ask, bases, locate, tools } from '../src/sawe.mjs'
import { blocks } from '../src/told.js'

const { SAWE_REPO: repo, SAWE_PYTHON: python } = process.env
const skip = repo && python ? false : 'SAWE_REPO and SAWE_PYTHON were not given'
if (skip && process.env.SAWE_REQUIRE) throw new Error(skip)
const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-'))
after(() => rmSync(folder, { recursive: true, force: true }))
const example = join(folder, 'documents'), state = join(folder, 'state'), program = join(folder, 'bin-sawe')
if (!skip) {
  cpSync(join(repo, 'examples/documents'), example, { recursive: true })
  writeFileSync(program, `#!/bin/sh\nexec '${python}' '${fileURLToPath(new URL('./host.py', import.meta.url))}' '${example}' '${state}' "$@"\n`)
  chmodSync(program, 0o755)
}
const query = (name, value, { path = locate({ sawe: program }).path, profile = 'documents' } = {}) => ask({ program, path, folders: bases(), profile, name, value })
const report = { target: 'report', compact: true }

test('the consumer panel is recognized and reads a context, and nothing is created', { skip }, async () => {
  assert.equal(tools(locate({ sawe: program }).path).opa, true, 'this test needs opa in the PATH')
  const who = await query('host.whoami@1')
  assert.deepEqual([who.answer.result.recognized, who.answer.result.consumer, who.answer.result.assurance], [true, 'panel', 'declared'])
  const { answer } = await query('workflow.context@1', report)
  assert.deepEqual([answer.status, answer.result.now], ['ok', { next: 'extract', next_kind: 'action' }])
  const [next] = blocks({ id: 'E-13', result: answer.result }, { folders: { state } })
  assert.equal(next.items[0].text, 'Recomendação: extract')
  assert.match(next.items[1].text, /Não há journal/)
  assert.equal((await query('workflow.status@1')).answer.result.pending.length, 0)
  assert.equal(existsSync(state), false)
})

test('without opa the consumer is recognized and the work is denied', { skip }, async () => {
  const path = dirname(python) + ':/nothing'
  assert.equal((await query('host.whoami@1', {}, { path })).answer.result.recognized, true)
  assert.deepEqual((await query('workflow.context@1', report, { path })).answer.reasons, [{ code: 'POLICY_UNAVAILABLE' }])
})

test('unknown profile', { skip }, async () => {
  const { answer } = await query('host.whoami@1', {}, { profile: 'nenhum' })
  assert.deepEqual([answer.result.recognized, answer.result.why], [false, 'PROFILE_UNREADABLE'])
  assert.equal((await query('workflow.context@1', report, { profile: 'nenhum' })).answer.error.code, 'UNKNOWN_CAPABILITY')
})

// The installed sawe itself, with its own layout: two environments whose profile and work have the same names.
test('the journal read is the one of the given state folder', { skip }, async () => {
  const sawe = join(dirname(python), 'sawe')
  const made = (name, pending) => {
    const config = join(folder, name, 'config'), given = join(folder, name, 'state')
    mkdirSync(join(config, 'sawe/profiles'), { recursive: true })
    cpSync(join(repo, 'tests/fixtures/domains/software-development'), join(config, 'sawe/domains/software-development'), { recursive: true })
    cpSync(join(repo, 'integration/profiles/acessilia-observe.json'), join(config, 'sawe/profiles/acessilia-observe.json'))
    if (pending) execFileSync(python, [fileURLToPath(new URL('../tools/seed.py', import.meta.url)), join(given, 'sawe')])
    return { config, state: given }
  }
  const one = made('one', true), two = made('two', false)
  const { path } = locate({ sawe })
  const status = async (folders) => (await ask({ program: sawe, path, folders, profile: 'acessilia-observe', name: 'workflow.status@1' })).answer
  assert.equal((await status(one)).result.pending.length, 2) // one for each kind that the number may be of
  assert.equal((await status(two)).result.pending.length, 0)
  assert.equal((await status({ config: two.config, state: one.state })).result.pending.length, 2)
})
