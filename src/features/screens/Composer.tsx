import { useEffect, useRef, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { markOfRef, mentioned, remove, tagsIn, type Writing } from './placeholders.ts'
import { Tagged } from './Tagged.tsx'
import type { Selection } from './types.ts'

interface Props {
  writing: Writing
  onWriting: (writing: Writing) => void
  /** What the comment is about, framed in the preview. Without it, the whole screen. */
  selected: Selection | null
  /** The screen the typing started on, when another one is shown and the comment still goes there. */
  from?: { title: string; onClear: () => void }
  /** It is a variant of a component that is shown, not a screen. */
  component?: boolean
  /** There is none to comment on yet: the request is for one to be made. */
  newComponent?: boolean
  /** It is a page of the specification that is shown. */
  page?: boolean
  /** The page shown, and the marks its preview has no element for. */
  place: string
  missing: string[]
  /** The next element clicked goes where the @ just typed is. */
  picking: boolean
  /** Told where an @ was typed, or that something else was done since. */
  onPicking: (at: number | null) => void
  /** Told where the cursor is, where typing goes on after a click in the preview. */
  onCursor: (at: number) => void
  /** Where to continue typing, and what is to be typed there first, in place of what. */
  caret: { at: number; put?: { from: number; to: number; text: string } } | null
  /** The box takes the focus when this changes: another element was chosen. */
  focusOn: string
  onSubmit: () => void
}

/** The one box comments are written in. */
export function Composer(props: Props) {
  const { writing, onWriting, selected, onCursor, caret, onSubmit } = props
  const { t } = useTranslation()
  const box = useRef<HTMLTextAreaElement>(null)

  // Those in sight are framed and taken out there. The others are listed here.
  const unseen = mentioned(writing).filter((r) => r.screen !== props.place || props.missing.includes(markOfRef(r)))

  useEffect(() => {
    box.current?.focus({ preventScroll: true })
  }, [props.focusOn])

  useEffect(() => {
    if (!caret) return
    // After React is done: typed during its own work, the text would be set back and forth, which
    // loses what could be undone.
    const later = setTimeout(() => {
      box.current?.focus()
      const { put } = caret
      if (put) {
        // Once only: the window may be closed and opened again with the same request.
        caret.put = undefined
        box.current?.setSelectionRange(put.from, put.to)
        // Still the way to change a text box and keep its undo.
        document.execCommand('insertText', false, put.text)
      }
      box.current?.setSelectionRange(caret.at, caret.at)
    })
    return () => clearTimeout(later)
  }, [caret])

  // A tag is one thing: the cursor does not stop inside it, and what takes part of it takes it all.
  const tags = () => tagsIn(box.current!.value, writing.refs)
  const whole = (reaching?: 'back' | 'ahead') => {
    let { selectionStart: from, selectionEnd: to } = box.current!
    const caretOnly = from === to
    for (const tag of tags()) {
      const hit = caretOnly
        ? (reaching === 'back' && from > tag.from && from <= tag.to) ||
          (reaching === 'ahead' && from >= tag.from && from < tag.to)
        : from < tag.to && to > tag.from
      if (hit) {
        from = Math.min(from, tag.from)
        to = Math.max(to, tag.to)
      }
    }
    box.current!.setSelectionRange(from, to)
  }
  const onTagKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Backspace') whole('back')
    else if (e.key === 'Delete') whole('ahead')
    else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) whole()
    else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !e.shiftKey) {
      const { selectionStart: at, selectionEnd } = e.currentTarget
      const back = e.key === 'ArrowLeft'
      const tag = tags().find((t) => at === (back ? t.to : t.from))
      if (!tag || at !== selectionEnd) return
      e.preventDefault()
      const next = back ? tag.from : tag.to
      e.currentTarget.setSelectionRange(next, next)
    }
  }

  return (
    <form
      className="selection"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      {props.from && (
        <p className="row">
          <span className="chip">
            {props.from.title}
            <button type="button" className="ghost" aria-label={t('screens.clear')} onClick={props.from.onClear}>
              ✕
            </button>
          </span>
        </p>
      )}
      {/* The text is drawn behind the box, which only shows the cursor: there the places are tags. */}
      <div className="tagged">
        <div aria-hidden="true">
          <Tagged text={writing.text} refs={writing.refs} spaced />
          {'\u200b'}
        </div>
        <textarea
          ref={box}
          rows={3}
          aria-label={t('screens.comment')}
          placeholder={t(
            selected
              ? 'screens.commentHint'
              : props.newComponent
                ? 'components.newHint'
                : props.component
                  ? 'components.wholeHint'
                  : props.page
                    ? 'spec.wholeHint'
                    : 'screens.wholeHint',
          )}
          value={writing.text}
          onChange={(e) => {
            onWriting({ ...writing, text: e.target.value })
            const { data, inputType } = e.nativeEvent as InputEvent
            const asked =
              !selected && !props.newComponent && inputType !== 'insertFromPaste' && /[@＠]$/.test(data ?? '')
            props.onPicking(asked ? e.target.selectionStart - 1 : null)
          }}
          onKeyDown={(e) => {
            onTagKey(e)
            // Escape first stops the picking; the @ stays as written.
            if (e.key !== 'Escape' || !props.picking) return
            e.stopPropagation()
            props.onPicking(null)
          }}
          onCut={() => whole()}
          onPaste={() => whole()}
          onSelect={(e) => {
            const { selectionStart: at, selectionEnd } = e.currentTarget
            // Clicked into a tag, or moved there by a line up or down: to its nearer end.
            const tag = at === selectionEnd && tags().find((t) => at > t.from && at < t.to)
            if (tag) {
              const end = at - tag.from < tag.to - at ? tag.from : tag.to
              e.currentTarget.setSelectionRange(end, end)
            }
            onCursor(e.currentTarget.selectionStart)
          }}
        />
      </div>
      {props.picking && (
        <span className="chip picking" role="status">
          @ {t('screens.picking')}
        </span>
      )}
      {unseen.length > 0 && (
        <div className="refs">
          {unseen.map((ref) => (
            <span key={ref.label} className="chip">
              {ref.label}
              <button
                type="button"
                className="ghost"
                aria-label={t('common.remove')}
                onClick={() => onWriting(remove(writing, ref))}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
      <button className="primary" disabled={!writing.text.trim()}>
        {t('screens.addComment')}
      </button>
    </form>
  )
}
