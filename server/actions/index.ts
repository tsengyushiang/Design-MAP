import { z } from 'zod'
import { config } from '../config.ts'
import { readMap } from '../services/map.ts'
import { AppError } from '../lib/errors.ts'
import { isProject, projectRoot } from '../services/project.ts'
import { recordCall, recordFailure } from '../services/prompts.ts'
import { guarded } from '../services/seen.ts'
import { changedSince, snapshot } from '../services/snapshot.ts'
import { withMessage } from '../services/turns.ts'
import { current, inProject, isOpen, notify, sync } from '../services/workspace.ts'
import { contextActions } from './context.ts'
import { define, type Action } from './define.ts'
import { designActions } from './design.ts'
import { systemActions } from './system.ts'
import { projectActions } from './project.ts'
import { reviewActions } from './review.ts'

export const actions: Record<string, Action> = {
  ...projectActions,
  ...designActions,
  ...systemActions,
  ...reviewActions,
  ...contextActions,
  // For the charts, which show the tools nobody called too. A call that only lists the projects
  // belongs to none, so it is never recorded and cannot be counted.
  list_tool_names: define('The tools agents can call, of those that are recorded', {}, () =>
    Object.keys(actions).filter((name) => actions[name].mcp && name !== 'list_projects'),
  ),
}

/** Tools that change nothing. */
const READS = /^(list_|get_|read_|check_)/

/** Tools that name the project themselves. All others get a `project` argument from agents. */
const NAMED: Record<string, string> = { create_project: 'path', import_project: 'project' }
/** What can be done with a project that is not there yet. */
const BEFORE_IT_EXISTS = /^(create_project|import_project|get_context)$/

/** The argument of a tool that says which project it is for, if it needs one. */
export const projectArgument = (name: string) => (name === 'list_projects' ? null : (NAMED[name] ?? 'project'))

/** Runs a call of an agent on the project it names, and records it under the message it came from. */
function runForAgent(name: string, args: unknown, parsed: object, run: () => unknown): unknown {
  const given = (args ?? {}) as Record<string, unknown>
  const { prompt, replyingTo } = given
  if (typeof prompt !== 'string' || !prompt.trim()) throw new AppError('promptNeeded')
  // Asked for on every call, empty or not, so that an agent has to think of it.
  if (typeof replyingTo !== 'string') throw new AppError('replyNeeded')
  const argument = projectArgument(name)
  const value = argument ? given[argument] : undefined
  if (argument && (typeof value !== 'string' || !value)) throw new AppError('projectNeeded', { argument })
  const dir = argument ? projectRoot(config.dataDir, value as string) : null
  const exists = !!dir && isProject(dir)
  if (dir && !exists && !BEFORE_IT_EXISTS.test(name)) throw new AppError('noProject', { name: value as string }, 404)

  return inProject(exists ? dir : null, () => {
    const before = isOpen() ? snapshot(current()) : new Map<string, string>()
    const said = parsed as Record<string, unknown>
    // Looked up before the call too: a removed step is gone after it.
    const step = (id: unknown) =>
      isOpen() && name.endsWith('_interaction') ? readMap(current()).interactions.find((i) => i.id === id) : undefined
    const removed = step(said.id)
    const takeIn = () => void (isOpen() && !READS.test(name) && sync())
    let result: unknown
    if (isOpen()) {
      const message = JSON.stringify([prompt, replyingTo.trim()])
      result = guarded(message, current(), name, said, run, takeIn)
    } else {
      result = run()
      takeIn()
    }
    if (isOpen()) {
      const root = current()
      const about = removed ?? step((result as { interaction?: { id: string } } | undefined)?.interaction?.id)
      const target = ['file', 'screen', 'name', 'element', 'id'].map((k) => said[k]).find((v) => typeof v === 'string')
      // Both names, so that the app can follow what a person is looking at.
      const to = name === 'rename_screen' ? (said.to as string) : undefined
      const what = about
        ? { target: about.id, label: `${about.from}：${about.description || about.elementText || about.trigger}` }
        : { target: target as string | undefined, ...(to && { to, label: `${target as string} → ${to}` }) }
      recordCall(root, { prompt, replyingTo: replyingTo.trim() }, name, what, changedSince(before, root))
    }
    return result
  })
}

/**
 * Keeps a failed call with the project it named, or with the open one when it named none that
 * is there, so that people can see where their agent got stuck.
 */
function keepFailure(name: string, args: unknown, error: unknown) {
  // Every agent meets it once after a restart, and then sends its message again: nothing is stuck.
  if (error instanceof AppError && error.code === 'unknownTurn') return
  try {
    const argument = projectArgument(name)
    const value = argument ? (args as Record<string, unknown> | undefined)?.[argument] : undefined
    let root: string | null = null
    try {
      if (typeof value === 'string' && value) root = projectRoot(config.dataDir, value)
    } catch {
      // A name that cannot be a project.
    }
    if (!root || !isProject(root)) root = isOpen() ? current() : null
    if (!root) return
    const said = error instanceof Error ? error.message : String(error)
    // Errors other than ours can name folders of the server.
    recordFailure(root, args, name, error instanceof AppError ? said : said.replace(/'\/[^']*'/g, '…'))
    notify()
  } catch (failed) {
    console.error('Could not keep a failed call:', failed)
  }
}

/** Runs one action for the app or an agent, and keeps what an agent could not do. */
export function runAction(name: string, args: unknown, source: 'app' | 'mcp'): unknown {
  let given = args
  try {
    if (source === 'mcp') given = withMessage(args)
    return perform(name, given, source)
  } catch (error) {
    if (source === 'mcp') keepFailure(name, given, error)
    throw error
  }
}

/** Runs the action, then records what it changed. */
function perform(name: string, args: unknown, source: 'app' | 'mcp'): unknown {
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined
  if (!action || (source === 'mcp' && !action.mcp)) throw new AppError('unknownAction', {}, 404)
  const parsed = action.input.safeParse(args ?? {})
  if (!parsed.success) throw new AppError('invalidInput', { detail: z.prettifyError(parsed.error) })
  const run = () => action.run(parsed.data as never, source)
  const result = source === 'mcp' ? runForAgent(name, args, parsed.data, run) : run()
  if (source === 'app' && isOpen()) sync()
  // The design system can change with no project open.
  notify()
  return result ?? null
}
