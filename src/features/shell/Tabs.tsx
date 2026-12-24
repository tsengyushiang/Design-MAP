import { useTranslation } from 'react-i18next'
import { AREAS, hrefOf } from './pages.ts'
import type { Route } from './route.ts'

/** The pages of the area being shown, and what applies to all of them. */
export function Tabs({ area, name, unsaved }: Route & { unsaved: boolean }) {
  const { t } = useTranslation()
  return (
    <div className="tabs">
      {Object.entries(AREAS[area]).map(([key, page]) => (
        <a
          key={key}
          href={hrefOf(area, key)}
          title={t(page.intro as 'intro.screens')}
          aria-current={key === name ? 'page' : undefined}
        >
          {t(page.title as 'tabs.screens')}
          {unsaved && area === 'system' && key === 'history' && (
            <span className="dot" title={t('system.unsaved')}>
              {' '}
              ●
            </span>
          )}
        </a>
      ))}
      <span className="spacer" />
      {area === 'system' ? (
        <span className="chip shared">{t('system.shared')}</span>
      ) : (
        <a className="button" href="/api/download" download>
          {t('app.download')}
        </a>
      )}
    </div>
  )
}
