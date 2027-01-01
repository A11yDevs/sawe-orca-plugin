// What a workspace without a work may be associated with: the works of the other workspaces, the pending ones of each profile, and the profiles.
// It knows neither Orca nor the page: `query(name, profile, timeoutMs)` is given. Nothing is chosen here, and nothing is guessed from a branch or a title.
import { checksOf, failure } from './flow.js'

export const MOST = Object.freeze({ profiles: 8, workspaces: 50, ms: 60_000 })

/** What is installed, and what each valid profile has pending, one at a time. What was not asked, or was refused, stays in the list and says so. */
export async function pending(query, now = Date.now) {
  const until = now() + MOST.ms
  const diagnosis = await query('host.diagnose@1', undefined, MOST.ms / 3)
  const names = [...new Set((checksOf(diagnosis) ?? []).filter((one) => one.ok === true && String(one.check).startsWith('profile:')).map((one) => one.check.slice('profile:'.length)))].sort()
  const profiles = names.map((profile) => ({ profile, asked: false, codes: [], targets: [] })), turns = profiles.slice(0, MOST.profiles)
  for (const [at, one] of turns.entries()) {
    // Each has its part of the time that is left: one that hangs does not take the turn of the others.
    const found = await query('workflow.status@1', one.profile, Math.max(1, Math.floor((until - now()) / (turns.length - at))))
    if (found.kind === 'cancelled') break
    const told = found.answer?.result?.pending, wrong = failure(found), list = Array.isArray(told) ? told.map((row) => row?.target) : []
    one.asked = true
    one.targets = wrong ? [] : [...new Set(list.filter((target) => typeof target === 'string' && target.trim()))]
    one.codes = wrong ? (wrong.codes.length ? wrong.codes : [wrong.id]) : Array.isArray(told) && list.every((target) => typeof target === 'string' && target.trim()) ? [] : ['E-04']
  }
  return { diagnosis, profiles }
}

/** In the order in which they are offered. A work is of one profile: the same one in two is two. Each is there once, where it first fits. */
export function offers(associated, profiles) {
  const found = new Map()
  const offer = (kind, profile, target, workspace) => {
    const key = JSON.stringify([profile, target])
    if (!found.has(key)) found.set(key, { kind, profile, target, workspaces: [] })
    if (workspace !== undefined) found.get(key).workspaces.push(workspace)
  }
  for (const one of associated) offer('associated', one.profile, one.target, one.workspace)
  for (const one of profiles) for (const target of one.targets) offer('pending', one.profile, target)
  // A file whose name is not one of a profile is told, and could never be associated.
  for (const one of profiles) if (!one.codes.includes('invalid_params')) offer('profile', one.profile, null)
  return [...found.values()]
}
