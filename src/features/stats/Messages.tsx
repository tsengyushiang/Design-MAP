import { useTranslation } from 'react-i18next'
import type { Message } from './buckets.ts'

interface Props {
  messages: Message[]
  /** What they are listed for: a bar picked in a chart, or the chosen time. */
  title: string
  /** Lets a picked bar go. */
  onClear?: () => void
}

/** Which messages led to what a chart shows, the newest first. */
export function Messages({ messages, title, onClear }: Props) {
  const { t, i18n } = useTranslation()
  return (
    <aside className="stats-messages chart-card" aria-live="polite">
      <div className="row">
        <b>{title}</b>
        {onClear && (
          <button className="ghost" aria-label={t('screens.clear')} onClick={onClear}>
            ✕
          </button>
        )}
      </div>
      {messages.map((m) => (
        <article key={m.id} className="entry said">
          <p className="muted">
            {new Date(m.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
            {m.calls > 0 && ` · ${t('context.calls', { count: m.calls })}`}
          </p>
          {m.replyingTo && <p className="asked">{m.replyingTo}</p>}
          <p className="request">{m.prompt}</p>
        </article>
      ))}
    </aside>
  )
}
