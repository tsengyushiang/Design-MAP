import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useActivity } from './api/useActivity.ts'
import { useProject } from './api/useProject.ts'
import { ConfirmDialog, type Question } from './components/ConfirmDialog.tsx'
import { ErrorBanner } from './components/ErrorBanner.tsx'
import { FeedbackContext } from './components/feedback.ts'
import { useNotice } from './components/useNotice.ts'
import { fillAddress, projectHref, shareHref } from './features/shell/address.ts'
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
  const { area, page, creating, shared } = route
  const [question, setQuestion] = useState<Question | null>(null)
  const confirm = useCallback(
    (message: string, action: string) =>
      new Promise<boolean>((resolve) => {
        const answer = (yes: boolean) => {
          setQuestion(null)
          resolve(yes)
        }
        setQuestion({ message, action, answer })
      }),
    [],
  )
  const feedback = useMemo(() => ({ notify, clearError, confirm }), [notify, clearError, confirm])

  // The project comes first: a narrow browser tab shows only the start of its title.
  const focus = route.area === 'system' ? t('areas.system') : state?.name
  const { busy, waiting } = useActivity((route.area === 'system' ? state?.systemPrompts : state?.prompts) ?? [])
  useTabStatus(focus, busy || waiting)

  // Once it is known which project is shown, the address says so.
  useEffect(() => {
    if (state?.dataDir && state.path && area === 'project') fillAddress(state.name)
  })

  if (!state) return error ? <ErrorBanner error={error} onClose={clearError} /> : <p>{t('app.loading')}</p>
  const Current = page.Component
  // The design system needs no project.
  // The project the shared address names, if it is one there is.
  const linked = shared ? state.projects.find((name) => shareHref(name) === location.hash) : undefined
  const ready = !shared && (area === 'system' || (state.path && !creating))

  return (
    <FeedbackContext value={feedback}>
      <Header state={linked ? { ...state, name: linked } : state} area={area} creating={creating} />
      {/* The design system is one page: there is nothing to move between. */}
      {ready && area === 'project' && <Tabs {...route} state={state} act={act} />}
      {error && <ErrorBanner error={error} onClose={clearError} />}
      {ready ? (
        <>
          <Current key={area === 'system' ? page.title : state.path} state={state} act={act} revision={revision} />
        </>
      ) : shared ? (
        <main className="page">
          {linked && (
            <p>
              <a href={projectHref(linked)}>{linked}</a>
            </p>
          )}
          <p className="muted">{t('app.shareSoon')}</p>
        </main>
      ) : (
        <StartPage state={state} act={act} />
      )}
      {question && <ConfirmDialog {...question} />}
      {notice && (
        <div className="toast" role="status">
          {notice.text}
          {notice.link && <a href={notice.link.href}>{notice.link.label}</a>}
        </div>
      )}
    </FeedbackContext>
  )
}
