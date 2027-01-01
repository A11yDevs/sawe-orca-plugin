import assert from 'node:assert/strict'
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { after, test } from 'node:test'
import { ask, bases, DIAGNOSE, locate, login, QUERIES, tools } from '../src/sawe.mjs'

const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-'))
after(() => rmSync(folder, { recursive: true, force: true }))
const script = (name, body) => {
  const path = join(folder, name)
  writeFileSync(path, `#!/bin/sh\n${body}\n`)
  chmodSync(path, 0o755)
  return path
}
const base = { path: '/usr/bin:/bin', folders: { config: '/c', state: '/s' }, profile: 'demo', name: 'host.whoami@1' }
const envelope = (more) => JSON.stringify({ protocol: 1, capability: 'host.whoami@1', status: 'ok', result: {}, ...more })

test('the arguments go as a list, with a fixed consumer and no mode', async () => {
  const program = script('args', `printf '%s\\n' "$@" > '${folder}/args.txt'; printf '%s' '${envelope()}'`)
  const target = `a"b'; touch ${folder}/ran; $(touch ${folder}/ran) #1`
  const found = await ask({ ...base, program, name: 'workflow.context@1', value: { target } })
  const { readFileSync } = await import('node:fs')
  assert.deepEqual(readFileSync(`${folder}/args.txt`, 'utf8').trimEnd().split('\n'),
    ['--profile', 'demo', '--consumer', 'panel', 'workflow.context@1', JSON.stringify({ target })])
  assert.equal(existsSync(`${folder}/ran`), false)
  assert.equal(found.kind, 'foreign') // it answered for another capability
})

test('a refusal with a non-zero exit code is an answer', async () => {
  const program = script('denied', `printf '%s' '${envelope({ status: 'denied', reasons: [{ code: 'X' }] })}'; exit 2`)
  const found = await ask({ ...base, program })
  assert.deepEqual([found.kind, found.exit, found.answer.reasons[0].code], ['answer', 2, 'X'])
})

test('what is not of the contract is told as such', async () => {
  for (const [n, out] of ['', 'texto', 'null', '{"status":"error","type":"UsageError"}', envelope({ protocol: 2 }), envelope({ result: undefined }), envelope({ result: null })].entries()) {
    assert.equal((await ask({ ...base, program: script(`foreign${n}`, `printf '%s' '${out}'; exit 1`) })).kind, 'foreign', out)
  }
  const large = script('large', `printf '%s' '${envelope()}'; head -c 5000 /dev/zero | tr '\\0' ' '; sleep 20`)
  const found = await ask({ ...base, program: large, bytes: 1000 })
  assert.equal(found.kind, 'foreign')
  assert.ok(found.ms < 10_000)
})

test('no program', async () => {
  assert.equal((await ask({ ...base, program: null })).kind, 'absent')
  assert.equal((await ask({ ...base, program: join(folder, 'nothing') })).kind, 'absent')
  assert.equal((await ask({ ...base, program: null, folders: null })).kind, 'misconfigured')
  // Cancelled comes before anything else, and a defect of the caller is not a program that is missing.
  assert.equal((await ask({ ...base, program: null, folders: null, signal: AbortSignal.abort() })).kind, 'cancelled')
  await assert.rejects(ask({ ...base, program: script('any', ''), folders: {} }))
})

test('a timeout and a cancellation end its children too', async () => {
  for (const kind of ['timeout', 'cancelled']) {
    const mark = join(folder, `child-${kind}`)
    const program = script(`slow-${kind}`, `(sleep 1.5; touch '${mark}') & wait`)
    const control = new AbortController()
    if (kind === 'cancelled') setTimeout(() => control.abort(), 300)
    const found = await ask({ ...base, program, timeoutMs: kind === 'timeout' ? 300 : 10_000, signal: control.signal })
    assert.equal(found.kind, kind)
    await wait(1800)
    assert.equal(existsSync(mark), false, kind)
  }
})

test('only the listed queries, and valid names, reach a process', () => {
  const program = script('never', `touch '${folder}/started'`)
  for (const more of [{ name: 'workflow.nosuch@1' }, { name: '--mode' }, { profile: '--mode' }, { profile: 'a b' }, { profile: '' }, { profile: undefined },
    { name: 'reflect.describe@1' }, { name: 'reflect.describe@1', value: { capability: 'workflow.register@1' } }]) {
    assert.throws(() => ask({ ...base, program, ...more }), { code: 'invalid_params' })
  }
  assert.equal(existsSync(`${folder}/started`), false)
  assert.deepEqual([...QUERIES].sort(), ['host.diagnose@1', 'host.doctor@1', 'host.whoami@1', 'reflect.describe@1', 'workflow.context@1', 'workflow.operation@1', 'workflow.plan@1', 'workflow.status@1'])
})

test('the PATH has the folder of sawe, the given ones, those of the worker and the usual ones, absolute only', async () => {
  const program = script('sawe', `printf '%s' "$PATH" > '${folder}/path.txt'; env > '${folder}/env.txt'`)
  script('opa', '')
  const env = { PATH: '/usr/bin:/bin:relative:', ELECTRON_RUN_AS_NODE: '1', HOME: '/h' }
  const found = locate({ sawe: program, folders: ' /extra : outra' }, env)
  assert.equal(found.program, program)
  assert.equal(found.path, `${folder}:/extra:/usr/bin:/bin:/opt/homebrew/bin:/usr/local/bin:${homedir()}/.local/bin`)
  assert.equal(locate({ folders: folder }, env).program, program)
  for (const sawe of ['sawe', './sawe', folder, `${folder}/nothing`]) assert.equal(locate({ sawe, folders: folder }, env).program, null, sawe)
  assert.equal(tools(found.path).opa, true)
  assert.equal(tools('/nothing').opa, false)
  await ask({ ...base, program, path: found.path, env })
  const { readFileSync } = await import('node:fs')
  assert.equal(readFileSync(`${folder}/path.txt`, 'utf8'), found.path)
  assert.doesNotMatch(readFileSync(`${folder}/env.txt`, 'utf8'), /ELECTRON/)
  assert.match(readFileSync(`${folder}/env.txt`, 'utf8'), /^XDG_CONFIG_HOME=\/c$/m)
  assert.match(readFileSync(`${folder}/env.txt`, 'utf8'), /^XDG_STATE_HOME=\/s$/m)
})

test('the base folders are the given ones or the usual ones of sawe, and never relative', () => {
  assert.deepEqual(bases({ config: ' /c ', state: '~/s' }), { config: '/c', state: join(homedir(), 's') })
  assert.deepEqual(bases(), { config: join(homedir(), '.config'), state: join(homedir(), '.local/state') })
  for (const given of [{ config: 'c' }, { state: './s' }]) assert.equal(bases(given), null)
})

test('gh finds the usual login if the folder of configuration has none, and the one of that folder if it has', async () => {
  const usual = { GH_CONFIG_DIR: join(homedir(), '.config/gh') }, config = join(folder, 'config')
  mkdirSync(join(config, 'gh'), { recursive: true })
  writeFileSync(join(config, 'gh/config.yml'), '') // gh itself writes this one without a login
  assert.deepEqual(login(config, {}), usual)
  const program = script('login', `printf '%s' "$GH_CONFIG_DIR" > '${folder}/login.txt'`)
  const { GH_CONFIG_DIR: _, ...env } = process.env
  const given = async (more = {}) => {
    await ask({ ...base, program, folders: { config, state: '/s' }, env: { ...env, ...more } })
    const { readFileSync } = await import('node:fs')
    return readFileSync(`${folder}/login.txt`, 'utf8')
  }
  assert.equal(await given(), usual.GH_CONFIG_DIR)
  assert.equal(await given({ GH_CONFIG_DIR: '/mine' }), '/mine')
  writeFileSync(join(config, 'gh/hosts.yml'), '')
  assert.equal(await given(), '')
})

test('a timeout with partial output is a timeout, and not an answer out of the contract', async () => {
  const program = script('partial', `printf '{"protocol":1,"capa'; sleep 20`)
  assert.equal((await ask({ ...base, program, timeoutMs: 400 })).kind, 'timeout')
})

test('D-P1-1: the diagnosis is the only query without a profile, and never has one', async () => {
  const program = script('alone', `printf '%s\\n' "$@" > '${folder}/alone.txt'; printf '%s' '${envelope({ capability: DIAGNOSE })}'`)
  const { profile, ...rest } = base
  assert.equal((await ask({ ...rest, program, name: DIAGNOSE })).kind, 'answer')
  const { readFileSync } = await import('node:fs')
  assert.deepEqual(readFileSync(`${folder}/alone.txt`, 'utf8').trimEnd().split('\n'), ['--consumer', 'panel', DIAGNOSE, '{}'])
  assert.throws(() => ask({ ...rest, program, profile, name: DIAGNOSE }), { code: 'invalid_params' })
  for (const name of QUERIES.filter((one) => one !== DIAGNOSE)) assert.throws(() => ask({ ...rest, program, name }), { code: 'invalid_params' }, name)
})

test('D-P1-3: ~/.local/bin is looked at last, another installation is told by its real path, and a wrong path takes no other', () => {
  const at = (name) => {
    mkdirSync(join(folder, name, '.local/bin'), { recursive: true })
    return join(folder, name)
  }
  const home = at('home'), one = join(at('one'), 'sawe'), link = join(at('link'), 'sawe'), own = join(home, '.local/bin/sawe')
  for (const path of [one, own]) {
    writeFileSync(path, '#!/bin/sh\n')
    chmodSync(path, 0o755)
  }
  symlinkSync(one, link)
  const before = process.env.HOME
  process.env.HOME = home
  try {
    const env = { PATH: '/nothing' }
    assert.equal(locate({}, env).program, own)
    const found = locate({ folders: `${join(folder, 'link')}:${join(folder, 'one')}` }, env)
    assert.deepEqual([found.program, found.place.others], [link, [own]]) // the link and what it points to are the same one
    assert.equal(found.place.searched.at(-1), join(home, '.local/bin'))
    const wrong = locate({ sawe: '/nothing/sawe' }, env)
    assert.deepEqual([wrong.program, wrong.place.given, wrong.place.others], [null, '/nothing/sawe', [own]])
  } finally {
    process.env.HOME = before
  }
})
