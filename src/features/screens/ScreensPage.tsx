import { useEffect, useState, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { nameScreen, screenInAddress } from '../shell/address.ts'
import { featurePath } from '../shell/screenLink.ts'
import { Activity } from './Activity.tsx'
import { useComponentMarks } from './componentMarks.ts'
import { Composer } from './Composer.tsx'
import { FirstHint } from './FirstHint.tsx'
import { HandOff } from './HandOff.tsx'
import { mentioned } from './placeholders.ts'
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
  const componentMarks = useComponentMarks()
  const [screen, setScreen] = useState(() => screenInAddress() || (lastViewed.get(state.path) ?? ''))
  const [reveal, setReveal] = useState(false)
  /** Frames everything on the screen that has a step. */
  const [marked, setMarked] = useState(false)
  /** Tags every copy of a component on the screen. */
  const [tagged, setTagged] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  const { map } = state
  // A screen that was renamed while looked at is still the one to show.
  const gone = !!screen && !map.screens.some((s) => s.id === screen)
  const wanted = gone ? renamed(state.renames, screen) : screen
  const active =
    map.screens.find((s) => s.id === wanted) ?? map.screens.find((s) => s.id === map.start) ?? map.screens[0]
  // Kept by name from the start, so that a rename of the first screen shown is followed too.
  if (active && screen !== active.id) setScreen(active.id)
  const shown = active?.id
  // Kept for coming back from another tab, and in the address for loading again. An address that
  // names no screen is given the one shown.
  useEffect(() => {
    if (!shown) return
    lastViewed.set(state.path, shown)
    if (screenInAddress() === '') nameScreen(shown)
  })
  // From one screen to another is a step of its own, unless the one left is gone, as after a rename.
  useEffect(() => {
    const named = screenInAddress()
    if (shown && named)
      nameScreen(
        shown,
        map.screens.some((s) => s.id === named),
      )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when another screen is shown
  }, [shown])
  const revision = usePageRevision(active ? featurePath(active.id) : '', state.pageRevisions)
  const marking = useMarking({
    draftKey: `${state.path}\0comment`,
    place: active?.id ?? '',
    revision,
  })
  // Back, Forward and links of the app. Listened to once: a listener added anew while the event is
  // being handled, as when the page renders in between, would miss it.
  const follow = useRef(() => {})
  follow.current = () => {
    const named = screenInAddress()
    if (!named || named === shown) return
    setScreen(named)
    marking.setSelected(null)
    marking.thaw()
  }
  useEffect(() => {
    const listen = () => follow.current()
    addEventListener('hashchange', listen)
    return () => removeEventListener('hashchange', listen)
  }, [])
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

  // Where the comment in the making was begun, when no element says where it belongs.
  const begun = !marking.selected && !mentioned(marking.writing).length && marking.writing.on
  const from = begun ? map.screens.find((s) => s.id === renamed(state.renames, begun) && s.id !== active.id) : undefined

  const addComment = async () => {
    // Typed about another screen, it goes there, without what this one is held as.
    const input = { ...marking.input(), ...(from && { screen: from.id, state: undefined, frozen: undefined }) }
    if ((await act('add_comment', input)) === undefined) return
    marking.done()
    notify(t('notice.commentAdded'))
  }

  const parts = componentMarks(state.projectComponents, active.id)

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
          parts: tagged ? parts : [],
        }}
        stepCount={map.interactions.filter((i) => i.from === active.id).length}
        marked={marked}
        onMarked={setMarked}
        componentCount={parts.length}
        tagged={tagged}
        onTagged={setTagged}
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
          {map.screens.length === 1 && !onScreens.length && !state.prompts.length && <FirstHint project={state.name} />}
        </Activity>
        <div className="dock">
          <Composer
            {...marking.composer}
            selected={marking.selected}
            from={
              from && {
                title: from.title,
                onClear: () => marking.composer.onWriting({ ...marking.writing, on: active.id }),
              }
            }
            onClear={() => marking.setSelected(null)}
            onSubmit={() => void addComment()}
          />
        </div>
        <HandOff act={act} comments={state.comments} project={state.name} />
      </aside>
    </main>
  )
}
