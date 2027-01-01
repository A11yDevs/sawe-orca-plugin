// The page. What comes from an answer goes in as text, never as HTML or as a link: somebody else may have written it.
import { adds, before as beforehand, isOf, keyOf, situation, whole } from './flow.js'
import { inTurns, watch } from './signals.js'
import { about, age, blocks, called, events, report, saved, signals, time, waiting } from './told.js'

const { orca } = window
const at = (id) => document.getElementById(id)
const el = (tag, props = {}, ...children) => {
  const made = Object.assign(document.createElement(tag), props)
  made.append(...children)
  return made
}
let view = null, looking = false, wanted = null // `wanted`: what takes the focus once it is in sight
let shown = null // when what is in sight was read
let offered = null // the options in sight, which have the name of the workspace too
let before = '' // the work that is being changed for another: its repository serves the next one

const request = (name, input) => orca.plugin.request(name, input, { timeoutMs: 120_000 })
const turns = inTurns(request)
orca.plugin.on?.('free', turns.free)
const asker = turns.asker
const say = (text) => { at('status').textContent = text }

const watching = watch({
  inSight: () => view && { key: keyOf(view), context: view.context, last: view.last, retry: view.retry, view },
  look, read, changed: () => { busy(); ages() } })

function busy() {
  const is = looking || (view !== null && watching.reading(keyOf(view)))
  // Not `disabled`, which would take the focus from the button.
  for (const one of ['refresh', 'diagnose']) at(one).setAttribute('aria-disabled', String(is))
  return is
}

/** The age goes on by itself, and asks nothing. */
function ages() {
  const told = shown && age(shown), retry = view?.retry && Date.parse(view.retry) > Date.now() ? view.retry : null
  at('when').textContent = told ? told.text : 'Ainda não lido'
  at('when').className = told?.old ? 'old' : ''
  at('retry').hidden = !retry
  at('retry').textContent = retry ? waiting(retry, watching.later() !== null) : ''
}

/** `of`: the view in which it is shown. What is chosen in it is not for another one. */
function item(one, of) {
  const made = el('li')
  if (one.warning) made.append(el('strong', { textContent: 'Atenção: ' }))
  if (one.choose) {
    const { profile, target } = one.choose
    const button = el('button', { type: 'button', textContent: one.button, onclick: () => {
      wanted = target === null ? 'new-target' : 'refresh'
      return associate(profile, target, undefined, of)
    } })
    button.dataset.key = target === null ? `profile ${profile}` : `target ${profile} ${target}`
    made.append(button, ...(one.text ? [el('br')] : []))
  }
  if (one.text) made.append(el(one.strong ? 'strong' : 'span', { textContent: one.text }))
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
  const went = await apart('Consultando a operação…', (query) => query('operation', { operation }), (found) => {
    // The same work may have been drawn again meanwhile, for another workspace that has it: what is opened is what is in sight.
    const button = [...at('told').querySelectorAll('[data-key]')].find((one) => one.dataset.key === `operation ${operation}`), list = button?.nextElementSibling
    if (!list) return say('A operação não está mais à vista.')
    list.replaceChildren(...events(found).map((text) => el('li', { textContent: text })))
    list.hidden = false
    button.setAttribute('aria-expanded', 'true')
    say(found.answer?.status === 'ok' ? 'Operação consultada.' : 'A operação não pôde ser consultada.')
  })
  if (!went) say('Espere a consulta em andamento terminar.')
}

/** What the person asks for apart from the reading. Nothing of it is shown in another place. False if something is being asked already. */
function apart(words, ask, tell) {
  const mine = view, key = keyOf(mine)
  return watching.hold(async () => {
    say(words)
    let found = null, error = null
    try {
      found = await ask(asker(mine))
    } catch (wrong) {
      error = wrong
    }
    return async () => {
      if (keyOf(view) !== key) return
      if (error) return say(failed(error))
      if (!isOf(found, mine)) {
        await look()
        if (keyOf(view) === key) say(INTERRUPTED)
        return
      }
      tell(found)
      if (found.generation !== view.generation) await look() // the workspace is another, and nobody told
    }
  })
}

const sections = (given, of = view) => given.map(({ title, items, warning }) => el('section', { className: warning ? 'warning' : '' },
  el('h2', { textContent: title }), el('ul', {}, ...items.map((one) => item(one, of)))))

function show(given) {
  const focused = document.activeElement?.dataset?.key, inside = at('told').contains(document.activeElement)
  at('told').replaceChildren(...sections(given))
  if (!inside) return
  // The focus stays where it was, or goes to a button that is always there.
  const same = [...at('told').querySelectorAll('[data-key]')].find((one) => one.dataset.key === focused)
  ;(same ?? at('refresh')).focus()
}

const recognize = (result) => at('about').replaceChildren(...about(result).map((one) => item(one)))
const INTERRUPTED = 'A consulta foi interrompida. Tente de novo.'
const failed = (error) => `A consulta não terminou (${error?.code ?? 'desconhecido'}).`

function where() {
  at('where').textContent = view.workspace ? `Workspace: ${called(view)}` : ''
  for (const one of document.querySelectorAll('.name')) one.textContent = called(view)
}

function frame() {
  const { association, folders } = view
  where()
  recognize(view.last?.answer.result)
  at('signals').textContent = signals(view.agents)
  at('work').hidden = !association
  at('profile').textContent = association?.profile ?? ''
  at('target').textContent = association?.target ?? 'Nenhum trabalho associado'
  at('change').hidden = !association?.target
  at('leave').hidden = !association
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

/** What is kept of this place, or nothing. */
function present() {
  shown = view.last?.at ?? null
  recognize(view.last?.answer.result)
  show(saved(view))
  ages()
}

/** Takes a view. True if it is of another place: what was shown of the one before goes away at once. Null if it is older than the one in sight. */
function take(next, changing = '') {
  // Views may come out of order: one of before never takes the place of a newer one.
  if (view && next.epoch === view.epoch && next.generation < view.generation) return null
  if (view && next.epoch === view.epoch && next.generation === view.generation) {
    const renamed = next.name !== view.name, read = next.last?.at !== view.last?.at
    Object.assign(view, next)
    where()
    if (renamed && offered) show(blocks(offered, view))
    if (read && !watching.reading(keyOf(view))) present() // another panel read it
    ages()
    return false
  }
  if (view && keyOf(view) !== keyOf(next)) watching.leave()
  view = next
  offered = null
  at('diagnosis').replaceChildren()
  before = at('new-target').value = changing
  busy()
  frame()
  present()
  return true
}

/** What is known without asking anything. */
function known() {
  const one = beforehand(view)
  if (!one || one.id === 'E-05') return false
  show(blocks(one, view))
  say('Consulta terminada, sem o contexto do trabalho.')
  return true
}

/** Takes a view, and asks if it is of another place. `chosen`: the person has just chosen the work, and it does not wait for more signals. */
async function enter(next, { changing = '', chosen = false } = {}) {
  const another = take(next, changing)
  if (another === null) return // it says nothing, and does not take the focus that a newer one is about to give
  focus()
  if (!another || known()) return
  if (!view.context) return watching.ask()
  say(watching.reading(keyOf(view)) ? 'Consultando…' : view.last ? `Leitura guardada, das ${time(view.last.at)}.` : 'Vai consultar em instantes…')
  return chosen ? watching.settle() : watching.signal()
}

/** One reading of what was in sight when it was asked for. The worker keeps it, also if another place is in sight when it ends. */
async function read({ key, view: mine }, signal) {
  const here = () => keyOf(view) === key
  if (here()) {
    if (!signal) at('diagnosis').replaceChildren() // it was of before, and what is wrong may have been put right
    say('Consultando…')
  }
  let found = null, error = null
  try {
    found = await situation(mine, asker(mine, signal))
  } catch (wrong) {
    error = wrong
  }
  return async () => {
    if (!here()) return
    let next = null
    try {
      next = await request('view', {})
    } catch (wrong) {
      error ??= wrong
    }
    if (!here() || watching.reading(key)) return
    if (error) {
      // Another worker has nothing of the one before. It is not asked again by itself: it may fail for the same reason.
      if (next) take(next)
      offered = null
      present()
      return say(failed(error))
    }
    if (keyOf(next) !== key) return enter(next)
    take(next)
    if (!found) {
      present()
      return say(Date.parse(view.retry ?? '') > Date.now() ? 'A consulta falhou em outro painel.' : INTERRUPTED)
    }
    offered = found.id === 'E-05' ? found : null
    shown = (found.result ? found.at : view.last?.at) ?? null
    if (found.result) recognize(found.result)
    show(blocks(found, view))
    ages()
    say(found.result ? `Consulta terminada às ${time(found.at)}.` : found.id === 'E-05' ? 'Consulta terminada. Escolha um trabalho ou um perfil, ou digite.' : 'Consulta terminada, sem o contexto do trabalho.')
  }
}

async function associate(profile, target, changing, of = view) {
  const mine = view
  try {
    const next = await request('associate', { epoch: of.epoch, generation: of.generation, profile, target })
    if (mine !== view) return
    await (next.kind === 'stale' ? enter(await request('view', {})) : enter(next, { changing, chosen: true }))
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

const ALREADY = 'Já há uma consulta em andamento.'
at('refresh').addEventListener('click', async () => {
  if (busy()) return say(ALREADY)
  // The worker may be another, or a sawe may have been installed, with nobody to tell.
  const key = view && keyOf(view)
  looking = true
  busy()
  await look()
  looking = false
  busy()
  if (!view || known()) return
  if (keyOf(view) !== key && !view.context) return // it has just been asked
  if (!await watching.ask()) say(ALREADY)
})
at('diagnose').addEventListener('click', async () => {
  if (!view) return look()
  if (busy()) return say(ALREADY)
  const mine = view
  at('diagnosis').replaceChildren()
  await apart('Consultando o diagnóstico…', async (query) => {
    const found = await query('diagnose')
    // gh and Orca are asked about only with a profile.
    const doctor = !isOf(found, mine) || beforehand(mine) || !adds(found) ? null : await query('doctor')
    return doctor && !isOf(doctor, mine) ? doctor : { ...found, doctor }
  }, ({ doctor, ...found }) => {
    const told = report(found, doctor, mine)
    at('diagnosis').replaceChildren(...sections(told.blocks))
    say(`Diagnóstico terminado: ${told.wrong ? `${told.wrong} a resolver` : 'nada a resolver'}.`)
  })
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
// An agent of this work stopped. From another worker, nobody can tell yet of which work: looking tells.
orca.plugin.on?.('signal', async ({ epoch, context }) => {
  if (view && epoch !== view.epoch) await look()
  if (view?.epoch === epoch && view.context === context) watching.signal(true)
})
const aging = setInterval(ages, 15_000)
window.addEventListener('pagehide', () => { clearInterval(aging); watching.stop(); turns.stop() })

say('Abrindo…')
try {
  await enter(await request('view', { opening: true }))
} catch (error) {
  say(failed(error))
}
