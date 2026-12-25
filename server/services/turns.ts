import { randomBytes } from 'node:crypto'
import { AppError } from '../lib/errors.ts'

/**
 * An agent writes the message it works for once: the call that carries it is answered with a short
 * turn id, which later calls pass instead. A call is never matched to a message any other way:
 * several agents may work at once. Kept in memory: after a restart the message is sent again.
 */
interface Message {
  prompt: string
  replyingTo: string
}

const KEPT = 500
const turns = new Map<string, Message>()

const said = (value: unknown): value is string => typeof value === 'string' && !!value.trim()

/** The turn of the message these arguments carry, if they carry one. */
export function turnOf(args: unknown): string | undefined {
  const { prompt, replyingTo } = (args ?? {}) as Record<string, unknown>
  if (!said(prompt) || typeof replyingTo !== 'string') return undefined
  const found = [...turns].find(([, m]) => m.prompt === prompt && m.replyingTo === replyingTo)
  // Random, so that an id from before a restart never names another message.
  const id = found?.[0] ?? randomBytes(4).toString('hex')
  turns.delete(id)
  turns.set(id, { prompt, replyingTo })
  if (turns.size > KEPT) turns.delete(turns.keys().next().value!)
  return id
}

/** The arguments with the message of their turn filled in, when they carry none themselves. */
export function withMessage(args: unknown): unknown {
  const given = (args ?? {}) as Record<string, unknown>
  if (said(given.prompt) || !said(given.turn)) return args
  const message = turns.get(given.turn)
  if (!message) throw new AppError('unknownTurn', { turn: given.turn.slice(0, 40) })
  return { ...given, ...message }
}
