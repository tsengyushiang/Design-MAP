import { useCallback, useEffect, useState } from 'react'
import type { State } from '../../shared/types.ts'
import type { Act, ApiError } from './types.ts'

/** The server state, kept up to date. `revision` grows when project files change. */
export function useProject() {
  const [state, setState] = useState<State | null>(null)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState<ApiError | null>(null)
  const clearError = useCallback(() => setError(null), [])

  const load = useCallback(async () => {
    const res = await fetch('/api/state')
    if (res.ok) setState(await res.json())
    else setError({ code: 'loadFailed' })
  }, [])

  const act = useCallback<Act>(async (action, args = {}) => {
    const res = await fetch(`/api/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(args),
    })
    const data = await res.json()
    setError(res.ok ? null : { code: data.code, params: data.params, message: data.error })
    if (!res.ok) return undefined
    setState(data.state)
    return data.result
  }, [])

  useEffect(() => {
    let events: EventSource
    let retry: ReturnType<typeof setTimeout>
    // Read again on every connection: changes made while there was none are not told.
    const connect = () => {
      events = new EventSource('/api/events')
      events.onopen = () => void load()
      events.onmessage = () => void load()
      // A browser gives up for good when the server answers with an error, as while it restarts.
      events.onerror = () => {
        if (events.readyState !== EventSource.CLOSED) return
        retry = setTimeout(connect, 2000)
      }
    }
    void load()
    connect()
    return () => {
      clearTimeout(retry)
      events.close()
    }
  }, [load])

  const files = state && [state.path, state.versions.at(-1)?.hash, state.systemVersions.at(-1)?.number].join()
  useEffect(() => setRevision((n) => n + 1), [files])

  return { state, revision, error, clearError, act }
}
