import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { nameScreen, screenInAddress } from '../shell/address.ts'
import { featurePath } from '../shell/screenLink.ts'
import { Activity } from './Activity.tsx'
import { Composer } from './Composer.tsx'
import { FirstHint } from './FirstHint.tsx'
import { HandOff } from './HandOff.tsx'
import { renamed } from './renamed.ts'
import { ScreenList } from './ScreenList.tsx'
import { Stage } from './Stage.tsx'
import { useStepMarks } from './stepText.ts'
import { useMarking } from './useMarking.ts'
import { Violations } from './Violations.tsx'

/** Per project, the screen looked at last. */
const lastViewed = new Map<string | null, string>()

export function ScreensPage({ state, act }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const marks = useStepMarks()
  const [screen, setScreen] = useState(() => screenInAddress() || (lastViewed.get(state.path) ?? ''))
  const [reveal, setReveal] = useState(false)
  /** Frames everything on the screen that has a step. */
  const [marked, setMarked] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const { map } = state
  // A screen that was renamed while looked at is still the one to show.
  const gone = !!screen && !map.screens.some((s) => s.id === screen)
  const wanted = gone ? renamed(state.renames, screen) : screen
  const active =
    map.screens.find((s) => s.id === wanted) ?? map.screens.find((s) => s.id === map.start) ?? map.screens[0]
  // Kept by name from the start, so that a rename of the first screen shown is followed too.
  if (active && screen !== active.id) setScreen(active.id)
  useEffect(() => {
    const follow = () => {
      const named = screenInAddress()
      if (named) setScreen(named)
    }
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])
  const shown = active?.id
  // Kept for coming back from another tab, and in the address for loading again.
  useEffect(() => {
    if (!shown) return
    lastViewed.set(state.path, shown)
    nameScreen(shown)
  })
  const revision = usePageRevision(active ? featurePath(active.id) : '', state.pageRevisions)
  const marking = useMarking({
    draftKey: `${state.path}\0comment`,
    place: active?.id ?? '',
    revision,
  })
  if (!active) return null
  const commentsOn = (name: string) => state.comments.filter((c) => c.screen === name)
  // Those on the specification are seen there.
  const onScreens = state.comments.filter((c) => !c.screen.startsWith('spec/'))

  const go = (name: string) => {
    if (name === active.id) return
    setScreen(name)
    marking.setSelected(null)
    marking.thaw()
  }

  const onMessage = (message: PreviewMessage) => {
    marking.onMessage(message)
    if (message.type === 'ready' && message.screen) go(message.screen)
    if (message.type === 'located') setMissing(message.missing)
  }

  const addComment = async () => {
    if ((await act('add_comment', marking.input())) === undefined) return
    marking.done()
    notify(t('notice.commentAdded'))
  }

  const showComment = (c: Comment) => {
    setScreen(c.screen)
    marking.show(c, c.screen)
  }

  return (
    <main className="screens">
      <ScreenList state={state} active={active.id} onOpen={go} />
      <Stage
        {...marking.stage}
        path={featurePath(active.id)}
        revision={revision}
        reload={marking.reload}
        config={{
          ...marking.config(commentsOn(active.id)),
          reveal,
          actions: marked,
          steps: marks(map.interactions, active.id),
        }}
        stepCount={map.interactions.filter((i) => i.from === active.id).length}
        marked={marked}
        onMarked={setMarked}
        hiddenCount={state.hidden[active.id]?.length ?? 0}
        reveal={reveal}
        onReveal={setReveal}
        onMessage={onMessage}
        notice={<Violations key={active.id} problems={state.violations[active.id] ?? []} />}
      />
      <aside>
        <Activity
          state={state}
          act={act}
          comments={onScreens}
          missing={missing}
          screen={active.id}
          selected={marking.selected?.at.id}
          onShow={showComment}
        >
          {map.screens.length === 1 && !onScreens.length && <FirstHint project={state.name} />}
        </Activity>
        <div className="dock">
          <Composer
            {...marking.composer}
            selected={marking.selected}
            onClear={() => marking.setSelected(null)}
            onSubmit={() => void addComment()}
          />
        </div>
        <HandOff act={act} comments={state.comments} project={state.name} />
      </aside>
    </main>
  )
}
