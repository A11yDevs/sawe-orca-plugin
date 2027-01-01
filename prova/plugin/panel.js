// The page of the probe. The name of the workspace is shown here, for the person to compare, and is never in the report.
const { orca } = window
const at = (id) => document.getElementById(id)
const say = (text) => { at('status').textContent = text }
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const code = (error) => String(error?.code ?? 'unknown')
const about = (context) => (context ? { name: context.displayName, branch: context.branch } : null)
const tell = (what, more) => orca.plugin.request('tell', { about: what, ...more })
let event = null, url = '', text = ''

orca.on('workspace.changed', ({ context }) => {
  event = about(context)
  at('workspace').textContent = event?.name ?? 'nenhum'
})

async function here() {
  const context = about(await orca.host.call('workspace.readContext', {}).catch(() => null))
  await orca.plugin.request('here', { event, context })
}
orca.plugin.on('roll', here)
at('here').addEventListener('click', async () => {
  await tell('here', {})
  say('Anotado. Volte ao terminal.')
})

async function open(clicked) {
  try {
    const { opened, reason = null } = await orca.shell.openExternal(url)
    return { clicked, opened, code: reason }
  } catch (error) {
    return { clicked, opened: false, code: code(error) }
  }
}
orca.plugin.on('url', (given) => {
  url = given
  at('open').disabled = false
})
orca.plugin.on('open', async () => {
  // A click counts for some seconds after it. Only once it no longer does is this without one.
  for (let turn = 0; turn < 20 && navigator.userActivation?.isActive; turn += 1) await wait(500)
  if (navigator.userActivation?.isActive) return tell('open', { clicked: false, opened: false, code: 'still_active' })
  await tell('open', await open(false))
})
at('open').addEventListener('click', async () => tell('open', await open(true)))

orca.plugin.on('text', (given) => {
  text = given
  at('copy').disabled = false
})
at('copy').addEventListener('click', async () => {
  // Orca gives a page no Clipboard API. This is what its code says still works, with a click.
  const field = Object.assign(document.createElement('textarea'), { value: text })
  document.body.append(field)
  field.select()
  const copied = document.execCommand('copy')
  field.remove()
  say(copied ? 'Copiado. Volte ao terminal e cole.' : 'O Orca não deixou copiar.')
  await tell('copy', { copied })
})

orca.plugin.on('slow', async (token) => {
  let outcome
  try {
    outcome = { token, epoch: (await orca.plugin.request('slow', { token }, { timeoutMs: 60_000 })).epoch, code: null }
  } catch (error) {
    outcome = { token, epoch: null, code: code(error) }
  }
  // To the worker that there is now, which may be another, and may still be starting.
  for (let turn = 0; turn < 20; turn += 1) {
    try {
      return await tell('slow', outcome)
    } catch {
      await wait(500)
    }
  }
})
