import type { ActivityCall, ActivityFailure } from '../../../shared/types.ts'

export type By = 'day' | 'hour'

export interface Bucket {
  /** The start of the day, or the hour of the day. */
  at: number
  calls: number
  /** Different files changed. */
  files: number
}

const dayOf = (time: string) => new Date(time).setHours(0, 0, 0, 0)

/** Calls by local day, days without any included, or by hour of the day over all days. */
export function buckets(calls: ActivityCall[], by: By): Bucket[] {
  if (!calls.length) return []
  const keys: number[] = []
  if (by === 'hour') for (let hour = 0; hour < 24; hour++) keys.push(hour)
  else {
    const days = calls.map((c) => dayOf(c.time))
    const last = days.reduce((a, b) => Math.max(a, b))
    // By the calendar, not by 24 hours: a day with a clock change is shorter or longer.
    const day = new Date(days.reduce((a, b) => Math.min(a, b)))
    for (; day.getTime() <= last; day.setDate(day.getDate() + 1)) keys.push(day.getTime())
  }
  const found = new Map(keys.map((key) => [key, { calls: 0, files: new Set<string>() }]))
  for (const call of calls) {
    const bucket = found.get(by === 'hour' ? new Date(call.time).getHours() : dayOf(call.time))!
    bucket.calls++
    call.files.forEach((file) => bucket.files.add(file))
  }
  return [...found].map(([at, b]) => ({ at, calls: b.calls, files: b.files.size }))
}

export interface Count {
  name: string
  count: number
}

/** How often each name occurs, the most first; equals in the order of their names. */
export function ranked(names: string[]): Count[] {
  const found = new Map<string, number>()
  for (const name of names) found.set(name, (found.get(name) ?? 0) + 1)
  return [...found]
    .map(([name, count]) => ({ name, count }))
    .toSorted((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** The bucket a call belongs to: the start of its local day, or its hour. */
export const bucketOf = (time: string, by: By) => (by === 'hour' ? new Date(time).getHours() : dayOf(time))

export interface Message {
  id: string
  time: string
  prompt: string
  replyingTo?: string
  /** How many of the calls given are of this message. */
  calls: number
  /** Different files those calls changed. */
  files: number
}

/** The messages the calls were made for, the most calls first; equals the newest first. */
export function byMessage(calls: ActivityCall[]): Message[] {
  const found = new Map<string, Omit<Message, 'files'> & { files: Set<string> }>()
  for (const { message: id, time, prompt, replyingTo, files } of calls) {
    let message = found.get(id)
    if (!message) found.set(id, (message = { id, time, prompt, replyingTo, calls: 0, files: new Set() }))
    message.calls++
    files.forEach((file) => message.files.add(file))
  }
  return [...found.values()]
    .map((m) => ({ ...m, files: m.files.size }))
    .toSorted((a, b) => b.calls - a.calls || b.time.localeCompare(a.time))
}

/** A tool this project never called but others did. */
export interface Elsewhere {
  name: string
  count: number
  by: { project: string; count: number }[]
}

/** The tools not called here: those no project ever called, and those only others did. */
export function uncalled(tools: string[], here: string[], others: Record<string, Record<string, number>>) {
  const never: string[] = []
  const elsewhere: Elsewhere[] = []
  for (const name of tools.filter((tool) => !here.includes(tool)).toSorted()) {
    const by = Object.entries(others)
      .flatMap(([project, counts]) => (counts[name] ? [{ project, count: counts[name] }] : []))
      .toSorted((a, b) => b.count - a.count || a.project.localeCompare(b.project))
    if (by.length) elsewhere.push({ name, by, count: by.reduce((sum, p) => sum + p.count, 0) })
    else never.push(name)
  }
  return { never, elsewhere }
}

export interface Failed extends ActivityFailure {
  key: string
  count: number
}

/** The same failure of one message once, with how often and when it last happened, the newest first. */
export function failed(failures: ActivityFailure[]): Failed[] {
  const found = new Map<string, Failed>()
  for (const failure of failures) {
    const key = JSON.stringify([failure.message, failure.tool, failure.target, failure.error])
    const count = (found.get(key)?.count ?? 0) + 1
    // The latest of them stands for all.
    const known = found.get(key)
    found.set(key, { ...failure, ...(known && known.time > failure.time && { time: known.time }), key, count })
  }
  return [...found.values()].toSorted((a, b) => b.time.localeCompare(a.time))
}
