import { z } from 'zod'
import { config } from '../config.ts'
import { readMap } from '../services/map.ts'
import { AppError } from '../lib/errors.ts'
import { isProject, projectRoot } from '../services/project.ts'
import { latestVersion, recordCall } from '../services/prompts.ts'
import { current, inProject, isOpen, notify, sync } from '../services/workspace.ts'
import { contextActions } from './context.ts'
import type { Action } from './define.ts'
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
    const before = isOpen() ? latestVersion(current()) : null
    const said = parsed as Record<string, unknown>
    // Looked up before the call too: a removed step is gone after it.
    const step = (id: unknown) =>
      isOpen() && name.endsWith('_interaction') ? readMap(current()).interactions.find((i) => i.id === id) : undefined
    const removed = step(said.id)
    const result = run()
    if (isOpen()) {
      if (!READS.test(name)) sync(name === 'restore_version' ? 'restore' : 'mcp')
      const root = current()
      // A project made by this very call starts from where it is now.
      const since = before ?? Math.max(0, latestVersion(root) - 1)
      const about = removed ?? step((result as { interaction?: { id: string } } | undefined)?.interaction?.id)
      const target = ['file', 'screen', 'name', 'element', 'id'].map((k) => said[k]).find((v) => typeof v === 'string')
      const what = about
        ? { target: about.id, label: `${about.from}：${about.description || about.elementText || about.trigger}` }
        : { target: target as string | undefined }
      recordCall(root, { prompt, replyingTo: replyingTo.trim() }, name, what, since)
    }
    return result
  })
}

/** Runs one action for the app or an agent, then records what it changed. */
export function runAction(name: string, args: unknown, source: 'app' | 'mcp'): unknown {
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined
  if (!action || (source === 'mcp' && !action.mcp)) throw new AppError('unknownAction', {}, 404)
  const parsed = action.input.safeParse(args ?? {})
  if (!parsed.success) throw new AppError('invalidInput', { detail: z.prettifyError(parsed.error) })
  const run = () => action.run(parsed.data as never, source)
  const result = source === 'mcp' ? runForAgent(name, args, parsed.data, run) : run()
  if (source === 'app' && isOpen()) sync(name === 'restore_version' ? 'restore' : source)
  // The design system can change with no project open.
  notify()
  return result ?? null
}
