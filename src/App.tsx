import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useProject } from './api/useProject.ts'
import { ErrorBanner } from './components/ErrorBanner.tsx'
import { FeedbackContext } from './components/feedback.ts'
import { useNotice } from './components/useNotice.ts'
import { Header } from './features/shell/Header.tsx'
import { Tabs } from './features/shell/Tabs.tsx'
import { usePage } from './features/shell/usePage.ts'
import { StartPage } from './features/start/StartPage.tsx'

export function App() {
  const { t } = useTranslation()
  const { state, revision, error, clearError, act } = useProject()
  const { notice, notify } = useNotice()
  const route = usePage(clearError)
  const feedback = useMemo(() => ({ notify, clearError }), [notify, clearError])

  if (!state) return error ? <ErrorBanner error={error} onClose={clearError} /> : <p>{t('app.loading')}</p>
  const { area, page } = route
  const Current = page.Component
  // The design system needs no project.
  const ready = area === 'system' || state.path

  return (
    <FeedbackContext value={feedback}>
      <Header state={state} act={act} area={area} />
      {ready && <Tabs {...route} />}
      {error && <ErrorBanner error={error} onClose={clearError} />}
      {ready ? (
        <>
          <div className="intro">
            <h1>{t(page.title as 'tabs.screens')}</h1>
            {area === 'system' && <span className="chip shared">{t('system.shared')}</span>}
            <p>{t(page.intro as 'intro.screens')}</p>
          </div>
          <Current key={area === 'system' ? page.title : state.path} state={state} act={act} revision={revision} />
        </>
      ) : (
        <StartPage state={state} act={act} />
      )}
      {notice && (
        <div className="toast" role="status">
          {notice.text}
          {notice.link && <a href={notice.link.href}>{notice.link.label}</a>}
        </div>
      )}
    </FeedbackContext>
  )
}
