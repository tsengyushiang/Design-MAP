import { z } from 'zod'
import { AppError } from '../lib/errors.ts'
import { isOpen, notify, sync } from '../services/workspace.ts'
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
}

/** Runs one action for the app or an agent, then records what it changed. */
export function runAction(name: string, args: unknown, source: 'app' | 'mcp'): unknown {
  const action = Object.hasOwn(actions, name) ? actions[name] : undefined
  if (!action || (source === 'mcp' && !action.mcp)) throw new AppError('unknownAction', {}, 404)
  const parsed = action.input.safeParse(args ?? {})
  if (!parsed.success) throw new AppError('invalidInput', { detail: z.prettifyError(parsed.error) })
  const result = action.run(parsed.data as never, source)
  if (isOpen()) sync(name === 'restore_version' ? 'restore' : source)
  // The design system can change with no project open.
  notify()
  return result ?? null
}
