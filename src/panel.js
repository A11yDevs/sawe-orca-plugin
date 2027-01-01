// The page. What comes from an answer goes in as text, never as HTML or as a link: somebody else may have written it.
import { adds, before as beforehand, isOf, keyOf, situation, whole } from './flow.js'
import { all, FOLLOWED, groupOf, GROUPS, nameOf, ordered, toRead } from './list.js'
import { setOf } from './news.js'
import { address } from './out.js'
import { inTurns, watch } from './signals.js'
import { about, age, blocks, called, changed, changedIn, changes, covered, events, foreseen, GROUP, inShort, leftOut, planned, report, saved, signals, time, waiting } from './told.js'

const { orca } = window
const at = (id) => document.getElementById(id)
const el = (tag, props = {}, ...children) => {
  const made = Object.assign(document.createElement(tag), props)
  made.append(...children)
  return made
}
// Where the person is: `workspace`, `list`, or one `work` of it. Each visit is another object, and what was asked for in one is not for the next.
let place = { mode: 'workspace' }
let view = null, looking = false, wanted = null // `wanted`: what takes the focus once it is in sight
let shown = null // the reading that is in sight, which may be newer than the one that the worker keeps: `{ at, answer }`
let offered = null // the options in sight, which have the name of the workspace too
const plans = new Map() // what was asked to be foreseen in each place, while the panel is open
const opened = new Set() // the details that are open, by their keys, in the place in sight
const left = new Map() // what was read there of each operation that the answer left out
let drawnPlan = '' // what is in sight of it
let before = '' // the work that is being changed for another: its repository serves the next one

const request = (name, input) => orca.plugin.request(name, input, { timeoutMs: 120_000 })
const turns = inTurns(request)
orca.plugin.on?.('free', () => {
  turns.free()
  if (isList()) look() // another reading ended, of this panel or of another one
})
const asker = turns.asker
const say = (text) => { at('status').textContent = text }

const isList = () => place.mode === 'list'
const ofList = (one) => ({ epoch: list.epoch, generation: list.generation, workspace: true, remote: false, program: list.program, folders: list.folders, place: list.place,
  association: { profile: one.profile, target: one.target }, context: one.context, last: one.last, listed: true })
/** In the list there are many, and only by its key is one of them in sight. */
function inSight(key) {
  if (!isList()) return view && { key: keyOf(view), context: view.context, last: view.last, retry: view.retry, view }
  const one = key !== undefined && list?.works.find((other) => keyOfWork(other) === key)
  return one ? { key, context: one.context, last: one.last, retry: one.retry, view: ofList(one) } : null
}
const watching = watch({ inSight, look, read, changed: () => { busy(); ages() } })
/** What the worker says of the place in sight that is not the list. */
const current = () => (place.mode === 'work' ? request('work', { epoch: place.epoch, context: place.context }) : request('view', {}))

function busy() {
  const is = looking || (view !== null && watching.reading(keyOf(view)))
  // Not `disabled`, which would take the focus from the button.
  for (const one of ['refresh', 'diagnose', 'plan']) at(one).setAttribute('aria-disabled', String(is))
  const any = isList() && (asking !== null || (list !== null && list.works.some((one) => watching.reading(keyOfWork(one)))))
  at('read-all').setAttribute('aria-disabled', String(any))
  at('halt').setAttribute('aria-disabled', String(!any))
  return is
}

/** The age goes on by itself, and asks nothing. */
function ages() {
  if (isList()) return drawWorks()
  drawNews()
  drawPlan()
  const told = shown && age(shown.at), retry = view?.retry && Date.parse(view.retry) > Date.now() ? view.retry : null
  at('when').textContent = told ? told.text : 'Ainda não lido'
  at('when').className = told?.old ? 'old' : ''
  at('retry').hidden = !retry
  at('retry').textContent = retry ? waiting(retry, watching.later() !== null) : ''
}

const heard = new Map() // in each place, which set of changes was said aloud last
let saying = null, due = null, marking = null // `due`: the place of what is about to be said. `marking`: until which reading the changes in sight go
/** Said aloud only if the set is another one, and not each time that it is drawn. */
function announce(where, set, text) {
  if ((heard.get(where) ?? '') === set) return
  heard.set(where, set)
  clearTimeout(saying)
  at('news-said').textContent = '' // the same words of another set are said again
  due = set ? where : null
  if (set) saying = setTimeout(() => { due = null; at('news-said').textContent = text }, 100)
}
function hush() {
  clearTimeout(saying)
  if (due !== null) heard.delete(due) // it was not said, and is when the person comes back
  due = null
  at('news-said').textContent = ''
}

/** What changed since the reading that the person has seen. It asks nothing, and never takes the focus. */
let drawnNews = ''
function drawNews() {
  const told = view?.context ? changes(view.news) : null, now = JSON.stringify(told?.items ?? null)
  marking = told ? view.news.id : null
  const is = Boolean(told && view.news.toMark), { activeElement: here } = document
  if (!told && at('news').contains(here)) at('refresh').focus() // all of it goes away
  else if (!is && here === at('mark-seen')) at('news-title').focus()
  at('news').hidden = !told
  at('mark-seen').hidden = !is
  at('news-short').textContent = told?.summary ?? ''
  if (now !== drawnNews) at('news-items').replaceChildren(...(told?.items ?? []).map((one) => item(one)))
  drawnNews = now
  if (told) announce(keyOf(view), setOf(view.news.items), told.summary)
}
/** `id`: of the reading that is in sight, and not of the newest one. */
async function mark(id, text) {
  const here = place
  try {
    const found = await request('seen', { id })
    if (place !== here) return
    await look()
    if (place === here) say(found.kind === 'seen' ? text : 'Nada foi marcado: há uma leitura mais nova. Veja o que mudou.')
  } catch (error) {
    if (place === here) say(failed(error))
  }
}

/** Apart from what there is: its own section, which another reading does not draw again. Only the words change, and the focus stays. */
function drawPlan() {
  const is = view?.context && view.program && view.association?.target, one = is ? plans.get(keyOf(view)) : undefined
  const items = is ? foreseen(one, shown, Date.now(), view.plan) : [], told = JSON.stringify(items)
  at('foreseen').hidden = !is
  at('close-plan').hidden = !one
  at('plan').textContent = one ? 'Ler o plano de novo (faz uma consulta)' : 'Ver o plano (faz uma consulta)'
  if (told !== drawnPlan) at('foreseen-items').replaceChildren(...items.map((one) => item(one)))
  drawnPlan = told
}

/** `of`: the view in which it is shown. What is chosen in it is not for another one. */
function item(given, of) {
  const made = el('li'), one = typeof given === 'string' ? { text: given } : given
  if (one.old) made.className = 'old'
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
  if (one.list?.length) made.append(el('ul', {}, ...one.list.map((other) => item(other, of))))
  if (one.open) made.append(...(one.text ? [el('br')] : []), keyed(`open ${one.open.url}`, el('button', { type: 'button', textContent: one.open.label, onclick: () => visit(one.open.url) })))
  if (one.copy) {
    const text = el('code', { textContent: one.copy.text })
    made.append(`${one.copy.label}: `, text, ' ', keyed(`copy ${one.copy.label} ${one.copy.text}`, el('button', { type: 'button', textContent: `Copiar: ${one.copy.label[0].toLowerCase()}${one.copy.label.slice(1)}`, onclick: () => copy(one.copy, text) })))
  }
  if (one.detail) made.append(...(one.text ? [el('br')] : []), ...unfolds(one.detail, of))
  if (one.absent) made.append(...(left.has(one.absent) ? unfolds({ key: `left ${one.absent}`, label: `Detalhes de ${one.absent}`, items: left.get(one.absent) }, of)
    : [keyed(`left ${one.absent}`, el('button', { type: 'button', textContent: `Abrir ${one.absent} (faz uma consulta)`, onclick: () => bring(one.absent) }))]))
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

const keyed = (key, button) => {
  button.dataset.key = key
  return button
}
const byKey = (key) => [...document.querySelectorAll('[data-key]')].find((one) => one.dataset.key === key)

/** What is known of an item, behind a button. Opening it takes the focus there, and closing it brings the focus back. */
function unfolds({ key, label, items }, of) {
  const toggle = keyed(key, el('button', { type: 'button', textContent: label, onclick: () => turn(!opened.has(key)) }))
  const body = keyed(`in ${key}`, el('div', { className: 'detail', tabIndex: -1 }, el('ul', {}, ...items.map((one) => item(one, of))),
    keyed(`close ${key}`, el('button', { type: 'button', textContent: 'Fechar os detalhes', onclick: () => turn(false) }))))
  const draw = () => {
    body.hidden = !opened.has(key)
    toggle.setAttribute('aria-expanded', String(opened.has(key)))
  }
  const turn = (on) => {
    if (on) opened.add(key)
    else opened.delete(key)
    if (!on) toggle.focus() // before what has it goes away
    draw()
    if (on) body.focus()
  }
  body.setAttribute('role', 'group')
  body.setAttribute('aria-label', label)
  draw()
  return [toggle, body]
}

/** An address goes to Orca only from a click, and Orca asks the person before it opens. */
async function visit(url) {
  const safe = address(url)
  if (!safe) return say('Este endereço não tem a forma que o painel abre.')
  try {
    const { opened: is, reason } = await orca.shell.openExternal(safe)
    say(is ? 'O Orca abriu o endereço.' : `O endereço não foi aberto${reason ? ` (${reason})` : ''}.`)
  } catch (error) {
    say(`O Orca não abriu o endereço (${error?.code ?? 'desconhecido'}).`)
  }
}

/** Orca gives a page no Clipboard API: this is what it lets a click do. If it does not, the text is left selected. */
function copy({ label, text }, shown) {
  const field = el('textarea', { value: text, readOnly: true, className: 'copied' }), before = document.activeElement
  document.body.append(field)
  field.select()
  let done = false
  try {
    done = document.execCommand('copy')
  } catch {} // it is not there either
  field.remove()
  before?.focus()
  if (done) return say(`${label}: copiado.`)
  getSelection().selectAllChildren(shown)
  say('O Orca não deixou copiar. O texto está selecionado: copie-o pelo teclado.')
}

/** An operation that the answer left out to be shorter. It is a query of its own, and only a click asks for it. */
async function bring(id) {
  const key = `left ${id}`
  const went = await apart('Consultando a operação…', (query) => query('operation', { operation: id }), (found) => {
    const told = leftOut(found, id, { ...view, last: shown }), here = document.activeElement?.dataset?.key === key
    if (told.wrong) return say(told.wrong)
    left.set(id, told.items)
    opened.add(key)
    const button = byKey(key)
    if (!button) return say('A operação não está mais à vista.')
    button.replaceWith(...unfolds({ key, label: `Detalhes de ${id}`, items: told.items }))
    if (here) byKey(`in ${key}`).focus()
    say('Operação consultada.')
  })
  if (!went) say('Espere a consulta em andamento terminar.')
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
      if (!view || keyOf(view) !== key) return
      if (error) return say(failed(error))
      if (!isOf(found, mine)) {
        await look()
        if (view && keyOf(view) === key) say(INTERRUPTED)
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
  at('where').textContent = view.workspace && !view.listed ? `Workspace: ${called(view)}` : ''
  at('follow').hidden = !(view.context && view.association?.target)
  at('follow').textContent = view.followed ? 'Deixar de acompanhar' : 'Acompanhar'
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
  // A work of the list is of no workspace: there is nothing to change.
  at('change').hidden = view.listed || !association?.target
  at('leave').hidden = view.listed || !association
  at('folders').textContent = folders ? `Configuração em ${folders.config}. Estado em ${folders.state}.` : ''
  const can = !view.listed && view.workspace && view.remote === false && view.program && folders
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
  shown = view.last ?? null
  recognize(view.last?.answer.result)
  show(saved(view))
  ages()
}

/** Takes a view. True if it is of another place: what was shown of the one before goes away at once. Null if it is older than the one in sight. */
function take(next, changing = '') {
  // Views may come out of order: one of before never takes the place of a newer one.
  if (view && next.epoch === view.epoch && next.generation < view.generation) return null
  if (view && next.epoch === view.epoch && (next.listed ? next.context === view.context : next.generation === view.generation)) {
    const renamed = next.name !== view.name, read = next.last?.at !== view.last?.at || JSON.stringify(next.plan) !== JSON.stringify(view.plan)
    Object.assign(view, next)
    where()
    if (renamed && offered) show(blocks(offered, view))
    if (read && !watching.reading(keyOf(view))) present() // another panel read it
    ages()
    return false
  }
  if (view && keyOf(view) !== keyOf(next)) {
    watching.leave()
    opened.clear()
    left.clear()
    hush()
  }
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
  const here = () => view !== null && keyOf(view) === key
  // What the list did not ask yet when it is stopped, or left, it does not ask. The work that the person opened from it goes on.
  const mineOf = isList() ? round : null, opened = () => place.mode === 'work' && place.epoch === mine.epoch && place.context === mine.context
  if (here()) {
    if (!signal) at('diagnosis').replaceChildren() // it was of before, and what is wrong may have been put right
    say('Consultando…')
  }
  let found = null, error = null, cut = false
  const query = asker(mine, signal, mineOf ? () => mineOf.over && !opened() : undefined)
  try {
    found = await situation(mine, async (...asked) => {
      const answer = await query(...asked)
      cut ||= answer.kind === 'stale' // a panel that opens ends what the others were asking
      return answer
    }, { brief: isList() })
  } catch (wrong) {
    error = wrong
  }
  return Object.assign(async () => {
    if (isList()) return look() // each item is drawn from what the worker keeps, and never from an answer
    if (!here()) return
    let next = null
    try {
      next = await current()
    } catch (wrong) {
      error ??= wrong
    }
    if (!here() || watching.reading(key)) return
    if (next?.kind === 'stale') return gone()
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
    shown = found.result ? { at: found.at, answer: { result: found.result } } : view.last ?? null
    if (found.result) recognize(found.result)
    show(blocks(found, view))
    ages()
    say(found.result ? `Consulta terminada às ${time(found.at)}.` : found.id === 'E-05' ? 'Consulta terminada. Escolha um trabalho ou um perfil, ou digite.' : 'Consulta terminada, sem o contexto do trabalho.')
  }, { cut: cut && isList() })
}

async function associate(profile, target, changing, of = view) {
  const mine = view
  try {
    const next = await request('associate', { epoch: of.epoch, generation: of.generation, profile, target })
    if (mine !== view) return
    await (next.kind === 'stale' ? look() : enter(next, { changing, chosen: true }))
  } catch (error) {
    wanted = null
    if (mine !== view) return
    say(error?.code === 'invalid_params' ? 'Esse nome não é válido.' : failed(error))
  }
}

/** The worker says whether the context is another. A terminal that opened is news too, and changes nothing here. */
async function look() {
  const here = place
  try {
    if (isList()) return await relist()
    const next = await current()
    if (place !== here) return
    await (next.kind === 'stale' ? gone() : enter(next))
  } catch (error) {
    if (place === here) say(failed(error))
  }
}

// The list: each item is drawn from what the worker keeps of that work.
const keyOfWork = (one) => keyOf({ epoch: list.epoch, context: one.context })
let list = null // what the worker said last
let round = { over: false } // what the list is asking for now. `over`: the person stopped it, or left
let asking = null // the round that is under way, from the first look to the last answer: there is one at a time
let listing = null // one look at a time
const drawn = new Map() // the items, by the name of their work
let chosen = null // the names that the filter let through when it was chosen; null, all

/** Goes to another place. Nothing of the one before stays, and nothing of what it was waiting for begins. */
function go(next) {
  if (isList()) halt()
  else watching.leave()
  place = next
  view = shown = offered = wanted = null
  opened.clear()
  left.clear()
  for (const one of ['diagnosis', 'told', 'about', 'works', 'list-wrong']) at(one).replaceChildren()
  for (const one of ['where', 'folders', 'coverage', 'filtered']) at(one).textContent = ''
  for (const one of ['work', 'follow', 'change', 'leave', 'choose-profile', 'choose-target', 'foreseen', 'news']) at(one).hidden = true
  hush()
  drawn.clear()
  list = null
  chosen = next.chosen ?? null
  at('head').hidden = isList()
  at('list').hidden = !isList()
  at('from-list').hidden = place.mode !== 'work'
  at('to-workspace').setAttribute('aria-current', String(place.mode === 'workspace'))
  at('to-list').setAttribute('aria-current', String(place.mode !== 'workspace'))
  busy()
}
const toWorkspace = () => {
  go({ mode: 'workspace' })
  say('Abrindo…')
  return look()
}
/** The context of the work in sight is of before: the preferences changed, or the worker is another. */
const gone = () => toList({ back: place })

function halt() {
  round.over = true
  round = { over: false }
  asking = null
  watching.halt()
  busy()
}
async function during(run) {
  const mine = asking = round
  busy()
  try {
    await run(mine)
  } finally {
    if (asking === mine) {
      asking = null
      busy()
    }
  }
}

/** `back`: the work from which the person comes, and the list is the one that was left. */
async function toList({ back = null } = {}) {
  go({ mode: 'list', order: back?.order, chosen: back?.chosen })
  const here = place
  if (!back) at('filter').value = 'all'
  say('Abrindo…')
  if (back) at('to-list').focus() // until the item is there
  await during(async (mine) => {
    await look()
    if (place !== here || !list) return
    if (!place.order) sort()
    if (back) {
      const name = nameOf(back)
      ;(drawn.get(name)?.open ?? at('read-all')).focus()
    }
    await readList(mine, toRead(list.works, (one) => watching.asked(keyOfWork(one))))
  })
}

function relist() {
  const here = place
  // One that is under way may have been told before what is news: there is one more after it, for all who ask meanwhile.
  if (listing?.here === here) return (listing.next ??= listing.run.catch(() => {}).then(() => (place === here ? relist() : undefined)))
  const run = (async () => {
    try {
      const next = await request('followed', {})
      if (place !== here) return
      const before = list
      list = next
      // The same work in another context: what was read of it is gone, and it is read again.
      const again = before?.works.some((one) => next.works.some((other) => nameOf(other) === nameOf(one) && (before.epoch !== next.epoch || other.context !== one.context)))
      drawList()
      busy()
      if (again) queueMicrotask(() => {
        if (place !== here) return
        halt()
        during((mine) => readList(mine, toRead(list.works)))
      })
    } finally {
      if (listing?.here === here) listing = null
    }
  })()
  listing = { here, run }
  return run
}

/** `press`: the person asked, and nothing waits. Two at a time, in this order. */
async function readList(mine, works, press = false) {
  if (mine.over) return
  if (!list.works.length) return say(list.count ? '' : 'Nenhum trabalho acompanhado.')
  if (beforehand(ofList(list.works[0]))) return say('Nada foi consultado.')
  if (!works.length) return say('Lista aberta. Nada a consultar agora.')
  say(`Consultando ${works.length} de ${list.works.length}…`)
  await Promise.all(works.map((one) => (press ? watching.ask(false, keyOfWork(one)) : watching.settle(keyOfWork(one), one.wrong !== null))))
  if (mine.over || !isList()) return
  const cut = list.works.filter((one) => watching.cut(keyOfWork(one))).length
  say(cut ? `Consulta terminada. ${cut === 1 ? '1 trabalho foi interrompido' : `${cut} trabalhos foram interrompidos`} por outro painel.` : 'Consulta terminada.')
}

/** In order, and only here and when the list opens: the items do not move under whoever is reading them. */
function sort() {
  place.order = ordered(list.works).map(nameOf)
  drawList()
  for (const name of place.order) at('works').append(drawn.get(name).item)
  filter()
}
function filter() {
  const { value } = at('filter')
  chosen = place.chosen = value === 'all' ? null : new Set(list.works.filter((one) => (value === 'changed' ? one.news?.items.length : groupOf(one) === value)).map(nameOf))
  drawWorks()
}

/** An item for each work, where it was. A new one goes to the end. */
function drawList() {
  const names = new Set(list.works.map(nameOf))
  for (const [name, { item }] of drawn) {
    if (names.has(name)) continue
    item.remove()
    drawn.delete(name)
  }
  const order = place.order ?? []
  for (const one of [...list.works].sort((a, b) => rank(order, a) - rank(order, b))) {
    const name = nameOf(one)
    if (drawn.has(name)) continue
    const open = el('button', { type: 'button', textContent: one.target, onclick: () => toWork(name) })
    const body = el('ul'), off = el('button', { type: 'button', textContent: 'Deixar de acompanhar', onclick: () => unfollow(name) })
    open.dataset.key = `work ${name}`
    off.dataset.key = `off ${name}`
    off.setAttribute('aria-label', `Deixar de acompanhar ${one.target}, perfil ${one.profile}`)
    const count = el('strong'), see = keyed(`see ${name}`, el('button', { type: 'button', textContent: 'Ver', onclick: () => toWork(name, true) }))
    const seen = keyed(`seen ${name}`, el('button', { type: 'button', textContent: 'Marcar como visto', onclick: () => mark(drawn.get(name).until, `${one.target} marcado como visto.`) }))
    see.setAttribute('aria-label', `Ver o que mudou em ${one.target}, perfil ${one.profile}`)
    seen.setAttribute('aria-label', `Marcar como visto ${one.target}, perfil ${one.profile}`)
    const news = el('p', { hidden: true }, count, el('br'), see, ' ', seen)
    const made = el('li', {}, el('h2', {}, open), news, el('p', { textContent: `Perfil ${one.profile}` }), body, off)
    drawn.set(name, { item: made, open, body, off, news, count, until: null, told: '' })
    at('works').append(made)
  }
  const wrong = beforehand({ ...list, workspace: true, remote: false, association: {} })
  at('list-wrong').replaceChildren(...(wrong ? sections(blocks(wrong, list), list) : []))
  drawWorks()
}
const rank = (order, one) => (order.includes(nameOf(one)) ? order.indexOf(nameOf(one)) : order.length)

/** Only the words change. The buttons are the same ones, and the focus stays. */
function drawWorks() {
  if (!list) return
  at('coverage').textContent = list.works.length ? covered(list.works) : list.count ? '' : 'Nenhum trabalho acompanhado. Em Este workspace, escolha Acompanhar.'
  let hidden = 0
  for (const one of list.works) {
    const mine = drawn.get(nameOf(one)), key = keyOfWork(one)
    if (!mine) continue
    const words = inShort(one, { reading: watching.reading(key), later: watching.later(key), cut: watching.cut(key) }), told = JSON.stringify(words)
    if (told !== mine.told) mine.body.replaceChildren(...words.map((word) => item(word)))
    mine.told = told
    const text = changed(one.news)
    if (!text && mine.news.contains(document.activeElement)) mine.open.focus()
    mine.news.hidden = !text
    mine.count.textContent = text
    mine.until = one.news?.id ?? null
    mine.item.hidden = chosen !== null && !chosen.has(nameOf(one))
    hidden += mine.item.hidden
  }
  const others = list.works.filter((one) => one.news?.items.length)
  announce('list', others.map((one) => `${nameOf(one)} ${setOf(one.news.items)}`).sort().join('\n'), changedIn(others.length))
  at('filtered').textContent = chosen ? `${list.works.length - hidden} de ${list.works.length} trabalhos` : ''
}
const named = (name) => list?.works.find((one) => nameOf(one) === name)

/** One work of the list, whole. */
async function toWork(name, news = false) {
  const one = named(name)
  if (!one) return
  const { order, chosen } = place
  go({ mode: 'work', epoch: list.epoch, context: one.context, profile: one.profile, target: one.target, order, chosen })
  say('Abrindo…')
  at('back').focus()
  const here = place
  try {
    const next = await current()
    if (place !== here) return
    const entering = next.kind === 'stale' ? gone() : enter(next, { chosen: true })
    if (news && place === here && !at('news').hidden) at('news-title').focus() // before the reading, which takes its time
    await entering
  } catch (error) {
    if (place === here) say(failed(error))
  }
}

async function unfollow(name) {
  const one = named(name), here = place
  if (!one) return
  // The next one as it is on the screen, whatever the order in which the items were made.
  let next = drawn.get(name).item.nextElementSibling
  while (next?.hidden) next = next.nextElementSibling
  try {
    const found = await request('follow', { epoch: list.epoch, context: one.context, on: false })
    if (place !== here) return
    if (found.kind === 'stale') {
      await look()
      return say('A lista mudou. Tente de novo.')
    }
    const inside = drawn.get(name)?.item.contains(document.activeElement)
    await look()
    if (place !== here) return
    if (inside) (next?.isConnected ? next.querySelector('h2 button') : at('read-all')).focus()
    say(`${one.target} saiu de Acompanhados.`)
  } catch (error) {
    if (place === here) say(failed(error))
  }
}

const ALREADY = 'Já há uma consulta em andamento.'
at('refresh').addEventListener('click', async () => {
  if (busy()) return say(ALREADY)
  // The worker may be another, or a sawe may have been installed, with nobody to tell.
  const key = view && keyOf(view), here = place
  looking = true
  busy()
  await look()
  looking = false
  busy()
  if (place !== here || !view || known()) return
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
at('plan').addEventListener('click', async () => {
  if (!view?.context || !view.program) return
  if (busy()) return say(ALREADY)
  const mine = view, again = plans.has(keyOf(mine))
  let known = null, closed = false // `closed`: the person closed it meanwhile: what was on its way is thrown away too
  await apart('Consultando o plano…', async (query) => {
    const found = await query('plan')
    closed = again && !plans.has(keyOf(mine))
    if (!closed && isOf(found, mine)) plans.set(keyOf(mine), planned(plans.get(keyOf(mine)), found)) // also if the person is somewhere else by now
    known = found.about
    return found
  }, () => {
    if (closed) return
    const { wrong } = plans.get(keyOf(mine)), here = document.activeElement === at('plan')
    drawPlan()
    if (here) at('foreseen-title').focus()
    say(wrong?.kind === 'unasked' ? 'O plano não foi pedido.' : wrong ? 'O plano não pôde ser lido.' : 'Plano lido.')
  })
  // Another panel read the work, and nobody told: what is said here of its PR is of before.
  if (known && view === mine && JSON.stringify(known) !== JSON.stringify(view.plan)) await look()
})
at('mark-seen').addEventListener('click', () => mark(marking, 'Marcado como visto.'))
at('close-plan').addEventListener('click', () => {
  plans.delete(keyOf(view))
  at('plan').focus() // before the button goes away
  drawPlan()
  say('Plano fechado.')
})
const leaves = (profile, field, changing) => {
  wanted = field
  return associate(profile, null, changing)
}
at('change').addEventListener('click', () => leaves(view.association.profile, 'new-target', view.association.target))
at('leave').addEventListener('click', () => leaves(null, 'new-profile'))
for (const [form, field, to] of [['choose-profile', 'new-profile', (value) => [value, null]], ['choose-target', 'new-target', (value) => [view.association.profile, whole(value, before)]]]) {
  at(form).addEventListener('submit', async (event) => {
    event.preventDefault()
    wanted = form === 'choose-profile' ? 'new-target' : 'refresh'
    await associate(...to(at(field).value.trim()))
    if (at(form).hidden) at(field).value = ''
  })
}
at('follow').addEventListener('click', async () => {
  if (!view?.context) return
  const mine = view, on = !mine.followed, here = place
  try {
    const found = await request('follow', { epoch: mine.epoch, context: mine.context, on })
    if (place !== here) return
    await look()
    if (view !== mine) return
    say(found.kind === 'many' ? `Acompanhados já tem ${FOLLOWED} trabalhos. Tire um para pôr outro.` : found.kind === 'stale' ? INTERRUPTED
      : `${mine.association.target} ${on ? 'está em' : 'saiu de'} Acompanhados.`)
  } catch (error) {
    if (place === here) say(failed(error))
  }
})
at('to-workspace').addEventListener('click', toWorkspace)
at('to-list').addEventListener('click', () => toList())
at('back').addEventListener('click', () => toList({ back: place }))
at('read-all').addEventListener('click', async () => {
  const here = place
  if (at('read-all').getAttribute('aria-disabled') === 'true') return say(ALREADY)
  await during(async (mine) => {
    await look() // a sawe may have been installed
    if (place === here && list) await readList(mine, all(list.works), true)
  })
})
at('halt').addEventListener('click', () => {
  if (at('halt').getAttribute('aria-disabled') === 'true') return say('Nenhuma consulta em andamento.')
  halt()
  drawWorks()
  say('Parado. O que já tinha começado termina.')
})
at('order').addEventListener('click', () => {
  if (!list) return
  sort()
  say('Lista ordenada.')
})
at('filter').append(el('option', { value: 'all', textContent: 'Todos' }), el('option', { value: 'changed', textContent: 'O que mudou' }), ...GROUPS.map((one) => el('option', { value: one, textContent: GROUP[one] })))
at('filter').addEventListener('change', () => list && filter())

orca.on('workspace.changed', look)
orca.settings.onDidChange(look)
orca.plugin.on?.('seen', look) // the person marked it, here or in another panel
// An agent of this work stopped. From another worker, nobody can tell yet of which work: looking tells.
orca.plugin.on?.('signal', async ({ epoch, context }) => {
  const known = isList() ? list : view
  if (known && epoch !== known.epoch) await look()
  watching.signal(true, keyOf({ epoch, context })) // also of a work that the person follows and that is not in sight: it waits until it is
})
const aging = setInterval(ages, 15_000)
window.addEventListener('pagehide', () => { clearInterval(aging); watching.stop(); turns.stop() })

say('Abrindo…')
try {
  await enter(await request('view', { opening: true }))
} catch (error) {
  say(failed(error))
}
