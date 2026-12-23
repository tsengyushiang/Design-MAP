import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageProps } from '../../api/types.ts'
import { useFeedback } from '../../components/feedback.ts'
import type { PreviewMessage } from '../../components/Preview.tsx'
import { useDraft } from '../../components/useDraft.ts'
import { parseScreenHref } from '../shell/screenLink.ts'
import { Suggestions } from '../suggestions/Suggestions.tsx'
import { CommentList } from './CommentList.tsx'
import { Composer } from './Composer.tsx'
import { FirstHint } from './FirstHint.tsx'
import { HandOff } from './HandOff.tsx'
import { markers } from './markers.ts'
import { EMPTY, fill, mentioned, NOTHING, type Writing } from './placeholders.ts'
import { ScreenList } from './ScreenList.tsx'
import { Stage } from './Stage.tsx'
import { Violations } from './Violations.tsx'
import { elementKind, WIDTHS, type Mode, type Selection } from './types.ts'

export function ScreensPage({ state, act, revision }: PageProps) {
  const { t } = useTranslation()
  const { notify } = useFeedback()
  // Other pages link to a screen, or to one element on it.
  const [link] = useState(() => parseScreenHref(location.hash))
  const [screen, setScreen] = useState(link.screen)
  const [width, setWidth] = useState(WIDTHS.desktop.width)
  const [mode, setMode] = useState<Mode>(link.element ? 'comment' : 'preview')
  const [selected, setSelected] = useState<Selection | null>(() =>
    link.element ? { id: link.element, text: link.text, tag: '', screen: link.screen, scroll: true } : null,
  )
  const [elementState, setElementState] = useState('default')
  const [modal, setModal] = useState('')
  const [reveal, setReveal] = useState(false)
  const [caret, setCaret] = useState<{ at: number } | null>(null)
  // One comment in the making per project. It stays while other elements and screens are visited.
  const [draft, setDraft] = useDraft(`${state.path}\0comment`, '')
  const writing: Writing = draft ? JSON.parse(draft.text) : NOTHING
  const setWriting = (next: Writing) => setDraft(next.text ? { text: JSON.stringify(next), base: '' } : null)

  // A link followed while this page is shown.
  useEffect(() => {
    const follow = () => {
      const next = parseScreenHref(location.hash)
      if (!next.screen) return
      setScreen(next.screen)
      if (next.element) setMode('comment')
      setModal('')
      setElementState('default')
      setSelected(
        next.element ? { id: next.element, text: next.text, tag: '', screen: next.screen, scroll: true } : null,
      )
    }
    addEventListener('hashchange', follow)
    return () => removeEventListener('hashchange', follow)
  }, [])

  /** Turns annotating on or off. What is open in the preview stays open. */
  const onKey = (key: string) => {
    if (key === 'c' || key === 'C') setMode(mode === 'comment' ? 'preview' : 'comment')
    if (key === 'Escape') setMode('preview')
  }
  const latestKey = useRef(onKey)
  latestKey.current = onKey
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || (event.target as Element).closest('input, textarea, select')) return
      latestKey.current(event.key)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])

  const { map } = state
  const active =
    map.screens.find((s) => s.id === screen) ?? map.screens.find((s) => s.id === map.start) ?? map.screens[0]
  if (!active) return null
  const open = map.screens.some((s) => s.id === modal) ? modal : ''
  // What is in front: the open modal, or else the screen.
  const front = open || active.id
  const commentsOn = (name: string) => state.comments.filter((c) => c.screen === name)
  const commenting = mode === 'comment'

  const go = (name: string) => {
    setScreen(name)
    setSelected(null)
    setModal('')
    setElementState('default')
  }

  /** `from` is the screen the message came from: the main one or the open modal. */
  const onMessage = (from: string) => (message: PreviewMessage) => {
    if (message.type === 'key') onKey(message.key)
    if (message.type === 'select') {
      if (EMPTY.test(writing.text)) {
        const name = message.text.slice(0, 20) || t(`element.${elementKind(message.tag)}`)
        const next = fill(writing, message.id, from, name)
        setWriting(next.writing)
        setCaret({ at: next.caret })
      } else {
        setSelected({ ...message, screen: from })
        setElementState('default')
      }
    }
    if (message.type !== 'trigger') return
    // Changes of blocks happen in the preview itself.
    const link = map.interactions.find((i) => !i.targets && i.from === from && message.ids.includes(i.element))
    if (link?.type === 'navigate') go(link.to)
    else if (link) setModal(link.to)
  }

  const addComment = async () => {
    const refs = mentioned(writing)
    // About the chosen element, or else the first place pointed at, or else the whole screen.
    const about = selected ?? refs[0]
    const input = {
      screen: about?.screen ?? front,
      elementId: about?.id,
      comment: writing.text,
      state: selected ? elementState : 'default',
      viewport: Object.values(WIDTHS).find((s) => s.width === width)?.viewport,
      refs,
    }
    if ((await act('add_comment', input)) === undefined) return
    setDraft(null)
    setSelected(null)
    notify(t('notice.commentAdded'))
  }

  const linked = (from: string) => map.interactions.filter((i) => i.from === from).map((i) => i.element)
  const config = (name: string) => ({
    mode,
    reveal,
    selected: commenting && selected?.screen === name ? selected.id : undefined,
    picked: commenting
      ? mentioned(writing)
          .filter((r) => r.screen === name)
          .map((r) => r.id)
      : [],
    markers: markers(commentsOn(name)),
    linked: commenting ? [] : linked(name),
    actions: map.interactions.filter((i) => i.from === name && i.targets),
  })

  return (
    <main className="screens">
      <ScreenList state={state} act={act} active={active.id} editable onOpen={go} />
      <Stage
        screen={active.id}
        modal={open}
        revision={revision}
        width={width}
        mode={mode}
        config={{
          ...config(active.id),
          state: elementState,
          scroll: selected?.scroll,
        }}
        modalConfig={config(open)}
        hiddenCount={state.hidden[front]?.length ?? 0}
        reveal={reveal}
        onReveal={setReveal}
        onWidth={setWidth}
        onMode={setMode}
        onCloseModal={() => setModal('')}
        onMessage={onMessage}
        notice={<Violations key={active.id} problems={state.violations[active.id] ?? []} />}
      />
      <aside>
        <div className="aside-body">
          {map.screens.length === 1 && !state.comments.length && <FirstHint project={state.name} />}
          <Composer
            writing={writing}
            onWriting={setWriting}
            selected={selected}
            onClear={() => setSelected(null)}
            annotating={commenting}
            onPoint={() => setMode('comment')}
            caret={caret}
            onSubmit={() => void addComment()}
          />
          <Suggestions state={state} act={act} revision={revision} />
          <CommentList
            act={act}
            comments={commentsOn(front)}
            selected={selected?.id}
            onShow={(c) => {
              setMode('comment')
              setSelected({ id: c.elementId, text: c.elementText, tag: '', screen: c.screen, scroll: true })
              setElementState(c.state)
            }}
          />
        </div>
        <HandOff act={act} comments={state.comments} />
      </aside>
    </main>
  )
}
