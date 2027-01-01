// Which queries are asked, in which order, and which of the situations of the specification (§4, E-01 to E-13) came of it.
// It knows neither the page nor Orca: `ask` is given, and answers what the worker does.

export const OLD_MS = 5 * 60_000
/** A signal asks again only if the reading that is kept is older than this. */
export const RECENT_MS = 60_000
const WAITS = [1, 2, 4, 8, 15] // minutes, after each failure in a row

/** Whether a signal asks for a reading, `last` being the one that is kept. */
export const due = (last, now = Date.now()) => !last || now - Date.parse(last.at) > RECENT_MS
/** Until when signals wait, after that many failures in a row. */
export const waits = (failures, now = Date.now()) => new Date(now + WAITS[Math.min(failures, WAITS.length) - 1] * 60_000).toISOString()

const FAILED = { absent: 'E-02', timeout: 'E-03', foreign: 'E-04' }
const CODES = { POLICY_UNAVAILABLE: 'E-08', REQUEST_FAILED: 'E-09' }
/** Those in which a reading of before, of the same context, stays in sight. */
export const KEEPS = new Set(['E-02', 'E-03', 'E-04', 'E-08', 'E-09', 'E-10'])

/** Only a number, typed over a work that has a repository, is of that repository. Any other goes as it is: `sawe` judges it. */
export function whole(typed, before) {
  const number = /^#?(\d+)$/.exec(typed), repository = /^([^\s#]+\/[^\s#]+)#\d+$/.exec(before)
  return number && repository ? `${repository[1]}#${number[1]}` : typed
}

export const codes = (answer) => [...(answer?.reasons ?? []), ...(answer?.error ? [answer.error] : [])].map((one) => String(one.code))

/** The checks of a diagnosis, also when one of them failed. Null if the answer has none. */
export function checksOf(found) {
  const { checks } = found?.answer?.result ?? found?.answer?.details ?? {}
  return Array.isArray(checks) ? checks.filter((one) => one && typeof one === 'object') : null
}

/** Whether host.doctor@1 has something to add to a diagnosis: without an answer, or without opa, it would only fail again, and take as long. */
export const adds = (diagnosis) => diagnosis.kind === 'answer' && checksOf(diagnosis)?.length > 0 && !checksOf(diagnosis).some((one) => one.check === 'opa' && one.ok === false)

/** What went wrong in one query, or null. In this order: it did not end, it is not of the contract, and only then what it says. */
export function failure(found) {
  if (found.kind !== 'answer') return { id: FAILED[found.kind] ?? 'E-10', codes: FAILED[found.kind] ? [] : [String(found.kind)] }
  if (found.answer.status === 'ok') return null
  const told = codes(found.answer)
  return { id: told.map((one) => CODES[one]).find(Boolean) ?? 'E-10', codes: told.length ? told : [String(found.answer.status)] }
}

/** What is known without asking `sawe` anything. */
export function before(view) {
  if (!view.workspace) return { id: 'no-workspace' }
  if (view.remote !== false) return { id: 'E-01', unknown: view.remote === null }
  if (!view.program || !view.folders) return { id: 'E-02', codes: [], folders: view.folders !== null }
  return view.association ? null : { id: 'E-05' }
}

/** Whether that `sawe` takes `stages`, as it describes its own query, whatever its version is: `yes`, `no`, or `unknown` if it failed or is not understood. */
export function supportOf(found) {
  const given = failure(found) ? null : found.answer.result?.input?.schema?.properties
  if (!given || typeof given !== 'object' || !Object.hasOwn(given, 'target')) return 'unknown'
  return Object.hasOwn(given, 'stages') ? 'yes' : 'no'
}
/** Whether a context was refused only because it asked for the stages. No other error is this one. */
export const refusesStages = ({ kind, answer }) => kind === 'answer' && answer.status !== 'ok'
  && [...(answer.reasons ?? []), answer.error].some((one) => one?.code === 'INVALID_INPUT' && one.property === 'stages')

/** The plan that an answer brings, also when it is not `ok`: then it is in the details. Null if there is none. */
export function planOf(found) {
  const told = found.kind === 'answer' ? found.answer.result ?? found.answer.details : null
  return told && typeof told === 'object' && typeof told.status === 'string' ? told : null
}

/**
 * Of which work a plan is asked, by one reading of it, or null: SAWE plans only a PR (D-P4-20), and only the number is another.
 * `{ target, pr }`; without `pr` if the domain has none, and then the work goes as it is. `{ why }` if nothing can be asked, and nothing is guessed.
 */
export function planFor(target, result) {
  const repository = /^(.*#)\d+$/s.exec(target)?.[1], { work } = result ?? {}
  if (repository === undefined) return { target }
  if (!result) return { why: 'unread' }
  if (!work || typeof work !== 'object' || !Object.hasOwn(work, 'pr')) return { target }
  // Who did not read all of GitHub does not know that there is no PR, and who read nothing of it takes the number of an issue for one.
  const github = result.sources?.github?.status
  if (github === 'unavailable' || (work.pr === null && github !== 'read')) return { why: 'unknown' }
  if (work.pr === null) return { why: work.candidates?.length ? 'candidates' : 'none' }
  const number = work.pr?.number
  return Number.isSafeInteger(number) && number > 0 ? { target: `${repository}${number}`, pr: number } : { why: 'unknown' }
}

/** The same after one more reading, also one that is not kept for being partial: the newest that answers about the PR counts, and one that does not takes nothing away. */
export function planAfter(before, target, result) {
  const next = planFor(target, result)
  return next.why === 'unknown' && before.why !== 'unread' ? before : next
}

export const NO_JOURNAL = 'there is no journal yet'
/** The journal was looked for, and there is none: then an empty list of operations says nothing. */
export const noJournalIn = (result) => result.sources?.journal?.why === NO_JOURNAL

export const unread = (result) => Object.entries(result.sources ?? {}).filter(([, one]) => one.status === 'unavailable' || one.status === 'partial')

/** Which of the three situations of a context that was read. */
export const reading = (result) => (result.now?.next_kind === 'unavailable' ? 'E-11' : unread(result).length ? 'E-12' : 'E-13')

/**
 * The reading that is kept once another one ends: `result` is null if it failed. A whole one gives its place only to a whole one, and
 * one without GitHub is never kept. If the other one does not serve, it is `last` itself. `at` is when it ended, and `began` when it was asked:
 * what happened between the two may not be in it.
 */
export function kept(last, at, result, began = at) {
  const id = result && reading(result)
  if (id === 'E-13' || (id === 'E-12' && !last?.whole)) return { at, began, answer: { result }, whole: id === 'E-13' }
  return last
}

/** What is asked and shown in one place: a profile and a work, or a workspace that has none. */
export const keyOf = ({ epoch, context, generation }) => `${epoch} ${context ?? generation}`
/** Whether an answer is of this view: of its context, whatever the workspace is now; or, without one, of its generation. */
export const isOf = (found, view) => found.epoch === view.epoch && (view.context ? found.context === view.context : found.generation === view.generation)

/**
 * The situation, or null if nobody can tell it any more: then nothing of it may be shown. `brief`: without what only explains it, the diagnosis
 * of the tools.
 */
export async function situation(view, ask, { brief = false } = {}) {
  const known = before(view)
  if (known && known.id !== 'E-05') return known
  let stale = false
  const query = async (read) => {
    const found = await ask(read)
    if (['stale', 'cancelled', 'later'].includes(found.kind) || !isOf(found, view)) stale = true
    return found
  }
  if (known) {
    const found = await query('options')
    return stale ? null : { ...found, ...known }
  }
  const who = await query('whoami')
  if (stale) return null
  const refused = failure(who)
  if (refused) return refused
  if (who.answer.result?.recognized !== true) return { id: 'E-06', codes: [String(who.answer.result?.why ?? 'unknown')] }
  if (!view.association.target) {
    const status = await query('status')
    if (stale) return null
    // Without the list, nobody can tell that nothing is pending.
    const wrong = failure(status) ?? (Array.isArray(status.answer.result?.pending) ? null : { id: 'E-04', codes: [] })
    const targets = wrong ? [] : [...new Set(status.answer.result.pending.map((one) => one.target).filter((one) => typeof one === 'string'))]
    // Only whoever knows that there is a journal can tell that nothing is pending in it.
    const diagnosis = wrong || targets.length ? null : await query('diagnose')
    if (stale) return null
    return { id: 'E-07', diagnosis, codes: wrong ? [...wrong.codes, ...(wrong.codes.length ? [] : [wrong.id])] : [], failed: wrong !== null, targets }
  }
  await query('describe') // the worker keeps what it says, and asks for the stages only if it knows that they are taken
  if (stale) return null
  let context = await query('context')
  if (!stale && refusesStages(context)) context = await query('context') // the program is another: once more, and now without them
  if (stale) return null
  const wrong = failure(context)
  if (wrong) return wrong
  const { result } = context.answer
  const id = reading(result)
  const found = { id, at: context.at, result, stages: context.stages ?? 'unknown' }
  if (id === 'E-13' || brief) return found
  const doctor = await query('doctor')
  return stale ? null : { ...found, doctor }
}
