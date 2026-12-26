import { useEffect, useState, useRef } from 'react'
import type { Comment } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { usePageRevision } from '../../components/usePageRevision.ts'
import { nameScreen, screenInAddress } from '../shell/address.ts'
import { featurePath } from '../shell/screenLink.ts'
import { ChangeBar, ChangeList } from './ChangeList.tsx'
import { Commenting } from './Commenting.tsx'
import { useComponentMarks } from './componentMarks.ts'
import { FirstHint } from './FirstHint.tsx'
import { LayoutProblems } from './LayoutProblems.tsx'
import { renamed } from './renamed.ts'
import { ScreenList } from './ScreenList.tsx'
import { Stage } from './Stage.tsx'
import { StateBoard } from './StateBoard.tsx'
import { useStepMarks } from './stepText.ts'
import { UncoveredList } from './UncoveredList.tsx'
import { useLastChange } from './useLastChange.ts'
import { useStates } from './useStates.ts'
import { useMarking } from './useMarking.ts'
import { Violations } from './Violations.tsx'

/** Per project, the screen looked at last. */
const lastViewed = new Map<string | null, string>()

export function ScreensPage({ state, act }: PageProps) {
  const marks = useStepMarks()
  const componentMarks = useComponentMarks()
  const [screen, setScreen] = useState(() => screenInAddress() || (lastViewed.get(state.path) ?? ''))
  /** Frames everything on the screen that has a step. */
  const [marked, setMarked] = useState(false)
  /** Tags every copy of a component on the screen. */
  const [tagged, setTagged] = useState(false)
  const [missing, setMissing] = useState<string[]>([])
  /** The list of what the last message changed takes the place of the preview. */
  const change = useLastChange(state)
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
  const views = useStates(state.map.states, active?.id ?? '')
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
    marking.thaw()
  }

  const onMessage = (message: PreviewMessage) => {
    marking.onMessage(message)
    if (message.type === 'ready' && message.screen) go(message.screen)
    if (message.type === 'located') setMissing(message.missing)
  }

  // Typed about another screen, a comment goes there, without what this one is held as.
  const elsewhere = (on: string) => {
    const from = map.screens.find((s) => s.id === renamed(state.renames, on) && s.id !== active.id)
    return (
      from && { title: from.title, input: { screen: from.id, state: undefined, frozen: undefined, view: undefined } }
    )
  }

  const parts = componentMarks(state.projectComponents, active.id)

  const openChange = (index: number) => {
    const { screen: on, name } = change.entries[index]
    change.open(index)
    go(on)
    views.showView(on, name)
  }
  const entry = change.at === null ? undefined : change.entries[change.at]
  // Framed only while what shows is what was opened.
  const differing = entry?.screen === active.id && entry.name === (views.view ?? '') ? entry.elements : undefined

  const showComment = (c: Comment) => {
    change.leave()
    setScreen(c.screen)
    marking.show(c, c.screen)
    views.showView(c.screen, c.view)
  }

  return (
    <main className="screens">
      <ScreenList
        state={state}
        active={active.id}
        listing={change.listing}
        onList={() => change.list(!change.listing)}
        onOpen={(name) => {
          change.leave()
          go(name)
        }}
      />
      {change.listing ? (
        <ChangeList state={state} change={change} onOpen={openChange} />
      ) : (
        <Stage
          {...marking.stage}
          path={featurePath(active.id)}
          revision={revision}
          reload={marking.reload}
          query={views.query}
          config={{
            ...marking.config(commentsOn(active.id)),
            actions: marked,
            steps: marks(map.interactions, active.id),
            parts: tagged ? parts : [],
            changes: differing,
          }}
          stepCount={map.interactions.filter((i) => i.from === active.id).length}
          marked={marked}
          onMarked={setMarked}
          componentCount={parts.length}
          tagged={tagged}
          onTagged={setTagged}
          states={views.toggle}
          board={
            views.board ? (
              <StateBoard
                key={active.id}
                state={state}
                screen={active.id}
                onOpen={(name) => views.showView(active.id, name)}
              />
            ) : undefined
          }
          onCompose={marking.compose}
          onMessage={onMessage}
          notice={
            <>
              <ChangeBar change={change} onOpen={openChange} />
              <Violations key={active.id} problems={state.violations[active.id] ?? []} />
              <LayoutProblems
                key={`layout ${active.id}`}
                problems={state.layout[active.id] ?? []}
                onShow={(name) => views.showView(active.id, name)}
              />
              <UncoveredList key={`uncovered ${active.id}`} items={state.uncovered[active.id] ?? []} />
            </>
          }
        />
      )}
      <Commenting
        marking={marking}
        state={state}
        act={act}
        comments={onScreens}
        handOff={state.comments}
        missing={missing}
        screen={active.id}
        onShow={showComment}
        elsewhere={elsewhere}
        input={(input) => ({ ...(views.view && { view: views.view }), ...input })}
        hint={
          map.screens.length === 1 && !onScreens.length && !state.prompts.length ? (
            <FirstHint project={state.name} />
          ) : undefined
        }
      />
    </main>
  )
}
