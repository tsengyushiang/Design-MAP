import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  label: ReactNode
  title?: string
  children: ReactNode
}

/** A button that opens a small panel. It closes after a choice or a click elsewhere. */
export function Menu({ label, title, children }: Props) {
  const root = useRef<HTMLDetailsElement>(null)
  const close = () => root.current?.removeAttribute('open')

  useEffect(() => {
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) close()
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    addEventListener('pointerdown', outside)
    addEventListener('keydown', escape)
    // A click inside the preview does not reach this window, but it takes the focus.
    addEventListener('blur', close)
    return () => {
      removeEventListener('pointerdown', outside)
      removeEventListener('keydown', escape)
      removeEventListener('blur', close)
    }
  }, [])

  return (
    <details ref={root} className="menu">
      <summary aria-label={title} title={title}>
        {label}
      </summary>
      <div
        onClick={(e) => {
          if ((e.target as Element).closest('button, a')) close()
        }}
      >
        {children}
      </div>
    </details>
  )
}
