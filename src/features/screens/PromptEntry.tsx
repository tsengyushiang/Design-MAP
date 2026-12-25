import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useCallText } from './callText.ts'
import type { Interaction, PromptRecord } from '../../../shared/types.ts'

interface Props {
  record: PromptRecord
  /** The steps of the guide, to name the ones calls were about. */
  steps: Interaction[]
  /** Shows the files without being asked. */
  open?: boolean
}

/** One message typed to an agent, and what came of it. */
export function PromptEntry({ record, steps, open }: Props) {
  const { t, i18n } = useTranslation()
  const callText = useCallText(steps)
  const [whole, setWhole] = useState(false)
  // A long message, such as pasted requests, would push everything under it out of sight.
  const long = record.prompt.length > 160 || record.prompt.split('\n').length > 4

  const files = record.files.map((file) => (
    <div key={file} className="file">
      {file}
    </div>
  ))

  return (
    <article className="entry said">
      <p className="muted when">
        {new Date(record.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
      </p>
      {record.replyingTo && <p className="asked">{record.replyingTo}</p>}
      <div className="request">
        <p className={long && !whole ? 'folded' : undefined}>{record.prompt}</p>
        {long && (
          <button className="more" aria-expanded={whole} onClick={() => setWhole(!whole)}>
            {t(whole ? 'live.less' : 'live.more')}
          </button>
        )}
      </div>
      {/* What is being worked on shows its files; the calls, which grow long, stay folded. */}
      {open && files}
      {/* A message none of whose calls succeeded has nothing to unfold. */}
      {record.calls.length > 0 && (
        <details className="muted">
          <summary>
            {record.files.length ? t('live.files', { count: record.files.length }) : t('context.nothing')}
            {' · '}
            {t('context.calls', { count: record.calls.length })}
          </summary>
          {!open && files}
          <hr />
          {record.calls.toReversed().map((call, i) => (
            <div key={i}>{callText(call)}</div>
          ))}
        </details>
      )}
    </article>
  )
}
