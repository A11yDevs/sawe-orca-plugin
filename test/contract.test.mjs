// The real queries, over the document example of SAWE and without Orca. SAWE_REPO: a clone; SAWE_PYTHON: a Python with it installed.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { after, test } from 'node:test'
import { STATES } from '../src/list.js'
import { ask, bases, locate, tools } from '../src/sawe.mjs'
import { situation, supportOf } from '../src/flow.js'
import { blocks, events, foreseen, known, planned, translated } from '../src/told.js'
import { about, of, orcaOf } from './orca.mjs'

const { SAWE_REPO: repo, SAWE_PYTHON: python } = process.env
const skip = repo && python ? false : 'SAWE_REPO and SAWE_PYTHON were not given'
if (skip && process.env.SAWE_REQUIRE) throw new Error(skip)
// The published 1.4.0 is also supported: what it does not tell is said not to be known, and nothing fails.
const older = !skip && execFileSync(python, ['-c', 'import importlib.metadata as m; print(m.version("sawe-engine"))'], { encoding: 'utf8' }).startsWith('1.4.')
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
  assert.equal(supportOf(await query('reflect.describe@1', { capability: 'workflow.context@1' })), older ? 'no' : 'yes') // although the profile does not list it
  if (!older) {
    const { now } = (await query('workflow.context@1', { ...report, stages: true })).answer.result
    assert.deepEqual([now.stages.path, now.stages.actions.map((one) => one.action)], [null, ['extract', 'validate', 'correct', 'decide_export']])
  }
  assert.equal((await query('workflow.plan@1', { target: 'report' })).answer.error.code, 'UNKNOWN_CAPABILITY')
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
  assert.equal((await status(one)).result.pending.length, 1)
  assert.equal((await status(two)).result.pending.length, 0)
  assert.equal((await status({ config: two.config, state: one.state })).result.pending.length, 1)
})

test('P1-11: every reason and every kind of event that SAWE declares has a phrase', { skip }, () => {
  const declared = JSON.parse(execFileSync(python, [fileURLToPath(new URL('./declared.py', import.meta.url)), repo], { encoding: 'utf8' }))
  assert.ok(declared.reasons.length > 90 && declared.events.length > 15)
  const { ended, ...active } = STATES // the panel tells apart what SAWE only says that has not ended
  assert.deepEqual([Object.values(active).flat().sort(), [...ended].sort()], [[...declared.states.going].sort(), [...declared.states.ended].sort()])
  assert.deepEqual([...declared.reasons, ...declared.events].filter((one) => !known(one)), [])
  for (const [kind, names] of Object.entries(declared.names)) {
    assert.ok(names.length > 1, kind)
    assert.deepEqual(names.filter((one) => !translated(kind, one)), [], kind) // P4-08
  }
  assert.ok(declared.names.plan.length > 60)
  assert.match(events({ kind: 'answer', answer: { status: 'ok', result: { state: 'x', events: [{ at: 1, kind: 'novo' }] } } })[1], /: novo$/) // a new one is shown as it came
})

// The worker, the situations and the words, over the installed sawe: what a person sees in a workspace without a work.
test('P1-02 and P1-05: the options of a real installation, with a profile that is broken and one that does not know the panel', { skip }, async () => {
  const home = join(folder, 'options'), profiles = join(home, 'config/sawe/profiles'), one = join(repo, 'integration/profiles/acessilia-observe.json')
  const orca = orcaOf({ sawe: join(dirname(python), 'sawe'), config: join(home, 'config'), state: join(home, 'state') })
  const page = async () => {
    const view = await orca.view({})
    const found = await situation(view, (read) => (read === 'options' ? orca.options(of(view)) : orca.ask({ ...about(view), read })))
    return { found, text: blocks(found, view).flatMap((part) => part.items.flatMap((item) => [item.button, item.text, item.quote])).filter(Boolean).join('\n') }
  }
  assert.match((await page()).text, /Não há configuração em/)
  assert.equal(existsSync(home), false) // and looking created nothing
  mkdirSync(profiles, { recursive: true })
  cpSync(join(repo, 'tests/fixtures/domains/software-development'), join(home, 'config/sawe/domains/software-development'), { recursive: true })
  assert.match((await page()).text, /Não há nenhum perfil em/)
  cpSync(one, join(profiles, 'acessilia-observe.json'))
  const alone = await page()
  assert.match(alone.text, /Usar o perfil acessilia-observe/)
  assert.match(alone.text, older ? /Esta versão da sawe não diz se o journal existe/ : /Não há journal em \S+journal\.db\. Confira/)
  assert.equal(existsSync(join(home, 'state')), false)
  writeFileSync(join(profiles, 'quebrado.json'), '{')
  const other = JSON.parse(readFileSync(one, 'utf8'))
  delete other.config.operations.consumers.panel
  writeFileSync(join(profiles, 'sem-painel.json'), JSON.stringify({ ...other, name: 'sem-painel' }))
  execFileSync(python, [fileURLToPath(new URL('../tools/seed.py', import.meta.url)), join(home, 'state/sawe')])
  const { text, found } = await page()
  assert.match(text, /Perfil com erro: quebrado\n.*quebrado\.json/)
  assert.match(text, /Associar A11yDevs\/acessilia#1, perfil acessilia-observe/)
  assert.match(text, /Perguntei a 2 de 2 perfis, e 1 respondeu[^]*Perfil sem-painel: não reconhece o painel/)
  assert.doesNotMatch(text, /nenhuma operação/i)
  const view = await orca.view({}), { profile, target } = found.options[0]
  assert.deepEqual((await orca.associate({ ...of(view), profile, target })).association, { profile: 'acessilia-observe', target: 'A11yDevs/acessilia#1' })
})

test('Q10: a work in the whole panel, and what this sawe does not tell is said so', { skip }, async () => {
  const orca = orcaOf({ sawe: program })
  await orca.associate({ ...of(await orca.view({})), profile: 'documents', target: 'report' })
  const found = await situation(await orca.view({}), async (read) => orca.ask({ ...about(await orca.view({})), read })), view = await orca.view({})
  const parts = blocks(found, view), text = (title) => parts.find((one) => one.title === title)?.items.map((one) => one.text ?? one).join('\n')
  assert.equal(found.result?.now.next, 'extract', JSON.stringify(found))
  assert.match(text('Próximo passo'), /^Recomendação: extract/)
  if (older) assert.equal(text('Fluxo do trabalho'), 'Esta sawe não informa as etapas. O resto do painel não depende disso')
  else assert.equal(text('Fluxo do trabalho'), undefined)
  // The profile does not list the plan, and the panel does not know that this is why.
  const plan = foreseen(planned(null, await orca.ask({ ...about(await orca.view({})), read: 'plan' })), view.last).map((one) => one.text ?? one).join('\n')
  assert.match(plan, /O painel não sabe qual dos dois \(UNKNOWN_CAPABILITY\)/)
})
