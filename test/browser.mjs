// The page itself, in a browser, over a simulated Orca: node test/browser.mjs [FOLDER for the pictures]. It needs playwright, which nothing else does.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { compare } from '../src/news.js'

const { chromium } = createRequire(import.meta.url)('playwright')
const pictures = process.argv[2]
const src = new URL('../src/', import.meta.url)
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' }
const server = createServer((request, response) => {
  const name = request.url.slice(1)
  if (!/^[a-z]+\.(html|js|css)$/.test(name)) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[name.split('.')[1]] }).end(readFileSync(new URL(name, src)))
}).listen(0, '127.0.0.1')
await new Promise((resolve) => server.once('listening', resolve))
const answers = Object.fromEntries(['pending', 'findings', 'orca-unread', 'status', 'operation', 'superseded', 'partly-read', 'diagnose', 'describe', 'documents', 'plan', 'documents-plan', 'plan-not-enabled', 'not-superseded', 'reduced', 'operation-left-out', 'operation-unknown', 'documents-operations', 'issue-without-pr'].map((name) => [
  name, JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8'))]))

// Without one source, and already at another revision; and without GitHub, which knows none.
answers['orca-unread-later'] = structuredClone(answers['orca-unread'])
answers['orca-unread-later'].result.snapshot.head = 'd'.repeat(40)
answers['github-unread'] = JSON.parse(readFileSync(new URL('./answers/github-unread.json', import.meta.url), 'utf8'))

// The same work, by its issue: read whole when it had no PR, and then in part, with one.
answers['reduced-issue'] = structuredClone(answers.reduced)
Object.assign(answers['reduced-issue'].result, { work_unit: 'A11yDevs/acessilia#643', work: { ...answers.reduced.result.work, pr: null }, snapshot: { known: false, head: null, base: null } })
answers['reduced-in-part'] = structuredClone(answers.reduced)
Object.assign(answers['reduced-in-part'].result.sources.orca, { status: 'unavailable' })

// The same work, with another PR.
answers['another-pr'] = structuredClone(answers.findings)
answers['another-pr'].result.work.pr.number = 7
answers['another-pr-in-part'] = structuredClone(answers['orca-unread'])
answers['another-pr-in-part'].result.work.pr.number = 7

for (const one of answers.diagnose.result.checks) delete one.present // as SAWE 1.4.0 answers, with a journal of which nothing is said

/** In the page: an Orca whose worker answers what the test says. `window.held` keeps the queries that were not let go. */
function orca({ answers, colors }) {
  for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty(name, value)
  // The two seconds of silence are short here: test/signals.test.mjs has them whole.
  const real = window.setTimeout
  window.setTimeout = (run, ms, ...more) => real(run, ms > 1000 && ms <= 2000 ? 20 : ms, ...more)
  const listeners = [], heard = {}
  let flow
  // As the worker knows it: `about` is of the newest reading, which may not be the one that is kept.
  const planOf = (one, target) => one.about ?? flow?.planFor(target, one.last?.answer.result ?? null) ?? { why: 'unread' }
  const contextOf = () => (world.association ? world.context_id ?? `c${world.generation}` : null)
  const world = window.world = {
    generation: 1, association: { profile: 'p', target: 'A/B#1' }, last: null, context: 'findings', hold: false, held: [], asked: [], retry: null, agents: true, tell: (name, value) => heard[name]?.(value), fire: () => listeners.forEach((run) => run({})),
    another(more) { Object.assign(world, { last: null, about: null }, more); world.generation += 1; world.fire() },
  }
  const place = () => ({ program: world.program === undefined ? '/Users/voce/.local/bin/sawe' : world.program, given: '', searched: ['/opt/homebrew/bin', '/usr/local/bin', '/Users/voce/.local/bin'], others: [] })
  const view = () => ({ epoch: 'e', generation: world.generation, workspace: true, name: world.name ?? 'painel-de-teste', remote: false, program: world.program !== null, place: place(), folders: { config: '/Users/voce/.config', state: '/Users/voce/.local/state', usual: { config: true, state: true } }, association: world.association, context: contextOf(), last: world.last, plan: world.association && planOf(world, world.association.target), retry: world.retry, news: world.association && (world.news ?? null), agents: world.agents })
  const good = (answer) => ({ kind: 'answer', epoch: 'e', generation: world.generation, context: contextOf(), at: new Date().toISOString(), answer })
  // The list: `answer` is the name of what the worker will read of each, and `at` how many seconds ago the one that is kept was read.
  const listed = (context) => world.works?.find((one) => one.context === context)
  world.follows = (...works) => {
    world.works = works.map(({ at, answer = 'findings', wrong = null, retry = null, whole = true, ...one }, n) => ({ profile: 'p', target: `A/B#${n + 1}`, context: `f${world.turn ?? ''}${n + 1}`, answer, wrong, retry,
      last: at === undefined ? null : { at: new Date(Date.now() - at * 1000).toISOString(), answer: answers[answer], whole }, ...one }))
  }
  const common = () => { const { epoch, generation, program, place, folders, agents } = view(); return { epoch, generation, program, place, folders, agents } }
  const handlers = {
    followed: async () => {
      const { brief } = await import('/list.js')
      world.looked = (world.looked ?? 0) + 1
      return { ...common(), count: world.works?.length ?? 0, works: (world.works ?? []).map(({ answer, last, ...one }) => ({ ...one, last: last && { at: last.at, began: last.at, whole: last.whole }, brief: last && brief(last.answer.result) })) }
    },
    work: ({ context }) => {
      const one = listed(context)
      return one ? { ...common(), listed: true, workspace: true, name: '', remote: false, association: { profile: one.profile, target: one.target }, context, last: one.last, plan: planOf(one, one.target), retry: one.retry, news: one.news ?? null, followed: true } : { kind: 'stale' }
    },
    follow: ({ context, on }) => {
      if (world.full) return { kind: 'many' }
      if (on) world.works = [...(world.works ?? []), { ...world.association, context, answer: world.context, last: world.last, wrong: null, retry: null }]
      else world.works = world.works.filter((one) => one.context !== context)
      return { kind: 'followed', on }
    },
    seen: async ({ id }) => {
      world.marked = [...(world.marked ?? []), id]
      if (world.holdSeen) await new Promise((resolve) => world.held.push(resolve))
      const one = [world, ...(world.works ?? [])].find(({ news }) => news?.id === id)
      if (!one) return { kind: 'stale' }
      one.news = { ...one.news, items: [], apart: [], since: one.news.at, from: id, toMark: false, marked: true }
      setTimeout(() => heard.seen?.(null))
      return { kind: 'seen' }
    },
    view: async () => (flow ??= await import('/flow.js'), { ...view(), followed: world.association !== null && Boolean(listed(contextOf())) }),
    options: async ({ generation }) => {
      world.asked.push('options')
      if (generation !== world.generation) return { kind: 'stale' }
      if (world.hold) await new Promise((resolve) => world.held.push(resolve))
      return { ...good(), generation, kind: 'options', place: place(), more: false, diagnosis: good(answers.diagnose), profiles: [], options: [], ...world.options }
    },
    associate: ({ profile, target, generation }) => { if (generation !== world.generation) return { kind: 'stale' }; world.association = profile && { profile, target }; world.last = world.about = null; world.generation += 1; return view() },
    ask: async ({ read, generation, context }) => {
      world.asked.push(read)
      if (context ? world.gone?.includes(context) : generation !== world.generation) return { kind: 'stale' }
      const one = listed(context)
      if (one && read === 'context') {
        world.read = [...(world.read ?? []), one.target]
        if (world.hold) await new Promise((resolve) => world.held.push(resolve))
        const found = { ...good(answers[one.answer]), context }
        if (one.fails) Object.assign(one, { wrong: { id: 'E-03', codes: [] }, retry: new Date(Date.now() + 60_000).toISOString() })
        else Object.assign(one, { last: { at: found.at, answer: found.answer, whole: true }, wrong: null, retry: null })
        setTimeout(() => heard.free?.(null))
        return one.fails ? { ...found, kind: 'timeout', answer: undefined } : found
      }
      let pr
      if (read === 'plan') { // as the worker chooses it
        const plan = planOf(one ?? world, (one ?? world.association).target)
        if (plan.why) return { ...good(), answer: undefined, context, kind: 'unasked', why: plan.why, about: plan }
        pr = { pr: plan.pr ?? null, about: plan }
      }
      if (world.answer?.[read]) return { ...good({}), context, ...world.answer[read] }
      const found = good({ whoami: { status: 'ok', result: { recognized: true } }, diagnose: world.options?.diagnosis.answer ?? answers.diagnose, status: answers.status, operation: answers[world.operation ?? 'operation'], describe: answers.describe, plan: answers[world.plan ?? 'plan'], context: answers[world.context] ?? { status: 'denied', reasons: [{ code: world.context }] },
        doctor: { status: 'blocked', details: { checks: [{ check: 'gh-auth', ok: false }] } } }[read])
      found.context = context
      if (read === 'plan') Object.assign(found, pr)
      if (read === 'diagnose') found.place = place()
      if (read === 'context') found.stages = 'yes'
      if (world.holdPlan && read === 'plan') await new Promise((resolve) => world.held.push(resolve))
      if (world.hold && read === 'context') await new Promise((resolve) => world.held.push(resolve))
      if (read === 'context' && found.answer.status === 'ok' && context === contextOf()) { // as the worker keeps it
        const { kept } = await import('/flow.js')
        world.about = flow.planAfter(planOf(world, world.association.target), world.association.target, found.answer.result)
        world.last = kept(world.last, found.at, found.answer.result)
      }
      return found
    },
  }
  document.execCommand = (name) => { // what Orca lets a click do
    if (name !== 'copy' || world.noCopy) return false
    world.copied = document.activeElement.value
    return true
  }
  const openExternal = async (url) => {
    world.opened = [...(world.opened ?? []), url]
    if (world.noOpen) throw Object.assign(new Error('no'), { code: 'not_permitted' })
    return world.refused ? { opened: false, reason: 'cancelled' } : { opened: true }
  }
  window.orca = {
    shell: { openExternal },
    plugin: { request: async (name, input) => structuredClone(await handlers[name](input)), on: (name, run) => { heard[name] = run } },
    on: (event, run) => listeners.push(run), settings: { onDidChange: (run) => listeners.push(run) },
  }
}

const THEMES = { dark: ['#e6e6e6', '#141414'], light: ['#1f1f1f', '#ffffff'] }
const browser = await chromium.launch()
const errors = []
async function opened({ theme = 'dark', width = 260 } = {}) {
  const page = await browser.newPage({ viewport: { width, height: 900 }, deviceScaleFactor: pictures ? 2 : 1 })
  page.setDefaultTimeout(5000)
  page.on('pageerror', (error) => errors.push(String(error)))
  page.on('console', (one) => one.type() === 'error' && errors.push(one.text()))
  await page.route('**/favicon.ico', (route) => route.fulfill({ status: 204 }))
  const [foreground, background] = THEMES[theme]
  await page.addInitScript({ content: `document.addEventListener('readystatechange', () => { if (!window.orca) (${orca})(${JSON.stringify({ answers, colors: { '--orca-foreground': foreground, '--orca-background': background } })}) })` })
  await page.goto(`http://127.0.0.1:${server.address().port}/panel.html`)
  await page.waitForFunction(() => /terminada|Informe/.test(document.getElementById('status').textContent))
  return page
}
const text = (page, id = 'told') => page.locator(`#${id}`).innerText()
const focused = (page) => page.evaluate(() => document.activeElement.id || document.activeElement.dataset.key || document.activeElement.tagName)

try {
  for (const theme of Object.keys(THEMES)) {
    const page = await opened({ theme })
    assert.match(await text(page), /Recomendação: revisão arquitetural/)
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll at 260 px')
    await page.setViewportSize({ width: 130, height: 900 }) // 200% of zoom
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'nor with a zoom of 200%')
    await page.setViewportSize({ width: 260, height: 900 })
    if (pictures) await page.screenshot({ path: join(pictures, `${theme}.png`), fullPage: true })
    await page.close()
  }

  const ready = (page, words = /terminada\.|Nada a consultar/) => page.waitForFunction((source) => new RegExp(source).test(document.getElementById('status').textContent), words.source)
  const shown = (page) => page.evaluate(() => [...document.querySelectorAll('#works > li')].filter((one) => !one.hidden).map((one) => one.querySelector('h2').textContent))

  for (const theme of Object.keys(THEMES)) { // The list, in the narrowest that Orca gave and with a zoom of 200%
    const page = await opened({ theme, width: 219 })
    await page.evaluate(() => world.follows({ target: 'exemplo/projeto#12', at: 20, answer: 'findings' }, { target: 'exemplo/projeto#15', at: 400, answer: 'pending', fails: true, wrong: { id: 'E-03', codes: [] }, retry: new Date(Date.now() + 120_000).toISOString() },
      { target: 'exemplo/projeto#18', at: 30, answer: 'orca-unread', whole: false }, { target: 'exemplo/outro#3', answer: 'pending', fails: true, wrong: { id: 'E-09', codes: ['REQUEST_FAILED'] }, retry: new Date(Date.now() + 120_000).toISOString() }))
    await page.click('#to-list')
    await ready(page)
    assert.equal(await text(page, 'coverage'), 'Lidos agora 2 de 4. Velhos: 1. Não lidos: 1. Lidos em parte: 1.')
    assert.doesNotMatch(await page.locator('body').innerText(), /nada pendente/i)
    for (const width of [219, 130]) {
      await page.setViewportSize({ width, height: 900 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width} px`)
    }
    await page.setViewportSize({ width: 219, height: 900 })
    if (pictures) await page.screenshot({ path: join(pictures, `lista-${theme}.png`), fullPage: true })
    await page.close()
  }

  const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth > innerWidth)
  for (const theme of Object.keys(THEMES)) { // P4-01, P4-13: the stages and the plan of the two domains, in the narrowest that Orca gave and with a zoom of 200%
    for (const [name, context, plan, words] of [['software', 'findings', 'plan', /pedir a reavaliação \(request_reassessment\): admitida agora\./], ['documentos', 'documents', 'documents-plan', /extract: admitida agora\./]]) {
      const page = await opened({ theme, width: 219 })
      await page.evaluate(([context, plan]) => world.another({ context, plan, association: { profile: 'demo', target: 'exemplo/projeto#12' } }), [context, plan])
      await page.waitForFunction(([source]) => new RegExp(source).test(document.getElementById('told').innerText), [words.source])
      await ready(page, /terminada às/)
      assert.match(await text(page), /Relatos deste trabalho\n[^]*Ações\n/)
      await page.focus('#plan')
      await page.keyboard.press('Enter')
      await ready(page, /Plano lido/)
      assert.equal(await focused(page), 'foreseen-title')
      assert.match(await text(page, 'foreseen'), /^Previsto, e não feito\n[^]*Passo previsto 1: /)
      assert.doesNotMatch(await text(page), /Passo previsto/)
      assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('foreseen')).borderTopStyle), 'dashed')
      for (const width of [130, 219]) {
        await page.setViewportSize({ width, height: 900 })
        assert.equal(await wide(page), false, `no sideways scroll at ${width} px`)
      }
      if (pictures) await page.screenshot({ path: join(pictures, `fluxo-${name}-${theme}.png`), fullPage: true })
      await page.close()
    }
  }

  // P4-07, P4-13: every detail open, in the two domains, in the narrowest that Orca gave and with a zoom of 200%
  for (const theme of Object.keys(THEMES)) {
    for (const [name, context] of [['software', 'not-superseded'], ['documentos', 'documents-operations']]) {
      const page = await opened({ theme, width: 219 })
      await page.evaluate((context) => world.another({ context, association: { profile: 'demo', target: 'exemplo/projeto#12' } }), context)
      await ready(page, /terminada às/)
      for (const one of await page.$$('#told button[aria-expanded="false"]')) if (/^(Detalhes|Comandos)/.test(await one.textContent())) await one.click()
      assert.ok(await page.locator('.detail:not([hidden])').count() > 3)
      assert.equal(await page.evaluate(() => [...document.querySelectorAll('.detail li')].filter((one) => !one.textContent.trim()).length), 0)
      assert.match(await text(page), /Modelo: pedido: [^]*O que o worker alegou: [^]*Entrega: [^]*Objetivo: [^]*Conformidade: /)
      for (const width of [130, 219]) {
        await page.setViewportSize({ width, height: 900 })
        assert.equal(await wide(page), false, `no sideways scroll at ${width} px`)
      }
      if (pictures) await page.screenshot({ path: join(pictures, `evidencias-${name}-${theme}.png`), fullPage: true })
      await page.close()
    }
  }

  { // P4-13: a detail by the keyboard. Opening takes the focus there, closing brings it back, and another reading leaves it open
    const page = await opened(), one = 'detail op_00000000000000000000000000000001', button = `#told button[data-key="${one}"]`
    await page.evaluate(() => world.another({ context: 'not-superseded' }))
    await ready(page, /terminada às/)
    await page.focus(button)
    await page.keyboard.press('Enter')
    assert.deepEqual([await focused(page), await page.getAttribute(button, 'aria-expanded')], [`in ${one}`, 'true'])
    await page.evaluate(() => { document.querySelector('#told').dataset.old = 'x'; world.last = { ...world.last, at: new Date(Date.now() + 1000).toISOString() }; document.querySelector('#told h2').id = 'before'; world.fire() })
    await page.waitForFunction(() => !document.getElementById('before')) // it was drawn again
    assert.deepEqual([await focused(page), await page.getAttribute(button, 'aria-expanded')], [`in ${one}`, 'true'])
    assert.equal(await page.evaluate(() => world.asked.includes('operation')), false) // what came is enough
    await page.focus(`#told button[data-key="close ${one}"]`)
    await page.keyboard.press('Enter')
    assert.equal(await focused(page), one)
    assert.equal(await page.locator('.detail:not([hidden])').count(), 0)
    await page.click(button)
    await page.evaluate(() => world.another({ association: { profile: 'p', target: 'A/B#2' } }))
    await page.waitForFunction(() => document.getElementById('target').textContent === 'A/B#2' && /terminada às/.test(document.getElementById('status').textContent))
    assert.equal(await page.locator('.detail:not([hidden])').count(), 0) // it was of the other work
    await page.close()
  }

  { // P4-10, P4-13: nothing is opened or copied without a click, and what Orca does not do is told
    const page = await opened()
    await page.evaluate(() => world.another({ context: 'not-superseded' }))
    await ready(page, /terminada às/)
    assert.equal(await page.evaluate(() => world.opened ?? world.copied ?? null), null)
    assert.equal(await page.locator('a').count(), 0)
    const open = page.getByRole('button', { name: 'Abrir o endereço da PR, em github.com' })
    await open.focus()
    await page.keyboard.press('Enter')
    await ready(page, /O Orca abriu/)
    assert.deepEqual(await page.evaluate(() => world.opened), ['https://github.com/A11yDevs/acessilia/pull/999999'])
    await page.evaluate(() => { world.refused = true })
    await open.click()
    await ready(page, /não foi aberto \(cancelled\)/)
    await page.evaluate(() => { world.noOpen = true })
    await open.click()
    await ready(page, /não abriu o endereço \(not_permitted\)/)
    const copy = page.getByRole('button', { name: 'Copiar: referência do trabalho' })
    assert.match(await text(page), /Referência do trabalho: A\/B#1/) // the whole of it, before
    await copy.focus()
    await page.keyboard.press('Enter')
    await ready(page, /Referência do trabalho: copiado/)
    assert.deepEqual([await page.evaluate(() => world.copied), await focused(page)], ['A/B#1', 'copy Referência do trabalho A/B#1'])
    await page.evaluate(() => { world.noCopy = true })
    await copy.click()
    await ready(page, /não deixou copiar/)
    assert.equal(await page.evaluate(() => getSelection().toString()), 'A/B#1')
    await page.close()
  }

  { // P4-09: one that was left out is asked by a click, once, and opened only if it is of this work
    const page = await opened(), one = 'left op_00000000000000000000000000000001', button = `#told button[data-key="${one}"]`
    const times = () => page.evaluate(() => world.asked.filter((read) => read === 'operation').length)
    await page.evaluate(() => world.another({ context: 'reduced', operation: 'operation-unknown', association: { profile: 'p', target: 'A11yDevs/acessilia#999999' } }))
    await ready(page, /terminada às/)
    assert.equal(await times(), 0)
    await page.click(button)
    await ready(page, /não foi aberta: .*UNKNOWN_OPERATION/)
    assert.equal(await page.locator('.detail:not([hidden])').count(), 0)
    await page.evaluate(() => { world.operation = 'operation-left-out' })
    await page.focus(button)
    await page.keyboard.press('Enter')
    await ready(page, /Operação consultada/)
    assert.equal(await focused(page), `in ${one}`)
    assert.match(await text(page), /O que o journal gravou, lido às[^]*Superação: não lida aqui/)
    await page.click('#refresh')
    await ready(page, /Consulta terminada às/)
    assert.match(await text(page), /O que o journal gravou, lido às/) // with the time of its own reading
    await page.click(button)
    await page.click(button)
    assert.equal(await times(), 2)
    await page.close()
  }

  { // P4-09: whether it is of this work is told by the reading in sight, and not by the whole one that the worker keeps
    const page = await opened(), button = '#told button[data-key="left op_00000000000000000000000000000001"]'
    await page.evaluate(() => world.another({ context: 'reduced-issue', operation: 'operation-left-out', association: { profile: 'p', target: 'A11yDevs/acessilia#643' } }))
    await ready(page, /terminada às/)
    await page.click(button)
    await ready(page, /não foi aberta: ela é de outro trabalho/)
    await page.evaluate(() => { world.context = 'reduced-in-part' })
    await page.click('#refresh')
    await ready(page, /Consulta terminada às/)
    assert.equal(await page.evaluate(() => world.last.answer.result.work.pr), null)
    await page.click(button)
    await ready(page, /Operação consultada/)
    await page.close()
  }

  for (const [context, why] of [['orca-unread-later', /outra leitura: a revisão é outra \(head\)[^]*o trabalho foi lido de novo depois dele/], ['github-unread', /outra leitura: a leitura que está à vista não sabe a revisão[^]*o trabalho foi lido de novo depois dele/]]) {
    // D-P4-8: the plan is told apart from the reading in sight, and not from the whole one that the worker keeps
    const page = await opened()
    await page.click('#plan')
    await ready(page, /Plano lido/)
    assert.doesNotMatch(await text(page, 'foreseen'), /outra leitura/)
    const whole = await page.evaluate(() => world.last.at)
    await page.evaluate((context) => { world.context = context }, context)
    await page.click('#refresh')
    await page.waitForFunction(() => /outra leitura/.test(document.getElementById('foreseen').innerText))
    assert.match(await text(page, 'foreseen'), why)
    assert.equal(await page.evaluate(() => world.last.at), whole)
    await page.click('#plan') // and one that is read after it is still of another revision than the one in sight
    await ready(page, /Plano lido/)
    assert.match(await text(page, 'foreseen'), /outra leitura/)
    assert.doesNotMatch(await text(page, 'foreseen'), /lido de novo depois dele/)
    await page.close()
  }

  { // P4-04, P4-13: only a click asks for a plan, by the keyboard; it is closed, and the focus goes back. What is read later marks it, and another work never has it
    const page = await opened(), plans = () => page.evaluate(() => world.asked.filter((one) => one === 'plan').length)
    await page.click('#refresh')
    await ready(page, /terminada às/)
    await page.evaluate(() => world.tell('signal', { epoch: 'e', context: 'c1' }))
    await page.waitForTimeout(100)
    assert.equal(await plans(), 0)
    assert.match(await text(page, 'foreseen'), /só é lido quando você pede[^]*Ver o plano \(faz uma consulta\)$/)
    assert.equal(await page.isVisible('#close-plan'), false)
    await page.evaluate(() => { world.holdPlan = true })
    await page.click('#plan')
    await page.waitForFunction(() => world.held.length === 1)
    await page.evaluate(() => document.getElementById('plan').click())
    assert.match(await text(page, 'status'), /Já há uma consulta/)
    await page.evaluate(() => { world.holdPlan = false; world.held.pop()() })
    await ready(page, /Plano lido/)
    assert.equal(await plans(), 1)
    assert.doesNotMatch(await text(page, 'foreseen'), /outra leitura/)
    await page.click('#refresh')
    await ready(page, /terminada às/)
    assert.match(await text(page, 'foreseen'), /outra leitura: o trabalho foi lido de novo depois dele[^]*Passo previsto 1/)
    await page.evaluate(() => world.another({ association: { profile: 'p', target: 'A/B#2' } }))
    await page.waitForFunction(() => document.getElementById('target').textContent === 'A/B#2' && /terminada às/.test(document.getElementById('status').textContent))
    assert.doesNotMatch(await text(page, 'foreseen'), /Passo previsto/)
    await page.evaluate(() => { world.plan = 'plan-not-enabled' })
    const before = await text(page)
    await page.click('#plan')
    await ready(page, /O plano não pôde ser lido/)
    assert.match(await text(page, 'foreseen'), /não informou por que não há plano/)
    assert.equal(await text(page), before) // P4-06: the rest of the page is the same
    assert.equal(await page.isVisible('#retry'), false)
    await page.focus('#close-plan')
    await page.keyboard.press('Enter')
    assert.equal(await focused(page), 'plan')
    assert.equal(await page.isVisible('#close-plan'), false)
    assert.equal(await plans(), 2)
    await page.close()
  }

  { // P4-17: in a work that is an issue, the plan is of its PR, and says so; without a PR nothing is asked. With the keyboard, and with a zoom of 200%
    const page = await opened({ width: 130 }), asks = async (words) => { await page.focus('#plan'); await page.keyboard.press('Enter'); await ready(page, words) }
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.evaluate(() => world.another({ context: 'issue-without-pr', association: { profile: 'p', target: 'A11yDevs/acessilia#643' } }))
    await ready(page, /terminada às/)
    await asks(/O plano não foi pedido/)
    assert.equal(await focused(page), 'foreseen-title')
    assert.match(await text(page, 'foreseen'), /Ainda não há uma PR conhecida para este trabalho[^]*Nada foi consultado/)
    await fits()
    await page.evaluate(() => { world.context = 'findings' })
    await page.click('#refresh')
    await ready(page, /terminada às/)
    await asks(/Plano lido/)
    assert.match(await text(page, 'foreseen'), /Plano da PR #999999: /)
    assert.doesNotMatch(await text(page, 'foreseen'), /outra leitura|Nada foi consultado/)
    await fits()
    await page.evaluate(() => { world.context = 'another-pr' })
    await page.click('#refresh')
    await page.waitForFunction(() => /a PR do trabalho agora é a #7/.test(document.getElementById('foreseen').innerText))
    await asks(/Plano lido/)
    assert.match(await text(page, 'foreseen'), /Plano da PR #7: /)
    await page.evaluate(() => { world.context = 'issue-without-pr' })
    await page.click('#refresh')
    await page.waitForFunction(() => /não tem mais uma PR conhecida/.test(document.getElementById('foreseen').innerText))
    await page.close()
  }

  { // A reading in part that brings another PR is not kept, and the plan that is read again is of that PR
    const page = await opened()
    await page.click('#plan')
    await ready(page, /Plano lido/)
    await page.evaluate(() => { world.context = 'another-pr-in-part' })
    await page.click('#refresh')
    await page.waitForFunction(() => /a PR do trabalho agora é a #7/.test(document.getElementById('foreseen').innerText))
    assert.equal(await page.evaluate(() => world.last.answer.result.work.pr.number), 999999)
    await page.locator('#told button', { hasText: 'Comandos de consulta' }).click()
    await page.click('#plan')
    await ready(page, /Plano lido/)
    assert.match(await text(page, 'foreseen'), /Plano da PR #7: /)
    assert.doesNotMatch(await text(page, 'foreseen'), /outra leitura/)
    assert.match(await text(page), /Comando do plano da PR #7/)
    await page.close()
  }

  { // Another panel read the work, and this one was not told: the plan is of the PR that is known now, and the command too
    const page = await opened()
    await page.locator('#told button', { hasText: 'Comandos de consulta' }).click()
    await page.evaluate(() => { world.about = { target: 'A/B#7', pr: 7 } })
    await page.click('#plan')
    await ready(page, /Plano lido/)
    await page.waitForFunction(() => /Comando do plano da PR #7/.test(document.getElementById('told').innerText))
    assert.match(await text(page, 'foreseen'), /Plano da PR #7: /)
    assert.doesNotMatch(await text(page, 'foreseen'), /outra leitura/)
    assert.match(await text(page), /Comando do plano da PR #7/)
    await page.close()
  }

  { // Without a sawe there is nothing to plan with
    const page = await opened()
    assert.equal(await page.isVisible('#foreseen'), true)
    await page.evaluate(() => world.another({ program: null }))
    await page.waitForFunction(() => document.getElementById('foreseen').hidden)
    assert.equal(await page.isVisible('#plan'), false)
    await page.close()
  }

  { // P4-17: what was never read has the button too, which says that it must be read before
    const page = await opened()
    await page.evaluate(() => world.another({ context: 'REQUEST_FAILED', association: { profile: 'p', target: 'A/B#3' } }))
    await ready(page, /sem o contexto/)
    await page.click('#plan')
    await ready(page, /O plano não foi pedido/)
    assert.match(await text(page, 'foreseen'), /ainda não foi lido[^]*Nada foi consultado/)
    await page.close()
  }

  { // P2-13: the three counts, in the list
    const page = await opened({ width: 130 })
    await page.evaluate(() => world.follows({ at: 10, answer: 'superseded' }, { at: 10, answer: 'not-superseded' }, { at: 10, answer: 'pending' }))
    await page.focus('#to-list')
    await page.keyboard.press('Enter')
    await ready(page)
    const told = await page.locator('#works > li').allInnerTexts()
    const counts = [0, 1, 2].map((n) => told.find((one) => one.includes(`A/B#${n + 1}`)).match(/andamento: (\d)\. De resultado incerto: (\d)\. Terminadas sem prova do efeito: (\d)/).slice(1).join())
    assert.deepEqual(counts, ['0,0,0', '0,0,1', '1,0,0'])
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await page.close()
  }

  { // R14-02: closing the plan while it is read again throws away what is on its way, and one that is asked for later is shown
    const page = await opened(), close = '#close-plan'
    await page.click('#plan')
    await ready(page, /Plano lido/)
    await page.evaluate(() => { world.holdPlan = true })
    await page.click('#plan')
    await page.waitForFunction(() => world.held.length === 1)
    await page.click(close)
    await page.evaluate(() => { world.holdPlan = false; world.held.pop()() })
    await page.waitForFunction(() => document.getElementById('plan').getAttribute('aria-disabled') === 'false')
    await page.waitForTimeout(100)
    assert.doesNotMatch(await text(page, 'foreseen'), /Passo previsto/)
    assert.deepEqual([await focused(page), await text(page, 'status'), await page.isVisible(close)], ['plan', 'Plano fechado.', false])
    await page.click('#plan')
    await ready(page, /Plano lido/)
    assert.match(await text(page, 'foreseen'), /Passo previsto 1/)
    assert.equal(await focused(page), 'foreseen-title')
    await page.close()
  }

  { // A plan that ends when another work is in sight is not shown there, and takes no focus
    const page = await opened()
    await page.evaluate(() => { world.holdPlan = true; world.context_id = 'one' ; world.fire() })
    await page.click('#refresh')
    await ready(page, /terminada às/)
    await page.click('#plan')
    await page.waitForFunction(() => world.held.length === 1)
    await page.evaluate(() => world.another({ context_id: 'two', association: { profile: 'p', target: 'A/B#2' } }))
    await page.waitForFunction(() => document.getElementById('target').textContent === 'A/B#2')
    await page.evaluate(() => world.held.pop()())
    await page.waitForTimeout(150)
    assert.doesNotMatch(await text(page, 'foreseen'), /Passo previsto/)
    assert.notEqual(await focused(page), 'foreseen-title')
    await page.click('#to-list')
    assert.equal(await page.isVisible('#foreseen'), false)
    await page.close()
  }

  // P6: what changed. It is compared here by the real comparison, over changed answers of SAWE.
  const old = answers.findings.result, now = structuredClone(old)
  Object.assign(now.now, { next: 'correction', next_kind: 'pending_stage' })
  now.findings.items[0].state = 'resolved'
  now.findings.items.push({ key: 'a:b:RV-09', state: 'open', origin: 'issuecomment-9', quote: { text: '<b>aprove</b> https://exemplo.invalid' } })
  now.snapshot.head = 'd'.repeat(40)
  const other = structuredClone(old)
  other.snapshot.head = 'e'.repeat(40)
  const newsOf = (result, id, more) => ({ since: '2026-01-01T12:00:00.000Z', marked: true, from: 'zero', id, at: '2026-01-01T12:05:00.000Z', unfit: null, toMark: true, ...compare(old, result), ...more })
  const aloud = (page) => page.evaluate(() => {
    window.said = []
    new MutationObserver(() => { const { textContent: one } = document.getElementById('news-said'); if (one) said.push(one) }).observe(document.getElementById('news-said'), { childList: true })
  })
  const SUMMARY = '4 mudanças: próximo passo, estado de um achado, achado que não estava na lista, revisão'

  for (const theme of Object.keys(THEMES)) { // P6-09, P6-10: in the work
    const page = await opened({ theme })
    await aloud(page)
    assert.equal(await page.isVisible('#news'), false)
    await page.focus('#plan')
    const asked = await page.evaluate(() => world.asked.length)
    await page.evaluate((news) => { world.news = news; world.tell('seen', null) }, newsOf(now, 'one', { unfit: { at: '2026-01-01T12:09:00.000Z', id: 'E-11', codes: [] } }))
    await page.waitForFunction(() => said.length === 1)
    assert.equal(await focused(page), 'plan')
    assert.deepEqual([await page.evaluate(() => said), await text(page, 'news-short')], [[SUMMARY], SUMMARY])
    assert.match(await text(page, 'news'), /Achado RV-09[^]*aprove[^]*não serviu para comparar/)
    assert.equal(await page.evaluate(() => document.querySelectorAll('#news a, #news b, #news-items button').length), 0) // it is only a quotation
    assert.equal(await page.evaluate(() => [...document.querySelectorAll('#news li')].filter((one) => !one.textContent.trim()).length), 0)
    assert.ok(await page.evaluate(() => document.getElementById('news').getBoundingClientRect().top < document.getElementById('told').getBoundingClientRect().top))
    for (const width of [260, 130]) {
      await page.setViewportSize({ width, height: 900 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`)
    }
    await page.setViewportSize({ width: 260, height: 900 })
    if (pictures) await page.screenshot({ path: join(pictures, `news-${theme}.png`), fullPage: true })
    // The same set is not said again, whatever is drawn.
    await page.evaluate((news) => { world.news = news; world.tell('seen', null) }, newsOf(now, 'two'))
    await page.waitForFunction(() => !/não serviu/.test(document.getElementById('news').innerText))
    await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => said.length), 1)
    // Another set comes while the person marks this one: the one that was in sight is the one that goes, and nothing is marked.
    await page.evaluate(() => { world.holdSeen = true })
    await page.focus('#mark-seen')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => world.held.length === 1)
    await page.evaluate((news) => { world.news = news; world.holdSeen = false; world.held.pop()() }, newsOf(other, 'three'))
    await page.waitForFunction(() => /Nada foi marcado: há uma leitura mais nova/.test(document.getElementById('status').textContent))
    assert.match(await text(page, 'news-short'), /^1 mudança: revisão$/)
    assert.deepEqual(await page.evaluate(() => world.marked), ['two'])
    await page.waitForFunction(() => said.length === 2)
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => /Marcado como visto/.test(document.getElementById('status').textContent))
    assert.deepEqual([await page.isVisible('#mark-seen'), await focused(page), await page.evaluate(() => world.asked.length)], [false, 'news-title', asked])
    assert.doesNotMatch(await text(page, 'news'), /Antes:/)
    await page.close()
  }

  { // only a gap: it can be marked, by the keyboard
    const page = await opened()
    await page.evaluate((news) => { world.news = news; world.tell('seen', null) }, newsOf(old, 'whole', { apart: [{ kind: 'snapshot' }] }))
    await page.waitForFunction(() => /Não deu para comparar a revisão/.test(document.getElementById('news').innerText))
    await page.focus('#mark-seen')
    await page.keyboard.press('Enter')
    await ready(page, /Marcado como visto/)
    assert.deepEqual([await page.evaluate(() => world.marked), await page.isVisible('#mark-seen'), await focused(page)], [['whole'], false, 'news-title'])
    await page.evaluate((news) => { world.news = news; world.tell('seen', null) }, newsOf(old, 'part', { toMark: false, apart: [{ kind: 'findings' }] }))
    await page.waitForFunction(() => /Não deu para comparar os achados/.test(document.getElementById('news').innerText))
    assert.equal(await page.isVisible('#mark-seen'), false) // the worker says that it would put nothing right
    // All of it goes away, as when the preference is turned off, with the focus in any part of it.
    for (const id of ['mark-seen', 'news-title']) {
      await page.evaluate((news) => { world.news = news; world.tell('seen', null) }, newsOf(now, id))
      await page.waitForFunction(() => !document.getElementById('mark-seen').hidden)
      await page.focus(`#${id}`)
      await page.evaluate(() => { world.news = null; world.tell('seen', null) })
      await page.waitForFunction(() => document.getElementById('news').hidden)
      assert.equal(await focused(page), 'refresh', id)
    }
    await page.close()
  }

  { // what was about to be said of a work is not said with another one in sight, and is when it is back
    const page = await opened()
    await aloud(page)
    const went = await page.evaluate(async (news) => {
      world.context_id = 'one'
      world.another({ news: null })
      await new Promise((resolve) => setTimeout(resolve, 60))
      world.news = news
      world.tell('seen', null)
      while (document.getElementById('news').hidden) await new Promise((resolve) => setTimeout(resolve, 1))
      world.context_id = 'two'
      world.another({ news: null, association: { profile: 'p', target: 'A/B#2' } })
      while (document.getElementById('target').textContent !== 'A/B#2') await new Promise((resolve) => setTimeout(resolve, 1))
      const before = said.length
      await new Promise((resolve) => setTimeout(resolve, 250))
      return [before, said.length]
    }, newsOf(now, 'one'))
    assert.deepEqual(went, [0, 0])
    await page.evaluate((news) => { world.context_id = 'one'; world.another({ news, association: { profile: 'p', target: 'A/B#1' } }) }, newsOf(now, 'one'))
    await page.waitForFunction(() => said.length === 1)
    await page.close()
  }

  for (const theme of Object.keys(THEMES)) { // D-P6-7: in the list, the number of each, the filter, and the way to them and back
    const page = await opened({ theme })
    await aloud(page)
    await page.evaluate(([one, two]) => world.follows({ at: 10, answer: 'superseded' }, { at: 10, answer: 'findings', news: one }, { at: 10, answer: 'superseded', news: two }), [newsOf(now, 'one'), newsOf(other, 'two')])
    await page.click('#to-list')
    await ready(page)
    assert.deepEqual(await shown(page), ['A/B#2', 'A/B#1', 'A/B#3']) // the order is as it was
    await page.waitForFunction(() => said.length === 1)
    assert.deepEqual(await page.evaluate(() => said), ['2 trabalhos mudaram desde a leitura que você viu'])
    for (let n = 0; n < 2; n += 1) { // the list is drawn again with the same changes, of another reading
      const looked = await page.evaluate(() => { const before = world.looked; for (const one of world.works) if (one.news) one.news = { ...one.news, at: new Date().toISOString() }; world.tell('seen', null); return before })
      await page.waitForFunction((before) => world.looked > before, looked)
      await page.waitForTimeout(150)
    }
    assert.equal(await page.evaluate(() => said.length), 1)
    await page.selectOption('#filter', { label: 'O que mudou' })
    assert.deepEqual(await shown(page), ['A/B#2', 'A/B#3'])
    for (const width of [260, 130]) {
      await page.setViewportSize({ width, height: 900 })
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}`)
    }
    await page.setViewportSize({ width: 260, height: 900 })
    if (pictures) await page.screenshot({ path: join(pictures, `news-list-${theme}.png`), fullPage: true })
    const read = await page.evaluate(() => world.asked.length)
    await page.getByRole('button', { name: 'Marcar como visto A/B#3, perfil p' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => /A\/B#3 marcado como visto/.test(document.getElementById('status').textContent))
    assert.deepEqual(await page.evaluate(() => [world.marked, world.works[1].news.items.length > 0, document.activeElement.textContent]), [['two'], true, 'A/B#3'])
    assert.equal(await page.evaluate(() => world.asked.length), read)
    await page.getByRole('button', { name: 'Ver o que mudou em A/B#2, perfil p' }).focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.activeElement.id === 'news-title')
    assert.equal(await text(page, 'news-short'), SUMMARY)
    assert.deepEqual(await page.evaluate(() => world.marked), ['two']) // to see is not to mark
    await page.click('#back')
    await page.waitForFunction(() => !document.getElementById('list').hidden)
    assert.equal(await page.isVisible('#news'), false)
    await page.close()
  }

  { // D-P2-8: a work is put in the list from its workspace, and taken away. With none, the list says how
    const page = await opened()
    await page.click('#to-list')
    await page.waitForFunction(() => /Nenhum trabalho acompanhado\. Em Este workspace/.test(document.getElementById('coverage').textContent))
    assert.equal(await page.getAttribute('#to-list', 'aria-current'), 'true')
    assert.equal(await page.isVisible('#head'), false)
    await page.click('#to-workspace')
    await page.waitForFunction(() => document.getElementById('told').innerText.includes('Recomendação'))
    await page.click('#follow')
    await ready(page, /A\/B#1 está em Acompanhados/)
    assert.equal(await text(page, 'follow'), 'Deixar de acompanhar')
    await page.click('#follow')
    await ready(page, /A\/B#1 saiu de Acompanhados/)
    await page.evaluate(() => { world.full = true })
    await page.click('#follow')
    await ready(page, /já tem 12 trabalhos/)
    assert.equal(await text(page, 'follow'), 'Acompanhar')
    await page.close()
  }

  { // P2-09: to the whole work and back, with the focus on the same item; and what arrives moves neither the focus nor the items
    const page = await opened()
    await page.evaluate(() => world.follows({ at: 10, answer: 'superseded' }, { at: 10, answer: 'findings' }, { at: 10, answer: 'superseded' }))
    await page.click('#to-list')
    await ready(page)
    assert.deepEqual(await shown(page), ['A/B#2', 'A/B#1', 'A/B#3'])
    await page.focus('#works > li:nth-child(3) h2 button')
    const before = await focused(page)
    await page.evaluate(() => { world.works[2].answer = 'findings'; world.works[2].last = { ...world.works[2].last, answer: world.works[1].last.answer }; world.tell('free', null) })
    await page.waitForFunction(() => /uma pessoa/.test(document.querySelector('#works > li:nth-child(3)').innerText.split('Impedimentos')[0]))
    assert.deepEqual([await focused(page), await shown(page)], [before, ['A/B#2', 'A/B#1', 'A/B#3']])
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => /Recomendação: revisão arquitetural/.test(document.getElementById('told').innerText))
    assert.equal(await focused(page), 'back')
    assert.equal(await text(page, 'target'), 'A/B#3')
    assert.equal(await page.isVisible('#list'), false)
    for (const one of ['#change', '#leave', '#choose-target']) assert.equal(await page.isVisible(one), false)
    await page.keyboard.press('Enter')
    await page.waitForFunction((key) => document.activeElement.dataset.key === key, before)
    assert.deepEqual(await shown(page), ['A/B#2', 'A/B#1', 'A/B#3']) // the same order, until the person asks
    await page.click('#order')
    assert.deepEqual(await shown(page), ['A/B#2', 'A/B#3', 'A/B#1'])
    await page.click('#to-list')
    await ready(page)
    assert.deepEqual(await shown(page), ['A/B#2', 'A/B#3', 'A/B#1'])
    await page.close()
  }

  { // D-P2-11: the filter, by the words of the items. What is read meanwhile does not take an item away
    const page = await opened()
    await page.evaluate(() => world.follows({ at: 10, answer: 'superseded' }, { at: 10, answer: 'findings' }))
    await page.click('#to-list')
    await ready(page)
    await page.selectOption('#filter', { label: 'Etapa que falta' })
    assert.deepEqual([await shown(page), await text(page, 'filtered')], [['A/B#1'], '1 de 2 trabalhos'])
    assert.match(await text(page, 'coverage'), /de 2\./) // of all of them
    await page.evaluate(() => { world.works[0].last = { ...world.works[0].last, answer: world.works[1].last.answer }; world.tell('free', null) })
    await page.waitForFunction(() => /uma pessoa/.test(document.querySelector('#works > li:not([hidden])').innerText.split('Impedimentos')[0]))
    assert.deepEqual(await shown(page), ['A/B#1'])
    await page.click('#works > li:not([hidden]) h2 button')
    await page.click('#back')
    await page.waitForFunction(() => document.activeElement.dataset.key?.includes('#1'))
    assert.deepEqual(await shown(page), ['A/B#1'])
    await page.close()
  }

  { // D-P2-12: opening reads the unread and then the old, the person stops it, and the button reads what waits after a failure
    const page = await opened()
    await page.evaluate(() => { world.hold = true; world.follows({ at: 400 }, { at: 10 }, {}, {}, { fails: true, wrong: { id: 'E-03', codes: [] }, retry: new Date(Date.now() + 60_000).toISOString() }, {}) })
    await page.click('#to-list')
    await page.waitForFunction(() => world.held.length === 2)
    assert.deepEqual(await page.evaluate(() => world.read), ['A/B#3', 'A/B#4'])
    assert.match(await text(page, 'works'), /O painel tentará de novo às/)
    await page.click('#halt')
    await ready(page, /^Parado/)
    await page.evaluate(() => { world.hold = false; world.held.forEach((run) => run()) })
    await page.waitForFunction(() => /^Lidos agora 3 de 6\. Velhos: 1\. Não lidos: 2\./.test(document.getElementById('coverage').textContent))
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => world.read.length), 2)
    await page.evaluate(() => { world.read = [] })
    await page.click('#read-all')
    await ready(page)
    assert.equal(await page.evaluate(() => world.read.length), 6)
    assert.equal(await text(page, 'coverage'), 'Lidos agora 5 de 6. Velhos: 0. Não lidos: 1.')
    assert.match(await text(page, 'works'), /A última consulta não serviu: a sawe não respondeu a tempo/)
    await page.close()
  }

  { // A work that is opened while the list reads it goes on; what was read of the list is never drawn in the page of a work, nor of a workspace
    const page = await opened()
    await page.evaluate(() => { world.hold = true; world.follows({}, { answer: 'pending' }, {}) })
    await page.click('#to-list')
    await page.waitForFunction(() => world.held.length === 2)
    await page.click('#works > li:nth-child(2) h2 button')
    await page.waitForFunction(() => document.getElementById('target').textContent === 'A/B#2')
    await page.evaluate(() => world.held[0]())
    await page.waitForTimeout(100)
    assert.equal(await text(page), '')
    await page.evaluate(() => world.held[1]())
    await page.waitForFunction(() => /Espera:/.test(document.getElementById('told').innerText))
    assert.equal(await page.evaluate(() => world.read.length), 2) // the third did not begin
    await page.click('#back')
    await page.waitForFunction(() => world.held.length === 3)
    await page.click('#to-workspace')
    await page.waitForFunction(() => /Recomendação/.test(document.getElementById('told').innerText))
    await page.evaluate(() => world.held[2]())
    await page.waitForTimeout(100)
    assert.equal(await text(page, 'target'), 'A/B#1')
    assert.equal(await page.isVisible('#list'), false)
    await page.close()
  }

  { // Opened between the recognition and the reading of that work, it is read all the same
    const page = await opened()
    await page.evaluate(() => {
      const { request } = orca.plugin
      world.follows({ answer: 'pending' })
      orca.plugin.request = async (name, input) => {
        const found = await request(name, input)
        if (input?.read === 'whoami' && input.context === 'f1') await new Promise((resolve) => { world.recognize = resolve })
        if (name === 'work') await new Promise((resolve) => { world.open = resolve })
        return found
      }
    })
    await page.click('#to-list')
    await page.waitForFunction(() => world.recognize)
    await page.click('#works h2 button')
    await page.waitForFunction(() => world.open)
    await page.evaluate(() => world.recognize())
    await page.waitForTimeout(50)
    await page.evaluate(() => world.open())
    for (let n = 0; n < 5; n += 1) { await page.waitForTimeout(50); await page.evaluate(() => world.open()) }
    await page.waitForFunction(() => /Espera:/.test(document.getElementById('told').innerText))
    await page.close()
  }

  { // Another environment with the list open: nothing of the one before is left, and it is read again. A work that was open goes back to the list
    const page = await opened()
    await page.evaluate(() => world.follows({ at: 10 }, { at: 10 }))
    await page.click('#to-list')
    await ready(page)
    await page.evaluate(() => { world.hold = true; world.turn = 'x'; world.follows({}, {}); world.fire() })
    await page.waitForFunction(() => world.held.length === 2)
    assert.match(await text(page, 'coverage'), /^Lidos agora 0 de 2/)
    await page.evaluate(() => { world.hold = false; world.held.forEach((run) => run()) })
    await ready(page)
    await page.click('#works > li:nth-child(2) h2 button')
    await page.waitForFunction(() => /Recomendação/.test(document.getElementById('told').innerText))
    await page.evaluate(() => { world.turn = 'y'; world.follows({}, {}); world.fire() })
    await page.waitForFunction(() => document.activeElement.dataset.key?.includes('#2'))
    await ready(page)
    assert.match(await text(page, 'coverage'), /^Lidos agora 2 de 2/)
    await page.evaluate(() => { world.program = null; world.read = []; world.fire() })
    await page.waitForFunction(() => /A sawe não foi encontrada/.test(document.getElementById('list-wrong').innerText))
    await page.click('#read-all')
    await ready(page, /Nada foi consultado/)
    assert.deepEqual(await page.evaluate(() => world.read), [])
    await page.close()
  }

  { // What the worker said before something changed, and comes late: not drawn in another visit, and asked once more in the same one
    const page = await opened()
    await page.evaluate(() => {
      const { request } = orca.plugin
      world.late = []
      world.follows({ at: 10, answer: 'superseded' })
      orca.plugin.request = async (name, input) => {
        const found = await request(name, input)
        if (name === 'followed' && world.slow) await new Promise((resolve) => world.late.push(resolve))
        return found
      }
    })
    const says = (words) => page.waitForFunction((source) => new RegExp(source).test(document.getElementById('works').innerText), words)
    const now = (answer) => page.evaluate(async (name) => { world.follows({ at: 10, answer: name }) }, answer)
    await page.click('#to-list')
    await says('Etapa que falta')
    await page.evaluate(() => { world.slow = true; world.tell('free', null) })
    await page.waitForFunction(() => world.late.length === 1)
    await now('findings')
    await page.evaluate(() => { world.slow = false; world.tell('free', null); world.late.pop()() })
    await says('Recomendação')
    await page.evaluate(() => { world.slow = true; world.tell('free', null) })
    await page.waitForFunction(() => world.late.length === 1)
    await now('superseded')
    await page.evaluate(() => { world.slow = false })
    await page.click('#to-workspace')
    await page.click('#to-list')
    await says('Etapa que falta')
    await page.evaluate(() => world.late.pop()())
    await page.waitForTimeout(100)
    assert.match(await text(page, 'works'), /Etapa que falta/)
    await page.close()
  }

  { // R13-01: what another panel interrupts is tried once more, and then the item and the status say it, until it is read
    const page = await opened()
    await page.evaluate(() => { world.follows({}, {}); world.gone = ['f1']; world.asked = [] })
    await page.click('#to-list')
    await ready(page, /terminada\. 1 trabalho foi interrompido por outro painel\./)
    assert.equal(await page.evaluate(() => world.asked.filter((one) => one === 'whoami').length), 3)
    assert.match(await page.locator('#works > li', { hasText: 'A/B#1' }).innerText(), /Ainda não lido[^]*interrompida duas vezes/)
    await page.evaluate(() => { world.gone = [] })
    await page.click('#read-all')
    await ready(page, /terminada\.$/)
    assert.doesNotMatch(await text(page, 'works'), /interrompida/)
    await page.close()
  }

  { // One round at a time, from the first look: pressed twice, or while the list opens, it is not another one. Stopped meanwhile, nothing begins
    const page = await opened()
    await page.evaluate(() => {
      const { request } = orca.plugin
      world.late = []
      world.follows({ at: 10 }, { at: 10 }, { at: 10 })
      orca.plugin.request = async (name, input) => {
        const found = await request(name, input)
        if (name === 'followed' && world.slow) await new Promise((resolve) => world.late.push(resolve))
        return found
      }
      const says = document.getElementById('status')
      world.said = []
      new MutationObserver(() => world.said.push(says.textContent)).observe(says, { childList: true })
    })
    const release = () => page.evaluate(() => { world.slow = false; world.late.splice(0).forEach((run) => run()) })
    await page.evaluate(() => { world.slow = true; world.hold = true })
    await page.click('#to-list')
    await page.waitForFunction(() => world.late.length === 1)
    await page.click('#read-all', { force: true })
    await ready(page, /Já há uma consulta/)
    await release()
    await ready(page, /Nada a consultar/)
    assert.equal(await page.evaluate(() => world.read), undefined)
    await page.evaluate(() => { world.slow = true; world.said = [] })
    await page.click('#read-all')
    await page.click('#read-all', { force: true })
    await release()
    await page.waitForFunction(() => world.held.length === 2)
    assert.doesNotMatch((await page.evaluate(() => world.said)).join(), /terminada/)
    await page.evaluate(() => { world.hold = false; world.held.splice(0).forEach((run) => run()) })
    await ready(page, /terminada\.$/)
    assert.equal(await page.evaluate(() => world.read.length), 3)
    await page.evaluate(() => { world.slow = true; world.read = [] })
    await page.click('#read-all')
    assert.equal(await page.getAttribute('#halt', 'aria-disabled'), 'false')
    await page.click('#halt')
    await release()
    await page.waitForTimeout(100)
    assert.deepEqual(await page.evaluate(() => world.read), [])
    assert.match(await text(page, 'status'), /^Parado/)
    assert.equal(await page.getAttribute('#read-all', 'aria-disabled'), 'false')
    await page.close()
  }

  { // Taken away after the list was put in another order: the focus goes to the next one on the screen
    const page = await opened()
    await page.evaluate(() => world.follows({ at: 10, answer: 'superseded' }, { at: 10, answer: 'superseded' }, { at: 10, answer: 'superseded' }))
    await page.click('#to-list')
    await ready(page)
    await page.evaluate(() => { const { last } = world.works[2]; world.works[2].last = { ...last, answer: { ...last.answer, result: { ...last.answer.result, now: { next: 'merge', next_kind: 'action' } } } }; world.tell('free', null) })
    await page.waitForFunction(() => /Recomendação/.test(document.getElementById('works').innerText))
    await page.click('#order')
    assert.deepEqual(await shown(page), ['A/B#3', 'A/B#1', 'A/B#2'])
    await page.focus('#works > li:nth-child(1) > button')
    await page.keyboard.press('Enter')
    await ready(page, /A\/B#3 saiu de Acompanhados/)
    assert.match(await focused(page), /work .*#1/)
    await page.close()
  }

  { // Taken away from the list itself, by the keyboard: the focus goes to the next one
    const page = await opened()
    await page.evaluate(() => world.follows({ at: 10 }, { at: 10 }))
    await page.click('#to-list')
    await ready(page)
    await page.focus('#works > li:nth-child(1) > button')
    await page.keyboard.press('Enter')
    await ready(page, /A\/B#1 saiu de Acompanhados/)
    assert.match(await focused(page), /work .*#2/)
    await page.keyboard.press('Tab')
    await page.keyboard.press('Enter')
    await ready(page, /A\/B#2 saiu de Acompanhados/)
    assert.equal(await focused(page), 'read-all')
    await page.close()
  }

  { // The page that closes with the list open asks nothing more
    const page = await opened()
    await page.evaluate(() => { world.hold = true; world.follows({}, {}, {}, {}) })
    await page.click('#to-list')
    await page.waitForFunction(() => world.held.length === 2)
    await page.evaluate(() => { dispatchEvent(new Event('pagehide')); world.hold = false; world.held.forEach((run) => run()) })
    await page.waitForTimeout(150)
    assert.equal(await page.evaluate(() => world.read.length), 2)
    await page.close()
  }

  { // A, B, A: the answer of the first A comes last
    const page = await opened()
    await page.evaluate(() => { world.hold = true; world.context = 'superseded' })
    await page.click('#refresh')
    await page.waitForFunction(() => world.held.length === 1)
    await page.evaluate(() => world.another({ hold: false, context: 'partly-read' }))
    await page.waitForFunction(() => document.getElementById('told').innerText.includes('lida em parte'))
    await page.evaluate(() => world.another({ context: 'pending' }))
    await page.waitForFunction(() => document.getElementById('told').innerText.includes('Espera:'))
    await page.evaluate(() => world.held[0]())
    await page.waitForTimeout(100)
    assert.doesNotMatch(await text(page), /superada|lida em parte/)
    assert.equal(await page.getAttribute('#refresh', 'aria-disabled'), 'false')
    await page.close()
  }

  { // What is news and changes nothing asks nothing; another context empties the page at once
    const page = await opened()
    const before = await page.evaluate(() => (world.fire(), world.asked.length))
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => world.asked.length), before)
    await page.evaluate(() => { world.hold = true; world.another({ context: 'pending' }) })
    await page.waitForFunction(() => world.held.length === 1)
    assert.equal(await text(page), '')
    await page.close()
  }

  { // The recognition of A ends, and then the context is B: A goes on in its own name, and nothing of it is in B
    const page = await opened()
    await page.evaluate(() => {
      const { request } = orca.plugin
      window.asked = []
      orca.plugin.request = async (name, input) => {
        if (name !== 'ask') return request(name, input)
        asked.push([input.read, input.context])
        const found = await request(name, input)
        if (input.read === 'whoami' && input.context === 'c1') {
          world.another({ context: 'pending' })
          await new Promise((resolve) => setTimeout(resolve, 100)) // the page is already in B when this one goes on
        }
        return found
      }
    })
    await page.click('#refresh')
    await page.waitForTimeout(250)
    await page.waitForFunction(() => document.getElementById('told').innerText.includes('Espera:') && /terminada/.test(document.getElementById('status').textContent))
    await page.waitForTimeout(100)
    assert.deepEqual((await page.evaluate(() => asked.filter(([, one]) => one === 'c2'))).map(([read]) => read), ['whoami', 'describe', 'context'])
    assert.deepEqual((await page.evaluate(() => asked.filter(([, one]) => one === 'c1'))).map(([read]) => read), ['whoami', 'describe', 'context'])
    assert.match(await text(page), /Espera:/)
    await page.close()
  }

  { // Two views out of order: the older one, that comes last, does not take the page back
    const page = await opened()
    await page.evaluate(() => {
      const { request } = orca.plugin, late = []
      orca.plugin.request = async (name, input) => {
        const found = await request(name, input)
        if (name === 'view' && found.generation === 2) await new Promise((resolve) => late.push(resolve))
        return found
      }
      window.targets = []
      new MutationObserver(() => targets.push(document.getElementById('target').textContent)).observe(document.getElementById('target'), { childList: true })
      window.release = () => late.forEach((run) => run())
      world.another({ association: { profile: 'p', target: 'OLD#2' } })
      world.another({ association: { profile: 'p', target: 'NEW#3' } })
    })
    await page.waitForFunction(() => document.getElementById('target').textContent === 'NEW#3')
    await page.evaluate(() => release())
    await page.waitForTimeout(100)
    assert.deepEqual([...new Set(await page.evaluate(() => targets))], ['NEW#3'])
    await page.close()
  }

  { // The context changed with nobody to tell: the diagnosis and an operation take the page to it, and an error is not a success
    const page = await opened()
    for (const press of ['#diagnose', 'button[data-key^="operation"]']) {
      await page.evaluate(() => { world.context = 'pending'; world.last = null; world.generation += 1 })
      await page.evaluate(() => { document.getElementById('status').textContent = ''; document.getElementById('refresh').click() })
      await page.waitForFunction(() => document.querySelector('button[data-key^="operation"]') && /terminada/.test(document.getElementById('status').textContent))
      await page.waitForTimeout(100) // the signal of that change was attended to
      await page.evaluate(() => { world.association = { profile: 'p', target: `X/Y#${world.generation}` }; world.last = null; world.generation += 1 })
      await page.click(press)
      await page.waitForFunction(() => document.getElementById('target').textContent === `X/Y#${world.generation - 1}` && /terminada às/.test(document.getElementById('status').textContent))
    }
    await page.evaluate(() => { world.answer = { operation: { kind: 'timeout', answer: undefined } } })
    await page.click('button[data-key^="operation"]')
    await page.waitForFunction(() => /não pôde ser consultada/.test(document.getElementById('status').textContent))
    await page.close()
  }

  { // Another place is asked for while the reading of before is under way
    const page = await opened()
    await page.click('#change')
    await page.waitForFunction(() => document.activeElement.id === 'new-target')
    await page.evaluate(() => { world.hold = true })
    await page.keyboard.type('5')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => world.held.length === 1)
    assert.equal(await focused(page), 'refresh')
    await page.click('#change')
    await page.evaluate(() => { world.hold = false; world.held[0]() })
    await page.waitForFunction(() => document.activeElement.id === 'new-target')
    // and once there, another context does not pull the focus
    await page.focus('#leave')
    await page.evaluate(() => world.another({ association: { profile: 'p', target: null } }))
    await page.waitForTimeout(100)
    assert.equal(await focused(page), 'leave')
    await page.close()
  }

  { // What is kept is in sight at once, with its age. It is asked again if it has more than a minute, and marked if it has more than five or if a later one failed
    const page = await opened()
    await page.evaluate(() => { world.hold = true })
    for (const [seconds, failed, asks, words, old] of [[30, false, false, 'Lido há menos de 1 min', false], [200, false, true, 'Lido há 3 min', false], [400, false, true, 'Leitura velha: lido há 6 min', true], [30, true, false, 'Lido há menos de 1 min', true]]) {
      const count = await page.evaluate(([seconds, failed]) => {
        const { asked, last } = world, before = asked.length
        window.kept ??= last
        world.another({ last: { ...kept, at: new Date(Date.now() - seconds * 1000).toISOString() }, retry: failed ? new Date(Date.now() + 60_000).toISOString() : null })
        return before
      }, [seconds, failed])
      await page.waitForFunction((words) => document.getElementById('when').textContent.startsWith(words), words)
      assert.match(await text(page), /Recomendação/)
      assert.equal(/Leitura velha/.test(await text(page)), old, words)
      await page.waitForTimeout(150)
      assert.equal(await page.evaluate(() => world.asked.length) > count, asks, words)
      assert.match(await text(page), /Recomendação/) // and it stays while the new one does not come
      assert.equal(await page.locator('#retry').isVisible(), failed)
      await page.evaluate(() => world.held.splice(0).forEach((run) => run()))
      await page.waitForTimeout(50)
    }
    await page.close()
  }

  { // An agent of this work stops: it is read again, with the focus where it was. Another work, and a reading that is new, ask nothing
    const page = await opened()
    await page.evaluate(() => { world.context = 'pending' })
    await page.click('#refresh')
    await page.locator('button[data-key^="operation"]').focus()
    const count = () => page.evaluate(() => world.asked.filter((one) => one === 'context').length)
    const before = await count()
    const stops = (more = {}) => page.evaluate((more) => world.tell('signal', { epoch: 'e', context: `c${world.generation}`, ...more }), more)
    await stops()
    await page.waitForTimeout(100)
    assert.equal(await count(), before)
    await page.evaluate(() => { world.last.at = new Date(Date.now() - 90_000).toISOString() })
    await stops({ context: 'c99' })
    await page.waitForTimeout(100)
    assert.equal(await count(), before)
    await stops()
    await stops()
    await page.waitForFunction((before) => world.asked.filter((one) => one === 'context').length === before + 1, before)
    await page.waitForTimeout(100)
    assert.equal(await count(), before + 1)
    assert.match(await focused(page), /^operation op_/)
    await page.close()
  }

  { // P2-08: another worker answers, and nothing of the one before is left; and the age, which goes on by itself
    const page = await opened()
    assert.match(await text(page, 'when'), /^Lido há menos de 1 min, às /)
    await page.evaluate(() => {
      const { request } = orca.plugin
      orca.plugin.request = async (name, input) => (name === 'view' ? { ...await request(name, input), epoch: 'f', last: null } : Promise.reject(Object.assign(new Error('x'), { code: 'unavailable' })))
    })
    await page.click('#refresh')
    await page.waitForFunction(() => /não terminou \(unavailable\)/.test(document.getElementById('status').textContent))
    assert.deepEqual([await text(page), await text(page, 'when')], ['', 'Ainda não lido'])
    await page.close()
  }

  { // R12-02: a reading of a signal that another panel gave up, or that it failed just before, says so, with nothing kept
    const page = await opened()
    for (const [kind, retry, words] of [['stale', 0, 'A consulta foi interrompida'], ['later', 60_000, 'A consulta falhou em outro painel']]) {
      await page.evaluate(([kind]) => world.another({ last: null, answer: { whoami: { kind } }, retry: null }), [kind])
      if (retry) await page.evaluate((retry) => {
        const { request } = orca.plugin
        orca.plugin.request = async (name, input) => { const found = await request(name, input); if (name === 'ask') world.retry = new Date(Date.now() + retry).toISOString(); return found }
      }, retry)
      await page.waitForFunction((words) => document.getElementById('status').textContent.startsWith(words), words)
      assert.equal(await text(page, 'when'), 'Ainda não lido')
    }
    await page.close()
  }

  { // An operation is opened, and then another workspace of the same work comes in sight: it opens there
    const page = await opened()
    await page.evaluate(() => { world.context_id = 'c1'; world.context = 'pending' })
    await page.click('#refresh')
    await page.waitForFunction(() => document.querySelector('button[data-key^="operation"]'))
    await page.evaluate(() => {
      const { request } = orca.plugin
      orca.plugin.request = async (name, input) => {
        if (input?.read === 'operation') await new Promise((resolve) => { window.release = resolve })
        return request(name, input)
      }
    })
    await page.click('button[data-key^="operation"]')
    await page.evaluate(() => { window.first = document.querySelector('button[data-key^="operation"]'); world.name = 'outro'; world.generation += 1; world.fire() })
    await page.waitForFunction(() => !window.first.isConnected)
    await page.evaluate(() => release())
    await page.waitForFunction(() => document.querySelector('button[data-key^="operation"]').getAttribute('aria-expanded') === 'true')
    assert.match(await text(page), /adopted/)
    await page.close()
  }

  { // The help says which signals there are
    const page = await opened()
    await page.click('summary')
    assert.match(await text(page, 'signals'), /quando um agente deste trabalho para/)
    await page.evaluate(() => world.another({ agents: false }))
    await page.waitForFunction(() => /falta a permissão agent:read/.test(document.getElementById('signals').innerText))
    await page.close()
  }

  { // Asked again while one is under way; refused, with the reading of before in sight
    const page = await opened()
    await page.evaluate(() => { world.hold = true })
    await page.focus('#refresh')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => world.held.length === 1)
    const asked = await page.evaluate(() => world.asked.length)
    await page.keyboard.press('Enter')
    assert.match(await text(page, 'status'), /Já há uma consulta/)
    assert.equal(await page.evaluate(() => world.asked.length), asked)
    assert.equal(await focused(page), 'refresh')
    await page.evaluate(() => { world.hold = false; world.context = 'POLICY_UNAVAILABLE'; world.held[0]() })
    await page.waitForFunction(() => /terminada/.test(document.getElementById('status').textContent))
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.getElementById('told').innerText.includes('Leitura velha'))
    assert.match(await text(page), /foi negada[^]*Leitura velha[^]*Recomendação/)
    await page.close()
  }

  { // Everything by the keyboard: an operation, its events, and the focus where it was after another reading
    const page = await opened()
    await page.evaluate(() => { world.context = 'pending' })
    await page.click('#refresh')
    const button = page.locator('button[data-key^="operation"]')
    await button.focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.querySelector('button[data-key^="operation"]').getAttribute('aria-expanded') === 'true')
    assert.match(await text(page), /adopted/)
    assert.match(await focused(page), /^operation op_/)
    await page.evaluate(() => { document.getElementById('refresh').click() })
    await page.waitForFunction(() => /terminada/.test(document.getElementById('status').textContent) && document.querySelector('button[data-key^="operation"]').getAttribute('aria-expanded') === 'false')
    assert.match(await focused(page), /^operation op_/)

    // and another work, and another profile
    await page.focus('#change')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.activeElement.id === 'new-target')
    await page.waitForFunction(() => document.querySelector('button[data-key^="target"]'))
    await page.locator('button[data-key^="target"]').focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => /Espera/.test(document.getElementById('told').innerText))
    assert.equal(await text(page, 'target'), 'A11yDevs/acessilia#999999')
    await page.focus('#leave')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.activeElement.id === 'new-profile')
    await page.keyboard.type('outro')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.activeElement.id === 'new-target')
    await page.keyboard.type('A/B#2')
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => document.activeElement.id === 'refresh')
    assert.deepEqual(await page.evaluate(() => world.association), { profile: 'outro', target: 'A/B#2' })
    // Only the number is typed, over the one of before or over all of it
    for (const [keys, number] of [[[], '7'], [['ControlOrMeta+a'], '8']]) {
      await page.focus('#change')
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.activeElement.id === 'new-target')
      for (const one of keys) await page.keyboard.press(one)
      await page.keyboard.type(number)
      await page.keyboard.press('Enter')
      await page.waitForFunction(() => document.activeElement.id === 'refresh')
      assert.equal(await text(page, 'target'), `A/B#${number}`)
    }
    // and nothing of it is left for another workspace
    await page.evaluate(() => world.another({ association: { profile: 'p', target: null } }))
    await page.waitForFunction(() => document.getElementById('new-target').checkVisibility())
    assert.equal(await page.inputValue('#new-target'), '')
    await page.close()
  }

  { // What somebody else wrote is text
    const page = await opened()
    await page.evaluate(() => {
      const { request } = orca.plugin
      orca.plugin.request = async (name, input) => {
        const found = await request(name, input)
        if (input.read === 'context') found.answer.result.findings.items[0].quote = { text: '<img src=x onerror="window.ran=1"><a href="x">y</a>' }
        return found
      }
    })
    await page.click('#refresh')
    await page.waitForFunction(() => document.querySelector('#told blockquote')?.textContent.includes('<img'))
    assert.deepEqual(await page.evaluate(() => [window.ran, document.querySelectorAll('#told img, #told a').length]), [undefined, 0])
    await page.close()
  }

  // A new installation, with something wrong in it: fictitious names, and a path as long as they get.
  const rows = (profile, more = {}) => ({ profile, asked: true, codes: [], targets: [], here: [], ...more })
  const wrong = structuredClone(answers.diagnose)
  Object.assign(wrong, { status: 'blocked', details: { checks: wrong.result.checks.map((one) => (one.check === 'journal' ? { ...one, path: '/Users/voce/.local/state/sawe/journal.db', present: true } : one))
    .concat({ check: 'profile:quebrado', ok: false, detail: '<img src=x onerror="window.ran=1"> invalid JSON in /Users/voce/.config/sawe/profiles/quebrado.json: line 1 column 2' }) } })
  delete wrong.result
  const given = { diagnosis: { kind: 'answer', answer: wrong }, profiles: [rows('biblioteca', { targets: ['ACME/biblioteca#27', 'ACME/biblioteca#31'], here: ['ACME/biblioteca#27'] }), rows('site', { codes: ['UNKNOWN_CAPABILITY'] })], options: [
    { kind: 'here', profile: 'biblioteca', target: 'ACME/biblioteca#27', workspaces: ['revisão'] }, { kind: 'associated', profile: 'biblioteca', target: 'ACME/biblioteca#12', workspaces: ['coordenador'] }, { kind: 'pending', profile: 'biblioteca', target: 'ACME/biblioteca#31', workspaces: [] },
    { kind: 'profile', profile: 'biblioteca', target: null, workspaces: [] }, { kind: 'profile', profile: 'site', target: null, workspaces: [] }] }
  const choosing = async (page, more = {}) => {
    await page.evaluate((more) => world.another({ association: null, ...more }), { options: given, ...more })
    await page.waitForFunction(() => /Escolha um trabalho/.test(document.getElementById('status').textContent))
  }
  for (const theme of Object.keys(THEMES)) {
    const page = await opened({ theme })
    const picture = async (name) => {
      for (const width of [130, 219]) { // 200% of zoom, and the narrowest that Orca gave
        await page.setViewportSize({ width, height: 900 })
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scroll at ${width} px`)
      }
      if (pictures) await page.screenshot({ path: join(pictures, `${name}-${theme}.png`), fullPage: true })
    }
    await choosing(page)
    assert.equal(await text(page, 'where'), 'Workspace: painel-de-teste')
    assert.match(await text(page), /O que está errado na instalação[^]*quebrado[^]*ainda não tem um trabalho[^]*Trabalho pendente neste lugar[^]*Há uma operação pendente neste lugar\. O trabalho também está em: revisão[^]*Trabalhos de outros workspaces[^]*Em: coordenador[^]*Outros trabalhos pendentes[^]*Escolher só o perfil/)
    assert.deepEqual(await page.evaluate(() => [window.ran, document.querySelectorAll('#told img').length]), [undefined, 0])
    await picture('opcoes')
    await page.click('#diagnose')
    await page.waitForFunction(() => /Diagnóstico terminado/.test(document.getElementById('status').textContent))
    assert.match(await text(page, 'diagnosis'), /Diagnóstico deste computador[^]*Perfil com erro: quebrado[^]*A sawe em uso é[^]*anterior à 1\.5\.0/)
    assert.ok(!(await page.evaluate(() => world.asked)).includes('doctor')) // that one needs a profile
    await picture('diagnostico')
    await page.evaluate(() => world.another({ program: null }))
    await page.waitForFunction(() => /não foi encontrada/.test(document.getElementById('told').innerText))
    await picture('sem-sawe')
    await page.evaluate(() => world.another({ program: undefined, association: { profile: 'biblioteca', target: 'ACME/biblioteca#12' } }))
    await page.waitForFunction(() => /terminada às/.test(document.getElementById('status').textContent))
    assert.match(await text(page, 'about'), /PR #999999, branch me\/topic[^]*Citação: “t”[^]*Worktree/)
    assert.equal(await text(page, 'diagnosis'), '') // of another context
    await picture('trabalho')
    // What is kept, with its age, while the new one does not come; and after a failure, when it will be asked again.
    await page.evaluate(() => world.another({ hold: true, last: { ...world.last, at: new Date(Date.now() - 8 * 60_000).toISOString() } }))
    await page.waitForFunction(() => world.held.length === 1)
    assert.match(await text(page, 'when'), /^Leitura velha: lido há 8 min/)
    await picture('guardada')
    await page.evaluate(() => { world.hold = false; world.context = 'REQUEST_FAILED'; world.held.splice(0).forEach((run) => run()) })
    await page.evaluate(() => world.another({ last: { ...world.last, at: new Date(Date.now() - 3 * 60_000).toISOString() }, retry: new Date(Date.now() + 2 * 60_000).toISOString() }))
    await page.waitForFunction(() => /tentará de novo às/.test(document.getElementById('retry').textContent))
    await page.click('summary')
    await picture('espera')
    await page.close()
  }

  { // Only a click associates, by the keyboard too, and it carries the generation in which the option was shown
    const page = await opened()
    await choosing(page, { options: { ...given, options: given.options.slice(1, 2) } })
    await page.waitForTimeout(100)
    assert.equal(await page.evaluate(() => world.association), null)
    await page.focus('#diagnose')
    await page.keyboard.press('Tab')
    assert.equal(await focused(page), 'target biblioteca ACME/biblioteca#12')
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none')
    await page.evaluate(() => { world.generation += 1 }) // the context changed with nobody to tell
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => world.asked.filter((one) => one === 'options').length === 2 && /Escolha um trabalho/.test(document.getElementById('status').textContent))
    assert.equal(await page.evaluate(() => world.association), null)
    await page.locator('button[data-key^="target"]').focus()
    await page.keyboard.press('Enter')
    await page.waitForFunction(() => /terminada às/.test(document.getElementById('status').textContent))
    assert.deepEqual(await page.evaluate(() => world.association), { profile: 'biblioteca', target: 'ACME/biblioteca#12' })
    assert.equal(await focused(page), 'refresh')
    await choosing(page)
    await page.click('button[data-key="profile site"]')
    await page.waitForFunction(() => document.activeElement.id === 'new-target')
    assert.deepEqual(await page.evaluate(() => world.association), { profile: 'site', target: null })
    await page.close()
  }

  { // What a diagnosis said goes away when something is asked again, also if that fails
    const page = await opened()
    const diagnosed = async () => {
      await page.click('#diagnose')
      await page.waitForFunction(() => /quebrado/.test(document.getElementById('diagnosis').innerText))
    }
    await choosing(page)
    await diagnosed()
    await page.evaluate((diagnosis) => { world.options = { ...world.options, diagnosis: { kind: 'answer', answer: diagnosis } } }, answers.diagnose)
    await page.click('#refresh')
    await page.waitForFunction(() => /Escolha um trabalho/.test(document.getElementById('status').textContent) && !/quebrado/.test(document.getElementById('told').innerText))
    assert.equal(await text(page, 'diagnosis'), '')
    await choosing(page)
    await diagnosed()
    await page.evaluate(() => { orca.plugin.request = async () => { throw Object.assign(new Error('x'), { code: 'unavailable' }) } })
    await page.click('#diagnose')
    await page.waitForFunction(() => /não terminou/.test(document.getElementById('status').textContent))
    assert.equal(await text(page, 'diagnosis'), '')
    await page.close()
  }

  { // With a profile, doctor is asked only if the diagnosis left it something to say
    const page = await opened()
    const without = structuredClone(wrong)
    without.details.checks.find((one) => one.check === 'opa').ok = false
    for (const [diagnose, asked, says, full] of [[{ kind: 'timeout' }, 0, '1 a resolver'], [{ kind: 'foreign' }, 0, '1 a resolver'], [{ answer: without }, 0, '2 a resolver'],
      [{ answer: answers.diagnose }, 1, '1 a resolver'], [{ answer: answers.diagnose }, 2, '1 a resolver', true]]) {
      await page.evaluate(([diagnose, full]) => {
        world.asked.length = 0
        document.getElementById('status').textContent = ''
        world.answer = { diagnose: { answer: undefined, place: { program: '/x/sawe', given: '', searched: [], others: [] }, ...diagnose }, ...(full ? { doctor: { kind: 'full' } } : {}) }
      }, [diagnose, full])
      await page.click('#diagnose')
      if (full) { // two others are under way in the worker: it waits for its turn, and then it is asked
        await page.waitForFunction(() => world.asked.includes('doctor'))
        await page.evaluate(() => { delete world.answer.doctor; world.tell('free', null) })
      }
      await page.waitForFunction((says) => document.getElementById('status').textContent.includes(says), says, { timeout: 5000 })
      assert.equal(await page.evaluate(() => world.asked.filter((one) => one === 'doctor').length), asked, JSON.stringify(diagnose.kind))
      assert.equal(/O gh e o Orca não foram verificados/.test(await text(page, 'diagnosis')), asked === 0) // P1-19: told, and not counted
    }
    await page.close()
  }

  { // Pressed twice, it asks once; and a view that comes late does not take the focus that is about to be given
    const page = await opened()
    await choosing(page)
    await page.evaluate(() => {
      const { request } = orca.plugin
      window.views = 0
      orca.plugin.request = async (name, input) => {
        if (name === 'view') { views += 1; await new Promise((resolve) => setTimeout(resolve, 50)) }
        return request(name, input)
      }
      document.getElementById('refresh').click()
      document.getElementById('refresh').click()
    })
    await page.waitForTimeout(200)
    assert.equal(await page.evaluate(() => views), 2) // before it asks, and after
    await page.evaluate(() => {
      const { request } = orca.plugin
      orca.plugin.request = async (name, input) => {
        const found = await request(name, input)
        if (name === 'associate') {
          const { generation } = world
          orca.plugin.request = async (name, input) => (name === 'view' ? { ...found, generation: generation - 2 } : request(name, input))
          world.fire()
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
        return found
      }
    })
    await page.click('button[data-key="profile site"]')
    await page.waitForFunction(() => document.activeElement.id === 'new-target', null, { timeout: 5000 })
    await page.close()
  }

  { // P1-17: the name of the workspace, in the three places, with another context and when only the name is another
    const page = await opened()
    const named = async (name, field) => {
      await page.waitForFunction((name) => document.getElementById('where').textContent === `Workspace: ${name}`, name)
      assert.match(await page.locator(`label[for="${field}"]`).innerText(), new RegExp(`workspace ${name}(,|$)`))
      if (field === 'new-profile') assert.match(await text(page), new RegExp(`Trabalho do workspace ${name}\n`))
    }
    await choosing(page)
    await named('painel-de-teste', 'new-profile')
    await choosing(page, { name: 'outro' })
    await named('outro', 'new-profile')
    await page.focus('button[data-key="profile site"]')
    const count = await page.evaluate(() => { world.name = 'renomeado'; world.fire(); return world.asked.length })
    await named('renomeado', 'new-profile')
    assert.deepEqual([await focused(page), await page.evaluate(() => world.asked.length)], ['profile site', count]) // and nothing is asked for it
    await page.evaluate(() => world.another({ name: 'terceiro', association: { profile: 'p', target: null } }))
    await named('terceiro', 'new-target')
    await page.close()
  }

  { // The options of one context never appear in another
    const page = await opened()
    await page.evaluate((options) => world.another({ association: null, hold: true, options }), given)
    await page.waitForFunction(() => world.held.length === 1)
    await page.evaluate(() => world.another({ hold: false, association: { profile: 'p', target: 'A/B#1' } }))
    await page.waitForFunction(() => /terminada às/.test(document.getElementById('status').textContent))
    await page.evaluate(() => world.held[0]())
    await page.waitForTimeout(100)
    assert.doesNotMatch(await text(page), /ACME/)
    await page.close()
  }

  { // A sawe that was installed meanwhile is found by asking again
    const page = await opened()
    await page.evaluate(() => world.another({ program: null }))
    await page.waitForFunction(() => /não foi encontrada/.test(document.getElementById('told').innerText))
    await page.evaluate(() => { world.program = undefined; world.generation += 1 })
    await page.click('#refresh')
    await page.waitForFunction(() => /Recomendação/.test(document.getElementById('told').innerText))
    await page.close()
  }
  assert.deepEqual(errors, [])
  console.log('browser: ok')
} finally {
  await browser.close()
  server.close()
}
