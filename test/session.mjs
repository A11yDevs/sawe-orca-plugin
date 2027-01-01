// A panel with no page: what src/panel.js does to ask, over the real worker and a `sawe` that writes down what it is asked. The clock is the one of the test.
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mock } from 'node:test'
import { keyOf, situation } from '../src/flow.js'
import { all, toRead } from '../src/list.js'
import { inTurns, watch } from '../src/signals.js'

const START = Date.parse('2026-01-01T12:00:00Z')
const breath = () => new Promise(setImmediate)

/** `hold(name)`, `fail(name)`: until they are taken away, the queries of that work, as in A1, wait or are refused. */
export function machine() {
  const folder = mkdtempSync(join(tmpdir(), 'sawe-panel-')), program = join(folder, 'sawe'), at = (name) => join(folder, name)
  // "$2" is the profile, "$5" the query and "$6" its value: A/B#1 is the work 1.
  writeFileSync(program, `#!/bin/sh
cd '${folder}'
work=$(printf '%s' "$6" | sed -n 's/.*#\\([0-9]*\\)".*/\\1/p')
echo "start $2 $5 $work" >> log
while [ "$work" ] && [ -e "hold-$work" ] && [ ! -e gone ]; do sleep 0.01; done
echo "end $2 $5 $work" >> log
case "$5" in
  host.whoami@1) result='{"recognized":true}' ;;
  workflow.status@1) result='{"pending":[]}' ;;
  *) result="{\\"now\\":{\\"next_kind\\":\\"action\\"},\\"sources\\":{},\\"asked\\":$6,\\"profile\\":\\"$2\\",\\"state\\":\\"$XDG_STATE_HOME\\"}" ;;
esac
if [ "$work" ] && [ -e "part-$work" ]; then result='{"now":{"next_kind":"action"},"sources":{"orca":{"status":"unavailable"}}}'; fi
if [ "$work" ] && [ -e "fail-$work" ]; then printf '{"protocol":1,"capability":"%s","status":"error","error":{"code":"REQUEST_FAILED"}}' "$5"
else printf '{"protocol":1,"capability":"%s","status":"ok","result":%s}' "$5" "$result"; fi
`)
  chmodSync(program, 0o755)
  const log = () => (existsSync(at('log')) ? readFileSync(at('log'), 'utf8').trimEnd().split('\n') : [])
  return {
    program, folder,
    put: (name) => writeFileSync(at(name), ''), take: (name) => rmSync(at(name), { force: true }),
    /** The contexts that were asked, as `demo 1`. */
    asked: () => log().filter((one) => one.startsWith('start') && one.includes('workflow.context@1')).map((one) => one.replace(/start (\S+) \S+ (\S+)/, '$1 $2')),
    log,
    /** The most processes that there were at a time. */
    most: () => log().reduce(([now, most], one) => (one.startsWith('start') ? [now + 1, Math.max(most, now + 1)] : [now - 1, most]), [0, 0])[1],
    clear: () => rmSync(at('log'), { force: true }),
    end: () => { writeFileSync(at('gone'), ''); rmSync(folder, { recursive: true, force: true }) },
  }
}

/** The time stands still until `pass`. What is not the clock, as the processes, goes on. */
export const clock = {
  start: () => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: START }),
  stop: () => {
    for (const close of open.splice(0)) close()
    mock.timers.reset()
  },
}
const open = [] // the panels of this test
let pending = 0 // of all of them

/** `lasts`: how long the page waits for each context, in the time of the test. */
export function panel(orca, { lasts = 0, changed = () => {} } = {}) {
  const closing = new AbortController()
  let view = null, closed = false, list = null, round = { over: false } // with a list, no workspace is in sight
  const mine = { shown: [], request: null }
  const request = async (name, input) => {
    pending += 1
    try {
      const found = structuredClone(await orca[name](structuredClone(input), { signal: closing.signal }))
      if (lasts && input.read === 'context') {
        pending -= 1 // only the clock is waited for
        await new Promise((resolve) => setTimeout(resolve, lasts))
        pending += 1
      }
      return found
    } finally {
      pending -= 1
    }
  }
  const turns = inTurns(request)
  const take = (next) => {
    const another = !view || next.epoch !== view.epoch || next.generation > view.generation
    if (view && keyOf(view) !== keyOf(next)) watching.leave()
    view = next
    if (another && view.context) watching.signal()
  }
  const keyOfWork = (one) => keyOf({ epoch: list.epoch, context: one.context })
  const ofList = (one) => ({ ...list, workspace: true, remote: false, association: { profile: one.profile, target: one.target }, context: one.context, last: one.last })
  const inSight = (key) => {
    if (!list) return view && { key: keyOf(view), context: view.context, last: view.last, retry: view.retry, view }
    const one = key !== undefined && list.works.find((other) => keyOfWork(other) === key)
    return one ? { key, context: one.context, last: one.last, retry: one.retry, view: ofList(one) } : null
  }
  const halt = () => { round.over = true; round = { over: false }; watching.halt() }
  const look = async () => {
    if (list) {
      const next = await request('followed', {})
      if (!closed && list) list = next
      return
    }
    const next = await request('view', {}); if (!closed && !list) take(next)
  }
  const watching = watch({
    changed: () => changed(watching),
    inSight, look,
    read: async ({ view: of }, signal) => {
      const mineOf = list && round
      const query = turns.asker(of, signal, mineOf ? () => mineOf.over : undefined)
      let cut = false
      const found = await situation(of, async (...given) => {
        const answer = await query(...given)
        cut ||= answer.kind === 'stale'
        return answer
      }, { brief: Boolean(list) }).catch((error) => ({ id: error.message }))
      if (!closed) mine.shown.push(found)
      return Object.assign(() => look(), { cut: cut && Boolean(list) })
    } })
  const heard = async (name, value) => {
    if (closed) return
    if (name === 'free') return turns.free()
    if (name === 'seen') return look()
    if (value.epoch !== (list ?? view)?.epoch) await look()
    watching.signal(true, keyOf(value))
  }
  const before = orca.heard
  orca.heard = (...told) => { before?.(...told); heard(...told) }
  const close = () => { closed = true; watching.stop(); turns.stop(); closing.abort() }
  open.push(close)
  return Object.assign(mine, {
    watching, look, request,
    view: () => view,
    open: async () => take(await request('view', { opening: true })),
    go: async (workspace) => { orca.focused = workspace; await look() },
    close, halt, keyOfWork,
    list: () => list,
    /** Puts the works of these workspaces in the list. */
    async follow(...workspaces) {
      const found = []
      for (const one of workspaces) {
        orca.focused = one
        const { epoch, context } = await request('view', {})
        found.push((await request('follow', { epoch, context, on: true })).kind)
      }
      return found
    },
    /** The list in sight: it reads what `toRead` says, and with `press`, all of them. It ends when the reading does. */
    async openList(press = false) {
      if (!list) watching.leave()
      list ??= { works: [] }
      await look()
      round = { over: false }
      const works = press ? all(list.works) : toRead(list.works, (one) => watching.asked(keyOfWork(one)))
      await Promise.all(works.map((one) => (press ? watching.ask(false, keyOfWork(one)) : watching.settle(keyOfWork(one), one.wrong !== null))))
    },
    /** Back to the workspace. */
    async leaveList() {
      halt()
      list = null
      view = null
      await look()
    },
    /** Until nothing but the clock is waited for. */
    async rest() {
      for (let still = 0; still < 25; still = pending ? 0 : still + 1) await breath()
    },
    async until(what) {
      for (const since = performance.now(); !what(); await breath()) if (performance.now() - since > 10_000) throw new Error(`never: ${what}`)
    },
    /** That time goes by, in steps, and everything that it lets go ends before the next step. */
    async pass(ms, step = 1000) {
      for (let left = ms; left > 0; left -= step) {
        mock.timers.tick(Math.min(step, left))
        await mine.rest()
      }
    },
  })
}
