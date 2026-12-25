import { useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'

const clamp = (share: number) => Math.min(80, Math.max(20, share))

/** The share, in percent, the first of two panes takes. The browser remembers it. */
export function useShare(name: string, initial: number) {
  const read = () => ({ name, share: clamp(Number(localStorage.getItem(`map:split:${name}`)) || initial) })
  const [kept, setKept] = useState(read)
  // Another name, as when the window is narrowed, has a share of its own.
  if (kept.name !== name) setKept(read())
  const share = kept.name === name ? kept.share : read().share
  const keep = (next: number) => {
    setKept({ name, share: clamp(next) })
    localStorage.setItem(`map:split:${name}`, String(Math.round(clamp(next))))
  }
  return [share, keep] as const
}

interface Props {
  share: number
  onShare: (share: number) => void
  /** The panes are one above the other. */
  stacked: boolean
}

/** Between two panes: dragged, or moved by the arrow keys. */
export function Divider({ share, onShare, stacked }: Props) {
  const { t } = useTranslation()
  const [dragged, setDragged] = useState(false)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragged) return
    // What the two panes are in says how far along the pointer is.
    const box = e.currentTarget.parentElement!.getBoundingClientRect()
    onShare(stacked ? (100 * (e.clientY - box.top)) / box.height : (100 * (e.clientX - box.left)) / box.width)
  }
  return (
    <div
      className={dragged ? 'divider dragged' : 'divider'}
      role="separator"
      tabIndex={0}
      aria-label={t('screens.resize')}
      aria-orientation={stacked ? 'horizontal' : 'vertical'}
      aria-valuenow={Math.round(share)}
      aria-valuemin={20}
      aria-valuemax={80}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        setDragged(true)
      }}
      onPointerMove={move}
      onLostPointerCapture={() => setDragged(false)}
      onKeyDown={(e) => {
        const by = { ArrowLeft: -2, ArrowUp: -2, ArrowRight: 2, ArrowDown: 2 }[e.key]
        if (!by) return
        e.preventDefault()
        onShare(share + by)
      }}
    />
  )
}
