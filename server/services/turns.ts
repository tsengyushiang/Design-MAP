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
  used: number
  /** The agent said it was done: the same words sent again are a new message. */
  closed?: boolean
}

/** The same words within this time are the agent sending its message again while at work. */
export const RESENT = 10 * 60 * 1000

const KEPT = 500
const turns = new Map<string, Message>()

const said = (value: unknown): value is string => typeof value === 'string' && !!value.trim()

/** The turn of the message these arguments carry, if they carry one. */
export function turnOf(args: unknown): string | undefined {
  const { prompt, replyingTo } = (args ?? {}) as Record<string, unknown>
  if (!said(prompt) || typeof replyingTo !== 'string') return undefined
  const found = [...turns].find(
    ([, m]) => m.prompt === prompt && m.replyingTo === replyingTo && !m.closed && Date.now() - m.used < RESENT,
  )
  // Random, so that an id from before a restart never names another message.
  const id = found?.[0] ?? randomBytes(4).toString('hex')
  turns.delete(id)
  turns.set(id, { prompt, replyingTo, used: Date.now() })
  if (turns.size > KEPT) turns.delete(turns.keys().next().value!)
  return id
}

/** The arguments with the message of their turn filled in, when they carry none themselves. */
export function withMessage(args: unknown): unknown {
  const given = (args ?? {}) as Record<string, unknown>
  if (said(given.prompt) || !said(given.turn)) return args
  const message = turns.get(given.turn)
  if (!message) throw new AppError('unknownTurn', { turn: given.turn.slice(0, 40) })
  message.used = Date.now()
  return { ...given, prompt: message.prompt, replyingTo: message.replyingTo }
}

/** Ends the turns of a message: what is sent from now on with its words is another one. */
export function closeTurns(prompt: string, replyingTo: string) {
  for (const message of turns.values()) {
    if (message.prompt === prompt && message.replyingTo === replyingTo) message.closed = true
  }
}
