// The worker itself, in an Orca that is not there.
import activate from '../src/worker.mjs'

/** Orca, as far as the worker asks it. What it holds may be changed by the test. */
export function orcaOf(settings, { capabilities = ['workspace:read', 'settings:own', 'storage:own', 'agent:read'], events = true } = {}) {
  const handlers = {}, listeners = [], agents = []
  const orca = {
    settings, storage: new Map(), focused: 'w1', calls: [], posted: [],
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
    api: { major: 1, minor: 10 }, host: { call: async (name, params) => {
      orca.calls.push(name)
      for (let n = 0; orca.slow && name === 'storage.set' && n < 50; n += 1) await new Promise(setImmediate) // another may read meanwhile
      return answers[name](params)
    } },
    grantedCapabilities: capabilities,
    ...(events ? { events: { on: (name, run) => name === 'agent.status.changed' && agents.push(run) } } : {}),
    panels: { handle: (name, run) => { handlers[name] = run }, post: (name, value) => { orca.posted.push([name, value]); orca.heard?.(name, value) } }, settings: { onDidChange: (run) => listeners.push(run) } })
  return Object.assign(orca, handlers, { changed: () => listeners.forEach((run) => run({ key: 'sawe' })),
    /** What Orca tells of an agent. The title is a trap: nobody may read it. */
    agent: (id, state) => agents.forEach((run) => run(Object.defineProperty({ workspaceId: id, paneKey: 'p', state }, 'title', { enumerable: true, get() { throw new Error('the title was read') } }))) })
}
/** Of which view: for a choice. And of which context: for a reading. */
export const of = ({ epoch, generation }) => ({ epoch, generation })
export const about = ({ epoch, generation, context }) => ({ epoch, generation, context })
