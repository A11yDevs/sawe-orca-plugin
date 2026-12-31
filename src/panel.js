// The page. What comes from an answer goes in as text, never as HTML or as a link: somebody else may have written it.
import { kept, OLD_MS, situation, whole } from './flow.js'
import { blocks, diagnosis, events, old, time } from './told.js'

const { orca } = window
const at = (id) => document.getElementById(id)
const el = (tag, props = {}, ...children) => {
  const made = Object.assign(document.createElement(tag), props)
  made.append(...children)
  return made
}
let view = null, asking = false, wanted = null // `wanted`: what takes the focus once it is in sight
let before = '' // the work that is being changed for another: its repository serves the next one

const request = (name, input) => orca.plugin.request(name, input, { timeoutMs: 120_000 })
// Always of the view that began it: a situation that goes on after the context changed must not ask in the name of the new one.
const asker = ({ epoch, generation }) => (read, more = {}) => request('ask', { epoch, generation, read, ...more })
const say = (text) => { at('status').textContent = text }

function busy(is) {
  asking = is
  // Not `disabled`, which would take the focus from the button.
  for (const one of ['refresh', 'diagnose']) at(one).setAttribute('aria-disabled', String(is))
}

function item(one) {
  const made = el('li')
  if (one.warning) made.append(el('strong', { textContent: 'Atenção: ' }))
  if (one.target) {
    made.append(el('button', { type: 'button', textContent: `Associar ${one.text}`, onclick: () => associate(view.association.profile, one.target) }))
    made.firstChild.dataset.key = `target ${one.target}`
    return made
  }
  made.append(el(one.strong ? 'strong' : 'span', { textContent: one.text }))
  if (one.quote) made.append(el('blockquote', { textContent: `Citação: “${one.quote}”` }))
  if (one.operation) {
    const list = el('ul', { hidden: true })
    const button = el('button', { type: 'button', textContent: `Eventos de ${one.operation}` })
    button.dataset.key = `operation ${one.operation}`
    button.setAttribute('aria-expanded', 'false')
    button.addEventListener('click', () => open(button, list, one.operation))
    made.append(el('br'), button, list)
  }
  return made
}

async function open(button, list, operation) {
  if (!list.hidden) {
    list.hidden = true
    button.setAttribute('aria-expanded', 'false')
    return
  }
  if (asking) return say('Espere a consulta em andamento terminar.')
  busy(true)
  say('Consultando a operação…')
  const mine = view
  try {
    const found = await asker(mine)('operation', { operation })
    if (mine !== view) return
    if (found.kind === 'stale') return await renew(mine)
    if (found.kind === 'busy') return say('Já há uma consulta em andamento.')
    list.replaceChildren(...events(found).map((text) => el('li', { textContent: text })))
    list.hidden = false
    button.setAttribute('aria-expanded', 'true')
    say(found.answer?.status === 'ok' ? 'Operação consultada.' : 'A operação não pôde ser consultada.')
  } catch (error) {
    if (mine === view) say(failed(error))
  } finally {
    if (mine === view) busy(false)
  }
}

function show(given) {
  const focused = document.activeElement?.dataset?.key, inside = at('told').contains(document.activeElement)
  at('told').replaceChildren(...given.map(({ title, items, warning }) => el('section', { className: warning ? 'warning' : '' },
    el('h2', { textContent: title }), el('ul', {}, ...items.map(item)))))
  if (!inside) return
  // The focus stays where it was, or goes to a button that is always there.
  const same = [...at('told').querySelectorAll('[data-key]')].find((one) => one.dataset.key === focused)
  ;(same ?? at('refresh')).focus()
}

const failed = (error) => `A consulta não terminou (${error?.code ?? 'desconhecido'}).`

function frame() {
  const { association, folders } = view
  at('work').hidden = !association
  at('profile').textContent = association?.profile ?? ''
  at('target').textContent = association?.target ?? 'Nenhum trabalho associado'
  at('change').hidden = !association?.target
  at('when').textContent = view.last ? `Lido às ${time(view.last.at)}` : 'Ainda não lido'
  at('folders').textContent = folders ? `Configuração em ${folders.config}. Estado em ${folders.state}.` : ''
  const can = view.workspace && view.remote === false && view.program && folders
  at('choose-profile').hidden = !(can && !association)
  at('choose-target').hidden = !(can && association && !association.target)
}

function focus() {
  if (wanted && at(wanted).checkVisibility()) {
    at(wanted).focus()
    // Of the work of before, only the number is to be typed over.
    if (wanted === 'new-target') at(wanted).setSelectionRange(before.lastIndexOf('#') + 1, before.length)
  }
  wanted = null // now, and not when the reading ends: by then somebody may want another place
}

/** Takes a view, and asks again if there is none of this context or if it is old. What was shown of another context goes away at once. */
async function enter(next, { changing = '' } = {}) {
  // Views may come out of order: one of before never takes the place of a newer one.
  if (view && next.epoch === view.epoch && next.generation <= view.generation) return focus()
  view = next
  before = at('new-target').value = changing
  busy(false)
  frame()
  focus()
  const { last } = view
  show(last ? old(view) : [])
  if (last?.fresh && Date.now() - Date.parse(last.at) < OLD_MS) {
    show(blocks({ id: 'E-13', result: last.answer.result }, view))
    return say(`Leitura das ${time(last.at)}.`)
  }
  await refresh()
}

/** The worker is in another context, or the query was given up. */
async function renew(mine) {
  const next = await request('view', {})
  if (mine !== view) return
  await enter(next)
  if (mine === view) say('A consulta foi interrompida. Tente de novo.')
}

async function refresh() {
  if (asking) return say('Já há uma consulta em andamento.')
  const mine = view
  busy(true)
  say('Consultando…')
  try {
    const found = await situation(mine, asker(mine))
    if (mine !== view) return // another context took the page
    if (!found) {
      busy(false)
      return await renew(mine)
    }
    view.last = kept(view.last, found.at, found.result ?? null)
    frame()
    if (found.result) at('when').textContent = `Lido às ${time(found.at)}`
    show(blocks(found, view))
    say(found.result ? `Consulta terminada às ${time(found.at)}.` : found.id === 'E-05' ? 'Informe o perfil deste workspace.' : 'Consulta terminada, sem o contexto do trabalho.')
  } catch (error) {
    if (mine !== view) return
    show(view.last ? old(view) : [])
    say(failed(error))
  } finally {
    if (mine === view) busy(false)
  }
}

async function associate(profile, target, changing) {
  const mine = view
  try {
    const next = await request('associate', { epoch: view.epoch, generation: view.generation, profile, target })
    if (mine !== view) return
    await (next.kind === 'stale' ? enter(await request('view', {})) : enter(next, { changing }))
  } catch (error) {
    wanted = null
    if (mine !== view) return
    say(error?.code === 'invalid_params' ? 'Esse nome não é válido.' : failed(error))
  }
}

/** The worker says whether the context is another. A terminal that opened is news too, and changes nothing here. */
async function look() {
  try {
    await enter(await request('view', {}))
  } catch (error) {
    say(failed(error))
  }
}

at('refresh').addEventListener('click', refresh)
at('diagnose').addEventListener('click', async () => {
  if (asking) return say('Já há uma consulta em andamento.')
  const mine = view
  busy(true)
  say('Consultando o diagnóstico…')
  try {
    const found = await asker(mine)('doctor')
    if (mine !== view) return
    if (found.kind === 'stale') return await renew(mine)
    if (found.kind === 'busy') return say('Já há uma consulta em andamento.')
    say(`${diagnosis(found).join('. ')}.`)
  } catch (error) {
    if (mine === view) say(failed(error))
  } finally {
    if (mine === view) busy(false)
  }
})
const changes = (profile, field, changing) => {
  wanted = field
  return associate(profile, null, changing)
}
at('change').addEventListener('click', () => changes(view.association.profile, 'new-target', view.association.target))
at('leave').addEventListener('click', () => changes(null, 'new-profile'))
for (const [form, field, to] of [['choose-profile', 'new-profile', (value) => [value, null]], ['choose-target', 'new-target', (value) => [view.association.profile, whole(value, before)]]]) {
  at(form).addEventListener('submit', async (event) => {
    event.preventDefault()
    wanted = form === 'choose-profile' ? 'new-target' : 'refresh'
    await associate(...to(at(field).value.trim()))
    if (at(form).hidden) at(field).value = ''
  })
}
orca.on('workspace.changed', look)
orca.settings.onDidChange(look)

say('Abrindo…')
try {
  await enter(await request('view', { opening: true }))
} catch (error) {
  say(failed(error))
}
