import fs from 'node:fs'
import path from 'node:path'
import type { ActivityFailure, Failure, PromptRecord } from '../../shared/types.ts'
import { readJson, writeAtomic, writeJson } from '../lib/files.ts'
import { isSystemFile } from './system.ts'

/**
 * What people typed to their agents, and what came of each message. The server only sees tool
 * calls, so an agent passes the message with every one of them; calls with the same message
 * belong together. Which tools ran and which files changed is what the server saw.
 */

/** The same words after this long are a new message. */
const IDLE = 2 * 60 * 60 * 1000

const file = (root: string) => path.join(root, '.map', 'prompts.json')
const briefFile = (root: string) => path.join(root, '.map', 'brief.md')

export const listPrompts = (root: string) => readJson<PromptRecord[]>(file(root), [])

const failureFile = (root: string) => path.join(root, '.map', 'failures.json')
/** Only the latest are kept. */
const FAILURES = 200

const stored = (root: string) => readJson<Failure[]>(failureFile(root), [])

export const lastFailureTime = (root: string) => stored(root).at(-1)?.time ?? ''

/** Kept apart from the calls, so that nothing counts a failure as work done. */
export function recordFailure(root: string, args: unknown, tool: string, error: string) {
  const said = (args ?? {}) as Record<string, unknown>
  const word = (value: unknown, length: number) => (typeof value === 'string' ? value.trim().slice(0, length) : '')
  // Only what the call was about, never its other arguments: they can hold whole files.
  const target = ['file', 'screen', 'name', 'element', 'id'].map((k) => word(said[k], 200)).find(Boolean)
  const replyingTo = word(said.replyingTo, 4000)
  const failure = {
    time: new Date().toISOString(),
    tool: tool.slice(0, 60),
    ...(target && { target }),
    error: error.replace(/\s+/g, ' ').slice(0, 300),
    prompt: typeof said.prompt === 'string' ? said.prompt.slice(0, 4000) : '',
    ...(replyingTo && { replyingTo }),
  }
  writeJson(failureFile(root), [...stored(root), failure].slice(-FAILURES))
}

/**
 * The failures, each with the record of its message. It is looked for when read: a call can fail
 * before the first one of its message succeeds.
 */
export function listFailures(root: string): ActivityFailure[] {
  const records = listPrompts(root)
  return stored(root).map((failure) => {
    const at = Date.parse(failure.time)
    const gap = (r: PromptRecord) =>
      Math.min(...[r.time, ...r.calls.map((c) => c.time)].map((time) => Math.abs(Date.parse(time) - at)))
    const record = records
      .filter((r) => r.prompt === failure.prompt)
      .filter((r) => !failure.replyingTo || !r.replyingTo || r.replyingTo === failure.replyingTo)
      .filter((r) => gap(r) < IDLE)
      .toSorted((a, b) => gap(a) - gap(b))[0]
    // A message none of whose calls succeeded has no record.
    return { ...failure, message: record?.id ?? JSON.stringify([failure.prompt, failure.replyingTo]) }
  })
}

export const readBrief = (root: string) =>
  fs.existsSync(briefFile(root)) ? fs.readFileSync(briefFile(root), 'utf8') : ''

export const writeBrief = (root: string, brief: string) => writeAtomic(briefFile(root), brief)

/** Adds one call, and the files it changed, to the message it came from. */
export function recordCall(
  root: string,
  { prompt, replyingTo }: { prompt: string; replyingTo: string },
  tool: string,
  { target, label }: { target?: string; label?: string },
  files: string[],
) {
  const records = listPrompts(root)
  const now = new Date()
  const last = records.at(-1)
  const lastUsed = last && Date.parse(last.calls.at(-1)?.time ?? last.time)
  // The same short answer to another question is another message.
  const same =
    last?.prompt === prompt && (!replyingTo || !last.replyingTo || last.replyingTo === replyingTo.slice(0, 4000))
  const record =
    last && same && now.getTime() - lastUsed! < IDLE
      ? records.pop()!
      : { id: `p${now.getTime().toString(36)}`, time: now.toISOString(), prompt, calls: [], files: [] as string[] }
  if (replyingTo) record.replyingTo = replyingTo.slice(0, 4000)
  // A new project is given copies of the design system: nobody asked for those changes.
  const copies = /^(create_project|import_project)$/.test(tool)
  const changed = files.filter((name) => !copies || !isSystemFile(name))
  record.calls = [
    ...record.calls,
    {
      time: now.toISOString(),
      tool,
      ...(target && { target }),
      ...(label && { label }),
      ...(changed.length && { files: changed }),
    },
  ].slice(-300)
  if (changed.length) {
    record.files = [...new Set([...record.files, ...changed])].sort()
  }
  writeJson(file(root), [...records, record])
}
