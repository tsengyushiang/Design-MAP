import type { ScreenState } from './types.ts'

/**
 * What follows the address of a page to show it in a declared state. The preview reads it: the
 * clicks and the rest as `as`, the hash as the page's own.
 */
export function stateQuery({ click, hide, show, storage, hash }: Omit<ScreenState, 'name'>): string {
  const as = encodeURIComponent(JSON.stringify({ click, hide, show, storage }))
  return `?as=${as}${hash ? `#${encodeURI(hash.replace(/^#/, ''))}` : ''}`
}
