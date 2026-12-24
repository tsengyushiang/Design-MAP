import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { ScreenMenu } from './ScreenMenu.tsx'

interface Props {
  state: State
  act: Act
  active: string
  /** Offers to change screens. */
  editable: boolean
  onOpen: (screen: string) => void
  /** Shown under the screen that is open. */
  children?: ReactNode
}

export function ScreenList({ state, act, active, editable, onOpen, children }: Props) {
  const { t } = useTranslation()
  const unresolved = (screen: string) =>
    state.comments.filter((c) => c.screen === screen && c.status !== 'resolved').length

  return (
    <nav>
      <h2>{t('tabs.screens')}</h2>
      {state.map.screens.map((s) => (
        <div key={s.id}>
          <div className="screen">
            <button className="item" aria-pressed={s.id === active} onClick={() => onOpen(s.id)}>
              {s.id}
              {state.violations[s.id] && <span title={t('system.violationsMark')}> ⚠</span>}
              {unresolved(s.id) > 0 && (
                <span className="badge" title={t('screens.unresolvedCount', { count: unresolved(s.id) })}>
                  {unresolved(s.id)}
                </span>
              )}
            </button>
            {editable && s.id === active && <ScreenMenu act={act} screen={s.id} onOpen={onOpen} />}
          </div>
          {s.id === active && children}
        </div>
      ))}
    </nav>
  )
}
