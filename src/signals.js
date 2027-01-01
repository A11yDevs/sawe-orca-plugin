// When the panel asks: after a signal, and never in an interval. It knows neither the page nor Orca, and lives in the page: closed, it asks nothing.
import { due, RECENT_MS } from './flow.js'

export const MOST = Object.freeze({ quietMs: 2000, signalsMs: 10_000, queries: 2 })

const SLOT_MS = 120_000 // no query takes longer: after it, one that waits asks again even if nobody told it to

/** The worker answers two queries at a time, for all the panels, and one for each work. Whoever is left out waits until it says `free`. */
export function inTurns(request) {
  let freed = 0, over = false
  const waiters = new Set()
  const inTurn = async (name, input, gone = () => false) => {
    for (;;) {
      if (over || gone()) return { kind: 'cancelled' }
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
    // `signal`: nobody asked for it, and another panel may have read the same meanwhile. `gone()`: what did not begin yet is given up.
    asker: ({ epoch, generation, context, last }, signal = false, gone) => (read, more = {}) => (read === 'options' ? inTurn('options', { epoch, generation })
      : inTurn('ask', { epoch, generation, context, read, ...(signal ? { seen: last?.at ?? null } : {}), ...more }, gone)),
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
  return Object.assign((key, run) => new Promise((resolve, reject) => {
    waiting.push({ key, run, resolve, reject })
    next()
  }), {
    /** Whoever still waits does not begin: it gets `DROPPED`. */
    drop() { for (const one of waiting.splice(0)) one.resolve(DROPPED) },
  })
}
const DROPPED = Symbol('dropped')

/**
 * `inSight(key)` is `{ key, context, last, retry }` of that work, or null if it is not in sight; without a key, of the only one in sight, or null if
 * there is a list. `look()` brings it up to date; `read(one, signal)` asks about it, never rejects, and gives what is to be done once the next one
 * may begin: if that has `cut`, another panel interrupted it, and it goes back to the line once. `changed()` is told when something begins, ends or is set for later. What waits, waits for one work, and says nothing of another.
 */
export function watch({ inSight, look, read, changed = () => {} }) {
  const going = new Map() // what is being read, by its key
  const owed = new Set() // a signal came while it was being read: it is read once more, however new the last reading is
  const stopped = new Map() // when an agent stopped, by the key of its work, until a reading that began later and served
  const waits = new Map() // by key: `quiet`, until the signals stop coming, since `first`; `later`, until it may be read, and `again`, when a failure says so
  const cut = new Set() // what was interrupted twice, until it is read again
  const inLine = line(MOST.queries, (key) => key === inSight()?.key)
  let over = false, halts = 0

  const sight = (key) => {
    const one = inSight(key)
    return one && (key === undefined || one.key === key) ? one : null
  }
  const notLater = (key) => {
    const one = waits.get(key)
    if (!one) return
    clearTimeout(one.later)
    const told = one.again != null
    one.later = one.again = null
    if (told) changed()
  }
  const notSoon = (key) => {
    const one = waits.get(key)
    if (!one) return
    clearTimeout(one.quiet)
    one.quiet = one.first = null
  }
  const wait = (key, more) => waits.set(key, Object.assign(waits.get(key) ?? {}, more))
  const leave = () => {
    for (const key of [...waits.keys()]) {
      notSoon(key)
      notLater(key)
      waits.delete(key)
    }
  }

  /** One thing at a time for each place, whatever it is. False if there is one, or if it was given up before it began. */
  async function begin(key, mine, run) {
    if (going.has(key)) return false
    going.set(key, mine)
    if (mine.reading) { // it answers the signals of before. What is asked for apart does not
      notSoon(key)
      notLater(key)
      if (waits.has(key)) wait(key, { must: false })
      cut.delete(key)
    }
    changed()
    const before = halts
    let after
    try {
      after = await inLine(key, run)
    } finally {
      going.delete(key)
      if (mine.reading && mine.again) owed.add(key)
      changed()
    }
    if (after === DROPPED) return false
    if (!over) await after?.()
    const now = sight(key)
    if (after?.cut && now && !over && halts === before) {
      if (!mine.back) {
        owed.delete(key) // it begins after the signals of before, and answers them
        return begin(key, { ...mine, back: true, again: false }, run)
      }
      cut.add(key)
      changed()
    }
    if (!now || waits.get(key)?.quiet != null) return true
    // What answers an agent is a reading. Without one, and with no failure that says when to try, trying at once would never end.
    const moved = now.last?.at !== mine.last || (now.retry ?? null) !== mine.retry
    if (mine.again || (stopped.has(key) && (moved || !mine.reading))) await settle(key)
    return true
  }

  /** Reads what is in sight now. */
  async function ask(signal = false, of) {
    const one = sight(of)
    if (!one) return false
    const { key } = one
    // One that is itself the second leaves no third: signals that never stop would make it read without end.
    const mine = { reading: true, second: signal && owed.has(key), again: false, last: one.last?.at, retry: one.retry ?? null }
    if (!going.has(key)) owed.delete(key)
    return begin(key, mine, () => read(sight(key) ?? one, signal))
  }

  /** `must`: also if the last reading is recent, as when a later one failed. The end of its wait is still waited for. */
  async function settle(of, must = false) {
    const key = of ?? sight()?.key
    notSoon(key)
    notLater(key)
    if (over) return
    if (must) wait(key, { must })
    const before = halts
    await look()
    if (halts !== before) return // the person stopped it meanwhile
    const one = sight(of)
    if (over || !one?.context || waits.get(one.key)?.quiet != null) return // another place is a signal of its own
    const under = going.get(one.key)
    if (under) {
      under.again ||= !under.reading // an operation that was opened meanwhile does not answer the signal: it is looked at after
      return
    }
    const read = one.last ? Date.parse(one.last.at) : 0, retry = Date.parse(one.retry ?? '') || 0
    if (one.last && isAfter(one.last, stopped.get(one.key))) stopped.delete(one.key) // it was read since, by whatever panel
    const now = Date.now(), needs = owed.has(one.key) || waits.get(one.key)?.must || due(one.last, now)
    if (!needs && !stopped.has(one.key)) return
    // An agent stops just when something changed: its signal is not lost, and waits until the reading is no longer recent.
    const until = Math.max(retry, needs ? 0 : read + RECENT_MS + 1)
    if (until <= now) return ask(true, one.key)
    notLater(one.key)
    wait(one.key, { again: until === retry ? one.retry : null, later: setTimeout(settle, until - now, one.key) })
    changed()
  }

  return {
    ask,
    /** What the person asks for apart, in the place in sight: an operation, the diagnosis. */
    hold: (run) => begin(sight().key, { reading: false, second: false, again: false }, run),
    /**
     * Something may have changed in what is in sight, or in one work of the list. Signals in a row are one. `agent`: one of its agents stopped, and
     * that is not lost, also if the reading fails or if nobody sees that work now.
     */
    signal(agent = false, of) {
      if (over) return
      const key = of ?? sight()?.key, mine = going.get(key)
      if (key === undefined) return
      if (mine && !mine.second) mine.again = true
      if (agent) stopped.set(key, Date.now())
      if (!sight(key)) return
      const first = waits.get(key)?.first ?? Date.now()
      clearTimeout(waits.get(key)?.quiet)
      wait(key, { first, quiet: setTimeout(settle, Math.max(0, Math.min(MOST.quietMs, first + MOST.signalsMs - Date.now())), key) })
    },
    settle,
    reading: (key) => going.has(key),
    /** Whether an agent of that work stopped, and no reading has answered it. */
    asked: (key) => stopped.has(key) || owed.has(key),
    /** Whether it was interrupted, and once more when it was tried again. */
    cut: (key) => cut.has(key),
    later: (key = sight()?.key) => waits.get(key)?.again ?? null,
    /** Another place is in sight: what waits is of the one before. */
    leave,
    /** The list is left, or the person stopped it: what waits is given up, and what did not begin does not. */
    halt() {
      halts += 1
      leave()
      inLine.drop()
    },
    /** The panel closed: nothing that waits is asked. */
    stop() {
      over = true
      leave()
      inLine.drop()
    },
  }
}
