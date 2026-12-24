import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ActivityCall } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { ActivityChart } from './ActivityChart.tsx'
import { buckets, ranked, type By } from './buckets.ts'
import { RankChart } from './RankChart.tsx'

const LISTED = 10

/** When agents worked on the project, how many tools they called and how many files changed. */
export function StatsPage({ state, act }: PageProps) {
  const { t, i18n } = useTranslation()
  const [calls, setCalls] = useState<ActivityCall[] | null>(null)
  const [by, setBy] = useState<By>('day')
  // Read again with every new call.
  const latest = state.prompts.at(-1)?.calls.at(-1)?.time

  useEffect(() => {
    void act<ActivityCall[]>('get_activity').then((found) => found && setCalls(found))
  }, [act, latest])

  if (!calls) return <main className="stats" />
  if (!calls.length)
    return (
      <main className="stats">
        <p className="muted">{t('live.empty')}</p>
      </main>
    )

  const data = buckets(calls, by)
  const changed = ranked(calls.flatMap((c) => c.files))
  const label = (at: number) =>
    by === 'hour'
      ? `${String(at).padStart(2, '0')}:00`
      : new Date(at).toLocaleDateString(i18n.language, { month: 'numeric', day: 'numeric' })
  const totals = {
    messages: new Set(calls.map((c) => c.message)).size,
    calls: calls.length,
    files: new Set(calls.flatMap((c) => c.files)).size,
  }

  return (
    <main className="stats">
      <dl className="totals">
        {(['messages', 'calls', 'files'] as const).map((name) => (
          <div key={name}>
            <dt>{t(`stats.${name}`)}</dt>
            <dd>{totals[name].toLocaleString(i18n.language)}</dd>
          </div>
        ))}
      </dl>
      <div className="board">
        <RankChart
          title={t('stats.byTool')}
          rows={ranked(calls.map((c) => c.tool))
            .slice(0, LISTED)
            .map(({ name, count }) => ({
              // Beside a file name "read" is enough; in a list of tools it has to say what.
              name: t([`stats.tool.${name}`, `context.tool.${name}`] as unknown as 'context.tool.update_file', name),
              count,
            }))}
        />
        <RankChart title={t('stats.byFile')} rows={changed.slice(0, LISTED)} />
      </div>
      <div className="segmented">
        {(['day', 'hour'] as const).map((key) => (
          <button key={key} aria-pressed={by === key} onClick={() => setBy(key)}>
            {t(`stats.by.${key}`)}
          </button>
        ))}
      </div>
      <div className="board">
        {(['calls', 'files'] as const).map((measure) => (
          <ActivityChart
            key={measure}
            title={t(`stats.${measure}`)}
            data={data.map((b) => ({ label: label(b.at), value: b[measure] }))}
          />
        ))}
      </div>
      <details>
        <summary>{t('stats.table')}</summary>
        <div className="board">
          <table>
            <thead>
              <tr>
                <th>{t(`stats.by.${by}`)}</th>
                <th>{t('stats.calls')}</th>
                <th>{t('stats.files')}</th>
              </tr>
            </thead>
            <tbody>
              {data
                .filter((b) => b.calls)
                .map((b) => (
                  <tr key={b.at}>
                    <td>{label(b.at)}</td>
                    <td>{b.calls}</td>
                    <td>{b.files}</td>
                  </tr>
                ))}
            </tbody>
          </table>
          <table>
            <thead>
              <tr>
                <th>{t('stats.allFiles', { count: changed.length })}</th>
                <th>{t('stats.calls')}</th>
              </tr>
            </thead>
            <tbody>
              {changed.map((file) => (
                <tr key={file.name}>
                  <td>{file.name}</td>
                  <td>{file.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </main>
  )
}
