import { useEffect, useState } from 'react'
import { finished } from '../../shared/parts.ts'
import type { Failure, PromptRecord } from '../../shared/types.ts'

/** A call older than this no longer says the agent is at work. */
const FRESH = 60
/** Until this long after a call, the next one may still be coming: the server cannot tell. */
const WAITING = 180

/**
 * The last call an agent made, how many seconds ago, and whether that still counts as working, or
 * as waiting for the next one. Done only when the agent said so (report_done,
 * not that of one part);
 * a later call for the message that is more than reading, as to fix a warning, shows as work
 * while it is fresh.
 * A failure after it takes its place.
 */
export function useActivity(prompts: PromptRecord[], failure?: Failure | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(timer)
  }, [])

  // Failed calls are told of apart, by `failure`.
  const made = prompts.map((r) => r.calls.filter((c) => !c.error))
  const calls = made.reduce((a, b) => ((b.at(-1)?.time ?? '') >= (a.at(-1)?.time ?? '') ? b : a), [])
  const call = calls.at(-1)
  const failed = failure && (!call || failure.time > call.time) ? failure : undefined
  const time = (failed ?? call)?.time
  const age = time ? Math.max(0, now - Date.parse(time)) : Infinity
  const seconds = Math.round(age / 1000)
  const busy = seconds < FRESH
  const reported = calls.findLastIndex(finished)
  // Looking something up afterwards takes nothing back.
  const worked = calls
    .slice(reported + 1)
    .some((c) => !/^(list_|get_context|get_map|get_component|get_terminology|read_|check_)/.test(c.tool))
  const done = !failed && reported >= 0 && (!worked || !busy)
  return {
    call: failed ?? call,
    failed,
    done,
    seconds,
    busy: !done && busy,
    waiting: !done && !busy && seconds < WAITING,
  }
}
