// The oracle of the specification (§4), over the answers of SAWE itself: test/answers was written by tools/record_answers.py.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { failure, situation, whole } from '../src/flow.js'
import { blocks, diagnosis, events } from '../src/told.js'

const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8'))
const folders = { config: '/c', state: '/s' }
const seen = (more = {}) => ({ epoch: 'e', generation: 1, workspace: true, remote: false, program: true, folders, last: null, association: { profile: 'p', target: 'A/B#1' }, ...more })
const at = '2026-01-01T12:00:00.000Z'
const good = (answer) => ({ kind: 'answer', epoch: 'e', generation: 1, at, answer })
const known = good({ protocol: 1, status: 'ok', result: { recognized: true, consumer: 'panel' } })
const checked = good({ status: 'blocked', details: { checks: [{ check: 'opa', ok: true }, { check: 'gh-auth', ok: false }] } })
/** What came of it, the text of the page, and what was asked. */
async function page(given, view = seen()) {
  const asked = []
  const answers = { whoami: known, doctor: checked, ...given }
  const found = await situation(view, async (read) => (asked.push(read), answers[read]))
  const told = found && blocks(found, view)
  return { id: found?.id, asked, told, text: told?.flatMap((one) => [`# ${one.title}`, ...one.items.map((item) => item.text)]).join('\n') }
}
const context = (name, view) => page({ context: good(recorded(name)) }, view)

test('what is known without asking: E-01, E-02 and E-05', async () => {
  for (const [more, id, words] of [
    [{ workspace: false }, 'no-workspace', /Nenhum workspace/], [{ remote: true }, 'E-01', /outra máquina/], [{ remote: null }, 'E-01', /não disse em que máquina/],
    [{ program: false }, 'E-02', /caminho dela/], [{ folders: null }, 'E-02', /caminhos completos/], [{ association: null }, 'E-05', /^$/]]) {
    const { id: got, asked, text } = await page({}, seen(more))
    assert.deepEqual([got, asked], [id, []])
    assert.match(text, words)
  }
})

test('E-06: who is not recognized is asked nothing else', async () => {
  const { id, asked, text } = await page({ whoami: good(recorded('unknown-consumer')) })
  assert.deepEqual([id, asked], ['E-06', ['whoami']])
  assert.match(text, /UNKNOWN_CONSUMER[^]*\/c/)
})

test('E-07: without a work, the pending ones of the profile are suggested', async () => {
  const view = seen({ association: { profile: 'p', target: null } })
  const some = await page({ status: good(recorded('status')) }, view)
  assert.deepEqual([some.id, some.asked, some.told[0].items], ['E-07', ['whoami', 'status'], [{ text: 'A11yDevs/acessilia#999999', target: 'A11yDevs/acessilia#999999' }]])
  assert.match((await page({ status: good({ status: 'ok', result: { pending: [] } }) }, view)).text, /Nenhuma operação pendente registrada nesta pasta de estado: \/s/)
  const wrong = await page({ status: good({ status: 'denied', reasons: [{ code: 'POLICY_UNAVAILABLE' }] }) }, view)
  assert.equal(wrong.id, 'E-07')
  assert.match(wrong.text, /Não foi possível ler[^]*POLICY_UNAVAILABLE/)
  assert.doesNotMatch(wrong.text, /Nenhuma/)
})

test('E-03, E-04 and E-08 to E-10: an error is told, and the reading of before stays, marked as old', async () => {
  const last = { at, answer: recorded('pending') }
  const refused = (code) => good({ status: 'denied', reasons: [{ code }] })
  for (const [found, id, words] of [
    [{ ...known, kind: 'timeout' }, 'E-03', /não respondeu a tempo/], [{ ...known, kind: 'foreign' }, 'E-04', /não é do contrato/], [{ ...known, kind: 'absent' }, 'E-02', /não foi encontrada/],
    [refused('POLICY_UNAVAILABLE'), 'E-08', /opa/], [good(recorded('of-another-repository')), 'E-09', /REQUEST_FAILED/], [refused('NOVO'), 'E-10', /^NOVO$/m]]) {
    const without = await page({ context: found }), kept = await page({ context: found }, seen({ last }))
    assert.equal(without.id, id)
    assert.match(without.text, words)
    assert.doesNotMatch(without.text, /Nenhum|Operações|Achados/)
    assert.equal(kept.told[0].warning, true)
    assert.match(kept.text, /# Leitura velha, das [^]*# Próximo passo\nEspera/)
    assert.deepEqual([(await page({ whoami: found })).id, (await page({ whoami: found })).asked], [id, ['whoami']])
  }
  assert.equal(failure({ kind: 'timeout', answer: { status: 'ok' } }).id, 'E-03')
})

test('a work told by its number: the repository of the one before serves, and without one the page says what is missing', async () => {
  for (const [typed, before, is] of [['12', 'A/B#1', 'A/B#12'], ['#12', 'A/B#1', 'A/B#12'], ['12', '', '12'], ['12', '7', '12'], ['report', 'A/B#1', 'report'], ['C/D#2', 'A/B#1', 'C/D#2']]) {
    assert.equal(whole(typed, before), is)
  }
  const failed = (target) => page({ context: good(recorded('of-another-repository')) }, seen({ association: { profile: 'p', target } }))
  assert.match((await failed('12')).text, /Falta o repositório em 12[^]*DONO\/REPO#12/)
  assert.doesNotMatch((await failed('A/B#12')).text, /Falta o repositório/)
})

test('E-11: GitHub was not read, and nothing is recommended', async () => {
  const { id, asked, text } = await context('github-unread')
  assert.deepEqual([id, asked], ['E-11', ['whoami', 'context', 'doctor']])
  assert.match(text, /Não há próximo passo[^]*Fonte GitHub: não lida[^]*falhou: gh-auth/)
  assert.match(text, /Não se sabe se há achados/)
  assert.match(text, /Há uma razão que a resposta não traz/)
  assert.doesNotMatch(text, /Recomendação/)
})

test('E-12: a source is missing and there is a next step; both are told, side by side', async () => {
  const orca = await context('orca-unread'), part = await context('partly-read')
  assert.deepEqual([orca.id, part.id], ['E-12', 'E-12'])
  const beside = (one) => one.told[0].items.filter((item) => item.warning).map((item) => item.text).join()
  assert.match(beside(orca), /Fonte Orca: não lida/)
  assert.match(beside(part), /Fonte GitHub: lida em parte/)
  assert.match(part.told[0].items[0].text, /^Recomendação: revisão arquitetural/)
})

test('two findings of the same name are told apart by the review that raised them', async () => {
  const answer = recorded('findings')
  const [first] = answer.result.findings.items
  const other = { ...first, key: first.key.replace('000000000001', '000000000002'), origin: 'pullrequestreview-900' }
  const gone = first.key.replace('000000000001', '000000000003') // told only by a decision
  answer.result.findings.items.push(other)
  answer.result.decisions = [first.key, other.key, gone].map((finding) => ({ decision: 'follow_up', finding }))
  const { text } = await page({ context: good(answer) })
  for (const one of ['pullrequestreview-102', 'pullrequestreview-900']) assert.equal(text.split(`RV-01 (do parecer ${one})`).length, 3)
  assert.match(text, /RV-01 \(do parecer 00000000-0000-0000-0000-000000000003\)/)
  assert.doesNotMatch((await context('findings')).text, /do parecer/)
})

test('E-13: the whole context', async () => {
  const { id, asked, told, text } = await context('findings')
  assert.equal(id, 'E-13')
  assert.deepEqual(asked, ['whoami', 'context'])
  assert.deepEqual(told.map((one) => one.title.replace(/ \(.*/, '')), ['Próximo passo', 'Impedimentos', 'Achados em aberto', 'Operações', 'O que não se sabe'])
  assert.match(text, /# Achados em aberto \(1\)\nRV-01, P1, corrigido, falta reavaliar/)
  assert.match(text, /achados sem solução \(findings_unresolved\)\. Precisa de: uma correção/)
})

test('PN-14: an empty list is an absence only if the answer says so', async () => {
  const issue = await context('issue-without-pr')
  assert.match(issue.text, /Não se sabe qual é o próximo passo\nPor quê: não se conhece uma PR que entregue esta issue\nSe já existe uma PR, troque o trabalho para ela/)
  assert.doesNotMatch(issue.text, /no PR (is|was)|there is no|acp_validator/)
  assert.match(issue.text, /# Achados em aberto \(não se sabe\)/)
  assert.match((await context('superseded')).text, /# Achados em aberto \(não se sabe\)/) // read whole, but nobody reviewed it
  const silent = recorded('superseded')
  delete silent.result.now.impediments.findings_unknown
  assert.match((await page({ context: good(silent) })).text, /# Achados em aberto \(0\)\nNenhum$/m)
  delete silent.result.findings.complete
  assert.match((await page({ context: good(silent) })).text, /Não se sabe se há achados/)
  silent.result.operations = { items: [] }
  assert.match((await page({ context: good(silent) })).text, /Não foi possível ler as operações/)
  silent.result.operations = { status: 'unknown', items: [] }
  assert.match((await page({ context: good(silent) })).text, /Não foi possível ler as operações/)
})

test('PN-14: with no review in force, no finding registered is not one without problems', async () => {
  const draft = recorded('superseded')
  Object.assign(draft.result, { decisions: [{ decision: 'allow_checks', workflows: ['w'] }], sources: { ...draft.result.sources, acp_validator: { status: 'not_consulted', why: 'not_configured' } } })
  draft.result.now.impediments = { findings_unknown: 'evidence', checks_approval_required: 'human', administrative_not_ready: 'evidence' }
  const { text } = await page({ context: good(draft) })
  assert.match(text, /# Achados em aberto \(não se sabe\)\nNenhum achado registrado\. Não se sabe se há algo a corrigir: nenhum parecer vigente/)
  assert.doesNotMatch(text, /^(checks_approval_required|administrative_not_ready)|: allow_checks$|, not_configured$/m)
  const some = recorded('findings')
  some.result.now.impediments = { findings_unknown: 'evidence' }
  assert.match((await page({ context: good(some) })).text, /\(pelo menos 1\)[^]*Pode haver outros: nenhum parecer vigente/)
})

test('PN-14: what the answer left out to be shorter is counted, and is not nothing', async () => {
  const short = recorded('superseded')
  Object.assign(short.result, { operations: { status: 'recorded', items: [] }, reduced: { quotes: 2, records: ['a', 'b'], operations: ['op_1', 'op_2', 'op_3'] } })
  const { text } = await page({ context: good(short) })
  assert.match(text, /# Operações \(3\)\nMais 3 terminadas, que a resposta deixou de fora/)
  assert.match(text, /encurtada: citações: 2, pareceres substituídos: 2, operações terminadas: 3$/m)
  assert.doesNotMatch(text, /Nenhuma operação|op_1/)
})

test('what an answer does not bring is not said to be nothing', async () => {
  const view = seen({ association: { profile: 'p', target: null } })
  const some = await page({ status: good({ status: 'ok', result: {} }) }, view)
  assert.match(some.text, /Não foi possível ler as sugestões/)
  assert.doesNotMatch(some.text, /Nenhuma/)
  assert.deepEqual(diagnosis(good({ status: 'ok', result: { checks: [] } })), ['O diagnóstico não trouxe nenhuma verificação'])
  assert.match(events(good({ status: 'ok', result: { state: 'committed' } })).join(), /não traz os eventos/)
})

test('a journal that is not there is not one without operations', async () => {
  const { told, text } = await context('issue-without-pr')
  assert.match(told[0].items.map((one) => one.text).join(), /Não há journal nesta pasta de estado: \/s/)
  assert.doesNotMatch(text, /Nenhuma operação/)
})

test('operations: what was recorded, what is seen now and what took its place', async () => {
  const pending = await context('pending'), gone = await context('superseded')
  assert.match(pending.text, /# Operações \(1\)\nimplementação \(implementation\); despachada \(submitted\); agora: em execução/)
  assert.match(gone.text, /terminou, sem prova do efeito \(worker_completed\).*superada por op_0+2/)
  assert.equal(pending.told[3].items[0].operation, 'op_00000000000000000000000000000001')
  const told = events(good(recorded('operation')))
  assert.match(told.join(), /Estado: despachada.*adopted/)
})

test('only an action is a recommendation, and a kind nobody knows is shown as it came', async () => {
  for (const kind of ['waiting', 'reconciliation', 'pending_stage', 'terminal', 'unknown', 'unavailable', 'novo', 'constructor']) {
    const given = recorded('findings')
    given.result.now.next_kind = kind
    const { text } = await page({ context: good(given) })
    assert.doesNotMatch(text, /Recomendação/, kind)
    if (['novo', 'constructor'].includes(kind)) assert.match(text, new RegExp(`do tipo ${kind}`))
  }
})

test('the four answers of the diagnosis', () => {
  assert.deepEqual(diagnosis(checked), ['Verificação que falhou: gh-auth, o gh não confirmou o login no GitHub. No terminal, gh auth status diz por quê, e gh auth login o refaz'])
  assert.deepEqual(diagnosis(good({ status: 'blocked', details: { checks: [{ check: 'nova', ok: false }] } })), ['Verificação que falhou: nova'])
  assert.deepEqual(diagnosis(good({ status: 'ok', result: { checks: [{ check: 'opa', ok: true }] } })), ['Todas as verificações do diagnóstico funcionam'])
  assert.match(diagnosis(good({ status: 'error', error: { code: 'UNKNOWN_CAPABILITY' } }))[0], /acrescente "host.doctor@1"/)
  assert.match(diagnosis(good({ status: 'denied', reasons: [{ code: 'POLICY_UNAVAILABLE' }] }))[0], /POLICY_UNAVAILABLE/)
})

test('an answer of another generation, or of another worker, is not shown', async () => {
  for (const more of [{ generation: 0 }, { epoch: 'other' }, { kind: 'stale' }, { kind: 'cancelled' }]) {
    assert.equal((await page({ context: { ...good(recorded('findings')), ...more } })).id, undefined)
  }
})
