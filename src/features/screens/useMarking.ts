import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Comment, Frozen } from '../../../shared/types.ts'
import { forgetStored, type PreviewMessage } from '../../components/Preview.tsx'
import { shorten } from '../../components/text.ts'
import { useDraft } from '../../components/useDraft.ts'
import { locatorOf, markers } from './markers.ts'
import { insert, locatorOfRef, markOfRef, mentioned, NOTHING, remove, type Writing } from './placeholders.ts'
import { elementKind, WIDTHS, widthOf, type Anchor, type Mode, type Reading, type Selection } from './types.ts'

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
}

/**
 * Annotating a preview: choosing elements, pointing at more of them while writing, and freezing.
 * Screens and components work the same way.
 */
export function useMarking({ draftKey, place, revision, off }: Options) {
  const { t } = useTranslation()
  const [width, setWidth] = useState(WIDTHS.desktop.width)
  const [mode, setMode] = useState<Mode>('preview')
  const [selected, setSelected] = useState<Selection | null>(null)
  /** Where the cursor last was in the comment. */
  const cursor = useRef(Infinity)
  /** The comment window: writing one, or reading those of a number. */
  const [open, setOpen] = useState(false)
  const [reading, setReading] = useState<Reading | null>(null)
  /** Where the @ is that the next element clicked takes the place of. */
  const [asked, setAsked] = useState<number | null>(null)
  /** The element the window for writing sits beside. */
  const [picked, setPicked] = useState<Anchor | null>(null)
  /** Where the preview says the element of the window is. */
  const [seen, setSeen] = useState<Pick<Anchor, 'rect'> & { of: string }>()
  const [freeze, setFreeze] = useState<boolean>()
  const [held, setHeld] = useState<Held | null>(null)
  const [replay, setReplay] = useState<(Frozen & { n: number }) | null>(null)
  const [reload, setReload] = useState(0)
  /** Where typing goes on, and what is to be typed there first, in place of what. */
  const [caret, setCaret] = useState<{ at: number; put?: { from: number; to: number; text: string } } | null>(null)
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

  // What was chosen belongs to the page it is on. The text stays.
  const [was, setWas] = useState(place)
  if (was !== place) {
    setWas(place)
    setOpen(false)
    setAsked(null)
    setSelected(null)
    setPicked(null)
    if (reading && reading.screen !== place) setReading(null)
  }

  /** Takes out what a ✕ in the preview is on: a place in the text, or else what the comment is about. */
  const unpick = (label: string) => {
    const ref = writing.refs.find((r) => r.label === label)
    // The ✕ on what the comment is about lets go of it and closes; the text waits for the next one.
    if (!ref) {
      setSelected(null)
      setPicked(null)
      return setOpen(false)
    }
    setWriting(remove(writing, ref))
  }

  // Only a comment on the whole page takes places.
  const picking = open && !off && !selected && asked !== null && /[@＠]/.test(writing.text[asked] ?? '') ? asked : null

  const close = () => {
    setAsked(null)
    setOpen(false)
    setReading(null)
    // With nothing written there is nothing the element was chosen for.
    if (!writing.text.trim()) {
      setSelected(null)
      setPicked(null)
    }
  }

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
    // Escape closes the comment window first, then releases what is frozen, then stops annotating.
    if (key === 'Escape') {
      if (picking !== null) setAsked(null)
      else if (open || reading) close()
      else if (held) release()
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
    if (message.type === 'away') close()
    // Where there is no element to take, a comment on the whole page is left all the same.
    if (message.type === 'miss' && open && !selected && picking === null) close()
    if (message.type === 'unpick') unpick(message.unpick)
    if (message.type === 'anchor') setSeen({ of: message.of, rect: message.rect })
    if (message.type === 'marker') {
      setAsked(null)
      setOpen(false)
      setReading({ ids: message.ids, at: message.at, screen: place })
      setSeen(undefined)
    }
    if (message.type !== 'select') return
    const { at, tag, text, trail, rect, point } = message
    // A comment on the whole page takes an element only for an @. Any other click just closes it.
    if (open && !selected) {
      if (picking === null) return close()
      // A token goes by its name: a value cut short would read as another one.
      const name = at.key?.startsWith('--') ? at.key : shorten(text, 20) || t(`element.${elementKind(tag)}`)
      const without = writing.text.slice(0, picking) + writing.text.slice(picking + 1)
      const next = insert({ ...writing, text: without }, picking, at, place, name)
      cursor.current = next.caret
      // The box types it in itself, so that it can be undone like anything typed.
      setWriting({ ...writing, refs: next.writing.refs })
      setCaret({ at: next.caret, put: { from: picking, to: picking + 1, text: next.added } })
      return setAsked(null)
    }
    // A comment on an element keeps to it once something is written: the click does nothing.
    if (open && writing.text.trim()) return setCaret({ at: Math.min(cursor.current, writing.text.length) })
    setReading(null)
    setOpen(true)
    // A closed comment on the whole page that has places comes back as it was.
    if (!open && !selected && mentioned(writing).length) return setPicked(null)
    setPicked({ at, screen: place, point })
    setSeen({ of: JSON.stringify(at), rect })
    setSelected({ at, tag, text, trail, screen: place })
    // What was already typed goes to where the element is.
    if (writing.text) setWriting({ ...writing, on: place })
  }

  const writingHere = open && !off
  const reads = reading?.screen === place ? reading : null
  const here = writingHere ? mentioned(writing).filter((r) => r.screen === place) : []
  const about = writingHere && selected?.screen === place ? selected : undefined
  const subject = picked?.screen === place ? picked : selected?.screen === place ? selected : undefined
  const anchorAt = reads?.at ?? (writingHere ? subject?.at : undefined)

  return {
    width,
    mode,
    place,
    selected,
    /** Opens the window for a comment on the whole page. */
    compose: () => {
      setAsked(null)
      setSelected(null)
      setPicked(null)
      setReading(null)
      setOpen(true)
    },
    close,
    open: writingHere,
    reading: reads,
    /** The element the comment window belongs to, and where the preview shows it. */
    anchor: {
      key: anchorAt ? JSON.stringify(anchorAt) : '',
      rect: anchorAt && seen?.of === JSON.stringify(anchorAt) ? seen.rect : null,
      point: !reads && picked?.screen === place ? picked.point : undefined,
    },
    writing,
    held,
    release,
    thaw,
    /** The preview is loaded anew when this changes. */
    reload,
    /** What the preview is told to mark. */
    config: (comments: Comment[]) => ({
      // For an @ the preview picks, whatever it is set to, and only that long.
      mode: picking === null ? mode : 'comment',
      // The click that closes a comment on the whole page is not the page's.
      guard: writingHere && !selected && picking === null,
      freeze,
      replay: replay ?? undefined,
      selected: reads?.at ?? about?.at,
      state: reads?.state ?? 'default',
      scroll: reads?.scroll,
      anchor: anchorAt,
      picked: here.map(locatorOfRef),
      markers: [
        ...markers(comments),
        ...here.map((r) => ({ at: locatorOfRef(r), label: markOfRef(r), unpick: r.label })),
        ...(about ? [{ at: about.at, label: '✕', unpick: '' }] : []),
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
      picking: picking !== null,
      onPicking: setAsked,
      caret,
    },
    onMessage,
    /** Continues typing at the end of the comment. */
    focusBox: () => setCaret({ at: writing.text.length }),
    /** What a new comment says about what is on screen. */
    input: () => {
      const clicks = held?.how.trail ?? selected?.trail ?? []
      return {
        screen: selected?.screen ?? place,
        elementId: selected?.at.id,
        item: selected?.at.item,
        key: selected?.at.key,
        selector: selected?.at.selector,
        text: selected?.text,
        comment: writing.text,
        state: held?.state,
        frozen: held?.how ?? (clicks.length ? { trail: clicks } : undefined),
        viewport: Object.values(WIDTHS).find((s) => s.width === width)?.viewport,
        refs: mentioned(writing),
      }
    },
    /** The comment was added. */
    done: () => {
      setAsked(null)
      setDraft(null)
      setSelected(null)
      setPicked(null)
      setOpen(false)
      release()
    },
    /** Brings the preview back into the state a comment was made in. */
    show: (c: Comment, on: string) => {
      setMode('comment')
      setOpen(false)
      setReading({ ids: [c.id], at: locatorOf(c), screen: on, state: c.state, scroll: true })
      setWidth(widthOf(c.viewport))
      setFreeze(undefined)
      setHeld(null)
      setReplay(c.frozen ? { ...c.frozen, n: 1 } : null)
      // Done again on a page as it was at the start.
      if (c.frozen) setReload((n) => n + 1)
    },
  }
}
