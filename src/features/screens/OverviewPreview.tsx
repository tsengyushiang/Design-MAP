import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import { Divider, useShare } from '../../components/Divider.tsx'
import { Icon } from '../../components/Icon.tsx'
import { Preview, type PreviewMessage } from '../../components/Preview.tsx'
import { useNarrow } from '../../components/useNarrow.ts'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { screenHref } from '../shell/address.ts'
import { featurePath } from '../shell/screenLink.ts'
import { useComponentMarks } from './componentMarks.ts'
import { useStepMarks } from './stepText.ts'

interface Props {
  state: State
  /** The screen looked at, made or still to be made. */
  screen: string
  /** A link led to another screen. */
  onScreen: (screen: string) => void
  /** Whether the steps of the screen are marked. */
  marked: boolean
  onMarked: (marked: boolean) => void
}

/** The screen a page of the specification is about: the one it is named after, or its only one. */
function ownerOf(specOf: Record<string, string>, page: string): string | undefined {
  const screens = Object.keys(specOf).filter((screen) => specOf[screen] === page)
  const named = screens.find((screen) => page.endsWith(`/${screen}.html`))
  return named ?? (screens.length === 1 ? screens[0] : undefined)
}

/** One screen, to be used, with its page of the specification below it: beside the overview. */
export function OverviewPreview({ state, screen, onScreen, marked, onMarked }: Props) {
  const { t } = useTranslation()
  const marks = useStepMarks()
  const componentMarks = useComponentMarks()
  const [tagged, setTagged] = useState(false)
  const made = state.map.screens.find((s) => s.id === screen)
  const title = made?.title ?? state.planned.find((p) => p.id === screen)?.title ?? screen
  const narrow = useNarrow()
  const [share, setShare] = useShare(narrow ? 'overview-preview-narrow' : 'overview-preview', narrow ? 75 : 60)
  const [reveal, setReveal] = useState(false)
  // The page a link of the specification led to, for the screen it was followed on.
  const [followed, setFollowed] = useState({ screen, page: '' })
  const page =
    (followed.screen === screen && followed.page) || state.specOf[screen] || (made ? '' : (state.spec[0]?.file ?? ''))
  // Grows when a page of the specification is to be shown again.
  const [back, setBack] = useState(0)
  const screenRevision = usePageRevision(made ? featurePath(screen) : '', state.pageRevisions)
  const pageRevision = usePageRevision(page, state.pageRevisions)
  const steps = marks(state.map.interactions, screen)
  const hidden = state.hidden[screen]?.length ?? 0
  const parts = componentMarks(state.projectComponents, screen)
  const there = (id: string) => state.map.screens.some((s) => s.id === id) || state.planned.some((p) => p.id === id)

  const onMessage = (message: PreviewMessage) => {
    if (message.type !== 'ready') return
    if (state.spec.some((s) => s.file === message.page)) {
      // The one page shown already says nothing of a move.
      if (message.page === page) return
      // A page about one screen picks it; an index or a topic leaves the pick as it is.
      const of = ownerOf(state.specOf, message.page) ?? screen
      setFollowed({ screen: of, page: message.page })
      if (of !== screen) onScreen(of)
    } else if (message.screen && message.screen !== screen && there(message.screen)) onScreen(message.screen)
  }
  // A link to the screen already above: the specification stays.
  const onPage = (message: PreviewMessage) => {
    if (made && message.type === 'ready' && message.screen === screen) setBack((n) => n + 1)
    else onMessage(message)
  }

  return (
    <section className="overview-side">
      <div className="row overview-bar">
        <b>{title}</b>
        <span className="spacer" />
        {made && (
          <>
            {steps.length > 0 && (
              <button className={marked ? 'primary' : 'ghost'} aria-pressed={marked} onClick={() => onMarked(!marked)}>
                <Icon name="target" /> {t('screens.markSteps', { count: steps.length })}
              </button>
            )}
            {parts.length > 0 && (
              <button className={tagged ? 'primary' : 'ghost'} aria-pressed={tagged} onClick={() => setTagged(!tagged)}>
                <Icon name="blocks" /> {t('screens.markComponents', { count: parts.length })}
              </button>
            )}
            {hidden > 0 && (
              <label className="row">
                <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
                {t('screens.revealHidden', { count: hidden })}
              </label>
            )}
            <button onClick={() => (location.hash = screenHref(screen))}>{t('screens.toScreen')}</button>
          </>
        )}
      </div>
      {/* The panes in a box of their own, which the divider measures the pointer in. */}
      <div className="overview-panes">
        {made && (
          <div className="overview-screen" style={{ flexGrow: page ? share : 100 }}>
            <Preview
              path={featurePath(screen)}
              revision={screenRevision}
              title={t('screens.preview')}
              config={{ actions: marked, reveal, steps, parts: tagged ? parts : [] }}
              onMessage={onMessage}
            />
          </div>
        )}
        {made && page && <Divider share={share} onShare={setShare} stacked />}
        {page && (
          <div className="overview-spec" style={{ flexGrow: made ? 100 - share : 100 }}>
            <Preview
              key={`${screen}:${back}`}
              path={page}
              revision={pageRevision}
              title={t('tabs.spec')}
              onMessage={onPage}
            />
          </div>
        )}
      </div>
    </section>
  )
}
