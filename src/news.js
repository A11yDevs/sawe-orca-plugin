// What changed between two readings of the same work. Pure: no clock, no page, and nothing about which two they are. Only the fields of the
// contract are compared, never a text, and nothing is concluded of what changed: each item has what there was and what there is.

const has = (one, name) => one !== null && typeof one === 'object' && Object.hasOwn(one, name)
const list = (one) => (Array.isArray(one) ? one.filter((other) => other !== null && typeof other === 'object') : null)
const text = (one) => (typeof one === 'string' && one !== '' ? one : null)
const TERMINAL = 'terminal'

/** Whether a reading may be compared: SAWE told the next step, or that nobody knows it, and did not withhold it. What was not read beside that is of each change. */
export const isFit = (result) => text(result?.now?.next_kind) !== null && result.now.next_kind !== 'unavailable'

/** By name, the ones that have one. Two with the same name are none: nobody can tell which is which. */
function byName(items, nameOf) {
  const found = new Map()
  for (const one of items) {
    const name = nameOf(one)
    if (name !== null) found.set(name, found.has(name) ? null : one)
  }
  return new Map([...found].filter(([, one]) => one !== null))
}
/** The names that one of the lists has more than once, each of them once. */
const twice = (nameOf, ...lists) => [...new Set(lists.flatMap((items) => {
  const names = items.map(nameOf).filter((name) => name !== null)
  return names.filter((name, n) => names.indexOf(name) !== n)
}))]
const idOf = (one) => text(one.id), keyOf = (one) => text(one.key)
/** A decision has no name: it is the same if all that says what is decided is. Who recommends it, and whether it is ready, is not that. */
const matter = (one) => (text(one.decision) === null ? null : JSON.stringify(Object.entries(one).filter(([name]) => !['ready', 'recommended_by'].includes(name)).sort(([a], [b]) => (a < b ? -1 : 1))))
const wholly = ({ now }) => !(Array.isArray(now.partly_read) ? now.partly_read.length : now.partly_read)
const step = ({ next = null, next_kind: kind }) => ({ next, kind })

/** `isOfPerson(result)`: whether there is something for a person to settle, as the list says it. */
export function compare(before, after, isOfPerson = () => false) {
  const items = [], apart = [], a = before.now, b = after.now
  if ((a.next_kind === TERMINAL) !== (b.next_kind === TERMINAL)) items.push({ kind: 'over', before: step(a), after: step(b) })
  else if ((a.next ?? null) !== (b.next ?? null) || a.next_kind !== b.next_kind) items.push({ kind: 'next', before: step(a), after: step(b), person: isOfPerson(after) })

  // What only one of them has is told apart. What neither has is not of this domain, and nothing is said of it.
  const settling = list(before.decisions) ?? [], settled = list(after.decisions) ?? [], decided = byName(settling, matter)
  for (const name of twice(matter, settling, settled)) {
    const same = [...settling, ...settled].filter((one) => matter(one) === name)
    if (same.some((one) => has(one, 'ready'))) apart.push({ kind: 'twice', of: 'decision', decision: same[0].decision, finding: text(same[0].finding) })
  }
  for (const [name, now] of byName(settled, matter)) {
    const then = decided.get(name)
    if (!then || (!has(then, 'ready') && !has(now, 'ready'))) continue
    const about = { decision: now.decision, finding: text(now.finding) }
    if (typeof then.ready !== 'boolean' || typeof now.ready !== 'boolean') apart.push({ kind: 'decision', ...about })
    else if (then.ready !== now.ready) items.push({ kind: 'decision', ...about, before: then.ready, after: now.ready })
  }

  const known = list(before.findings?.items), found = list(after.findings?.items)
  if (known || found) {
    if (!known || !found || !wholly(before) || !wholly(after)) apart.push({ kind: 'findings' })
    else {
      const then = byName(known, keyOf), names = new Set(known.map(keyOf)), now = [...byName(found, keyOf)], told = (one) => ({ key: one.key, origin: text(one.origin) })
      for (const key of twice(keyOf, known, found)) apart.push({ kind: 'twice', of: 'finding', key })
      for (const [key, one] of now) {
        const was = then.get(key), state = text(was?.state)
        if ((was || !names.has(key)) && (text(one.state) === null || (was && state === null))) apart.push({ kind: 'finding', ...told(one) })
        else if (was && state !== one.state) items.push({ kind: 'finding', ...told(one), before: state, after: one.state })
      }
      const others = now.filter(([key, one]) => !names.has(key) && text(one.state) !== null)
      // Without the whole list of before, one of these may be old, and seen only now.
      if (before.findings.complete === true) items.push(...others.map(([, one]) => ({ kind: 'listed', ...told(one), before: null, after: one.state, quote: text(one.quote?.text) })))
      else if (others.length) apart.push({ kind: 'listed', count: others.length })
    }
  }

  const ran = list(before.operations?.items), run = list(after.operations?.items)
  if (ran || run) {
    if (!ran || !run || before.sources?.journal?.status !== 'read' || after.sources?.journal?.status !== 'read') apart.push({ kind: 'operations' })
    else {
      const then = byName(ran, idOf)
      for (const id of twice(idOf, ran, run)) apart.push({ kind: 'twice', of: 'operation', id })
      for (const [id, one] of byName(run, idOf)) {
        const was = then.get(id), state = text(was?.recorded_state), now = text(one.recorded_state)
        if (was && (state === null || now === null)) apart.push({ kind: 'operation', id })
        else if (was && state !== now) items.push({ kind: 'operation', id, before: state, after: one.recorded_state })
      }
    }
  }

  if (has(before.snapshot, 'known') || has(after.snapshot, 'known')) {
    if (before.snapshot?.known !== true || after.snapshot?.known !== true) apart.push({ kind: 'snapshot' })
    else {
      const other = ['head', 'base'].filter((one) => text(before.snapshot[one]) && text(after.snapshot[one]) && before.snapshot[one] !== after.snapshot[one])
      if (other.length) items.push({ kind: 'snapshot', before: Object.fromEntries(other.map((one) => [one, before.snapshot[one]])), after: Object.fromEntries(other.map((one) => [one, after.snapshot[one]])) })
    }
  }
  return { items, apart }
}

/**
 * Whether there is something to mark: what changed, or a gap that the newest reading puts right as the reference. One that it has too, as
 * its comparison with itself shows, would stay, and what the reference of before knew would be lost.
 */
export function isToMark({ items, apart }, after) {
  const still = new Set(compare(after, after).apart.map((one) => JSON.stringify(one)))
  return items.length > 0 || apart.some((one) => !still.has(JSON.stringify(one)))
}

/** Which set of changes it is: the same one is told only once. What is only quoted does not make it another. */
export const setOf = (items) => (items?.length ? JSON.stringify(items.map(({ quote: _, ...one }) => one)) : '')
