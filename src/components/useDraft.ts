import { useState } from 'react'

export interface Draft {
  text: string
  /** The saved value the typing started from. */
  base: string
}

// Kept outside the components, so switching tabs does not lose what was typed.
const drafts = new Map<string, Draft>()

addEventListener('beforeunload', (event) => {
  if (drafts.size) event.preventDefault()
})

/** Unsaved text of one file. It is null while there is nothing to save. */
export function useDraft(key: string, value: string) {
  const [draft, setState] = useState(() => drafts.get(key) ?? null)

  const setDraft = (next: Draft | null) => {
    if (next) drafts.set(key, next)
    else drafts.delete(key)
    setState(next)
  }

  // Typing back to the saved text, or the same edit arriving from outside, leaves nothing to save.
  if (draft && draft.text === value) setDraft(null)

  return [draft && draft.text !== value ? draft : null, setDraft] as const
}
