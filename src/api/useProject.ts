import { useCallback, useEffect, useRef, useState } from 'react'
import type { State } from '../../shared/types.ts'
import { readAddress, viewed } from '../features/shell/address.ts'
import type { Act, ApiError } from './types.ts'

/** The server state, kept up to date. `revision` grows when project files change. */
/** Tells the server which project this page is about. */
export const about = (): Record<string, string> => {
  const name = viewed()
  return name ? { 'x-map-project': encodeURIComponent(name) } : {}
}

/** At most one read in this long, however many changes are told: an agent brings many in a row. */
const APART = 2000
/** Of a tab nobody looks at, which only shows in its title and icon that there is work. */
const APART_HIDDEN = 15_000

export function useProject() {
  const [state, setState] = useState<State | null>(null)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState<ApiError | null>(null)
  const clearError = useCallback(() => setError(null), [])

  const read = useCallback(async () => {
    readAddress()
    const asked = viewed()
    const res = await fetch('/api/state', { headers: about() })
    // Another project may have been chosen while this one was read.
    if (asked !== viewed()) return
    if (res.ok) setState(await res.json())
    else setError({ code: 'loadFailed' })
  }, [])

  // One read at a time, and at most one waiting: each change of many in a row asks.
  const reading = useRef(false)
  const again = useRef(false)
  const load = useCallback(async () => {
    again.current = true
    if (reading.current) return
    reading.current = true
    try {
      while (again.current) {
        again.current = false
        await read()
      }
    } finally {
      reading.current = false
    }
  }, [read])

  // Told of a change: read now, or once the time since the last read is up.
  const last = useRef(0)
  const due = useRef<ReturnType<typeof setTimeout>>(undefined)
  const changed = useCallback(() => {
    clearTimeout(due.current)
    const wait = last.current + (document.hidden ? APART_HIDDEN : APART) - Date.now()
    due.current = setTimeout(
      () => {
        due.current = undefined
        last.current = Date.now()
        void load()
      },
      Math.max(0, wait),
    )
  }, [load])

  const act = useCallback<Act>(async (action, args = {}) => {
    // A file goes as it is; anything else as JSON.
    const file = args instanceof Blob
    const res = await fetch(`/api/${action}`, {
      method: 'POST',
      headers: { 'content-type': file ? 'application/octet-stream' : 'application/json', ...about() },
      body: file ? args : JSON.stringify(args),
    })
    const data = await res.json()
    setError(res.ok ? null : { code: data.code, params: data.params, message: data.error })
    if (!res.ok) return undefined
    // A lookup changes nothing and brings no state.
    if (data.state) setState(data.state)
    return data.result
  }, [])

  useEffect(() => {
    let events: EventSource
    let retry: ReturnType<typeof setTimeout>
    // Read again on every connection: changes made while there was none are not told.
    const connect = () => {
      events = new EventSource('/api/events')
      events.onopen = () => void load()
      events.onmessage = changed
      // A browser gives up for good when the server answers with an error, as while it restarts.
      events.onerror = () => {
        if (events.readyState !== EventSource.CLOSED) return
        retry = setTimeout(connect, 2000)
      }
    }
    // Back in sight: what was put off is read at once.
    const shown = () => {
      if (document.hidden || due.current === undefined) return
      clearTimeout(due.current)
      due.current = undefined
      last.current = Date.now()
      void load()
    }
    document.addEventListener('visibilitychange', shown)
    void load()
    connect()
    return () => {
      document.removeEventListener('visibilitychange', shown)
      clearTimeout(due.current)
      clearTimeout(retry)
      events.close()
    }
  }, [load, changed])

  // Another project in the address, as after choosing one or going back.
  useEffect(() => {
    let shown = viewed()
    const follow = () => {
      readAddress()
      if (viewed() === shown && shown !== null) return
      shown = viewed()
      void load()
    }
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [load])

  const files = state && [state.path, state.revision, state.systemRevision].join()
  useEffect(() => setRevision((n) => n + 1), [files])

  return { state, revision, error, clearError, act }
}
