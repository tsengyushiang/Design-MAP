import { useEffect, useRef, useState, type PointerEvent } from 'react'

interface View {
  zoom: number
  x: number
  y: number
}

/** Smaller than this, titles cannot be read: what does not fit is dragged into sight. */
const READABLE = 0.75

/** Kept free above a fitted map, for the button over it and the step on top of a card. */
const BAR = 36

/** Per project, where the person left the map. */
const left = new Map<string | null, View>()
/** The projects whose whole map was asked for, however small that is. */
const all = new Set<string | null>()

const between = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value))

/**
 * A map moved by dragging its background or by the wheel, and zoomed with Ctrl (or by pinching).
 * Until the person does, it is fitted to its box.
 */
export function usePanZoom(project: string | null) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<HTMLDivElement>(null)
  const [own, setOwn] = useState<View | undefined>(() => left.get(project))
  const [fitted, setFitted] = useState<View>({ zoom: 1, x: 0, y: BAR })
  const view = own ?? fitted
  const latest = useRef(view)
  latest.current = view
  const from = useRef<{ x: number; y: number } | null>(null)

  /** Never so far that nothing of the map is left in sight. */
  const move = (next: View) => {
    const [b, m] = [box.current!, map.current!]
    const kept = {
      zoom: next.zoom,
      x: between(next.x, 80 - m.offsetWidth * next.zoom, b.clientWidth - 80),
      y: between(next.y, 80 - m.offsetHeight * next.zoom, b.clientHeight - 80),
    }
    all.delete(project)
    latest.current = kept
    left.set(project, kept)
    setOwn(kept)
  }

  /** The zoom at which the map is in the box, no smaller than the least. */
  const fitting = (least: number) => {
    const [b, m] = [box.current!, map.current!]
    return between(Math.min(b.clientWidth / m.offsetWidth, (b.clientHeight - BAR) / m.offsetHeight), least, 1)
  }
  const fit = () => setFitted({ zoom: fitting(all.has(project) ? 0.25 : READABLE), x: 0, y: BAR })

  useEffect(() => {
    // Added by hand: the browser's own zoom can only be held back by a listener that is not passive.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const now = latest.current
      if (!e.ctrlKey && !e.metaKey) {
        const sideways = e.shiftKey && !e.deltaX
        move({
          zoom: now.zoom,
          x: now.x - (sideways ? e.deltaY : e.deltaX),
          y: now.y - (sideways ? 0 : e.deltaY),
        })
        return
      }
      const at = box.current!.getBoundingClientRect()
      const [px, py] = [e.clientX - at.left, e.clientY - at.top]
      const zoom = between(now.zoom * Math.exp(-between(e.deltaY, -100, 100) * 0.003), 0.25, 2)
      // What is under the pointer stays there.
      const by = zoom / now.zoom
      move({ zoom, x: px - (px - now.x) * by, y: py - (py - now.y) * by })
    }
    const el = box.current!
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- they work on refs alone
  }, [])

  /** Brings an element of the map into sight, moving no more than that takes. */
  const reveal = (element: Element | null | undefined) => {
    if (!element) return
    const a = box.current!.getBoundingClientRect()
    const b = element.getBoundingClientRect()
    const along = (low: number, high: number, start: number, end: number) =>
      start < low ? low - start + 8 : end > high ? high - end - 8 : 0
    const dx = along(a.left, a.right, b.left, b.right)
    const dy = along(a.top, a.bottom, b.top, b.bottom)
    if (dx || dy) move({ zoom: latest.current.zoom, x: latest.current.x + dx, y: latest.current.y + dy })
  }

  const drag = {
    onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
      // A press on a card or a button is theirs.
      if (e.button !== 0 || (e.target as Element).closest('button')) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      from.current = { x: e.clientX - latest.current.x, y: e.clientY - latest.current.y }
    },
    onPointerMove: (e: PointerEvent) => {
      if (!from.current) return
      move({ zoom: latest.current.zoom, x: e.clientX - from.current.x, y: e.clientY - from.current.y })
    },
    onLostPointerCapture: () => (from.current = null),
  }

  return {
    box,
    map,
    drag,
    fit,
    reveal,
    style: { transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` },
    /** The whole of it in sight, however small that is, also as the box changes size. */
    whole: () => {
      all.add(project)
      left.delete(project)
      setOwn(undefined)
      fit()
    },
  }
}
