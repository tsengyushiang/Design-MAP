import { useEffect, useRef } from 'react'
import type { CommentRef } from '../../../shared/types.ts'
import { useTranslation } from 'react-i18next'
import { shorten } from '../../components/text.ts'
import { mentioned, remove, type Writing } from './placeholders.ts'
import { elementKind, type Selection } from './types.ts'

interface Props {
  writing: Writing
  onWriting: (writing: Writing) => void
  /** What the comment is about. Without it, the whole screen. */
  selected: Selection | null
  /** The screen the typing started on, when another one is shown and the comment still goes there. */
  from?: { title: string; onClear: () => void }
  /** It is a variant of a component that is shown, not a screen. */
  component?: boolean
  /** There is none to comment on yet: the request is for one to be made. */
  newComponent?: boolean
  /** It is a page of the specification that is shown. */
  page?: boolean
  onClear: () => void
  /** Told where the cursor is, which is where a clicked element goes. */
  onCursor: (at: number) => void
  /** A place under the pointer, to be shown on the screen. */
  onHover: (ref: CommentRef | null) => void
  /** Where to continue typing after a place was filled. */
  caret: { at: number } | null
  onSubmit: () => void
}

/** The one box comments are written in. */
export function Composer(props: Props) {
  const { writing, onWriting, selected, onClear, onCursor, onHover, caret, onSubmit } = props
  const { t } = useTranslation()
  const box = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!caret) return
    box.current?.focus()
    box.current?.setSelectionRange(caret.at, caret.at)
  }, [caret])

  return (
    <form
      className="selection"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      {selected ? (
        <p className="row">
          <span>
            {selected.tag && <b>{t(`element.${elementKind(selected.tag)}`)} </b>}
            {selected.text && t('screens.quoted', { text: shorten(selected.text) })}
          </span>
          <button type="button" className="ghost" aria-label={t('screens.clear')} onClick={onClear}>
            ✕
          </button>
        </p>
      ) : props.from ? (
        <p className="row">
          <span className="chip">
            {props.from.title}
            <button type="button" className="ghost" aria-label={t('screens.clear')} onClick={props.from.onClear}>
              ✕
            </button>
          </span>
        </p>
      ) : null}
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
        onChange={(e) => onWriting({ ...writing, text: e.target.value })}
        onSelect={(e) => onCursor(e.currentTarget.selectionStart)}
      />
      {mentioned(writing).length > 0 && (
        <div className="refs">
          {mentioned(writing).map((ref) => (
            <span key={ref.label} className="chip" onMouseEnter={() => onHover(ref)} onMouseLeave={() => onHover(null)}>
              {ref.label}
              <button
                type="button"
                className="ghost"
                aria-label={t('common.remove')}
                onClick={() => {
                  onHover(null)
                  onWriting(remove(writing, ref))
                }}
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
