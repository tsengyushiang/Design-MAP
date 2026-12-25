import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment, CommentRef, Frozen, Locator } from '../../../shared/types.ts'
import { forgetStored, type PreviewMessage } from '../../components/Preview.tsx'
import { useDraft } from '../../components/useDraft.ts'
import { locatorOf, markers } from './markers.ts'
import { insert, locatorOfRef, mentioned, NOTHING, numberOf, type Writing } from './placeholders.ts'
import { elementKind, WIDTHS, widthOf, type Mode, type Selection } from './types.ts'

/** What the preview is frozen as, to be kept with a comment. */
interface Held {
  state: string
  how: Frozen
}

interface Options {
  /** Nothing can be annotated here: the preview is only used. */
  off?: boolean
  /** One comment in the making is kept under this name. */
  draftKey: string
  /** What the preview shows: a screen, or a variant of a component. */
  place: string
  revision: number
  /** An element was chosen as what the comment is about. */
  onPick?: () => void
}

/**
 * Annotating a preview: choosing elements, pointing at more of them while writing, and freezing.
 * Screens and components work the same way.
 */
export function useMarking({ draftKey, place, revision, onPick, off }: Options) {
  const { t } = useTranslation()
  const [width, setWidth] = useState(WIDTHS.desktop.width)
  const [mode, setMode] = useState<Mode>('preview')
  const [selected, setSelected] = useState<Selection | null>(null)
  /** Where the cursor last was in the comment, and the place the pointer is over. */
  const cursor = useRef(Infinity)
  const [pointed, setPointed] = useState<CommentRef | null>(null)
  const [shownState, setShownState] = useState('default')
  const [freeze, setFreeze] = useState<boolean>()
  const [held, setHeld] = useState<Held | null>(null)
  const [replay, setReplay] = useState<(Frozen & { n: number }) | null>(null)
  const [reload, setReload] = useState(0)
  const [caret, setCaret] = useState<{ at: number } | null>(null)
  // It stays while other elements and screens are visited.
  const [draft, setDraft] = useDraft(draftKey, '')
  const writing: Writing = draft ? JSON.parse(draft.text) : NOTHING
  const setWriting = (next: Writing) =>
    setDraft(next.text ? { text: JSON.stringify({ ...next, on: next.on ?? writing.on ?? place }), base: '' } : null)

  /** Forgets what was held: a page that loads again is not frozen. */
  const thaw = useCallback(() => {
    setFreeze(undefined)
    setHeld(null)
    setReplay(null)
  }, [])

  useEffect(thaw, [revision, thaw])

  const release = () => {
    setFreeze(false)
    setHeld(null)
    setReplay(null)
  }

  const onFreeze = (on: boolean) => {
    if (!on) return release()
    setMode('comment')
    setFreeze(true)
  }

  /** Turns annotating on or off. What is open in the preview stays open. */
  const onKey = (key: string) => {
    if (off) return
    if (key === 'f' || key === 'F' || key === 'F2') onFreeze(true)
    if (key === 'c' || key === 'C') {
      if (held) release()
      setMode(mode === 'comment' ? 'preview' : 'comment')
    }
    // The first Escape releases what is frozen, the next one stops annotating.
    if (key === 'Escape') {
      if (held) release()
      else setMode('preview')
    }
  }
  const latestKey = useRef(onKey)
  latestKey.current = onKey
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey) return
      const typing = (event.target as Element).closest('input, textarea, select')
      if (typing && event.key !== 'F2') return
      latestKey.current(event.key)
    }
    addEventListener('keydown', press)
    return () => removeEventListener('keydown', press)
  }, [])

  const onMessage = (message: PreviewMessage) => {
    if (message.type === 'key') onKey(message.key)
    if (message.type === 'frozen') {
      setHeld(message.on ? { state: message.state, how: message.frozen } : null)
      if (message.on) {
        setFreeze(true)
        setMode('comment')
      }
    }
    if (message.type !== 'select') return
    const { at, tag, text, trail } = message
    // With nothing written yet, a click says what the comment is about. After that it
    // points at a second place from where the cursor is.
    if (writing.text.trim()) {
      const name = text.slice(0, 20) || t(`element.${elementKind(tag)}`)
      const next = insert(writing, cursor.current, at, place, name)
      cursor.current = next.caret
      setWriting(next.writing)
      setCaret({ at: next.caret })
    } else {
      setSelected({ at, tag, text, trail, screen: place })
      setShownState('default')
      onPick?.()
    }
  }

  const commenting = mode === 'comment'
  const here = mentioned(writing).filter((r) => r.screen === place)

  return {
    width,
    mode,
    selected,
    setSelected,
    writing,
    held,
    release,
    thaw,
    /** The preview is loaded anew when this changes. */
    reload,
    /** What the preview is told to mark. */
    config: (comments: Comment[]) => ({
      mode,
      freeze,
      replay: replay ?? undefined,
      selected:
        pointed?.screen === place
          ? locatorOfRef(pointed)
          : commenting && selected?.screen === place
            ? selected.at
            : undefined,
      state: shownState,
      scroll: selected?.scroll,
      picked: commenting ? here.map(locatorOfRef) : [],
      markers: [
        ...markers(comments),
        ...here.map((r) => ({ at: locatorOfRef(r), label: String.fromCharCode(0x245f + numberOf(r)) })),
      ],
    }),
    stage: {
      width,
      mode,
      frozen: !!held,
      onWidth: setWidth,
      onMode: (next: Mode) => {
        if (held) release()
        setMode(next)
      },
      onFreeze,
      onReload: () => {
        forgetStored()
        thaw()
        setReload((n) => n + 1)
      },
    },
    composer: {
      writing,
      onWriting: setWriting,
      onCursor: (at: number) => (cursor.current = at),
      onHover: setPointed,
      caret,
    },
    onMessage,
    /** Continues typing at the end of the comment. */
    focusBox: () => setCaret({ at: writing.text.length }),
    /** What a new comment says about what is on screen. */
    input: () => {
      const refs = mentioned(writing)
      // The chosen element, or else the first place pointed at.
      const aimed: { at: Locator; screen: string } | undefined =
        selected ?? (refs[0] && { at: locatorOfRef(refs[0]), screen: refs[0].screen })
      const clicks = held?.how.trail ?? selected?.trail ?? []
      return {
        screen: aimed?.screen ?? place,
        elementId: aimed?.at.id,
        item: aimed?.at.item,
        key: aimed?.at.key,
        selector: aimed?.at.selector,
        text: selected?.text,
        comment: writing.text,
        state: held?.state,
        frozen: held?.how ?? (clicks.length ? { trail: clicks } : undefined),
        viewport: Object.values(WIDTHS).find((s) => s.width === width)?.viewport,
        refs,
      }
    },
    /** The comment was added. */
    done: () => {
      setDraft(null)
      setSelected(null)
      release()
    },
    /** Brings the preview back into the state a comment was made in. */
    show: (c: Comment, on: string) => {
      setMode('comment')
      setSelected({ at: locatorOf(c), text: c.elementText, tag: '', screen: on, scroll: true })
      setWidth(widthOf(c.viewport))
      setShownState(c.state)
      setFreeze(undefined)
      setHeld(null)
      setReplay(c.frozen ? { ...c.frozen, n: 1 } : null)
      // Done again on a page as it was at the start.
      if (c.frozen) setReload((n) => n + 1)
    },
  }
}
