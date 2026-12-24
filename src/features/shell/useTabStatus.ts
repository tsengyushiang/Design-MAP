import { useEffect } from 'react'

/** A green dot in the corner of the icon. */
const DOT = encodeURIComponent('<circle cx="23" cy="23" r="8.5" fill="#22c55e" stroke="#fff" stroke-width="2"/></svg>')

/** Names the browser tab and marks it while an agent works, to be seen from other windows. */
export function useTabStatus(focus: string | undefined, busy: boolean) {
  useEffect(() => {
    const name = focus ? `${focus} · Design MAP` : 'Design MAP'
    document.title = busy ? `● ${name}` : name
  }, [focus, busy])

  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!icon || !busy) return
    const still = icon.href
    icon.href = still.replace('%3C%2Fsvg%3E', DOT)
    return () => {
      icon.href = still
    }
  }, [busy])
}
