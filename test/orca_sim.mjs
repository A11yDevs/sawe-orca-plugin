// An Orca that is not there: what its public code (v1.4.326) says of plugins, as far as the probe asks. It runs the real worker and the real
// page of prova/plugin, without a browser. One JSON line in, one out: { cli: [...] } is the CLI, and { person: [...] } what a person does.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { pathToFileURL } from 'node:url'

const real = globalThis.setTimeout
globalThis.setTimeout = (run, ms, ...more) => real(run, ms / 100, ...more) // nobody waits for real
const wrong = new Set(process.argv.slice(2)) // what this Orca does otherwise than its documentation says
const failure = (code) => Object.assign(new Error(code), { code })
const settle = () => new Promise((resolve) => real(resolve, 5))

const spaces = [1, 2, 3].map((n) => ({ id: `segredo-${n}::/segredo/w${n}`, kind: 'worktree', name: `nome-secreto-${n}`, branch: `ramo-${n}`, path: `/segredo/w${n}`, hostId: n === 3 ? null : 'local' }))
const world = { focus: 0, windows: [0], clipboard: '', opened: [], notified: 0, workers: 0 }
const plugins = new Map()
// A CLI dá o projeto que é uma pasta, sem dizer o tipo, mas não a pasta de um grupo de projetos.
const project = { id: 'segredo-p::/segredo/pasta', kind: 'folder', name: 'pasta-secreta', branch: null, path: '/segredo/pasta', hostId: 'local' }
const group = { id: 'folder:segredo-g', kind: 'folder', name: 'grupo-secreto', branch: null, path: '/segredo/grupo', hostId: null }
const context = (index) => ({ workspaceId: spaces[index].id, branch: spaces[index].branch, displayName: spaces[index].name, terminals: [] })
const forPage = ({ workspaceId, ...rest }) => rest // a page is not told an id that has the path in it

const methods = {
  'workspace.list': ['workspace:read', () => ({ workspaces: [...spaces, ...(wrong.has('no-folder') ? [] : [project]), group].map((one) => wrong.has('paths') ? { ...one, path: `/private${one.path}` } : one), truncated: false })],
  'workspace.readContext': ['workspace:read', () => context(world.focus)],
  'notifications.show': ['notifications:show', () => (world.notified += 1, { delivered: true })],
  'statusBar.update': [null, (_, plugin) => {
    if (!plugin.manifest.contributes.statusBarItems) throw failure('invalid_params')
    return { ok: true }
  }],
}
async function call(plugin, method, params) {
  if (!methods[method]) throw failure('unknown_method')
  const [need, run] = methods[method]
  if (need && !plugin.kinds.includes(need)) throw failure('capability_denied')
  return structuredClone(run(params, plugin))
}

async function worker(plugin) {
  if (plugin.worker) return plugin.worker
  const mine = plugin.worker = { handlers: {}, events: {}, pending: new Set(), dead: false }
  const { default: activate } = await import(`${pathToFileURL(join(plugin.folder, plugin.manifest.main))}?${world.workers += 1}`)
  await activate({
    api: { major: 1, minor: 10 }, grantedCapabilities: plugin.kinds,
    host: { call: (method, params) => call(plugin, method, params) },
    events: { on: (name, run) => { (mine.events[name] ??= []).push(run) } },
    panels: {
      handle: (name, run) => { mine.handlers[name] = run },
      post: (name, payload) => { if (!mine.dead) for (const page of plugin.pages) for (const run of page.posts[name] ?? []) run(structuredClone(payload)) },
    },
  })
  return mine
}
async function request(plugin, name, input, panel) {
  if (Date.now() < plugin.starting || (wrong.has('mute') && name === 'tell')) throw failure('unavailable')
  const mine = await worker(plugin)
  if (!mine.handlers[name]) throw failure('unknown_method')
  let fail
  const gone = new Promise((_, reject) => { fail = reject })
  mine.pending.add(fail)
  try {
    return structuredClone(await Promise.race([mine.handlers[name](structuredClone(input), { panel: { id: panel, surface: 'panel' } }), gone]))
  } finally {
    mine.pending.delete(fail)
  }
}
function stop(plugin) {
  const old = plugin.worker
  plugin.worker = null
  plugin.starting = wrong.has('slow-start') ? Date.now() + 40 : 0 // ms, while nobody is answered
  if (!old) return
  old.dead = true
  for (const fail of old.pending) fail(failure('unavailable'))
}
async function emit(name, payload) {
  for (const plugin of plugins.values()) {
    if (!plugin.approved) continue
    if (plugin.manifest.contributes.events?.some((one) => one.on === name)) for (const run of (await worker(plugin)).events[name] ?? []) run(structuredClone(payload))
    if (name === 'workspace.changed') for (const page of plugin.pages) page.changed()
  }
}

/** A page of a plugin, in one window. It has only the elements that the page has, and says so if another is asked for. */
function page(plugin, window) {
  const html = readFileSync(join(plugin.folder, 'panel.html'), 'utf8')
  const element = (more) => ({ listeners: [], textContent: '', disabled: false, addEventListener(_, run) { this.listeners.push(run) }, remove() {}, select() { mine.selected = this.value }, ...more })
  const elements = Object.fromEntries([...html.matchAll(/id="([a-z]+)"( disabled)?/g)].map(([, id, off]) => [id, element({ disabled: Boolean(off) })]))
  const mine = { id: `${plugin.manifest.id}-${window}-${Math.random()}`, window, posts: {}, events: [], elements, selected: null }
  // The route expects that each page is told of its own window. What the code of Orca suggests is `one-focus`: one for all of them.
  const seen = () => forPage(context(wrong.has('one-focus') ? world.focus : world.windows[window]))
  const navigator = { userActivation: { isActive: false } }
  mine.changed = () => plugin.kinds.includes('workspace:read') && mine.events.forEach((run) => run({ context: seen() }))
  mine.click = async (id) => {
    if (elements[id].disabled) return
    navigator.userActivation.isActive = true
    elements[id].listeners.forEach((run) => run({}))
    await settle()
    navigator.userActivation.isActive = false
  }
  const orca = {
    host: { call: async (name) => (name === 'workspace.readContext' ? (await call(plugin, name), seen()) : Promise.reject(failure('not_permitted'))) },
    on: (_, run) => { mine.events.push(run); real(() => mine.changed(), 0) },
    plugin: {
      on: (name, run) => { (mine.posts[name] ??= []).push(run) },
      request: async (name, input) => {
        if (name === 'slow' && wrong.has('refused')) throw failure('invalid_params') // it never gets to the worker
        if (name === 'slow' && wrong.has('other-error')) return request(plugin, name, input, mine.id).catch(() => { throw failure('action_failed') })
        if (name === 'slow' && wrong.has('stale')) { // the answer of the old worker comes after it is gone
          const { epoch } = await request(plugin, 'who', {}, mine.id), old = plugin.worker
          request(plugin, name, input, mine.id).catch(() => {})
          while (plugin.worker === old) await settle()
          return { epoch }
        }
        return request(plugin, name, input, mine.id)
      },
    },
    shell: { openExternal: async (url) => {
      if (!navigator.userActivation.isActive && !wrong.has('opens-alone')) throw failure('not_permitted')
      world.opened.push(url)
      return { opened: true }
    } },
  }
  const document = {
    getElementById: (id) => elements[id] ?? (() => { throw new Error(`no element ${id}`) })(),
    createElement: () => element(), body: { append() {} },
    execCommand: () => { if (!navigator.userActivation.isActive || wrong.has('no-copy')) return false; world.clipboard = mine.selected; return true },
  }
  new Function('window', 'document', 'navigator', readFileSync(join(plugin.folder, 'panel.js'), 'utf8'))({ orca }, document, navigator)
  plugin.pages.push(mine)
}

const by = (key) => [...plugins.values()].find((one) => `local.${one.manifest.id}` === key)
const flag = (words, name) => (words.includes(name) ? words[words.indexOf(name) + 1] : undefined)
const ok = (value) => ({ code: 0, out: JSON.stringify({ ok: true, result: value }) })
async function cli(words) {
  const what = words.slice(0, 3).join(' ')
  if (words[0] === '--version') return { code: 0, out: '1.4.326' }
  if (what.startsWith('plugin validate')) return { code: 0, out: '' }
  if (what === 'plugin dev load') {
    const manifest = JSON.parse(readFileSync(join(words[3], 'orca-plugin.json'), 'utf8'))
    const plugin = { folder: words[3], manifest, kinds: manifest.capabilities.map((one) => one.kind), pages: [], worker: null, approved: false }
    const print = `ap1-${createHash('sha256').update(JSON.stringify(manifest)).digest('hex').slice(0, 12)}`
    plugins.set(words[3], plugin)
    const extra = (kind) => (wrong.has(kind) ? [{ kind: 'terminal:send', description: 'x' }] : [])
    const row = (kind) => ({ pluginKey: `local.${manifest.id}`, execution: 'trusted-worker', capabilities: [...manifest.capabilities, ...extra(kind)] })
    if (flag(words, '--approve') !== print && !wrong.has('approved-more')) {
      const { pluginKey, ...grants } = row('asks-more')
      const error = { code: 'approval_required', message: `Approving grants access to ${words[3]}`, data: { pluginKey, approvalFingerprint: print, ...(wrong.has('asks-unsaid') ? {} : { grants }) } }
      return { code: 1, out: JSON.stringify({ ok: false, error }) }
    }
    plugin.approved = true
    if (manifest.contributes.statusBarItems) await worker(plugin)
    return ok({ pluginKey: `local.${manifest.id}`, plugin: row('approved-more') })
  }
  if (what === 'plugin dev unload' && wrong.has('stays')) return { code: 1, out: '' }
  if (what === 'plugin dev unload') return plugins.delete(words[3]) ? { code: 0, out: '' } : { code: 1, out: '' }
  if (what === 'plugin dev request') {
    try {
      return ok({ name: words[4], result: await request(plugins.get(words[3]), words[4], JSON.parse(flag(words, '--data')), 'orca-cli') })
    } catch (error) {
      return { code: 1, out: JSON.stringify({ ok: false, error: { code: 'plugin_request_failed', data: { requestCode: error.code ?? String(error) } } }) }
    }
  }
  if (what.startsWith('plugin open')) {
    const plugin = by(words[2])
    if (!plugin.pages.some((one) => one.window === 0)) page(plugin, 0)
    await settle()
    return { code: 0, out: '' }
  }
  if (what.startsWith('plugin restart')) return stop(by(flag(words, '--plugin'))), { code: 0, out: '' }
  if (what.startsWith('worktree list')) return ok({ worktrees: [...spaces, project].map(({ id, path, hostId }) => ({ id, path, ...(hostId ? { hostId } : {}) })), totalCount: spaces.length + 1, truncated: false })
  return { code: 2, out: `unknown command ${what}` }
}

const row = ({ id, kind, path, branch }) => ({ workspaceId: id, workspaceListId: id, kind, path, branch })
const person = {
  async focus(index, window = 0) {
    world.focus = world.windows[window] = index
    if (!wrong.has('no-events')) await emit('workspace.changed', { context: context(index) })
  },
  async create() {
    spaces.push({ id: 'segredo-novo', kind: 'worktree', name: 'novo-secreto', branch: 'novo', path: '/segredo/novo', hostId: 'local' })
    await emit('workspace.created', row(spaces.at(-1)))
  },
  async remove() {
    await emit('workspace.removed', row(spaces.pop()))
  },
  async agent() {
    const states = wrong.has('no-agent') ? ['done'] : wrong.has('no-state') ? ['working', undefined] : ['working', 'done']
    for (const [index, state] of states.entries()) await emit('agent.status.changed', { ...row(spaces[world.focus]), paneKey: wrong.has('two-agents') ? `p${index}` : 'p', title: 'titulo-secreto', state })
  },
  async window(index) {
    world.windows[1] = index
    for (const plugin of plugins.values()) page(plugin, 1)
  },
  async one() { // the second window is closed
    for (const plugin of plugins.values()) plugin.pages = plugin.pages.filter((each) => each.window === 0)
  },
  async click(id, window = 0) {
    for (const plugin of plugins.values()) for (const one of plugin.pages.filter((each) => each.window === window)) await one.click(id)
  },
  async closed(minutes) { // the panel is closed, and that time goes by
    for (const plugin of plugins.values()) {
      plugin.pages = []
      if (minutes > 5 && !wrong.has('none-stops') && (wrong.has('all-stop') || !plugin.manifest.contributes.statusBarItems)) stop(plugin)
    }
  },
  async world() { return { clipboard: world.clipboard, opened: world.opened, notified: world.notified, loaded: plugins.size } },
}

for await (const line of createInterface({ input: process.stdin })) {
  const { cli: words, person: does } = JSON.parse(line)
  const answer = words ? await cli(words) : await person[does[0]](...does.slice(1))
  await settle()
  process.stdout.write(`${JSON.stringify(answer ?? null)}\n`)
}
process.exit(0)
