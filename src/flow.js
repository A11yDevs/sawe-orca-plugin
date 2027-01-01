// Which queries are asked, in which order, and which of the situations of the specification (§4, E-01 to E-13) came of it.
// It knows neither the page nor Orca: `ask` is given, and answers what the worker does.

export const OLD_MS = 5 * 60_000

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

export const unread = (result) => Object.entries(result.sources ?? {}).filter(([, one]) => one.status === 'unavailable' || one.status === 'partial')

/** Which of the three situations of a context that was read. */
export const reading = (result) => (result.now?.next_kind === 'unavailable' ? 'E-11' : unread(result).length ? 'E-12' : 'E-13')

/**
 * The reading that is kept once another one ends: `result` is null if it failed. A whole one gives its place only to a whole one, and
 * one without GitHub is never kept. `fresh`: it is whole and the newest, and a page that opens may show it without asking again.
 */
export function kept(last, at, result) {
  const id = result && reading(result)
  if (id === 'E-13' || (id === 'E-12' && !last?.whole)) return { at, answer: { result }, whole: id === 'E-13', fresh: id === 'E-13' }
  return last && { ...last, fresh: false }
}

/** The situation, or null if the context changed meanwhile: then nothing of it may be shown. */
export async function situation(view, ask) {
  const known = before(view)
  if (known && known.id !== 'E-05') return known
  let stale = false
  const query = async (read) => {
    const found = await ask(read)
    if (['stale', 'cancelled', 'busy'].includes(found.kind) || found.epoch !== view.epoch || found.generation !== view.generation) stale = true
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
  const context = await query('context')
  if (stale) return null
  const wrong = failure(context)
  if (wrong) return wrong
  const { result } = context.answer
  const id = reading(result)
  const found = { id, at: context.at, result }
  if (id === 'E-13') return found
  const doctor = await query('doctor')
  return stale ? null : { ...found, doctor }
}
