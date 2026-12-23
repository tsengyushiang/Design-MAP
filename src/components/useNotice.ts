import { useCallback, useEffect, useState } from 'react'
import type { Link } from './feedback.ts'

const DURATION = 4000
/** Longer when there is something to click. */
const LINK_DURATION = 10000

/** A message that goes away by itself. */
export function useNotice() {
  const [notice, setNotice] = useState<{ text: string; link?: Link; id: number } | null>(null)
  const notify = useCallback(
    (text: string, link?: Link) => setNotice((old) => ({ text, link, id: (old?.id ?? 0) + 1 })),
    [],
  )

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), notice.link ? LINK_DURATION : DURATION)
    return () => clearTimeout(timer)
  }, [notice])

  return { notice, notify }
}
