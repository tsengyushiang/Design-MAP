import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import { entryKey, type LastChange } from './useLastChange.ts'

interface Props {
  state: State
  change: LastChange
  onOpen: (index: number) => void
}

/** The screens and states that render differently after the last message that changed any. */
export function ChangeList({ state, change, onOpen }: Props) {
  const { t, i18n } = useTranslation()
  const { changes, error, screens, entries, visited } = change
  const title = (id: string) => state.map.screens.find((s) => s.id === id)?.title ?? id
  const time = changes?.time && new Date(changes.time)
  return (
    <section className="stage change-list">
      <div className="change-body">
        <h2>{t('screens.lastChange')}</h2>
        {time && (
          <p className="muted">{time.toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}</p>
        )}
        {changes?.summary && <p>{changes.summary}</p>}
        {error && <p>{t(`errors.${error}` as 'errors.internal')}</p>}
        {!changes && !error && <p className="muted">{t('screens.comparing')}</p>}
        {changes && (
          <>
            {!screens.length && !changes.failed && <p>{t('screens.noneChanged')}</p>}
            <ul>
              {screens.map(({ screen, made, states }) => (
                <li key={screen}>
                  <h3 title={screen}>
                    {title(screen)}
                    {made && <span className="chip">{t('screens.newScreen')}</span>}
                  </h3>
                  <ul>
                    {states.map(({ name, added, same }) => {
                      const key = entryKey({ screen, name })
                      const seen = visited.has(key)
                      return (
                        <li key={name}>
                          <button
                            className={seen ? 'entry visited' : 'entry'}
                            onClick={() => onOpen(entries.findIndex((e) => entryKey(e) === key))}
                          >
                            <span aria-hidden="true">{seen ? '✓' : ''}</span>
                            {name || t('screens.defaultState')}
                            {added && (
                              <span className="chip">{t(same ? 'screens.newState' : 'screens.stateAdded')}</span>
                            )}
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </li>
              ))}
            </ul>
            <p className="muted">{t('screens.unchanged', { count: changes.unchanged })}</p>
            {changes.failed > 0 && <p className="muted">{t('screens.notCompared', { count: changes.failed })}</p>}
          </>
        )}
      </div>
    </section>
  )
}

/** Above an entry opened from the list: to the one before or after, or back to it. */
export function ChangeBar({ change, onOpen }: { change: LastChange; onOpen: (index: number) => void }) {
  const { t } = useTranslation()
  const { at, entries } = change
  if (at === null) return null
  const step = (by: number, sign: string, label: string) => (
    <button
      className="ghost"
      disabled={!entries[at + by]}
      title={label}
      aria-label={label}
      onClick={() => onOpen(at + by)}
    >
      {sign}
    </button>
  )
  return (
    <div className="change-bar" role="toolbar" aria-label={t('screens.lastChange')}>
      <span>
        {t('screens.lastChange')} {at + 1}/{entries.length}
      </span>
      {step(-1, '‹', t('screens.previous'))}
      {step(1, '›', t('screens.next'))}
      <button className="ghost" onClick={() => change.list(true)}>
        {t('screens.backToList')}
      </button>
    </div>
  )
}
