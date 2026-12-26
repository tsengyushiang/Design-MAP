import { useTranslation } from 'react-i18next'
import type { ActivityCall } from '../../../shared/types.ts'

interface Props {
  calls: ActivityCall[]
  toolName: (tool: string) => string
  /** What they are ranked by: the characters returned, or the time taken. */
  by: 'size' | 'ms'
}

/** The calls that returned the most, or took the longest, so that what to ask less of is seen. */
export function Largest({ calls, toolName, by }: Props) {
  const { t, i18n } = useTranslation()
  const measured = calls.filter((c) => c[by] !== undefined)
  if (!measured.length) return null
  const top = measured.toSorted((a, b) => b[by]! - a[by]!).slice(0, 10)
  const shown = (value: number) =>
    by === 'size'
      ? value.toLocaleString(i18n.language)
      : t('stats.seconds', { value: (value / 1000).toLocaleString(i18n.language, { maximumFractionDigits: 2 }) })
  return (
    <figure className="chart-card">
      <figcaption>{t(by === 'size' ? 'stats.largest' : 'stats.slowest')}</figcaption>
      <table className="largest">
        <tbody>
          {top.map((c, i) => (
            <tr key={i}>
              <td>{toolName(c.tool)}</td>
              <td>
                {c.target} {c.layout && <span className="chip">{t('stats.layout')}</span>}{' '}
                {c.narrowed && <span className="chip">{t('stats.narrowed')}</span>}
              </td>
              <td>{shown(c[by]!)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
