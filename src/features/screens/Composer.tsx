import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import { shorten } from '../../components/text.ts'
import { EMPTY, type Writing } from './placeholders.ts'
import { elementKind, type Selection } from './types.ts'

interface Props {
  writing: Writing
  onWriting: (writing: Writing) => void
  /** What the comment is about. Without it, the whole screen. */
  selected: Selection | null
  onClear: () => void
  annotating: boolean
  /** Lets clicks on the preview fill places. */
  onPoint: () => void
  /** Where to continue typing after a place was filled. */
  caret: { at: number } | null
  onSubmit: () => void
}

/** The one box comments are written in. */
export function Composer({ writing, onWriting, selected, onClear, annotating, onPoint, caret, onSubmit }: Props) {
  const { t } = useTranslation()
  const box = useRef<HTMLTextAreaElement>(null)
  const pending = EMPTY.test(writing.text)

  useEffect(() => {
    if (!caret) return
    box.current?.focus()
    box.current?.setSelectionRange(caret.at, caret.at)
  }, [caret])

  const insert = () => {
    const { selectionStart: from, selectionEnd: to } = box.current!
    const text = `${writing.text.slice(0, from)}<>${writing.text.slice(to)}`
    onWriting({ ...writing, text })
    onPoint()
    box.current!.focus()
  }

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
      ) : (
        <p className="hint">{t(annotating ? 'screens.selectHint' : 'screens.annotateHint')}</p>
      )}
      <textarea
        ref={box}
        rows={4}
        aria-label={t('screens.comment')}
        placeholder={t(selected ? 'screens.commentHint' : 'screens.wholeHint')}
        value={writing.text}
        onChange={(e) => onWriting({ ...writing, text: e.target.value })}
      />
      <button type="button" onClick={insert}>
        &lt;&gt; {t('screens.point')}
      </button>
      {pending && <p className="hint">{t('screens.pointNow')}</p>}
      <button className="primary" disabled={!writing.text.trim() || pending}>
        {t('screens.addComment')}
      </button>
    </form>
  )
}
