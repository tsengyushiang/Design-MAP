import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment, Interaction } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { featurePath } from '../shell/screenLink.ts'
import { Activity } from './Activity.tsx'
import { Composer } from './Composer.tsx'
import { Drafts } from './Drafts.tsx'
import { FirstHint } from './FirstHint.tsx'
import { HandOff } from './HandOff.tsx'
import { ScreenList } from './ScreenList.tsx'
import { Stage } from './Stage.tsx'
import { StepList, useStepText } from './StepList.tsx'
import { useMarking } from './useMarking.ts'
import { Violations } from './Violations.tsx'

export function ScreensPage({ state, act, revision }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  const words = useStepText()
  const [screen, setScreen] = useState('')
  const [reveal, setReveal] = useState(false)
  const [step, setStep] = useState('')
  const [unseen, setUnseen] = useState<string[]>([])
  /** Frames everything on the screen that has a step. */
  const [marked, setMarked] = useState(false)
  /** The step the comment being written is about. */
  const [about, setAbout] = useState('')
  const [missing, setMissing] = useState<string[]>([])
  const { map } = state
  const active =
    map.screens.find((s) => s.id === screen) ?? map.screens.find((s) => s.id === map.start) ?? map.screens[0]
  const marking = useMarking({
    draftKey: `${state.path}\0comment`,
    place: active?.id ?? '',
    revision,
    onPick: () => setAbout(''),
  })
  if (!active) return null
  const commentsOn = (name: string) => state.comments.filter((c) => c.screen === name)

  const go = (name: string) => {
    if (name === active.id) return
    setScreen(name)
    marking.setSelected(null)
    marking.thaw()
  }

  const onMessage = (message: PreviewMessage) => {
    marking.onMessage(message)
    if (message.type === 'ready' && message.screen) go(message.screen)
    if (message.type === 'located') {
      setMissing(message.missing)
      setUnseen(message.unseen)
    }
  }

  const addComment = async () => {
    const input = { ...marking.input(), step: about || undefined }
    if ((await act('add_comment', input)) === undefined) return
    marking.done()
    setAbout('')
    notify(t('notice.commentAdded'))
  }

  const showComment = (c: Comment) => {
    setScreen(c.screen)
    setStep(c.step ?? '')
    marking.show(c, c.screen)
  }

  const selectStep = (next: Interaction) => {
    if (marking.held) marking.release()
    go(next.from)
    setStep(next.id)
  }

  const aboutStep = map.interactions.find((i) => i.id === about)
  const current = map.interactions.find((i) => i.id === step && i.from === active.id)
  const perStep = new Map(
    map.interactions.map((i) => [
      i.id,
      state.comments.filter((c) => c.step === i.id && c.status !== 'resolved').length,
    ]),
  )

  return (
    <main className="screens">
      <ScreenList
        state={state}
        act={act}
        active={active.id}
        editable
        onOpen={(name) => {
          setStep('')
          go(name)
        }}
      >
        <StepList
          steps={map.interactions}
          screen={active.id}
          selected={step}
          unseen={unseen}
          comments={perStep}
          onSelect={selectStep}
          onComment={(next) => {
            selectStep(next)
            marking.setSelected(null)
            setAbout(next.id)
            marking.focusBox()
          }}
        />
      </ScreenList>
      <Stage
        {...marking.stage}
        path={featurePath(active.id)}
        revision={revision + marking.reload}
        config={{
          ...marking.config(commentsOn(active.id)),
          reveal,
          actions: marked,
          // Asked about so that steps not on the screen yet are marked before one is chosen.
          steps: map.interactions
            .filter((i) => i.from === active.id)
            .map((i) => ({ id: i.id, at: { id: i.element, item: i.item, key: i.key, selector: i.selector } })),
          // Framed on the screen, with what should happen beside it.
          step: current && { id: current.element, item: current.item, key: current.key, selector: current.selector },
          note: current && [words(current).expected, current.notes].filter(Boolean).join('\n'),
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
          missing={missing}
          screen={active.id}
          selected={marking.selected?.at.id}
          onShow={showComment}
        >
          {map.screens.length === 1 && !state.comments.length && <FirstHint project={state.name} />}
        </Activity>
        <Drafts
          act={act}
          comments={state.comments.filter((c) => c.status === 'draft')}
          missing={missing}
          screen={active.id}
          selected={marking.selected?.at.id}
          onShow={showComment}
        />
        <div className="dock">
          <Composer
            {...marking.composer}
            selected={marking.selected}
            step={aboutStep && words(aboutStep).action}
            onClear={() => {
              marking.setSelected(null)
              setAbout('')
            }}
            onSubmit={() => void addComment()}
          />
        </div>
        <HandOff act={act} comments={state.comments} project={state.name} />
      </aside>
    </main>
  )
}
