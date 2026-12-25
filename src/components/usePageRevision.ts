import { useState } from 'react'

/**
 * Grows when the page shown changes on the server. Showing another page does not count: that loads
 * it anyway, and a link followed inside the preview must not load it again.
 */
export function usePageRevision(page: string, revisions: Record<string, string>): number {
  const revision = revisions[page] ?? ''
  const [seen, setSeen] = useState({ page, revision, n: 0 })
  if (seen.page !== page || seen.revision !== revision) {
    setSeen({ page, revision, n: seen.page === page ? seen.n + 1 : seen.n })
  }
  return seen.n
}
