import { useTranslation } from 'react-i18next'
import type { PromptRecord, Round } from '../../../shared/types.ts'

interface Props {
  record: PromptRecord
  rounds: Round[]
  /** Shows the files without being asked. */
  open?: boolean
  /** Told when the link to its version is followed. */
  onLeave?: () => void
}

/** One message typed to an agent, and what came of it. */
export function PromptEntry({ record, rounds, open, onLeave }: Props) {
  const { t, i18n } = useTranslation()
  /** The number people see of the version that holds a saved one. */
  const version = rounds.find((r) => record.version && record.version > r.base && record.version <= r.end)?.number

  const files = record.files.map((file) => (
    <div key={file} className="file">
      {file}
    </div>
  ))

  return (
    <article className="entry said">
      <p className="muted when">
        {new Date(record.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
        {version && (
          <>
            {' · '}
            <a href="#history" onClick={onLeave}>
              v{version}
            </a>
          </>
        )}
      </p>
      <p className="request">{record.prompt}</p>
      {/* What is being worked on shows its files; the calls, which grow long, stay folded. */}
      {open && files}
      <details className="muted">
        <summary>
          {record.files.length ? t('live.files', { count: record.files.length }) : t('context.nothing')}
          {' · '}
          {t('context.calls', { count: record.calls.length })}
        </summary>
        {!open && files}
        <hr />
        {record.calls.toReversed().map((call, i) => (
          <div key={i}>
            {t(`context.tool.${call.tool}` as 'context.tool.update_file', call.tool)} {call.target}
          </div>
        ))}
      </details>
    </article>
  )
}
