import type { ActivityCall } from '../../../shared/types.ts'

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
