// When the panel asks: after a signal, and never in an interval. It knows neither the page nor Orca, and lives in the page: closed, it asks nothing.
import { due, RECENT_MS } from './flow.js'

export const MOST = Object.freeze({ quietMs: 2000, signalsMs: 10_000, queries: 2 })

const SLOT_MS = 120_000 // no query takes longer: after it, one that waits asks again even if nobody told it to

/** The worker answers two queries at a time, for all the panels, and one for each work. Whoever is left out waits until it says `free`. */
export function inTurns(request) {
  let freed = 0, over = false
  const waiters = new Set()
  const inTurn = async (name, input) => {
    for (;;) {
      if (over) return { kind: 'cancelled' }
      const before = freed, found = await request(name, input)
      if (!['busy', 'full'].includes(found.kind)) return found
      if (freed !== before) continue // it was told before the answer came
      await new Promise((resolve) => {
        const timer = setTimeout(run, SLOT_MS)
        function run() {
          clearTimeout(timer)
          waiters.delete(run)
          resolve()
        }
        waiters.add(run)
      })
    }
  }
  const free = () => {
    freed += 1
    for (const run of [...waiters]) run()
  }
  return {
    free,
    /** The panel closed: whoever waits for its turn gives it up. */
    stop() {
      over = true
      free()
    },
    // Always of the view that began it: a situation that goes on after the place changed must not ask in the name of the new one.
    // `signal`: nobody asked for it, and another panel may have read the same meanwhile.
    asker: ({ epoch, generation, context, last }, signal = false) => (read, more = {}) => (read === 'options' ? inTurn('options', { epoch, generation })
      : inTurn('ask', { epoch, generation, context, read, ...(signal ? { seen: last?.at ?? null } : {}), ...more })),
  }
}

/** Whether a reading answers an agent that stopped then. One that had already begun may not have what the agent left. */
const isAfter = (last, when) => Date.parse(last.began) > when

/** At most `most` at a time. Of those that wait, the one that `first` tells goes before, and then the one that came before. */
export function line(most, first = () => false) {
  const waiting = []
  let going = 0
  const next = async () => {
    if (going >= most || !waiting.length) return
    const [one] = waiting.splice(Math.max(0, waiting.findIndex((other) => first(other.key))), 1)
    going += 1
    try {
      one.resolve(await one.run())
    } catch (error) {
      one.reject(error)
    } finally {
      going -= 1
      next()
    }
  }
  return (key, run) => new Promise((resolve, reject) => {
    waiting.push({ key, run, resolve, reject })
    next()
  })
}

/**
 * `inSight()` is `{ key, context, last, retry }`, or null; `look()` brings it up to date; `read(one, signal)` asks about it, never rejects, and gives
 * what is to be done once the next one may begin; `changed()` is told when something begins, ends or is set for later.
 */
export function watch({ inSight, look, read, changed = () => {} }) {
  const going = new Map() // what is being read, by its key
  const owed = new Set() // a signal came while it was being read: it is read once more, however new the last reading is
  const stopped = new Map() // when an agent stopped, by the key of its work, until a reading that began later and served
  const inLine = line(MOST.queries, (key) => key === inSight()?.key)
  let quiet = null, first = null, later = null, again = null, over = false // `again`: when the signal that waits will be attended to

  const notLater = () => {
    clearTimeout(later)
    later = null
    if (again === null) return
    again = null
    changed()
  }
  const notSoon = () => {
    clearTimeout(quiet)
    quiet = first = null
  }

  /** One thing at a time for each place, whatever it is. False if there is one: then nothing else begins. */
  async function begin(key, mine, run) {
    if (going.has(key)) return false
    going.set(key, mine)
    if (mine.reading) { // it answers the signals of before. What is asked for apart does not
      notSoon()
      notLater()
    }
    changed()
    let after
    try {
      after = await inLine(key, run)
    } finally {
      going.delete(key)
      if (mine.reading && mine.again) owed.add(key)
      changed()
    }
    if (!over) await after?.()
    const now = inSight()
    if (now?.key !== key || quiet !== null) return true
    // What answers an agent is a reading. Without one, and with no failure that says when to try, trying at once would never end.
    const moved = now.last?.at !== mine.last || (now.retry ?? null) !== mine.retry
    if (mine.again || (stopped.has(key) && (moved || !mine.reading))) await settle()
    return true
  }

  /** Reads what is in sight now. */
  function ask(signal = false) {
    const one = inSight(), { key } = one
    // One that is itself the second leaves no third: signals that never stop would make it read without end.
    const mine = { reading: true, second: signal && owed.has(key), again: false, last: one.last?.at, retry: one.retry ?? null }
    if (!going.has(key)) {
      owed.delete(key)
    }
    return begin(key, mine, () => read(one, signal))
  }

  async function settle() {
    notSoon()
    notLater()
    if (over) return
    await look()
    const one = inSight()
    if (over || quiet !== null || !one?.context) return // another place is a signal of its own
    const under = going.get(one.key)
    if (under) {
      under.again ||= !under.reading // an operation that was opened meanwhile does not answer the signal: it is looked at after
      return
    }
    const read = one.last ? Date.parse(one.last.at) : 0, retry = Date.parse(one.retry ?? '') || 0
    if (one.last && isAfter(one.last, stopped.get(one.key))) stopped.delete(one.key) // it was read since, by whatever panel
    const now = Date.now(), must = owed.has(one.key) || due(one.last, now)
    if (!must && !stopped.has(one.key)) return
    // An agent stops just when something changed: its signal is not lost, and waits until the reading is no longer recent.
    const until = Math.max(retry, must ? 0 : read + RECENT_MS + 1)
    if (until <= now) return ask(true)
    notLater()
    again = until === retry ? one.retry : null
    later = setTimeout(settle, until - now)
    changed()
  }

  return {
    ask,
    /** What the person asks for apart, in the place in sight: an operation, the diagnosis. */
    hold: (run) => begin(inSight().key, { reading: false, second: false, again: false }, run),
    /** Something may have changed in what is in sight. Signals in a row are one. `agent`: one of its agents stopped, and that is not lost, also if the reading fails. */
    signal(agent = false) {
      if (over) return
      const key = inSight()?.key, mine = going.get(key)
      if (mine && !mine.second) mine.again = true
      if (agent) stopped.set(key, Date.now())
      first ??= Date.now()
      clearTimeout(quiet)
      quiet = setTimeout(settle, Math.max(0, Math.min(MOST.quietMs, first + MOST.signalsMs - Date.now())))
    },
    settle,
    reading: (key) => going.has(key),
    later: () => again,
    /** Another place is in sight: what waits is of the one before. */
    leave() {
      notSoon()
      notLater()
    },
    /** The panel closed: nothing that waits is asked. */
    stop() {
      over = true
      notSoon()
      notLater()
    },
  }
}
