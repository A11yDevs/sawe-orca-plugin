// The works that a person follows, in one view: what is told of each, which are read, and in which order they are shown. The order is only how they
// are shown: nothing here says what is more urgent, and every word comes from what SAWE answered.
import { noJournalIn, OLD_MS, unread } from './flow.js'

export const FOLLOWED = 12

/** The states of an operation, as SAWE has them: of one that is in none, nobody can tell if it is under way. Only `going` may be running (D-P2-16). */
export const STATES = { going: ['intended', 'submitted'], uncertain: ['uncertain'], unproven: ['worker_completed'], ended: ['committed', 'failed', 'not_committed', 'abandoned'] }

const count = (one) => (Array.isArray(one) ? one.length : null)

/** What the list tells of a reading. Null is what the answer does not say: it is never taken for none. */
export function brief(result) {
  const now = result.now ?? {}, { operations } = result
  const journal = !noJournalIn(result)
  const known = journal && Array.isArray(operations?.items) && ['recorded', 'none_recorded'].includes(operations.status) && operations.items.every((one) => Object.values(STATES).flat().includes(one.recorded_state))
  // The proof of the one that superseded it serves for it: it is not pending.
  const left = (state) => (known ? operations.items.filter((one) => STATES[state].includes(one.recorded_state) && !(typeof one.superseded_by === 'string' && one.superseded_by)).length : null)
  const text = (one) => (one == null ? null : String(one))
  return {
    next: text(now.next), kind: text(now.next_kind), why: text(now.why),
    impediments: now.impediments ? Object.keys(now.impediments).length : null,
    operations: left('going'), uncertain: left('uncertain'), unproven: left('unproven'),
    decisions: count(result.decisions) === null ? null : result.decisions.map((one) => String(one.decision)),
    journal, unread: unread(result).map(([name, one]) => [name, String(one.status)]),
    issue: now.next_kind === 'terminal' && result.work?.issue?.state === 'OPEN' ? text(result.work.issue.number) : null,
  }
}

/** `unread`, `old` or `now`. A work whose last reading failed is old, however new the one that is kept is. */
export const stateOf = ({ last, wrong }, now = Date.now()) => (!last ? 'unread' : wrong || now - Date.parse(last.at) > OLD_MS ? 'old' : 'now')

/** In the order in which they are shown. */
export const GROUPS = ['person', 'action', 'stage', 'waiting', 'unknown', 'terminal']
const KINDS = { action: 'action', pending_stage: 'stage', waiting: 'waiting', terminal: 'terminal' }
/** By what was received, and nothing else. A kind that is not known here goes with the ones of which nobody knows. */
export function groupOf({ brief: told }) {
  if (!told) return 'unknown'
  if (told.kind === 'reconciliation' || told.decisions?.length) return 'person'
  return Object.hasOwn(KINDS, told.kind) ? KINDS[told.kind] : 'unknown'
}
/** Of the same group, the one that the person put in the list before. */
export const ordered = (works) => GROUPS.flatMap((group) => works.filter((one) => groupOf(one) === group))

/** A work is the same after the worker started again, when its context is another. */
export const nameOf = ({ profile, target }) => JSON.stringify([profile, target])

export function coverage(works, now = Date.now()) {
  const of = (state) => works.filter((one) => stateOf(one, now) === state), read = of('now')
  return { all: works.length, now: read.length, old: of('old').length, unread: of('unread').length, part: read.filter((one) => !one.last.whole).length }
}

/** Only if all of them were read, whole and now, and each one ended with nothing left. What the answer does not say is not nothing. */
export function isNothing(works, now = Date.now()) {
  const { all, now: read, part } = coverage(works, now)
  return all > 0 && read === all && !part && works.every(({ brief: told }) => told.kind === 'terminal' && told.impediments === 0 && told.decisions?.length === 0 && [told.operations, told.uncertain, told.unproven].every((one) => one === 0) && !told.issue)
}

/** What opening the list reads: those that were never read, and then the old ones, and those of which an agent stopped. */
export function toRead(works, asked = () => false, now = Date.now()) {
  const unread = works.filter((one) => stateOf(one, now) === 'unread'), old = works.filter((one) => stateOf(one, now) === 'old')
  return [...unread, ...old, ...works.filter((one) => stateOf(one, now) === 'now' && asked(one))]
}
/** What the button reads: all of them, in the same order. */
export const all = (works, now = Date.now()) => toRead(works, () => true, now)
