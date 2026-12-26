import path from 'node:path'
import type { ActivityFailure, Failure, PromptRecord, SystemItem } from '../../shared/types.ts'
import { finished } from '../../shared/parts.ts'
import { readJson, writeJson } from '../lib/files.ts'
import { config } from '../config.ts'
import { isSystemFile } from './system.ts'
import { RESENT } from './turns.ts'

/**
 * What people typed to their agents, and what came of each message. The server only sees tool
 * calls, so an agent passes the message with every one of them; calls with the same message
 * belong together. Which tools ran and which files changed is what the server saw.
 */

/** The same words after this long are a new message. */
const IDLE = 2 * 60 * 60 * 1000
/** Calls kept of each part of a message: what one report covers. */
const PART = 300

const file = (root: string) => path.join(root, '.map', 'prompts.json')

export const listPrompts = (root: string) => readJson<PromptRecord[]>(file(root), [])

/** File to when it was last changed. */
export function lastChanged(records: PromptRecord[]): Record<string, string> {
  const changed: Record<string, string> = {}
  for (const { calls } of records) {
    for (const { time, files } of calls) {
      for (const name of files ?? []) if (!(changed[name] > time)) changed[name] = time
    }
  }
  return changed
}

export const renamesIn = (records: PromptRecord[]) =>
  records
    .flatMap((r) => r.calls)
    .flatMap(({ tool, target, to, time }) =>
      tool === 'rename_screen' && target && to ? [{ from: target, to, time }] : [],
    )
    .toSorted((a, b) => a.time.localeCompare(b.time))

/**
 * What was done to the design system, over all projects: of each message only the calls about it,
 * so that nothing of a project's own work comes along.
 */
export function systemRecords(projects: string[]): PromptRecord[] {
  const last = (record: PromptRecord) => record.calls.at(-1)!.time
  // One message can be in several: under a project, and with the system when it named none.
  const messages = new Map<string, PromptRecord>()
  // What failed without a project is kept with the system.
  const records = projects.flatMap((root) =>
    root === config.systemDir ? withFailures(root, listPrompts(root)) : listPrompts(root),
  )
  for (const record of records) {
    const key = record.turn ?? record.id
    const other = messages.get(key)
    if (!other) messages.set(key, record)
    else {
      const calls = [...other.calls, ...record.calls].toSorted((a, b) => a.time.localeCompare(b.time))
      messages.set(key, { ...other, time: other.time < record.time ? other.time : record.time, calls })
    }
  }
  return [...messages.values()]
    .flatMap((record) => {
      if (!record.calls.some((c) => c.system || c.error)) return []
      const calls = record.calls.filter((c) => c.system || c.error || c.tool === 'report_done')
      return [{ ...record, calls, files: [] }]
    })
    .toSorted((a, b) => last(a).localeCompare(last(b)))
}

const failureFile = (root: string) => path.join(root, '.map', 'failures.json')
/** Only the latest are kept. */
const FAILURES = 200

const stored = (root: string) => readJson<Failure[]>(failureFile(root), [])

export const lastFailure = (root: string) => stored(root).at(-1)

/** Tools that write the design system. */
const SYSTEM_TOOLS = /^((add|update)_token|save_(tokens|terminology)|(create|update|delete)_component)$/

export const lastSystemFailure = (projects: string[]) =>
  projects
    .flatMap((root) => stored(root).filter((f) => SYSTEM_TOOLS.test(f.tool)))
    .toSorted((a, b) => a.time.localeCompare(b.time))
    .at(-1)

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

/**
 * The messages with what their calls could not do, for people to see. Nothing else counts those
 * calls: they are not stored with the message.
 */
export function withFailures(root: string, records: PromptRecord[]): PromptRecord[] {
  const all = new Map(records.map((r) => [r.id, { ...r, calls: [...r.calls] }]))
  for (const { message, prompt, replyingTo, time, tool, target, error } of listFailures(root)) {
    if (!prompt) continue
    let record = all.get(message)
    // A message none of whose calls succeeded is shown all the same.
    if (!record) {
      record = { id: message, time, prompt, ...(replyingTo && { replyingTo }), calls: [], files: [] }
      all.set(message, record)
    }
    record.calls.push({ time, tool, ...(target && { target }), error })
  }
  const last = (r: PromptRecord) => r.calls.at(-1)?.time ?? r.time
  for (const record of all.values()) record.calls.sort((a, b) => a.time.localeCompare(b.time))
  return [...all.values()].sort((a, b) => last(a).localeCompare(last(b)))
}

/** Adds one call, and the files it changed, to the message it came from. */
export function recordCall(
  root: string,
  { prompt, replyingTo, turn }: { prompt: string; replyingTo: string; turn?: string },
  tool: string,
  {
    target,
    label,
    to,
    synced,
    more,
  }: { target?: string; label?: string; to?: string; synced?: SystemItem[]; more?: boolean },
  files: string[],
  comments: string[] = [],
  system?: string[],
  {
    size,
    narrowed,
    elements,
    states,
  }: { size?: number; narrowed?: boolean; elements?: string[]; states?: string[] } = {},
) {
  const records = listPrompts(root)
  const now = new Date()
  const last = (r: PromptRecord) => Date.parse(r.calls.at(-1)?.time ?? r.time)
  const latest = Math.max(0, ...records.map(last))
  // Wherever it is: several agents at work take turns. The same short answer to another question
  // is another message.
  const same = (r: PromptRecord) => r.prompt === prompt && (r.replyingTo ?? '') === replyingTo.slice(0, 4000)
  let found = turn ? records.findLastIndex((r) => r.turn === turn && same(r)) : -1
  // A turn not met before: the message sent again. It joins one still being worked on; after
  // other work only a short while later, or else the same words are a new message.
  if (found < 0) {
    found = records.findLastIndex(
      (r) => same(r) && !r.calls.some(finished) && now.getTime() - last(r) < (last(r) < latest ? RESENT : IDLE),
    )
  }
  // Put back at the end, so that the last record is always the one with the newest call.
  const record =
    found >= 0
      ? records.splice(found, 1)[0]
      : {
          id: `p${now.getTime().toString(36)}${records.length}`,
          time: now.toISOString(),
          prompt,
          calls: [],
          files: [] as string[],
        }
  if (turn) record.turn = turn
  if (replyingTo) record.replyingTo = replyingTo.slice(0, 4000)
  // A new project is given copies of the design system: nobody asked for those changes.
  const copies = /^(create_project|import_project)$/.test(tool)
  const changed = files.filter((name) => !copies || !isSystemFile(name))
  const open = record.calls.length - 1 - record.calls.findLastIndex((c) => c.tool === 'report_done')
  if (open >= PART) record.calls.splice(record.calls.length - open, open - PART + 1)
  record.calls = [
    ...record.calls,
    {
      time: now.toISOString(),
      tool,
      ...(target && { target }),
      ...(label && { label }),
      ...(to && { to }),
      ...(more && { more }),
      ...(synced?.length && { synced }),
      ...(changed.length && { files: changed }),
      ...(comments.length && { comments }),
      ...(system && { system }),
      ...(size !== undefined && { size }),
      ...(narrowed && { narrowed }),
      ...(elements?.length && { elements }),
      ...(states?.length && { states }),
    },
  ]
  if (changed.length) {
    record.files = [...new Set([...record.files, ...changed])].sort()
  }
  writeJson(file(root), [...records, record])
  return { record: record.id, time: record.calls.at(-1)!.time, tool }
}

/** What is only known of a call once its answer is put together: all it returned, and how long it took. */
export function amendCall(
  root: string,
  { record, time, tool }: ReturnType<typeof recordCall>,
  seen: { size: number; ms: number; layout?: boolean },
) {
  const records = listPrompts(root)
  const call = records.find((r) => r.id === record)?.calls.findLast((c) => c.time === time && c.tool === tool)
  if (!call) return
  Object.assign(call, seen)
  writeJson(file(root), records)
}
