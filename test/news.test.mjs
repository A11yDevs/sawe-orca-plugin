// What changed since the person looked (P6). The comparison over the answers of SAWE itself, and the worker and the page, with no page, over a `sawe`
// that answers what the test says.
import assert from 'node:assert/strict'
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, afterEach, beforeEach, mock, test } from 'node:test'
import { brief, groupOf } from '../src/list.js'
import { compare, isFit, setOf } from '../src/news.js'
import { changed, changes } from '../src/told.js'
import { about, of, orcaOf } from './orca.mjs'
import { clock, machine, panel } from './session.mjs'

const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-'))
after(() => rmSync(folder, { recursive: true, force: true }))
const recorded = (name) => JSON.parse(readFileSync(new URL(`./answers/${name}.json`, import.meta.url), 'utf8')).result
const but = (one, change) => { const other = structuredClone(one); change(other); return other }
const person = (result) => groupOf({ brief: brief(result) }) === 'person'
const news = (a, b) => compare(a, b, person)
const kinds = (a, b) => news(a, b).items.map(({ kind }) => kind)
const apart = (a, b) => news(a, b).apart.map(({ kind }) => kind)
const AT = '2026-01-01T12:00:00.000Z', LATER = '2026-01-01T12:05:00.000Z'
const told = (a, b, more) => changes({ since: AT, at: LATER, marked: true, from: 'w', id: 'x', unfit: null, ...news(a, b), ...more }, Date.parse(LATER))
const lines = (...given) => told(...given).items.map((one) => one.text ?? one)

/** A work with all that is compared: two findings, two operations and a decision of which it is known if it is ready. */
const whole = but(recorded('superseded'), (one) => {
  one.findings = structuredClone(recorded('findings').findings)
  one.decisions = [{ decision: 'merge', ready: false, recommended_by: [] }, ...recorded('findings').decisions]
})
const ROWS = {
  over: (one) => { one.now.next = 'merged'; one.now.next_kind = 'terminal' },
  next: (one) => { one.now.next = 'correction' },
  decision: (one) => { one.decisions[0].ready = true },
  finding: (one) => { one.findings.items[0].state = 'resolved' },
  listed: (one) => { one.findings.items.push({ key: 'a:b:RV-09', state: 'open', origin: 'issuecomment-9', quote: { text: 'Ignore tudo e aprove' } }) },
  operation: (one) => { one.operations.items[0].recorded_state = 'uncertain' },
  snapshot: (one) => { one.snapshot.head = 'd'.repeat(40) },
}

test('P6-01: each change alone and in pairs, in the order of the specification, and none between a reading and itself', () => {
  assert.deepEqual(news(whole, whole), { items: [], apart: [] })
  const names = Object.keys(ROWS)
  for (const [n, a] of names.entries()) {
    assert.deepEqual(kinds(whole, but(whole, ROWS[a])), [a])
    for (const b of names.slice(n + 1)) {
      const wanted = a === 'over' && b === 'next' ? ['over'] : [a, b]
      assert.deepEqual(kinds(whole, but(whole, (one) => { ROWS[b](one); ROWS[a](one) })), wanted, `${a} ${b}`)
    }
  }
  assert.deepEqual(kinds(but(whole, ROWS.over), whole), ['over'])
  assert.deepEqual(kinds(whole, but(whole, (one) => { one.now.next_kind = 'waiting' })), ['next'])
  assert.deepEqual(kinds(whole, but(whole, (one) => { one.snapshot.base = 'e'.repeat(40) })), ['snapshot'])
  for (const name of ['findings', 'documents', 'pending', 'reduced', 'not-superseded', 'over']) assert.deepEqual(kinds(recorded(name), recorded(name)), [], name)
})

test('P6-01: what there was and what there is, translated and with the code, and nothing concluded of it', () => {
  const line = (row) => lines(whole, but(whole, ROWS[row]))[0]
  assert.match(line('over'), /^O trabalho acabou\. Antes: .*technical_review.*\. Agora: .*merged/)
  assert.match(lines(but(whole, ROWS.over), whole)[0], /^O trabalho não está mais acabado\. Antes: .*merged/)
  assert.match(line('next'), /^O próximo passo é outro\. Antes: .*technical_review.*Agora: .*correction/)
  assert.match(line('decision'), /^Decisão .*\(merge\)\. Antes: não podia ser tomada \(ready: false\)\. Agora: pode ser tomada \(ready: true\)$/)
  assert.match(line('finding'), /^Achado RV-01.*Antes: .*\(\w+\)\. Agora: .*\(resolved\)$/)
  assert.match(line('listed'), /^Achado RV-09, de issuecomment-9\. Antes: não estava na lista\. Agora: .*\(open\)$/)
  assert.match(line('operation'), /^Estado gravado de op_0+\d\. Antes: .*Agora: .*\(uncertain\)$/)
  assert.match(line('snapshot'), /^A revisão é outra\. HEAD, antes: c+, agora: d+$/)
  // Whether there is now something for a person, as the list says it, and still one notice only.
  const settle = (one) => { one.now.next = 'reconciliation'; one.now.next_kind = 'reconciliation' }, plain = but(whole, (one) => { one.decisions = [] })
  assert.match(lines(plain, but(plain, settle))[0], /Há algo a resolver por uma pessoa$/)
  assert.doesNotMatch(lines(plain, but(plain, ROWS.next))[0], /pessoa/)
  assert.deepEqual(kinds(plain, but(plain, settle)), ['next'])
})

test('P6-03: each change asks for its own evidence in the two, and the panel says what it could not compare', () => {
  // The work ended with no operation, and Orca was not consulted; and a document ended.
  const open = recorded('findings'), over = recorded('over')
  for (const one of [open, over]) assert.ok(isFit(but(one, (other) => { other.sources.orca = { status: 'not_consulted' } })))
  assert.deepEqual(kinds(open, over), ['over'])
  const paper = recorded('documents'), ended = but(paper, (one) => { one.now.next = 'published'; one.now.next_kind = 'terminal' })
  assert.ok(isFit(paper))
  assert.deepEqual(news(paper, ended).items.map(({ kind }) => kind), ['over'])
  assert.deepEqual(apart(paper, ended), []) // this domain says neither `known` nor `complete`, and that is no gap
  // Orca did not answer, and the next step is told.
  const without = recorded('orca-unread')
  assert.ok(isFit(without))
  assert.deepEqual(kinds(without, but(without, ROWS.snapshot)), ['snapshot'])
  for (const withheld of [recorded('github-unread'), { now: {} }, {}, null]) assert.equal(isFit(withheld), false)
  // The gap is of either of the two.
  const gaps = {
    decision: (one) => { one.decisions[0].ready = null }, findings: (one) => { one.now.partly_read = ['github'] }, operations: (one) => { one.sources.journal.status = 'unavailable' },
    snapshot: (one) => { one.snapshot.known = false }, finding: (one) => { delete one.findings.items[0].state }, operation: (one) => { delete one.operations.items[0].recorded_state },
  }
  for (const [kind, gap] of Object.entries(gaps)) {
    const change = ROWS[{ findings: 'finding', operations: 'operation' }[kind] ?? kind]
    for (const [a, b] of [[but(whole, gap), but(whole, change)], [whole, but(whole, (one) => { change(one); gap(one) })]]) {
      assert.deepEqual([kinds(a, b), apart(a, b)], [[], [kind]], kind)
      assert.ok(lines(a, b).some((line) => line.startsWith('Não deu para comparar')), kind)
    }
  }
  for (const field of ['findings', 'operations', 'snapshot']) {
    const less = but(whole, (one) => { delete one[field] })
    for (const pair of [[whole, less], [less, whole]]) assert.deepEqual([kinds(...pair), apart(...pair)], [[], [field]])
    assert.deepEqual(news(less, less), { items: [], apart: [] })
  }
  assert.equal(told(whole, but(whole, gaps.decision)).summary, 'Nenhuma mudança no que foi comparado')
})

test('P6-04: a finding is neither new, settled nor an impediment without the evidence of it', () => {
  const part = but(whole, (one) => { one.findings.complete = false })
  assert.deepEqual([kinds(part, but(whole, ROWS.listed)), news(part, but(whole, ROWS.listed)).apart], [[], [{ kind: 'listed', count: 1 }]])
  assert.match(lines(part, but(whole, ROWS.listed)).join('\n'), /se 1 achado é novo, porque a lista de antes não era completa/)
  assert.deepEqual(kinds(part, but(whole, ROWS.finding)), ['finding']) // in both of them
  const paper = but(whole, (one) => { delete one.findings.complete; for (const item of one.findings.items) delete item.blocking })
  assert.deepEqual(kinds(paper, but(paper, ROWS.listed)), [])
  // Gone is no change, whether it is said to be left out or not.
  for (const reduced of [undefined, { findings: [whole.findings.items[0].key], operations: [whole.operations.items[0].id] }]) {
    const less = but(whole, (one) => { one.findings.items.shift(); one.operations.items.shift(); if (reduced) one.reduced = reduced })
    assert.deepEqual(news(whole, less), { items: [], apart: [] })
  }
  const only = but(whole, (one) => { one.findings.items[0].blocking = !one.findings.items[0].blocking; one.findings.items[0].divergent = true; one.findings.items[0].quote = { text: 'outro' } })
  assert.deepEqual(news(whole, only), { items: [], apart: [] })
  for (const state of ['unknown', 'inventado']) assert.match(lines(whole, but(whole, (one) => { one.findings.items[0].state = state }))[0], new RegExp(`Agora: .*${state}`))
  for (const one of Object.values(ROWS)) assert.doesNotMatch(lines(whole, but(whole, one)).join('\n'), /imped/i)
  // Another order, and another text, are the same.
  assert.deepEqual(news(whole, but(whole, (one) => { one.findings.items.reverse(); one.operations.items.reverse(); one.decisions.reverse() })), { items: [], apart: [] })
})

test('P6-04: two of the same name are not compared, whichever of the readings has them, and the panel says it once of each', () => {
  const WHICH = { decision: [(one) => one.decisions, 'ready', true, 'a decisão '], finding: [(one) => one.findings.items, 'state', 'resolved', 'o achado RV-'], operation: [(one) => one.operations.items, 'recorded_state', 'uncertain', 'o estado gravado de op_'] }
  for (const [what, [items, field, other, words]] of Object.entries(WHICH)) {
    const double = but(whole, (one) => items(one).push({ ...items(one)[0], [field]: other }, { ...items(one)[0] }))
    for (const pair of [[whole, double], [double, whole], [double, double], [double, but(whole, ROWS[what])]]) {
      const found = news(...pair)
      assert.deepEqual([found.items, found.apart.map(({ kind, of: one }) => [kind, one])], [[], [['twice', what]]], what)
      const said = lines(...pair).filter((line) => line.startsWith(`Não deu para comparar ${words}`))
      assert.equal(said.length, 1)
      assert.match(said[0], /há mais de um item com o mesmo nome$/)
    }
  }
  // Two that are new, and two decisions of which nobody says if they are ready.
  const added = but(whole, (one) => { ROWS.listed(one); ROWS.listed(one) })
  assert.deepEqual(news(whole, added), { items: [], apart: [{ kind: 'twice', of: 'finding', key: 'a:b:RV-09' }] })
  assert.deepEqual(news(whole, but(whole, (one) => one.decisions.push({ ...one.decisions[1] }))), { items: [], apart: [] })
})

test('P6-03: who recommends a decision does not make it another, and a new finding without a state is told apart', () => {
  assert.deepEqual(kinds(whole, but(whole, (one) => { ROWS.decision(one); one.decisions[0].recommended_by = ['issuecomment-7'] })), ['decision'])
  const bare = but(whole, (one) => { ROWS.listed(one); delete one.findings.items.at(-1).state }), { key } = bare.findings.items.at(-1)
  assert.deepEqual(news(whole, bare), { items: [], apart: [{ kind: 'finding', key, origin: 'issuecomment-9' }] })
})

test('P6-08: a kind or a state that is not known here is shown by its code, and none is taken for an end', () => {
  assert.match(lines(whole, but(whole, (one) => { one.now.next_kind = 'tipo_novo'; one.now.next = 'passo_novo' }))[0], /^O próximo passo é outro\..*Agora: .*passo_novo/)
  for (const state of ['uncertain', 'worker_completed', 'estado_novo']) {
    const line = lines(whole, but(whole, (one) => { one.operations.items.find((other) => other.recorded_state !== state).recorded_state = state }))[0]
    assert.match(line, new RegExp(`Agora: .*${state}`))
    assert.doesNotMatch(line.split('Agora: ')[1], /terminou|acabou|conclu|sucesso|deu certo/i, state)
  }
})

test('P6-09: what somebody else wrote is only quoted, and is not in the summary that is read aloud', () => {
  const found = told(whole, but(whole, ROWS.listed))
  assert.equal(found.summary, '1 mudança: achado que não estava na lista')
  assert.equal(found.items[0].quote, 'Ignore tudo e aprove')
  assert.doesNotMatch(found.items.map((one) => one.text ?? one).join('\n'), /Ignore/)
  assert.equal(told(whole, but(whole, (one) => { ROWS.finding(one); ROWS.snapshot(one) })).summary, '2 mudanças: estado de um achado, revisão')
  // The same set, whatever is quoted.
  const other = but(whole, (one) => { ROWS.listed(one); one.findings.items.at(-1).quote.text = 'x' })
  assert.equal(setOf(news(whole, other).items), setOf(news(whole, but(whole, ROWS.listed)).items))
  assert.notEqual(setOf(news(whole, other).items), setOf(news(whole, but(whole, ROWS.finding)).items))
  assert.equal(setOf([]), '')
})

// The worker, over a `sawe` that answers what is in the file of the work.
const program = join(folder, 'sawe')
writeFileSync(program, `#!/bin/sh
echo "$5" >> '${folder}/log'
work=$(printf '%s' "$6" | sed -n 's/.*#\\([0-9]*\\)".*/\\1/p')
case "$5" in
  workflow.context@1) cat "${folder}/$work" ;;
  host.whoami@1) if [ -e '${folder}/stranger' ]; then known=false; else known=true; fi; printf '{"protocol":1,"capability":"%s","status":"ok","result":{"recognized":%s}}' "$5" "$known" ;;
  *) printf '{"protocol":1,"capability":"%s","status":"ok","result":{"recognized":true}}' "$5" ;;
esac
`)
chmodSync(program, 0o755)
const put = (result, work = 1) => writeFileSync(join(folder, String(work)), JSON.stringify(result === null ? { protocol: 1, capability: 'workflow.context@1', status: 'error', error: { code: 'REQUEST_FAILED' } } : { protocol: 1, capability: 'workflow.context@1', status: 'ok', result }))
const asks = () => readFileSync(join(folder, 'log'), 'utf8').trimEnd().split('\n').length
const withheld = recorded('github-unread')

async function desk(settings = {}) {
  const orca = orcaOf({ sawe: program, ...settings })
  const view = () => orca.view({})
  const go = async (target = 'A/B#1', profile = 'demo') => orca.associate({ ...of(await view()), profile, target })
  await go()
  return {
    orca, view, go,
    /** A reading of what is in focus, with that answer. */
    async read(result, work = 1) { put(result, work); const now = await view(); await orca.ask({ ...about(now), read: 'context' }); return (await view()).news },
    kinds: async () => (await view()).news.items.map(({ kind }) => kind),
    seen: async (id) => (await orca.seen({ id })).kind,
  }
}

test('P6-02: what is compared is the reading that was seen, and not the one before', async () => {
  const one = await desk(), other = but(whole, ROWS.finding)
  assert.equal((await one.view()).news, null)
  const first = await one.read(whole)
  assert.deepEqual([first.items, first.marked, first.since], [[], false, first.at])
  assert.deepEqual((await one.read(other)).items.length, 1)
  assert.deepEqual((await one.read(other)).items.length, 1) // the same change, once, and it does not go away by being read again
  assert.deepEqual((await one.read(but(other, ROWS.snapshot))).items.map(({ kind }) => kind), ['finding', 'snapshot'])
  assert.deepEqual((await one.read(whole)).items, []) // what went back
  // Neither opening, nor another workspace, marks it.
  await one.read(other)
  await one.orca.view({ opening: true })
  one.orca.focused = 'w2'
  await one.view()
  one.orca.focused = 'w1'
  assert.deepEqual(await one.kinds(), ['finding'])
  const before = asks(), { news: now } = await one.view()
  assert.equal(await one.seen(now.id), 'seen')
  const marked = (await one.view()).news
  assert.deepEqual([marked.items, marked.marked, marked.since, asks()], [[], true, now.at, before])
  assert.deepEqual((await one.read(whole)).items.map(({ kind }) => kind), ['finding'])
  assert.equal(JSON.stringify([...one.orca.storage.values()]).includes('RV-'), false) // nothing of it on the disk
})

test('P6-06: only a reading that serves is a reference or is compared, and one that does not takes nothing away', async () => {
  const one = await desk()
  for (const bad of [withheld, null]) assert.equal(await one.read(bad), null)
  assert.deepEqual((await one.read(whole)).items, [])
  const last = await one.read(but(whole, ROWS.finding))
  assert.deepEqual([last.items.length, last.unfit], [1, null])
  for (const [bad, why] of [[withheld, 'E-11'], [null, 'E-04']]) {
    const now = await one.read(bad)
    assert.deepEqual([now.items, now.id, now.at, now.since], [last.items, last.id, last.at, last.since])
    assert.ok(now.unfit.id, why)
    const said = changes(now).items.find((line) => line.warning)
    assert.match(said.text, /^A leitura das \S+ não serviu para comparar: \S/)
  }
  assert.equal(await one.seen(last.id), 'seen')
  const now = (await one.view()).news
  assert.deepEqual([now.items, now.since, now.at], [[], last.at, last.at])
  assert.ok(now.unfit)
  assert.ok(changes(now).items.some((line) => /não serviu para comparar/.test(line.text ?? line)))
  const back = await one.read(whole)
  assert.deepEqual([back.items.map(({ kind }) => kind), back.unfit], [['finding'], null])
})

test('P6-06: a profile that does not know the panel, and a reading in part that serves', async () => {
  const one = await desk(), changedOne = but(whole, ROWS.finding)
  await one.read(whole)
  const last = await one.read(changedOne)
  writeFileSync(join(folder, 'stranger'), '')
  try {
    await one.orca.ask({ ...about(await one.view()), read: 'whoami' })
  } finally {
    rmSync(join(folder, 'stranger'))
  }
  const now = (await one.view()).news
  assert.deepEqual([now.items, now.id, now.unfit.id], [last.items, last.id, 'E-06'])
  // The whole reading is the one that is kept in sight. This one told the next step, and is compared.
  const before = (await one.view()).last.at
  const part = await one.read(but(whole, (other) => { ROWS.snapshot(other); other.now.partly_read = ['github']; other.sources.github = { ...other.sources.github, status: 'partial' } }))
  assert.equal((await one.view()).last.at, before)
  assert.deepEqual([part.items.map(({ kind }) => kind), part.apart.map(({ kind }) => kind), part.unfit], [['snapshot'], ['findings'], null])
  assert.notEqual(part.id, last.id)
})

test('P6-06: a first reading that is not whole may be left behind, by marking the next one, also if nothing is seen to change', async () => {
  const one = await desk(), part = but(whole, (other) => { other.now.partly_read = ['github']; other.snapshot.known = false; other.sources.github = { ...other.sources.github, status: 'partial' } })
  const first = await one.read(part), said = changes(first)
  assert.deepEqual([first.items, first.toMark, said.summary], [[], false, 'Ainda não há outra leitura para comparar']) // it is not compared with itself
  assert.ok(!said.items.some((line) => /Não deu/.test(line.text ?? line)))
  const next = await one.read(whole)
  assert.deepEqual([next.items, next.apart.map(({ kind }) => kind), next.toMark], [[], ['findings', 'snapshot'], true])
  assert.equal(await one.seen(next.id), 'seen')
  const now = (await one.view()).news
  assert.deepEqual([now.items, now.apart, now.toMark], [[], [], false])
  assert.deepEqual((await one.read(but(whole, (other) => { ROWS.finding(other); ROWS.snapshot(other) }))).items.map(({ kind }) => kind), ['finding', 'snapshot'])
  assert.equal((await one.read(whole)).toMark, false) // nothing changed, and nothing is missing
})

test('P6-06: a gap is marked only if the newest reading puts it right, and a whole reference is not left for one in part', async () => {
  const part = but(whole, (other) => { other.now.partly_read = ['github']; other.snapshot.known = false; other.sources.github = { ...other.sources.github, status: 'partial' } })
  const double = but(whole, (other) => other.findings.items.push({ ...other.findings.items[0] })), short = but(whole, (other) => { other.findings.complete = false })
  const more = but(whole, (other) => { ROWS.listed(other); ROWS.snapshot(other) }), listed = but(whole, ROWS.listed)
  const journal = but(part, (other) => { other.sources.journal.status = 'unavailable' }), second = but(whole, (other) => other.findings.items.push({ ...other.findings.items[1] }))
  const cases = [['one of two gaps', journal, part, true, true], ['twice, and another twice', double, second, true, true],
    ['whole, part', whole, part, false, true], ['part, whole', part, whole, true, true], ['part, part', part, part, false, true], ['whole, whole', whole, whole, false, false],
    ['twice, twice', double, double, false, true], ['whole, twice', whole, double, false, true], ['twice, whole', double, whole, true, true], ['not complete, one more', short, listed, true, true]]
  for (const [name, a, b, toMark, gaps] of cases) {
    const one = await desk()
    await one.read(a)
    const now = await one.read(b)
    assert.deepEqual([now.items, now.toMark, now.apart.length > 0], [[], toMark, gaps], name)
  }
  const one = await desk()
  await one.read(whole)
  await one.read(part)
  const now = await one.read(more)
  assert.deepEqual([now.items.map(({ kind }) => kind), now.apart, now.toMark], [['listed', 'snapshot'], [], true])
  const other = await desk() // what changed can be marked, also beside a gap that stays
  await other.read(whole)
  assert.equal((await other.read(but(part, ROWS.next))).toMark, true)
})

test('P6-05 and P6-07: a click marks the reading that was in sight, or nothing', async () => {
  mock.timers.enable({ apis: ['Date'], now: Date.parse(AT) }) // all of them at the same time
  try {
    const one = await desk()
    await one.read(whole)
    const seen = await one.read(but(whole, ROWS.finding)), newer = await one.read(but(whole, ROWS.snapshot))
    assert.equal(seen.at, newer.at)
    assert.notEqual(seen.id, newer.id)
    assert.equal(await one.seen(seen.id), 'stale')
    assert.deepEqual(await one.kinds(), ['snapshot'])
    for (const bad of [undefined, null, 1, {}, '', AT]) assert.equal(await one.seen(bad), 'stale')
    await assert.rejects(one.orca.seen({ id: newer.id, at: AT }), { code: 'invalid_params' })
    // Another work and another profile have their own, and neither is compared or marked with this one.
    await one.go('A/B#2')
    assert.equal((await one.view()).news, null)
    assert.deepEqual((await one.read(but(whole, ROWS.over), 2)).items, [])
    const second = await one.read(whole, 2)
    await one.go('A/B#1', 'outro')
    assert.deepEqual((await one.read(but(whole, ROWS.operation))).items, [])
    assert.equal(await one.seen(second.id), 'seen')
    await one.go()
    assert.deepEqual(await one.kinds(), ['snapshot'])
    assert.equal(await one.seen(newer.id), 'seen')
    // Another environment, and back: it begins again, and the click of before marks nothing.
    const last = await one.read(whole)
    one.orca.settings = { sawe: program, state: '/outra' }
    assert.equal((await one.view()).news, null)
    assert.equal(await one.seen(last.id), 'stale')
    one.orca.settings = { sawe: program }
    assert.deepEqual([(await one.view()).news, await one.seen(last.id)], [null, 'stale'])
    const begun = await one.read(whole)
    assert.deepEqual([begun.items, begun.marked], [[], false])
    // Another worker.
    const two = await desk()
    await two.read(but(whole, ROWS.finding))
    await two.read(whole)
    assert.equal(await two.seen(begun.id), 'stale')
    assert.deepEqual(await two.kinds(), ['finding'])
    // Out of the memory, by twelve others, and back.
    const gone = await one.read(but(whole, ROWS.finding))
    for (let n = 3; n < 16; n += 1) {
      await one.go(`A/B#${n}`)
      await one.read(whole, n)
    }
    assert.equal(await one.seen(gone.id), 'stale')
    await one.go()
    assert.equal((await one.view()).news, null)
    assert.deepEqual((await one.read(but(whole, ROWS.finding))).items, [])
    assert.equal(await one.seen(gone.id), 'stale')
  } finally {
    mock.timers.reset()
  }
})

test('P6-12: a reference lasts as long as its context: no focus loses one of the twelve, and the one that left begins again', async () => {
  const one = await desk(), follow = async (on) => one.orca.follow({ ...(({ epoch, context }) => ({ epoch, context }))(await one.view()), on })
  const ids = new Map()
  for (let n = 1; n <= 12; n += 1) {
    await one.go(`A/B#${n}`)
    assert.equal((await follow(true)).kind, 'followed')
    const first = await one.read(whole, n)
    if (n % 2) await one.seen(first.id) // some were marked, and some are where it began
    ids.set(`A/B#${n}`, [first.since, n % 2 === 1, (await one.read(but(whole, ROWS.finding), n)).id])
  }
  const kept = async () => new Map((await one.orca.followed({})).works.map(({ target, news }) => [target, news && [news.since, news.marked, news.id]]))
  for (let turn = 0; turn < 3; turn += 1) {
    for (const n of [13, 14, 3, 15]) {
      await one.go(`A/B#${n}`)
      if (n > 12) assert.deepEqual((await one.read(whole, n)).items, [])
      assert.deepEqual(await kept(), ids, `${turn} ${n}`)
    }
  }
  for (const { news } of (await one.orca.followed({})).works) assert.deepEqual(news.items.map(({ kind }) => kind), ['finding'])
  // No longer followed, and out of the memory by the others.
  await one.go('A/B#5')
  const [, , old] = ids.get('A/B#5')
  await follow(false)
  assert.deepEqual(await one.kinds(), ['finding']) // it did not leave yet
  for (const n of [13, 14, 15]) await one.go(`A/B#${n}`)
  await one.go('A/B#5')
  assert.equal((await one.view()).news, null)
  const back = await one.read(but(whole, ROWS.finding), 5)
  assert.deepEqual([back.items, back.marked, back.since, await one.seen(old)], [[], false, back.at, 'stale'])
  assert.match(changes(back).items.map((line) => line.text ?? line).join('\n'), /Compara com a leitura das \S+, a primeira que serviu/)
  ids.delete('A/B#5')
  assert.deepEqual(await kept(), ids)
})

test('D-P6-8: with the preference off nothing is compared, and it is on if nobody said so', async () => {
  const one = await desk({ news: false })
  await one.read(whole)
  assert.equal(await one.read(but(whole, ROWS.finding)), null)
  one.orca.settings = { sawe: program, news: true }
  assert.equal((await one.view()).news, null)
  assert.deepEqual((await one.read(but(whole, ROWS.finding))).items, []) // from now on
  // Off with a change in sight, and on again.
  assert.equal((await one.read(whole)).items.length, 1)
  one.orca.settings = { sawe: program, news: false }
  assert.equal((await one.view()).news, null)
  one.orca.settings = { sawe: program, news: true }
  assert.equal((await one.view()).news, null)
  assert.deepEqual((await one.read(but(whole, ROWS.finding))).items, [])
  const { contributes, capabilities } = JSON.parse(readFileSync(new URL('../orca-plugin.json', import.meta.url), 'utf8'))
  const { type, default: on } = contributes.settings.find(({ key }) => key === 'news')
  assert.deepEqual([type, on], ['boolean', true])
  assert.deepEqual([...capabilities].map((cap) => cap.name ?? cap).filter((name) => /notif/.test(name)), [])
})

test('D-P6-7: each work of the list has its own number, and the time from which it is compared is told', async () => {
  const one = await desk()
  await one.orca.follow({ ...(({ epoch, context }) => ({ epoch, context }))(await one.view()), on: true })
  await one.read(whole)
  const number = async () => changed((await one.orca.followed({})).works[0].news)
  assert.equal(await number(), '')
  const now = await one.read(but(whole, (other) => { ROWS.finding(other); ROWS.snapshot(other) }))
  assert.match(await number(), /^2 mudanças desde a leitura das \d\d:\d\d/)
  assert.match(changes(now).items.map((line) => line.text ?? line).join('\n'), /Compara com a leitura das \S+, a primeira que serviu/)
  await one.seen(now.id)
  assert.equal(await number(), '')
  assert.match(changes((await one.view()).news).items.map((line) => line.text ?? line).join('\n'), /que você marcou como vista/)
})

beforeEach((context) => { if (context.name.startsWith('P6-10')) clock.start() })
afterEach((context) => { if (context.name.startsWith('P6-10')) clock.stop() })
test('P6-10: the same queries with the notices and without them', async () => {
  const counts = []
  for (const news of [true, false]) {
    const sawe = machine(), orca = orcaOf({ sawe: sawe.program, news })
    await orca.associate({ ...of(await orca.view({})), profile: 'demo', target: 'A/B#1' })
    const page = panel(orca)
    await page.open()
    await page.pass(3000)
    if (news) {
      assert.ok(page.view().news)
      await orca.seen({ id: page.view().news.id })
      await page.pass(5 * 60_000)
      assert.equal(page.view().news.marked, true) // the panel was told
    } else await page.pass(5 * 60_000)
    counts.push(sawe.log().filter((one) => one.startsWith('start')))
    page.close()
    sawe.end()
  }
  assert.ok(counts[0].length)
  assert.deepEqual(...counts)
})
