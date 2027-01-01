// The client of `sawe`: one query per process, with a list of arguments and no shell. Nothing here knows Orca.
import { spawn } from 'node:child_process'
import { accessSync, constants, existsSync, realpathSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, dirname, isAbsolute, join } from 'node:path'

export const CONSUMER = 'panel'
export const DIAGNOSE = 'host.diagnose@1' // the only one that needs no profile, and it is never given one
export const DESCRIBE = 'reflect.describe@1', CONTEXT = 'workflow.context@1' // the first one is asked only about the second
// Queries only. What records is not here, and the option that lets something be recorded is never passed.
export const QUERIES = Object.freeze([
  DIAGNOSE,
  DESCRIBE, 'host.whoami@1', 'host.doctor@1', CONTEXT, 'workflow.status@1', 'workflow.operation@1', 'workflow.plan@1'])
export const LIMITS = Object.freeze({ timeoutMs: 110_000, bytes: 900 * 1024 }) // Orca waits up to 120 s and takes up to 1 MiB
const USUAL = ['/opt/homebrew/bin', '/usr/local/bin', '~/.local/bin'] // the last one: where the installer of sawe links it if it cannot use the others
const PROFILE = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/
// They are of Orca's own process, and change how other programs start.
const NOT_OURS = ['ELECTRON_RUN_AS_NODE', 'BUN_BE_BUN', 'BUN_OPTIONS']

export class Invalid extends Error {
  code = 'invalid_params'
}

const home = (path) => (path === '~' || path.startsWith('~/') ? join(homedir(), path.slice(1)) : path)

function runs(path) {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** Where a path leads. It may have gone away since it was looked at, and that is not an error of whoever reads. */
function real(path) {
  try {
    return realpathSync(path)
  } catch {
    return path
  }
}

/**
 * The program, or null, and the PATH that it is given. A relative folder is ignored: it would be of whoever calls. `place` is for a person
 * to read: the path of the settings, the folders that were looked at, and the installations that are not the one in use. Nothing is run to know it.
 */
export function locate({ sawe = '', folders = '' } = {}, env = process.env) {
  const given = folders.split(delimiter).map((one) => home(one.trim()))
  const all = (first = []) => [...new Set([...first, ...given, ...(env.PATH ?? '').split(delimiter), ...USUAL.map(home)])].filter((one) => isAbsolute(one))
  const told = home(sawe.trim())
  const searched = all(), found = searched.map((one) => join(one, 'sawe')).filter(runs)
  const program = told ? (isAbsolute(told) && runs(told) ? told : null) : (found[0] ?? null)
  const seen = new Set(program ? [real(program)] : [])
  const others = found.filter((one) => !seen.has(real(one)) && seen.add(real(one)))
  return { program, path: all(program ? [dirname(program)] : []).join(delimiter), place: { program, given: told, searched, others } }
}

/**
 * The base folders of configuration and state, always told to sawe: Orca does not pass them on, and sawe would silently read another journal.
 * Null if one is relative, because sawe would read it from wherever it was started. It is a preference that is wrong, and not a request.
 */
export function bases({ config = '', state = '' } = {}) {
  const one = (given, usual) => {
    const path = home(given.trim() || usual)
    return isAbsolute(path) ? path : null
  }
  const found = { config: one(config, '~/.config'), state: one(state, '~/.local/state') }
  return found.config && found.state ? found : null
}

/** Which of them are the usual ones: a command for a terminal tells the others. */
export const usual = (folders) => ({ config: folders.config === home('~/.config'), state: folders.state === home('~/.local/state') })

/**
 * Where `gh`, which sawe runs, finds its login. It would follow the base folder of configuration, and if nobody logged in there it
 * would find none, although the person is logged in at the usual place. Only whether the file is there is asked; it is never read.
 */
export function login(config, env = process.env) {
  if (env.GH_CONFIG_DIR || existsSync(join(config, 'gh', 'hosts.yml'))) return {}
  return { GH_CONFIG_DIR: join(home('~/.config'), 'gh') }
}

/** Which tools that PATH has. */
export const tools = (path) => Object.fromEntries(['opa', 'gh', 'orca'].map((name) => [name, path.split(delimiter).some((one) => runs(join(one, name)))]))

export function checkProfile(profile) {
  if (typeof profile !== 'string' || profile.length > 128 || !PROFILE.test(profile)) throw new Invalid('invalid profile')
  return profile
}

export function checkTarget(target) {
  // The form of a target is of the domain. Only what is no name is refused here.
  if (typeof target !== 'string' || target.length > 256 || !target.trim() || /[\u0000-\u001f\u007f]/.test(target)) throw new Invalid('invalid target')
  return target.trim()
}

/** The answer, if the output is one of the contract to this query. A usage error is JSON too, and is not one. */
function contract(name, text) {
  try {
    const told = JSON.parse(text)
    if (told?.protocol !== 1 || told.capability !== name || typeof told.status !== 'string') return null
    return told.status === 'ok' && (typeof told.result !== 'object' || told.result === null) ? null : told
  } catch {
    return null
  }
}

/**
 * Asks one query. It always resolves with `{ kind, ms }`: `answer`, with `answer` and `exit`, also when sawe refuses or fails;
 * `cancelled`; `misconfigured`, if `folders` is null; `absent`, if there is no program; `timeout`; and `foreign`, if the output is not of the contract or is too long.
 */
export function ask({ program, path, folders, profile, name, value = {}, env = process.env, timeoutMs = LIMITS.timeoutMs, bytes = LIMITS.bytes, signal }) {
  if (!QUERIES.includes(name)) throw new Invalid('unknown query')
  if (name === DIAGNOSE && profile !== undefined) throw new Invalid('this query takes no profile')
  if (name === DESCRIBE && JSON.stringify(value) !== JSON.stringify({ capability: CONTEXT })) throw new Invalid('this query is only about the context')
  const args = [...(name === DIAGNOSE ? [] : ['--profile', checkProfile(profile)]), '--consumer', CONSUMER, name, JSON.stringify(value)]
  const began = Date.now()
  return new Promise((resolve) => {
    let child, timer, size = 0, ended = false
    const chunks = []
    const kill = () => {
      try {
        process.kill(-child.pid, 'SIGKILL') // the group: sawe may be waiting for gh or orca
      } catch {
        child?.kill('SIGKILL')
      }
    }
    const done = (kind, more = {}) => {
      if (ended) return
      ended = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
      resolve({ kind, ms: Date.now() - began, ...more })
    }
    const stop = (kind) => {
      if (ended) return
      kill()
      done(kind)
    }
    const cancel = () => stop('cancelled')
    // What was cancelled is of nobody any more, whatever else is wrong.
    if (signal?.aborted) return done('cancelled')
    if (!folders) return done('misconfigured')
    if (!program) return done('absent')
    const { ...given } = env
    for (const one of NOT_OURS) delete given[one]
    Object.assign(given, { PATH: path, XDG_CONFIG_HOME: folders.config, XDG_STATE_HOME: folders.state }, login(folders.config, given))
    try {
      child = spawn(program, args, { env: given, stdio: ['ignore', 'pipe', 'ignore'], detached: true })
    } catch {
      return done('absent')
    }
    child.on('error', () => done('absent'))
    child.stdout?.on('data', (chunk) => {
      size += chunk.length
      if (size > bytes) stop('foreign')
      else chunks.push(chunk)
    })
    child.on('close', (exit) => {
      const answer = contract(name, Buffer.concat(chunks).toString('utf8'))
      done(answer ? 'answer' : 'foreign', answer ? { answer, exit } : { exit })
    })
    timer = setTimeout(() => stop('timeout'), timeoutMs)
    signal?.addEventListener('abort', cancel, { once: true })
  })
}
