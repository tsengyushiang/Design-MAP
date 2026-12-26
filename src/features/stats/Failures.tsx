import { useTranslation } from 'react-i18next'
import type { Failed } from './buckets.ts'

interface Props {
  rows: Failed[]
  /** The row picked. */
  selected?: string
  onSelect: (row: Failed) => void
}

/** Where agents got stuck. */
export function Failures({ rows, selected, onSelect }: Props) {
  const { t, i18n } = useTranslation()
  if (!rows.length) return null
  return (
    <figure className="chart-card">
      <figcaption>{t('stats.failed')}</figcaption>
      <ol className="failures">
        {rows.map((r) => (
          <li key={r.key}>
            <button
              className="ghost"
              aria-pressed={r.key === selected}
              title={[r.replyingTo, r.prompt, r.error].filter(Boolean).join('\n\n')}
              onClick={() => onSelect(r)}
            >
              <span>
                {t([`stats.tool.${r.tool}`, `context.tool.${r.tool}`] as unknown as 'context.tool.update_file', r.tool)}
                {r.target && `・${r.target.split('/').at(-1)}`} <b>×{r.count}</b>
              </span>
              <span className="error">{r.error}</span>
              <span className="from">{r.prompt}</span>
              <time dateTime={r.time}>
                {new Date(r.time).toLocaleString(i18n.language, { dateStyle: 'short', timeStyle: 'short' })}
              </time>
            </button>
          </li>
        ))}
      </ol>
    </figure>
  )
}
