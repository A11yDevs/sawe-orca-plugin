// What leaves the panel, and only by a click of the person: an address that Orca is asked to open, and a text to copy. Both the worker and the
// page check an address with what is here. It knows neither of them, and nothing that somebody else wrote goes into a text to copy.

const MOST = 2048
// Before any reading of it: a browser drops a line break, and takes a backslash for a slash. No user, password or port, also the usual one.
const HTTPS = /^https:\/\/[^\s\\/?#:@\u0000-\u001f\u007f]+(?:[/?#][^\s\\\u0000-\u001f\u007f]*)?$/
const PUBLICATION = /^(?:issuecomment|pullrequestreview)-[0-9]+$/
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_.:@/#-]{0,255}$/ // one word: a sentence does not fit, and an agent that gets it gets no instruction

/** The address, as it will be opened, or null if the panel does not open it. */
export function address(given) {
  if (typeof given !== 'string' || given.length > MOST || !HTTPS.test(given)) return null
  try {
    const url = new URL(given)
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && url.href.length <= MOST ? url.href : null
  } catch {
    return null
  }
}
/** The site of an address that was checked, as Orca will see it. */
export const site = (url) => new URL(url).hostname
/** Where a publication of a PR is: the reference goes as it came. Any other form of it is of no address. */
export function publication(pr, ref) {
  const base = address(pr)
  return base && !base.includes('#') && typeof ref === 'string' && PUBLICATION.test(ref) ? address(`${base}#${ref}`) : null
}

/** An answer about a context without the addresses that the panel does not open: null is one that came and does not serve. */
export function checked(answer) {
  const { result } = answer ?? {}
  if (!result || typeof result !== 'object') return answer
  const clean = (one) => (one && typeof one === 'object' && Object.hasOwn(one, 'url') ? { ...one, url: address(one.url) } : one)
  const { work, now } = result, more = {}
  if (work && typeof work === 'object') more.work = Object.fromEntries(Object.entries(work).map(([name, one]) => [name, clean(one)]))
  if (Array.isArray(now?.checks)) more.now = { ...now, checks: now.checks.map(clean) }
  return { ...answer, result: { ...result, ...more } }
}

/** A name that may be copied as it is, or null. */
export const copied = (name) => (typeof name === 'string' && NAME.test(name) ? name : null)
/** The name of a work, which the person chose: its form is of the domain. */
export const named = (target) => (typeof target === 'string' && target.trim() && target.length <= 256 && !CONTROL.test(target) ? target : null)

// Within these quotes a shell reads nothing, and the quote itself is the only one that ends them.
const quoted = (value) => `'${value.replaceAll("'", "'\\''")}'`
const ASKED = { 'workflow.context@1': 'target', 'workflow.plan@1': 'target', 'workflow.operation@1': 'operation' }
/**
 * A query for a terminal, or null if it cannot be told. It only reads, and the panel does not run it. The base folders go with it unless they
 * are known to be the usual ones: with others, sawe would read another journal and say nothing.
 */
export function command(name, value, { profile, folders } = {}) {
  if (!Object.hasOwn(ASKED, name) || !folders) return null
  const given = [value, profile, folders.config, folders.state]
  if (given.some((one) => typeof one !== 'string' || !one || CONTROL.test(one))) return null
  const places = [['XDG_CONFIG_HOME', 'config'], ['XDG_STATE_HOME', 'state']].filter(([, one]) => folders.usual?.[one] !== true).map(([variable, one]) => `${variable}=${quoted(folders[one])} `)
  return `${places.join('')}sawe --profile ${quoted(profile)} --consumer coordinator ${name} ${quoted(JSON.stringify({ [ASKED[name]]: value }))} </dev/null`
}
