// The oracle of the specification (§4), over the answers of SAWE itself: test/answers was written by tools/record_answers.py.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { failure, situation, whole } from '../src/flow.js'
import { offers } from '../src/offers.js'
import { about, blocks, diagnosis, events, report } from '../src/told.js'

const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8'))
const folders = { config: '/c', state: '/s' }
const place = { program: '/b/sawe', given: '', searched: ['/b', '/u'], others: [] }
const seen = (more = {}) => ({ epoch: 'e', generation: 1, workspace: true, name: 'n', remote: false, program: true, place, folders, last: null, retry: null, context: 'c1', association: { profile: 'p', target: 'A/B#1' }, ...more })
const at = '2026-01-01T12:00:00.000Z'
const good = (answer) => ({ kind: 'answer', epoch: 'e', generation: 1, context: 'c1', at, answer })
const known = good({ protocol: 1, status: 'ok', result: { recognized: true, consumer: 'panel' } })
const checked = good({ status: 'blocked', details: { checks: [{ check: 'opa', ok: true }, { check: 'gh-auth', ok: false }] } })
/** host.diagnose@1 as SAWE 1.4.0 answers it: what was recorded, without the version and the `present` that 1.5.0 added, and with what the test changes: a check by its name, or null to take it away. */
function installed(more = {}, rest = {}) {
  const answer = recorded('diagnose'), { checks } = answer.result
  for (const one of checks) delete one.present
  for (const [check, one] of Object.entries(more)) {
    const at = checks.findIndex((given) => given.check === check)
    if (one === null) checks.splice(at, 1)
    else if (at < 0) checks.push({ check, ok: true, ...one })
    else Object.assign(checks[at], one)
  }
  const bad = checks.some((one) => !one.ok)
  return good(bad ? { protocol: 1, status: 'blocked', details: { checks, ...rest } } : { ...answer, result: { checks, ...rest } })
}
const profile = (name, more = {}) => ({ profile: name, asked: true, codes: [], targets: [], here: [], ...more })
/** What the worker answers when a workspace has no association. */
const options = ({ diagnosis = installed(), associated = [], profiles = [profile('p')], more = false } = {}) => ({
  ...good(), kind: 'options', place, diagnosis, profiles, more, options: offers(associated, profiles) })
/** What came of it, the text of the page, and what was asked. */
async function page(given, view = seen()) {
  const asked = []
  const answers = { whoami: known, doctor: checked, diagnose: installed(), describe: good(recorded('describe')), options: options(), ...given }
  const found = await situation(view, async (read) => (asked.push(read), answers[read]))
  const told = found && blocks(found, view)
  return { id: found?.id, asked, told, text: told?.flatMap((one) => [`# ${one.title}`, ...one.items.flatMap((item) => [item.button, item.text, item.quote && `> ${item.quote}`, ...(item.list ?? []).map((one) => `  ${one}`)]).filter(Boolean)]).join('\n') }
}
const context = (name, view) => page({ context: good(recorded(name)) }, view)

test('what is known without asking: E-01 and E-02', async () => {
  for (const [more, id, words] of [
    [{ workspace: false }, 'no-workspace', /Nenhum workspace/], [{ remote: true }, 'E-01', /outra máquina/], [{ remote: null }, 'E-01', /não disse em que máquina/],
    [{ program: false, place: { ...place, program: null } }, 'E-02', /caminho dela/], [{ folders: null }, 'E-02', /caminhos completos/]]) {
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
  assert.deepEqual([some.id, some.asked, some.told[0].items], ['E-07', ['whoami', 'status'], [{ button: 'Associar A11yDevs/acessilia#999999', choose: { profile: 'p', target: 'A11yDevs/acessilia#999999' } }]])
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
    [{ ...known, kind: 'timeout' }, 'E-03', /não respondeu a tempo/], [{ ...known, kind: 'foreign' }, 'E-04', /não é do contrato/], [{ ...known, kind: 'absent' }, 'E-02', /não pôde ser iniciada/],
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
  assert.deepEqual([id, asked], ['E-11', ['whoami', 'describe', 'context', 'doctor']])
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
  assert.deepEqual(asked, ['whoami', 'describe', 'context'])
  assert.deepEqual(told.map((one) => one.title.replace(/ \(.*/, '')), ['Próximo passo', 'Impedimentos', 'Resumo do trabalho', 'Achados em aberto', 'Achados resolvidos ou que não impedem',
    'Operações', 'Relatos deste trabalho', 'Ações', 'Publicações', 'Para copiar', 'O que não se sabe'])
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
  assert.equal(pending.told.find((one) => /^Operações/.test(one.title)).items[0].operation, 'op_00000000000000000000000000000001')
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

test('an answer of another context, or of another worker, is not shown', async () => {
  for (const more of [{ context: 'c2' }, { epoch: 'other' }, { kind: 'stale' }, { kind: 'cancelled' }, { kind: 'later' }]) {
    assert.equal((await page({ context: { ...good(recorded('findings')), ...more } })).id, undefined)
  }
  assert.equal((await page({ options: { ...options(), generation: 0 } }, seen({ association: null, context: null }))).id, undefined) // P1-07: without a work, of its generation
})

const e05 = (given) => page({ options: options(given) }, seen({ association: null }))
const told = (given, doctor = null, view = seen({ association: null })) => report({ place, ...given }, doctor, view).blocks
  .flatMap((one) => one.items.flatMap((item) => [item.text ?? item, item.quote && `> ${item.quote}`])).filter(Boolean).join('\n')

test('E-05: nothing but the options is asked, and the page says that this workspace has no work and the others keep theirs', async () => {
  const { id, asked, text } = await e05()
  assert.deepEqual([id, asked], ['E-05', ['options']])
  assert.match(text, /^# Trabalho do workspace n$/m)
  assert.match(text, /^Este workspace ainda não tem um trabalho\. Os outros continuam guardados\.$/m)
})

test('D-P1-5: the order of the options, each work once and in the first place where it fits, and one in two profiles is two', async () => {
  const profiles = [profile('a', { targets: ['A/B#1', 'A/B#2'] }), profile('b', { targets: ['A/B#2'] })]
  const { told: parts } = await e05({ associated: [{ profile: 'a', target: 'A/B#1', workspace: 'um' }, { profile: 'a', target: 'A/B#1', workspace: 'dois' }], profiles })
  assert.deepEqual(parts.filter((one) => one.items.some((item) => item.choose)).map((one) => [one.title, one.items.filter((item) => item.choose).map((item) => [item.choose.profile, item.choose.target])]), [
    ['Trabalhos de outros workspaces', [['a', 'A/B#1']]], ['Outros trabalhos pendentes', [['a', 'A/B#2'], ['b', 'A/B#2']]], ['Escolher só o perfil', [['a', null], ['b', null]]]])
  assert.equal(parts.find((one) => /outros workspaces/.test(one.title)).items[0].text, 'Em: um, dois')
})

test('P1-05: a profile that refused, was late or was not asked is told by its name, and then nobody says that nothing is pending', async () => {
  for (const [more, words] of [
    [{ codes: ['UNKNOWN_CAPABILITY'] }, /Perfil b: não reconhece o painel[^]*operations\.consumers[^]*"workflow\.status@1"/], // DG-09
    [{ codes: ['E-03'] }, /Perfil b: a sawe não respondeu a tempo \(E-03\)/], [{ codes: ['NOVO'] }, /Perfil b: NOVO/]]) {
    const { text } = await e05({ diagnosis: installed({ journal: { present: true } }), profiles: [profile('a'), profile('b', more)] })
    assert.match(text, /Perguntei a 2 de 2 perfis, e 1 respondeu/)
    assert.match(text, words)
    assert.doesNotMatch(text, /nenhuma operação pendente/i)
  }
  const { text } = await e05({ profiles: [profile('a', { targets: ['A/B#1'] }), profile('b', { asked: false })] })
  assert.match(text, /Associar A\/B#1, perfil a[^]*Perguntei a 1 de 2 perfis, e 1 respondeu[^]*Perfil b: não foi perguntado/)
})

test('DG-11 to DG-14: what is known of the journal, in the options, in the choice of a work and in the diagnosis', async () => {
  const path = installed().answer.result.checks.find((one) => one.check === 'journal').path
  const chosen = (diagnose) => page({ diagnose, status: good({ status: 'ok', result: { pending: [] } }) }, seen({ association: { profile: 'p', target: null } }))
  const of = async (journal) => {
    const diagnosis = installed({ journal })
    return [(await e05({ diagnosis })).text, (await chosen(diagnosis)).text, told(diagnosis)]
  }
  for (const text of await of({ present: false })) {
    assert.ok(text.includes(`Não há journal em ${path}. Confira se a pasta de estado é a de quem coordena.`), text)
    assert.doesNotMatch(text, /[Nn]enhuma operação|^Há journal/m)
  }
  const [offered, work, asked] = await of({ present: true })
  assert.ok(offered.includes(`Há journal em ${path}, e nenhuma operação pendente do perfil p`))
  assert.ok(work.includes(`Há journal em ${path}, e nenhuma operação pendente deste perfil`))
  assert.ok(asked.includes(`Há journal em ${path}`))
  for (const text of await of({})) {
    assert.match(text, /Esta versão da sawe não diz se o journal existe/)
    assert.doesNotMatch(text, /Há journal|Não há journal/)
  }
  for (const text of await of({ ok: false, detail: 'this SAWE needs format 9' })) {
    assert.ok(text.includes(`O journal em ${path} não pode ser lido\n> this SAWE needs format 9`), text)
    assert.doesNotMatch(text, /nenhuma operação|outro formato|esta versão/i) // P1-18: the quotation says why
  }
})

test('DG-06 to DG-08 and DG-10: everything that is wrong in the configuration is told together, before there is a profile', async () => {
  const wrong = { 'profile:quebrado': { ok: false, detail: '<b>invalid</b> JSON in /c/x' }, 'domain:outro': { ok: false, detail: 'no descriptor' }, opa: { ok: false }, rules: { ok: false, detail: 'r' } }
  const words = [/Perfil com erro: quebrado\n> <b>invalid<\/b> JSON in \/c\/x/, /Domínio com erro: outro\n> no descriptor/, /Falta o opa/, /Verificação que falhou: rules\n> r/]
  const diagnosis = installed(wrong), { text, told: parts } = await e05({ diagnosis })
  for (const one of words) for (const given of [text, told(diagnosis)]) assert.match(given, one)
  assert.equal(parts[0].title, 'O que está errado na instalação')
  assert.match(text, /Usar o perfil p/) // the others may still be chosen
  const names = installed().answer.result.checks.map((one) => one.check).filter((one) => one.startsWith('profile:'))
  const without = Object.fromEntries(names.map((one) => [one, null]))
  for (const [more, is, not] of [[without, /Não há nenhum perfil em \S+\. No terminal, sawe-setup --repository DONO\/REPO/, /Não há configuração/],
    [{ ...without, 'config-dir': { ok: false } }, /Não há configuração em \S+\. No terminal, sawe-setup/, /Não há nenhum perfil/]]) {
    const found = (await e05({ diagnosis: installed(more), profiles: [] })).text
    assert.match(found, is)
    assert.doesNotMatch(found, not)
    assert.doesNotMatch(found, /nenhuma operação/i) // nobody was asked
  }
})

test('DG-01 to DG-03: where it was looked for, a wrong path that is told as such, and another installation', async () => {
  const at = async (more) => (await page({}, seen({ program: false, place: { ...place, program: null, ...more } }))).text
  assert.match(await at({}), /não foi encontrada\nProcurei em: \/b, \/u\nInforme o caminho/)
  const wrong = await at({ given: '/x/sawe', others: ['/u/sawe'] })
  assert.match(wrong, /caminho informado da sawe está errado\n\/x\/sawe não existe[^]*\/u\/sawe\. Não foi usada no lugar/)
  assert.doesNotMatch(wrong, /Procurei/)
  const both = told({ ...installed(), place: { ...place, others: ['/u/sawe'] } })
  assert.match(both, /A sawe em uso é \/b\/sawe\nHá outra instalação em: \/u\/sawe/)
  assert.doesNotMatch(told(installed()), /outra instalação/)
  assert.match(told({ kind: 'absent', place: { ...place, program: null } }), /Procurei em/)
})

test('DG-04, DG-05 and DG-15: an answer out of the contract, the version, and the base folders', async () => {
  for (const text of [told({ kind: 'foreign' }), (await e05({ diagnosis: { kind: 'foreign' }, profiles: [] })).text]) assert.match(text, /O que está em \/b\/sawe respondeu[^]*anterior à 1\.4\.0, ou outro programa/)
  assert.match(told(installed()), /Versão não informada: é anterior à 1\.5\.0/)
  assert.match(told(installed({}, { version: '1.5.0' })), /Versão da sawe: 1\.5\.0/)
  assert.match(told(installed({ opa: { ok: false } }, { version: '1.5.0' })), /Versão da sawe: 1\.5\.0/)
  assert.match(told({ kind: 'misconfigured' }), /caminhos completos/)
  assert.match(told({ kind: 'timeout' }), /não respondeu a tempo/)
})

test('DG-16 and DG-17: the diagnosis is of this computer, and gh and Orca are told only with a profile', () => {
  assert.match(told(installed(), null, seen({ remote: true })), /só deste computador/)
  assert.match(told(installed(), null, seen({ remote: null })), /só deste computador/)
  const without = told(installed())
  assert.match(without, /O que está instalado funciona\. O login do gh e o Orca só são verificados com um perfil/)
  assert.doesNotMatch(without, /gh auth|Todas as verificações/)
  const doctor = (ok) => good({ status: 'blocked', details: { checks: [{ check: 'opa', ok: false }, { check: 'gh-auth', ok }] } })
  const both = told(installed({ opa: { ok: false } }), doctor(false), seen())
  assert.equal(both.match(/opa/g).length, 1) // once, although both queries say it
  assert.match(both, /falhou: gh-auth[^]*gh auth login/)
  assert.doesNotMatch(told(installed({ opa: { ok: false } }), doctor(true), seen()), /funciona/)
  assert.match(told(installed(), good({ status: 'ok', result: { checks: [{ check: 'gh-auth', ok: true }] } }), seen()), /^Todas as verificações do diagnóstico funcionam/)
})

test('P1-18: nor does the diagnosis of a work say why the journal cannot be read', () => {
  assert.deepEqual(diagnosis(good({ status: 'blocked', details: { checks: [{ check: 'journal', ok: false }] } })), ['Verificação que falhou: journal, o journal não pode ser lido'])
})

test('P1-19: with a profile, gh and Orca that were not asked about are told, and are not one more thing to put right', () => {
  const skipped = /^O gh e o Orca não foram verificados/m, view = seen(), opa = installed({ opa: { ok: false } })
  for (const found of [opa, { kind: 'timeout' }, { kind: 'foreign' }]) {
    assert.match(told(found, null, view), skipped)
    assert.equal(report({ place, ...found }, null, view).wrong, 1)
    assert.ok(!report({ place, ...found }, null, view).blocks[0].items.find((one) => skipped.test(one.text)).warning)
    for (const other of [{ association: null }, { remote: true }, { remote: null }, { workspace: false, association: null }]) assert.doesNotMatch(told(found, null, seen(other)), skipped)
  }
  assert.doesNotMatch(told(installed(), checked, view), skipped)
})

test('P1-16: what is pending in this place comes first, says so, and keeps the name of the other workspaces', async () => {
  const profiles = [profile('a', { targets: ['A/B#1', 'A/B#2', 'A/B#3'], here: ['A/B#2', 'A/B#3'] })]
  const { told: parts } = await e05({ associated: [{ profile: 'a', target: 'A/B#2', workspace: 'um' }], profiles })
  assert.deepEqual(parts.slice(0, 3).map((one) => one.title), ['Trabalho do workspace n', 'Trabalho pendente neste lugar', 'Outros trabalhos pendentes'])
  assert.deepEqual(parts[1].items, [
    { button: 'Associar A/B#2, perfil a', choose: { profile: 'a', target: 'A/B#2' }, text: 'Há uma operação pendente neste lugar. O trabalho também está em: um' },
    { button: 'Associar A/B#3, perfil a', choose: { profile: 'a', target: 'A/B#3' }, text: 'Há uma operação pendente neste lugar' }])
})

test('P1-10: the title, as a quotation, the branch and the worktrees', () => {
  assert.deepEqual(about(recorded('findings').result), [{ text: 'PR #999999, branch me/topic', quote: 't' }, { text: 'Worktree /w/pr-1, branch me/topic' }])
  assert.deepEqual(about(recorded('issue-without-pr').result)[0], { text: 'Issue #643', quote: 'An issue' })
  assert.match(about(recorded('orca-unread').result)[1].text, /não lida \(unavailable\)/)
  assert.deepEqual(about(undefined), [])
})

test('P1-17: the page and the README say that the workspace may be of another window, and that the name counts', () => {
  for (const [name, words] of [['src/panel.html', /mais de uma janela do Orca[^]*Vale o nome mostrado/], ['README.md', /more than one Orca window[^]*name that is shown is the one that counts/]]) {
    assert.match(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'), words)
  }
})

test('P1-13: the page and the README say what the coordinator has to ask, and what the panel does not see', () => {
  for (const [name, words] of [['src/panel.html', /host\.whoami@1[^]*não vê as permissões/], ['README.md', /host\.whoami@1[^]*cannot see the permissions/]]) {
    assert.match(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'), words)
  }
})
