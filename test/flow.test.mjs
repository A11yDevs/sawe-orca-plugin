// The stages and the plan (P4-b), over the answers of SAWE itself, of the two domains: test/answers was written by tools/record_answers.py.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { planAfter, planFor, planOf, refusesStages, situation, supportOf } from '../src/flow.js'
import { blocks, foreseen, planned, saved } from '../src/told.js'

const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8'))
const at = '2026-01-01T12:00:00.000Z', now = Date.parse(at) + 1000
const view = { epoch: 'e', generation: 1, context: 'c1', workspace: true, remote: false, program: true, folders: { config: '/c', state: '/s' }, association: { profile: 'p', target: 'A/B#1' }, last: null, retry: null }
const good = (answer, more = {}) => ({ kind: 'answer', epoch: 'e', generation: 1, context: 'c1', at, answer, ...more })
const FLOW = ['Relatos deste trabalho', 'Ações', 'Fluxo do trabalho']
const flowOf = (result, stages = 'yes') => blocks({ id: 'E-13', at, result, stages }, view).filter((one) => FLOW.includes(one.title))
const lines = (items) => items.flatMap((one) => [one.text, ...(one.list ?? []).map((other) => `  ${other}`)]).join('\n')
const text = (parts) => parts.map((one) => `# ${one.title}\n${lines(one.items)}`).join('\n')
/** What a page that is asked for the flow of this answer shows, and the same with something changed in the stages. */
const changed = (name, change) => {
  const { result } = recorded(name)
  result.now.stages = change(result.now.stages, result) ?? result.now.stages
  return text(flowOf(result))
}

test('P4-01: the two domains are drawn from what they answered, in the order in which it came', () => {
  for (const name of ['findings', 'documents']) {
    const { result } = recorded(name), { stages } = result.now, [path, actions] = flowOf(result)
    assert.deepEqual([path.title, actions.title], FLOW.slice(0, 2))
    const named = (items, names) => names.forEach((one, n) => assert.ok(items[n].text.split(': ')[0].includes(one), `${items[n].text} is not ${one}`))
    assert.equal(actions.items.length, stages.actions.length)
    named(actions.items, stages.actions.map((one) => one.action))
    if (stages.path) named(path.items.slice(1), stages.path.map((one) => one.stage))
    for (const [n, one] of stages.actions.entries()) assert.equal(actions.items[n].list.filter((line) => /^(Impede|Falta saber|Dúvida):/.test(line)).length, one.unmet.length + one.because.length)
    const back = changed(name, ({ path, actions }) => ({ path: path && [...path].reverse(), actions: [...actions].reverse() }))
    assert.equal(back.split('# Ações\n')[1].split('\n')[0], actions.items.at(-1).text)
  }
})

test('P4-01: with every name of a stage, an action and a fact made up, the form and the order are the same', () => {
  for (const name of ['findings', 'documents', 'pending']) {
    const { result } = recorded(name), made = new Map()
    const other = (one) => made.get(one) ?? made.set(one, `nome_${made.size}`).get(one)
    const { stages } = result.now, before = flowOf(result)
    const renamed = {
      path: stages.path && stages.path.map((one) => ({ ...one, stage: other(one.stage) })),
      actions: stages.actions.map((one) => ({ ...one, action: other(one.action), stage: other(one.stage), unmet: one.unmet.map((fact) => ({ ...fact, fact: other(fact.fact) })) })) }
    const after = flowOf({ ...result, now: { ...result.now, stages: renamed } })
    // A phrase with its code, or a code alone, is one name.
    const shape = (parts) => text(parts).replace(/[^\n:]*\((\w+)\)(?=:|$)|\b(nome_\d+)\b/gm, (_, known, unknown) => `<${known ? other(known) : unknown}>`).replaceAll(/: </g, ':<').replaceAll(/ +</g, '<')
    if (name !== 'documents') assert.equal(shape(after), shape(before))
    assert.deepEqual(after.map((one) => one.items.map((item) => item.list?.length)), before.map((one) => one.items.map((item) => item.list?.length)))
    assert.match(text(after), /nome_0/)
  }
})

test('P4-02: each case of the stages has its own phrase, and an empty list says what it means', () => {
  const { result } = recorded('findings'), { stages: _, ...without } = result.now
  const silent = { ...result, now: without }
  const invalid = { ...result, now: { ...without, stages: null }, gaps: [...result.gaps, { what: 'stages', why: 'invalid' }] }
  const said = [
    [text(flowOf(silent, 'no')), /Esta sawe não informa as etapas/], [text(flowOf(silent, 'unknown')), /Não deu para saber se esta sawe informa/], [text(flowOf(silent, null)), /Não deu para saber/],
    [text(flowOf(silent, 'yes')), /Este domínio não informa as etapas/], [text(flowOf(invalid)), /fora da forma do contrato/],
    [text(flowOf(recorded('github-unread').result)), /Falta uma leitura para dizer as etapas\nO que falta: Fonte GitHub: não lida/],
    [text(flowOf(recorded('issue-without-pr').result)), /Falta uma leitura[^]*O que falta: não se conhece uma PR que entregue esta issue/],
    [changed('without-order', () => {}), /não declara uma ordem de relatos\n# Ações\npedir uma correção/],
    [changed('findings', (stages) => ({ ...stages, path: [] })), /Nenhum relato é preciso neste trabalho/],
    [text(flowOf(recorded('over').result)), /Não se diz se falta, porque o trabalho acabou[^]*# Ações\nO trabalho acabou, e não há mais ações$/],
    [changed('findings', (stages) => ({ ...stages, actions: [] })), /# Ações\nO domínio não declara nenhuma ação$/]]
  for (const [is, words] of said) assert.match(is, words)
  assert.equal(new Set(said.map(([is]) => is)).size, said.length - 1) // without a label nobody knows either
  for (const wrong of [[], 'x', {}, { path: {}, actions: [] }, { path: null, actions: null }, { path: [null], actions: [] }, { path: [], actions: [{ action: 'a', unmet: null, because: [] }] }]) {
    assert.match(changed('findings', () => wrong), /^# Fluxo do trabalho\nAs etapas vieram fora da forma/, JSON.stringify(wrong))
  }
  assert.match(changed('findings', (_, result) => { result.now.stages = null; result.snapshot = { known: true }; result.sources = {}; return null }), /A resposta não diz qual/)
  // There are reports, and nobody judged them: the source is told, as what may be missing.
  const unjudged = changed('findings', (_, result) => { result.now.stages = null; result.sources.acp_validator = { status: 'not_consulted', why: 'unavailable' }; return null })
  assert.match(unjudged, /Falta uma leitura para dizer as etapas\n[^]*O que pode faltar: Fonte validador dos pareceres: não consultado \(not_consulted\), não lida/)
  assert.doesNotMatch(unjudged, /não diz qual/)
})

test('P4-02: a class that is not known leaves one stage unsaid, and the work did not end', () => {
  const is = changed('findings', ({ path, actions }) => ({ path: path.map((one) => ({ ...one, missing: null })), actions }))
  assert.match(is, /Não se sabe se o fluxo ainda espera esta etapa/)
  assert.doesNotMatch(is, /acabou/)
})

test('P4-02: what sawe says of its own query is the support, and never its version', () => {
  const is = recorded('describe')
  assert.equal(supportOf(good(is)), 'yes')
  const older = structuredClone(is)
  delete older.result.input.schema.properties.stages
  assert.equal(supportOf(good(older)), 'no')
  for (const other of [{ kind: 'timeout' }, good({ status: 'error', error: { code: 'UNKNOWN_CAPABILITY' } }), good({ status: 'ok', result: {} }), good({ status: 'ok', result: { input: { schema: { properties: [] } } } })]) assert.equal(supportOf(other), 'unknown')
})

test('P4-02: only the refusal of `stages` is asked again without them, once; any other error is told as what it is', async () => {
  const refusal = (more) => good({ status: 'error', error: { code: 'INVALID_INPUT', message: 'm', ...more } }), whoami = good({ status: 'ok', result: { recognized: true } })
  const older = recorded('findings')
  delete older.result.now.stages
  const page = async (...answers) => {
    const asked = [], given = { whoami: [whoami], describe: [{ kind: 'known', epoch: 'e', context: 'c1' }], doctor: [whoami], context: answers }
    return { found: await situation(view, async (read) => (asked.push(read), given[read].length > 1 ? given[read].shift() : given[read][0])), asked: asked.filter((one) => one === 'context').length }
  }
  const again = await page(refusal({ property: 'stages' }), good(older, { stages: 'no' }))
  assert.deepEqual([again.asked, again.found.id, again.found.stages], [2, 'E-13', 'no'])
  assert.match(text(blocks(again.found, view)), /Esta sawe não informa as etapas/)
  const twice = await page(refusal({ property: 'stages' }))
  assert.deepEqual([twice.asked, twice.found.id], [2, 'E-10'])
  for (const other of [refusal({ property: 'target' }), refusal({ path: '/stages' }), good({ status: 'error', error: { code: 'REQUEST_FAILED', property: 'stages' } }), good({ status: 'denied', reasons: [{ code: 'POLICY_UNAVAILABLE' }] }), good(undefined, { kind: 'timeout' })]) {
    const { asked, found } = await page(other)
    assert.equal(asked, 1)
    assert.ok(!found.result)
    assert.equal(refusesStages(other), false)
  }
  assert.equal((await page(good(older))).found.stages, 'unknown')
})

test('P4-03: what is unknown is never barred nor contrary, in words that need no color and no border', () => {
  const only = (more) => changed('findings', ({ path }) => ({ path, actions: [{ action: 'a', stage: 's', capability: null, human_only: false, admitted: null, unmet: [], because: [], ...more }] })).split('# Ações\n')[1]
  const unknown = only({ unmet: [{ fact: 'f', expected: true, found: null }], because: [{ reason: 'operation_overlap_unknown', certain: false }] })
  assert.match(unknown, /^a: não se sabe se é admitida\n/)
  assert.match(unknown, /Falta saber: f: precisa ser “sim”, e não se sabe\n  Dúvida: não se sabe se uma operação/)
  assert.doesNotMatch(unknown, /barrada|Impede|é “não”/)
  const barred = only({ admitted: false, unmet: [{ fact: 'f', expected: false, found: true }, { fact: 'g', expected: true, found: null }], because: [{ reason: 'operation_in_progress', certain: true }] })
  assert.match(barred, /^a: barrada\n[^]*Impede: f: precisa ser “não”, e é “sim”\n  Falta saber: g: [^\n]*não se sabe\n  Impede: uma operação já está/)
  assert.match(only({ admitted: true }), /^a: admitida agora\. Admitida agora não é recomendada nem autorizada$/m)
  for (const odd of [undefined, 'x', 1]) assert.match(only({ admitted: odd }), /^a: não se sabe se é admitida/)
  for (const name of ['findings', 'pending', 'documents']) {
    for (const one of recorded(name).result.now.stages.actions.flatMap((action) => action.unmet)) assert.equal(typeof one.expected, 'boolean')
  }
})

test('D-P4-3: a stage with a report is never told as concluded, whatever its name is, and the recommendation is only the one of `next`', () => {
  const reports = { current: /há relato verificado da revisão atual/, other: /só há relato de outra revisão/, none: /não há relato/, unknown: /não se sabe se há relato/, novo: /: novo$/m }
  for (const [report, words] of Object.entries(reports)) {
    const is = changed('findings', ({ actions }) => ({ path: [{ stage: 'committed', report, missing: false }], actions }))
    assert.match(is, words)
    assert.doesNotMatch(is, /conclu|pronta|terminad/i)
  }
  const { result } = recorded('findings'), all = text(blocks({ id: 'E-13', at, result, stages: 'yes' }, view))
  assert.equal(all.match(/Recomendação/g).length, 1)
  assert.doesNotMatch(text(flowOf(result)), /Recomenda[çd]/)
})

const plan = (name, context = name.startsWith('documents') ? 'documents' : 'findings', more = {}) => {
  const kept = planned(undefined, good(recorded(name), more))
  return { kept, told: foreseen(kept, context && { at, answer: recorded(context) }, now), get text() { return lines(this.told) } }
}

test('P4-05: each step is foreseen, the first one too, with what it is and whether it depends on the plan alone', () => {
  const { told, text } = plan('documents-plan'), steps = told.filter((one) => one.list)
  assert.deepEqual(steps.map((one) => one.text), ['Passo previsto 1: extract', 'Passo previsto 2: validate'])
  assert.match(text, /previsão, também o primeiro\. Só Ações fala de agora/)
  assert.match(lines([steps[0]]), /Etapa: extract\n  Capacidade: extract_structure\n  Não depende de outro passo/)
  assert.match(lines([steps[1]]), /Depende do que só este plano prevê: structure_available, validated/)
  const software = plan('plan')
  assert.match(software.text, /Passo previsto 1: pedir a reavaliação \(request_reassessment\)\n  Etapa: revisão arquitetural \(architectural_review\)\n  Capacidade: nenhuma declarada/)
  for (const one of [text, software.text]) assert.doesNotMatch(one, /admitid|barrad|outra leitura/i)
  const human = recorded('plan')
  Object.assign(human.result.steps[0], { human_only: true, predicted_only: undefined })
  assert.match(lines(foreseen(planned(undefined, good(human)), null, now)), /É de uma pessoa\n  A resposta não diz se depende de outro passo/)
})

test('P4-05: each status has its own phrase, also of an answer that is not `ok`, and a new one is shown as it came', () => {
  const without = recorded('documents-limit')
  without.details = { ...without.details, status: 'unsolvable_in_model', reasons: [{ code: 'exhausted', states: 2, facts: 3 }] }
  const unsolvable = lines(foreseen(planned(undefined, good(without)), null, now))
  for (const [is, words] of [
    [plan('plan').text, /o modelo achou um caminho \(plan_found\)/], [plan('plan-satisfied', null).text, /o objetivo já está atendido, e nenhum passo é previsto/],
    [plan('plan-abstains', null).text, /não se sabe o bastante para prever[^]*Por quê: uma operação ainda não terminou \(operation_pending\): op_0+1\n[^]*há uma correção em andamento \(correction_in_progress\): precisa ser “não”, e é “sim”/],
    [plan('documents-abstains').text, /não se sabe o bastante[^]*um requisito é desconhecido \(unknown_requirement\): findings_open/],
    [plan('documents-limit').text, /a busca parou no limite[^]*limite da busca \(limit_reached\): 1 passos/], [unsolvable, /o modelo não acha caminho até o objetivo/]]) {
    assert.match(is, words)
    assert.doesNotMatch(is, /não deu certo/)
  }
  without.details.status = 'novo'
  assert.match(lines(foreseen(planned(undefined, good(without)), null, now)), /^Resultado: novo$/m)
})

test('P4-05: a plan of another revision, or older than the context, is told as of another reading, with its own time and revision', () => {
  const { kept } = plan('plan'), answer = recorded('findings'), later = new Date(Date.parse(at) + 1).toISOString()
  const told = (last, when = now) => lines(foreseen(kept, last, when))
  assert.match(told({ at, answer }), /^Plano: lido há menos de 1 min, às \S+\. Revisão: base b{12}, head c{12}$/m)
  assert.doesNotMatch(told({ at, answer }), /outra leitura/)
  assert.match(told({ at: later, answer }), /Este plano é de outra leitura: o trabalho foi lido de novo depois dele\. Leia-o de novo/)
  for (const field of ['head', 'base']) {
    for (const value of ['d'.repeat(40), null]) {
      const other = structuredClone(answer)
      other.result.snapshot[field] = value
      assert.match(told({ at, answer: other }), new RegExp(`outra leitura: a revisão é outra \\(${field}\\)`))
    }
  }
  const lost = structuredClone(answer)
  lost.result.snapshot = { known: false, head: null, base: null }
  assert.match(told({ at, answer: lost }), /outra leitura: a leitura que está à vista não sabe a revisão\. /)
  assert.doesNotMatch(told({ at, answer: lost }), /a revisão é outra/)
  const less = structuredClone(answer) // a field that only one of them has says nothing
  delete less.result.snapshot.head
  assert.doesNotMatch(told({ at, answer: less }), /outra leitura/)
  const old = foreseen(kept, { at, answer }, now + 6 * 60_000)
  assert.ok(old[0].old && /leitura velha/.test(old[0].text))
  assert.match(text(flowOf(answer.result)), /^Leitura das \S+\. Revisão: .*head c{12}/m) // and the context has its own
})

test('P4-17: of which work a plan is asked, from the last reading', () => {
  const issue = 'A11yDevs/acessilia#643', { result } = recorded('findings'), none = recorded('issue-without-pr').result
  const withPr = (pr) => ({ ...result, work: { ...result.work, pr } })
  assert.deepEqual(planFor(issue, result), { target: 'A11yDevs/acessilia#999999', pr: 999999 })
  assert.deepEqual(planFor('A11yDevs/acessilia#999999', result), { target: 'A11yDevs/acessilia#999999', pr: 999999 })
  assert.deepEqual(planFor(issue, null), { why: 'unread' })
  assert.deepEqual(planFor(issue, none), { why: 'none' })
  // SAWE knows PRs that may be the one, and does not say which is.
  assert.deepEqual(planFor(issue, { ...none, work: { ...none.work, candidates: [{ pr: 7, basis: 'mentions' }] } }), { why: 'candidates' })
  for (const status of ['partial', 'unavailable']) assert.deepEqual(planFor(issue, { ...none, sources: { ...none.sources, github: { status } } }), { why: 'unknown' }, status)
  for (const number of [0, -1, 1.5, '7', '7; x', null, undefined, NaN, 2 ** 60, {}]) assert.deepEqual(planFor(issue, withPr({ number })), { why: 'unknown' }, String(number))
  assert.deepEqual(planFor(issue, withPr('7')), { why: 'unknown' })
  // Without GitHub, the number is the one that was asked, which may be of the issue.
  assert.deepEqual(planFor(issue, recorded('github-unread').result), { why: 'unknown' })
  // The newest that read GitHub is the one that counts, also if it is partial, and one that did not takes nothing away.
  const is = planFor(issue, result), partial = recorded('orca-unread').result
  partial.work.pr.number = 7
  assert.deepEqual(planAfter(is, issue, partial), { target: 'A11yDevs/acessilia#7', pr: 7 })
  assert.deepEqual(planAfter(is, issue, none), { why: 'none' })
  assert.deepEqual(planAfter(is, issue, recorded('github-unread').result), is)
  assert.deepEqual(planAfter(is, issue, { ...none, sources: { ...none.sources, github: { status: 'partial' } } }), is)
  assert.deepEqual(planAfter({ why: 'unread' }, issue, recorded('github-unread').result), { why: 'unknown' })
  // Another domain, and a work that is no number of a repository: as it was associated.
  const { result: documents } = recorded('documents')
  assert.deepEqual(planFor('pasta/relatorio.pdf', documents), { target: 'pasta/relatorio.pdf' })
  assert.deepEqual(planFor('lote#12', documents), { target: 'lote#12' })
  for (const given of [null, result]) assert.deepEqual(planFor('lote#12a', given), { target: 'lote#12a' })
})

test('P4-17: the plan says of which PR it is, and one of another PR is of another reading', () => {
  const answer = recorded('findings'), kept = planned(undefined, { ...good(recorded('plan')), pr: 999999 })
  // Of the answers as SAWE gave them: `about` is what the worker makes of each, after the one of the plan.
  const before = planFor('A/B#643', answer.result)
  const told = (one) => lines(foreseen(kept, { at, answer: one }, now, planAfter(before, 'A/B#643', one.result)))
  assert.match(told(answer), /^Plano da PR #999999: lido há menos de 1 min/m)
  assert.doesNotMatch(told(answer), /outra leitura/)
  const none = recorded('issue-without-pr') // it knows no revision either, and both are said
  assert.equal(none.result.snapshot.known, false)
  assert.match(told(none), /outra leitura: o trabalho não tem mais uma PR conhecida; a leitura que está à vista não sabe a revisão\. /)
  assert.match(told(recorded('github-unread')), /outra leitura: a leitura que está à vista não sabe a revisão\. /) // who did not read GitHub says nothing of the PR
  const another = recorded('orca-unread') // the recorded one, in part, with another number
  another.result.work.pr.number = 7
  assert.match(told(another), /outra leitura: a PR do trabalho agora é a #7\. /)
  const words = Object.entries({ unread: /ainda não foi lido\. Escolha Atualizar antes/, none: /Ainda não há uma PR conhecida/, candidates: /só conhece candidatas/, unknown: /não diz qual é a PR/ })
  for (const [why, phrase] of words) {
    const found = lines(foreseen(planned(undefined, { kind: 'unasked', why, at }), null, now))
    assert.match(found, phrase)
    assert.match(found, /Nada foi consultado/)
    assert.doesNotMatch(found, /não deu certo/)
  }
  assert.match(lines(foreseen(planned(kept, { kind: 'unasked', why: 'none', at }), null, now)), /Nada foi consultado[^]*Plano da PR #999999[^]*Este plano é de outra leitura[^]*Passo previsto 1/)
})

test('P4-06: why there is no plan, each in its own words, and the rest of the page is the same', () => {
  const setup = /sawe-setup --planning acrescenta o que falta\. Em outro caso, quem decide é a configuração do perfil/
  const unlisted = plan('plan-unlisted').text, denied = plan('plan-denied').text, invalid = plan('plan-invalid').text
  assert.match(unlisted, /Esta sawe não tem a consulta do plano, ou o perfil não a lista para o painel\. O painel não sabe qual/)
  assert.match(unlisted, setup)
  assert.match(denied, /A política recusou a consulta do plano: ela não conhece esta consulta \(UNSUPPORTED_CAPABILITY\)\nO que precisa ser corrigido/)
  assert.match(invalid, /o catálogo de planejamento do perfil é inválido\. Ele precisa ser corrigido[^]*Por quê: capacidade que o domínio não declara \(unknown_capability\): catalog\.actions/)
  // SAWE answers the same to a profile that does not plan and to a reading that failed: the panel names both, and affirms neither.
  assert.deepEqual(recorded('plan-not-enabled'), recorded('plan-failed'))
  const silent = plan('plan-not-enabled').text
  assert.match(silent, /A sawe não informou por que não há plano \(REQUEST_FAILED\)\. Pode ser que o perfil não planeje, talvez por escolha, que ele peça um catálogo[^]*ou que uma leitura tenha falhado/)
  assert.match(silent, setup)
  assert.doesNotMatch(silent, /^(O|Este) perfil não planeja/m)
  for (const one of [denied, invalid]) assert.doesNotMatch(one, /sawe-setup/)
  for (const one of [unlisted, denied, silent]) assert.match(one, /não deu certo\. Isso não é um erro do trabalho/)
  for (const one of [unlisted, denied, invalid, silent]) assert.doesNotMatch(one, /coordinator|troque|trocar|outro consumidor/i)
  for (const [kind, words] of [['timeout', /não respondeu a tempo/], ['foreign', /não é do contrato/], ['absent', /não pôde ser iniciada/]]) assert.match(plan('plan', 'findings', { kind, answer: undefined }).text, words)
  assert.match(lines(foreseen(planned(undefined, good({ status: 'error', error: { code: 'NOVO' } })), null, now)), /A sawe não deu o plano: NOVO/)
  assert.match(lines(foreseen(planned(undefined, good({ status: 'denied', reasons: [{ code: 'POLICY_UNAVAILABLE' }] })), null, now)), /POLICY_UNAVAILABLE[^]*opa/)
})

test('P4-06: a plan that fails takes nothing of the one of before, which is then of another reading', () => {
  const before = planned(undefined, good(recorded('plan'))), after = planned(before, good(recorded('plan-failed')))
  assert.equal(after.plan, before.plan)
  assert.match(lines(foreseen(after, { at, answer: recorded('findings') }, now)), /não deu certo[^]*Este plano é de outra leitura\. Leia-o de novo[^]*Passo previsto 1/)
  assert.equal(planned(after, good(recorded('plan'))).wrong, null)
  assert.match(lines(foreseen(undefined, null, now)), /só é lido quando você pede/)
  assert.equal(planOf(good(recorded('plan-failed'))), null)
})

test('the reading that is kept has its stages, and what was known of them', () => {
  const { result } = recorded('findings'), { stages: _, ...older } = result.now
  const kept = (answer, stages) => text(saved({ ...view, last: { at, answer: { result: answer }, stages } }, now))
  assert.match(kept(result, 'yes'), /# Relatos deste trabalho\nLeitura das/)
  assert.match(kept({ ...result, now: older }, 'no'), /Esta sawe não informa as etapas/)
})
