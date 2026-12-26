import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { stateQuery } from '../../../shared/state.ts'
import type { State } from '../../../shared/types.ts'
import { Preview } from '../../components/Preview.tsx'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { featurePath } from '../shell/screenLink.ts'

interface Props {
  state: State
  screen: string
  /** Opens a state by name, or the screen as it starts with an empty one. */
  onOpen: (name: string) => void
}

/** Holds its pages back until it is scrolled to, and keeps them from then on. */
function WhenSeen({ className, children }: { className: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (seen) return
    const observer = new IntersectionObserver((found) => found.some((e) => e.isIntersecting) && setSeen(true))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [seen])
  return (
    <div ref={box} className={className}>
      {seen && children}
    </div>
  )
}

/** The screen as it starts and in each of its declared states, side by side on a phone. */
export function StateBoard({ state, screen, onOpen }: Props) {
  const { t } = useTranslation()
  const revision = usePageRevision(featurePath(screen), state.pageRevisions)
  const all = [{ name: '' }, ...(state.map.states?.[screen] ?? [])]

  return (
    <div className="state-board">
      {all.map((one) => {
        const label = one.name || t('screens.defaultState')
        return (
          <figure key={one.name} className="state-card">
            <figcaption>{label}</figcaption>
            <WhenSeen className="state-thumb">
              <Preview
                path={featurePath(screen)}
                revision={revision}
                query={one.name ? stateQuery(one) : ''}
                width="390px"
                title={label}
                isolated
              />
              <button aria-label={label} onClick={() => onOpen(one.name)} />
            </WhenSeen>
          </figure>
        )
      })}
    </div>
  )
}
