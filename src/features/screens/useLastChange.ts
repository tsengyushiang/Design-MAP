import { useEffect, useState } from 'react'
import type { ChangedState, Changes, State } from '../../../shared/types.ts'
import { about } from '../../api/useProject.ts'

export interface Entry extends ChangedState {
  screen: string
}

/** What tells one entry from another. */
export const entryKey = ({ screen, name }: { screen: string; name: string }) => `${screen}\0${name}`

/**
 * The list of what the last message changed, and going through it: whether the list shows, which
 * entry was opened from it, and those opened before. All of it is of one version of the files.
 */
export function useLastChange(state: State) {
  const of = `${state.path} ${state.revision}`
  const [listing, setListing] = useState(false)
  const [told, setTold] = useState<{ of: string; changes?: Changes; error?: string }>({ of: '' })
  const [tour, setTour] = useState<{ of: string; at: number | null; visited: string[] }>({
    of,
    at: null,
    visited: [],
  })
  const wanted = listing && told.of !== of

  useEffect(() => {
    if (!wanted) return
    let gone = false
    const read = async () => {
      const res = await fetch('/api/changes', { headers: about() })
      const data = await res.json()
      if (gone) return
      setTold(res.ok ? { of, changes: data } : { of, error: data.code ?? 'internal' })
    }
    read().catch(() => !gone && setTold({ of, error: 'internal' }))
    return () => {
      gone = true
    }
  }, [of, wanted])

  // What was told of an earlier version is not shown.
  const { changes, error } = told.of === of ? told : {}
  // In the order of the list of screens.
  const place = (screen: string) => state.map.screens.findIndex((s) => s.id === screen)
  const screens = changes?.screens.toSorted((a, b) => place(a.screen) - place(b.screen)) ?? []
  const entries: Entry[] = screens.flatMap(({ screen, states }) => states.map((s) => ({ screen, ...s })))
  const current = tour.of === of ? tour : { of, at: null, visited: [] }
  const at = current.at !== null && entries[current.at] ? current.at : null

  return {
    listing,
    changes,
    error,
    screens,
    entries,
    /** The entry opened from the list, until a screen is chosen elsewhere. */
    at: listing ? null : at,
    visited: new Set(current.visited),
    list: (shown: boolean) => setListing(shown),
    /** Leaves the list and the going through it. */
    leave: () => {
      setListing(false)
      setTour({ ...current, at: null })
    },
    open: (index: number) => {
      setListing(false)
      setTour({ of, at: index, visited: [...current.visited, entryKey(entries[index])] })
    },
  }
}

export type LastChange = ReturnType<typeof useLastChange>
