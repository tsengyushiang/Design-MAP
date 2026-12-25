import { useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useActivity } from './api/useActivity.ts'
import { useProject } from './api/useProject.ts'
import { ErrorBanner } from './components/ErrorBanner.tsx'
import { FeedbackContext } from './components/feedback.ts'
import { useNotice } from './components/useNotice.ts'
import { fillAddress } from './features/shell/address.ts'
import { Header } from './features/shell/Header.tsx'
import { Tabs } from './features/shell/Tabs.tsx'
import { usePage } from './features/shell/usePage.ts'
import { useTabStatus } from './features/shell/useTabStatus.ts'
import { StartPage } from './features/start/StartPage.tsx'

export function App() {
  const { t } = useTranslation()
  const { state, revision, error, clearError, act } = useProject()
  const { notice, notify } = useNotice()
  const route = usePage(clearError)
  const { area, page, creating } = route
  const feedback = useMemo(() => ({ notify, clearError }), [notify, clearError])

  // The project comes first: a narrow browser tab shows only the start of its title.
  const focus = route.area === 'system' ? t('areas.system') : state?.name
  const { busy } = useActivity(state?.prompts ?? [])
  useTabStatus(focus, busy)

  // Once it is known which project is shown, the address says so.
  useEffect(() => {
    if (state?.dataDir && state.path && area === 'project') fillAddress(state.name)
  })

  if (!state) return error ? <ErrorBanner error={error} onClose={clearError} /> : <p>{t('app.loading')}</p>
  const Current = page.Component
  // The design system needs no project.
  const ready = area === 'system' || (state.path && !creating)

  return (
    <FeedbackContext value={feedback}>
      <Header state={state} area={area} creating={creating} />
      {/* The design system is one page: there is nothing to move between. */}
      {ready && area === 'project' && <Tabs {...route} state={state} act={act} />}
      {error && <ErrorBanner error={error} onClose={clearError} />}
      {ready ? (
        <>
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
