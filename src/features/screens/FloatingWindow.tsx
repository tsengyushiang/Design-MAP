import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { Box, Point } from '../../../shared/types.ts'

/** Room left to the edges of the window, and to what the box sits beside. */
const EDGE = 8
const GAP = 12

interface Props {
  /** It goes to another place when this changes, also after it was dragged. */
  anchorKey: string
  /** The element of the preview it belongs to, in the preview. */
  rect?: Box | null
  /** Where on that element the click was. */
  point?: Point
  onClose: () => void
  children: ReactNode
}

const within = (value: number, size: number, room: number) => Math.max(EDGE, Math.min(value, room - size - EDGE))

/** The part of an element of the preview that is in sight, in the window. */
function inWindow(frame: HTMLIFrameElement, rect: Box) {
  const outer = frame.getBoundingClientRect()
  const left = outer.left + frame.clientLeft
  const top = outer.top + frame.clientTop
  const x = (value: number) => Math.max(left, Math.min(left + value, left + frame.clientWidth))
  const y = (value: number) => Math.max(top, Math.min(top + value, top + frame.clientHeight))
  return { left: x(rect.x), top: y(rect.y), right: x(rect.x + rect.width), bottom: y(rect.y + rect.height) }
}

/** Beside the element, wherever there is room for the whole box, or else on it, at the click. */
function beside(box: ReturnType<typeof inWindow>, width: number, height: number, point?: Point, wide?: boolean): Point {
  const x = within(box.left, width, innerWidth)
  const y = within(box.top, height, innerHeight)
  // Beside something as wide as the preview is away from the number it was opened from.
  if (!wide && box.right + GAP + width <= innerWidth - EDGE) return { x: box.right + GAP, y }
  if (!wide && box.left - GAP - width >= EDGE) return { x: box.left - GAP - width, y }
  if (box.bottom + GAP + height <= innerHeight - EDGE) return { x, y: box.bottom + GAP }
  if (box.top - GAP - height >= EDGE) return { x, y: box.top - GAP - height }
  // Opened from a number, at the corner the number is on.
  const at = point ?? { x: 0, y: 0 }
  return {
    x: within(box.left + at.x + GAP, width, innerWidth),
    y: within(box.top + at.y + GAP, height, innerHeight),
  }
}

/** A press that moved this far drags the window instead of clicking. */
const DRAG = 3

/**
 * A small window beside what it is about. Without an element it sits over the button for a comment on
 * the whole page. It stays inside the window, can be dragged where it holds nothing to type in or
 * press, and Escape or a click elsewhere closes it.
 */
export function FloatingWindow({ anchorKey, rect, point, onClose, children }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<Point>({ x: EDGE, y: EDGE })
  /** How far a person dragged it from its own place. */
  const [moved, setMoved] = useState<Point & { key: string }>({ x: 0, y: 0, key: anchorKey })
  /** Where the pointer went down on it, and how far it had been dragged then. */
  const grip = useRef<{ from: Point; moved: Point } | null>(null)
  // The page or the box itself moved or changed size.
  const [, setTick] = useState(0)
  const close = useRef(onClose)
  close.current = onClose

  useEffect(() => {
    const again = () => setTick((n) => n + 1)
    // Choosing in the preview, the tools of the preview and a confirmation are part of commenting.
    const away = (event: PointerEvent) => {
      if (!(event.target as Element).closest('.floating, .float-tools, .view-toggles, .comment-page, dialog'))
        close.current()
    }
    const size = new ResizeObserver(again)
    size.observe(box.current!)
    addEventListener('resize', again)
    addEventListener('scroll', again, true)
    addEventListener('pointerdown', away, true)
    return () => {
      size.disconnect()
      removeEventListener('resize', again)
      removeEventListener('scroll', again, true)
      removeEventListener('pointerdown', away, true)
    }
  }, [])

  const offset = moved.key === anchorKey ? moved : { x: 0, y: 0 }

  // Placed after each render, before it is seen. State is set only when the place changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the page it is placed by is not state
  useLayoutEffect(() => {
    const { offsetWidth: width, offsetHeight: height } = box.current!
    const frame = document.querySelector<HTMLIFrameElement>('.canvas > iframe')
    let place: Point
    if (rect && frame)
      place = beside(inWindow(frame, rect), width, height, point, !point && rect.width >= frame.clientWidth * 0.9)
    else {
      const button = document.querySelector('.comment-page')?.getBoundingClientRect()
      place = button
        ? { x: button.left, y: button.top - GAP - height }
        : { x: (innerWidth - width) / 2, y: (innerHeight - height) / 2 }
    }
    const x = within(place.x + offset.x, width, innerWidth)
    const y = within(place.y + offset.y, height, innerHeight)
    if (x !== at.x || y !== at.y) setAt({ x, y })
  })

  return (
    <div
      ref={box}
      className="floating"
      role="dialog"
      aria-label={t('screens.comment')}
      style={{ left: at.x, top: at.y }}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        onClose()
      }}
      onPointerDown={(e) => {
        if (e.button || (e.target as Element).closest('button, textarea, input, a')) return
        grip.current = { from: { x: e.clientX, y: e.clientY }, moved: offset }
      }}
      onPointerMove={(e) => {
        const start = grip.current
        if (!start || !e.buttons) return
        const x = e.clientX - start.from.x
        const y = e.clientY - start.from.y
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          if (Math.hypot(x, y) < DRAG) return
          e.currentTarget.setPointerCapture(e.pointerId)
        }
        setMoved({ x: start.moved.x + x, y: start.moved.y + y, key: anchorKey })
      }}
      onPointerUp={() => (grip.current = null)}
    >
      <div className="floating-close">
        <button type="button" className="ghost icon" aria-label={t('common.close')} onClick={onClose}>
          ✕
        </button>
      </div>
      {children}
    </div>
  )
}
