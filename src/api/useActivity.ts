import { useEffect, useState } from 'react'
import type { Failure, PromptRecord } from '../../shared/types.ts'

/** A call older than this no longer says the agent is at work. */
const FRESH = 60
/** Until this long after a call, the next one may still be coming: the server cannot tell. */
const WAITING = 180

/**
 * The last call an agent made, how many seconds ago, and whether that still counts as working, or
 * as waiting for the next one. Never as done.
 * A failure after it takes its place.
 */
export function useActivity(prompts: PromptRecord[], failure?: Failure | null) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(timer)
  }, [])

  const call = prompts.at(-1)?.calls.at(-1)
  const failed = failure && (!call || failure.time > call.time) ? failure : undefined
  const time = (failed ?? call)?.time
  const age = time ? Math.max(0, now - Date.parse(time)) : Infinity
  const seconds = Math.round(age / 1000)
  const busy = seconds < FRESH
  return { call: failed ?? call, failed, seconds, busy, waiting: !busy && seconds < WAITING }
}
