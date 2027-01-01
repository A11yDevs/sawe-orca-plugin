// The worker itself, in an Orca that is not there.
import activate from '../src/worker.mjs'

/** Orca, as far as the worker asks it. What it holds may be changed by the test. */
export function orcaOf(settings) {
  const handlers = {}, listeners = []
  const orca = {
    settings, storage: new Map(), focused: 'w1', calls: [],
    workspaces: [{ id: 'w1', name: 'um', path: '/segredo', hostId: 'local' }, { id: 'w2', name: 'dois', path: '/x', hostId: null }, { id: 'far', name: 'longe', path: '/y', hostId: 'ssh:h' }],
  }
  const answers = {
    'settings.get': () => ({ settings: orca.settings }),
    'workspace.readContext': () => (orca.focused ? { workspaceId: orca.focused, branch: 'segredo', displayName: 'x', terminals: [] } : null),
    'workspace.list': () => ({ workspaces: orca.workspaces, truncated: false }),
    'storage.get': ({ key }) => ({ value: orca.storage.get(key) ?? null }),
    'storage.set': ({ key, value }) => (orca.storage.set(key, value), { ok: true }),
    'storage.delete': ({ key }) => (orca.storage.delete(key), { ok: true }),
  }
  activate({
    api: { major: 1, minor: 10 }, host: { call: async (name, params) => (orca.calls.push(name), answers[name](params)) },
    panels: { handle: (name, run) => { handlers[name] = run } }, settings: { onDidChange: (run) => listeners.push(run) } })
  return Object.assign(orca, handlers, { changed: () => listeners.forEach((run) => run({ key: 'sawe' })) })
}
export const of = ({ epoch, generation }) => ({ epoch, generation })
