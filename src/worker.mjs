// The worker of the plugin: it takes what the panel asks to `sawe`. It only reads.
import { ask, bases, checkProfile, checkTarget, Invalid, locate, tools } from './sawe.mjs'

// What the panel may ask for, with which fields and which value. It never says a command or the name of a capability.
const READS = {
  whoami: { name: 'host.whoami@1', fields: ['read', 'profile'], value: () => ({}) },
  doctor: { name: 'host.doctor@1', fields: ['read', 'profile'], value: () => ({}) },
  context: { name: 'workflow.context@1', fields: ['read', 'profile', 'target'], value: ({ target }) => ({ target: checkTarget(target), compact: true }) },
}

export default function activate(orca) {
  const located = async () => {
    const { settings } = await orca.host.call('settings.get', {})
    const text = (value) => (typeof value === 'string' ? value : '')
    const told = Object.fromEntries(['sawe', 'folders', 'config', 'state'].map((key) => [key, text(settings[key])]))
    return { told, ...locate(told) }
  }

  orca.panels.handle('read', async (input, { signal } = {}) => {
    const given = input ?? {}
    if (typeof given !== 'object' || !Object.hasOwn(READS, given.read)) throw new Invalid('invalid request')
    const { name, fields, value } = READS[given.read]
    if (Object.keys(given).some((one) => !fields.includes(one))) throw new Invalid('invalid request')
    const profile = checkProfile(given.profile), asked = value(given)
    const { told, program, path } = await located()
    const folders = bases(told)
    const found = await ask({ program, path, folders, profile, name, value: asked, signal })
    return { at: new Date().toISOString(), folders, ...found }
  })

  // To measure an installation: names, yes and no, and versions. No value of a variable, and no path.
  orca.panels.handle('environment', async () => {
    const { told, program, path } = await located()
    const focused = await orca.host.call('workspace.readContext', {})
    const { workspaces } = await orca.host.call('workspace.list', {})
    const mine = workspaces.find((one) => one.id === focused?.workspaceId)
    return {
      api: orca.api, runtime: { node: process.versions.node ?? null, bun: process.versions.bun ?? null }, platform: process.platform,
      variables: Object.keys(process.env).sort(), settings: Object.fromEntries(Object.entries(told).map(([key, value]) => [key, value !== ''])),
      sawe: program !== null, folders: bases(told) !== null, tools: tools(path), workspace: { focused: focused !== null, matched: mine !== undefined, remote: Boolean(mine?.hostId && mine.hostId !== 'local') },
    }
  })
}
