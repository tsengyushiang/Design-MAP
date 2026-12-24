import { useEffect, useState } from 'react'
import type { PromptRecord } from '../../shared/types.ts'

/** A call older than this no longer says the agent is at work. */
const FRESH = 60_000

/** The last call an agent made, how many seconds ago, and whether that still counts as working. */
export function useActivity(prompts: PromptRecord[]) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 2000)
    return () => clearInterval(timer)
  }, [])

  const call = prompts.at(-1)?.calls.at(-1)
  const age = call ? Math.max(0, now - Date.parse(call.time)) : Infinity
  return { call, seconds: Math.round(age / 1000), busy: age < FRESH }
}
