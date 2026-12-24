import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ActivityCall, ActivityFailure } from '../../../shared/types.ts'
import type { PageProps } from '../../api/types.ts'
import { ActivityChart } from './ActivityChart.tsx'
import { bucketOf, buckets, byMessage, failed, ranked, uncalled, type By } from './buckets.ts'
import { Failures } from './Failures.tsx'
import { Messages } from './Messages.tsx'
import { RankChart } from './RankChart.tsx'
import { Unused } from './Unused.tsx'

const LISTED = 10

/** A bar picked in one of the rankings, or a failure. */
interface Picked {
  kind: 'tool' | 'file' | 'failure'
  key: string
  label: string
}

/** When agents worked on the project, how many tools they called and how many files changed. */
export function StatsPage({ state, act }: PageProps) {
  const { t, i18n } = useTranslation()
  const [calls, setCalls] = useState<ActivityCall[] | null>(null)
  const [failures, setFailures] = useState<ActivityFailure[]>([])
  const [tools, setTools] = useState<string[]>([])
  const [others, setOthers] = useState<Record<string, Record<string, number>>>({})
  // All of the time, or one day or hour of the day. Without a bar chosen, the latest.
  const [by, setBy] = useState<By | 'all'>('all')
  const [chosen, setChosen] = useState<number | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  // Read again with every new call.
  const latest = state.prompts.at(-1)?.calls.at(-1)?.time

  useEffect(() => {
    void act<ActivityCall[]>('get_activity').then((found) => found && setCalls(found))
  }, [act, latest, state.path])

  useEffect(() => {
    void act<string[]>('list_tool_names').then((found) => found && setTools(found))
  }, [act])

  useEffect(() => {
    void act<ActivityFailure[]>('get_failures').then((found) => found && setFailures(found))
  }, [act, state.failedAt, state.path])

  // Another project counts as "elsewhere" once a different one is open.
  useEffect(() => {
    void act<typeof others>('get_other_tool_use').then((found) => found && setOthers(found))
  }, [act, latest, state.path])

  if (!calls) return <main className="stats" />
  if (!calls.length && !failures.length)
    return (
      <main className="stats">
        <p className="muted">{t('live.empty')}</p>
      </main>
    )

  // Picking the same bar again lets it go.
  const pick = (next: Picked) => setPicked(picked?.kind === next.kind && picked.key === next.key ? null : next)
  const keyOf = (kind: Picked['kind']) => (picked?.kind === kind ? picked.key : undefined)
  const label = (at: number) =>
    by === 'hour'
      ? `${String(at).padStart(2, '0')}:00`
      : new Date(at).toLocaleDateString(i18n.language, { month: 'numeric', day: 'numeric' })
  // Everything below the choice of time is about that time only.
  const data = by === 'all' ? [] : buckets(calls, by)
  const at = by === 'all' ? null : (chosen ?? (calls.length ? bucketOf(calls.at(-1)!.time, by) : null))
  const during = (time: string) => by === 'all' || bucketOf(time, by) === at
  const inTime = calls.filter((c) => during(c.time))
  const stuck = failed(failures.filter((f) => during(f.time)))
  const failure = stuck.find((f) => f.key === keyOf('failure'))
  // The calls behind what was picked, or all of the chosen time. All of the time lists nothing
  // until something is picked.
  const listed = picked !== null || at !== null
  const behind =
    picked?.kind === 'tool'
      ? inTime.filter((c) => c.tool === picked.key)
      : picked?.kind === 'file'
        ? inTime.filter((c) => c.files.includes(picked.key))
        : picked?.kind === 'failure'
          ? inTime.filter((c) => c.message === failure?.message)
          : inTime
  const found = byMessage(behind).toSorted((a, b) => b.time.localeCompare(a.time))
  // A message none of whose calls succeeded is known only from its failure.
  const messages = !found.length && failure?.prompt ? [{ ...failure, id: failure.message, calls: 0, files: 0 }] : found
  const totals = {
    messages: new Set(inTime.map((c) => c.message)).size,
    calls: inTime.length,
    files: new Set(inTime.flatMap((c) => c.files)).size,
  }

  return (
    <main className={listed ? 'stats with-messages' : 'stats'}>
      <div className="stats-board">
        <div className="segmented">
          {(['all', 'day', 'hour'] as const).map((key) => (
            <button
              key={key}
              aria-pressed={by === key}
              onClick={() => {
                setBy(key)
                setChosen(null)
                setPicked(null)
              }}
            >
              {t(`stats.by.${key}`)}
            </button>
          ))}
        </div>
        {by !== 'all' && (
          <ActivityChart
            title={t('stats.calls')}
            selected={at === null ? undefined : String(at)}
            onSelect={(bar) => {
              setChosen(Number(bar.key))
              setPicked(null)
            }}
            data={data.map((b) => ({ key: String(b.at), label: label(b.at), value: b.calls }))}
          />
        )}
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
            selected={keyOf('tool')}
            onSelect={(row) => pick({ kind: 'tool', key: row.key, label: row.name })}
            rows={ranked(inTime.map((c) => c.tool)).map(({ name, count }) => ({
              key: name,
              // Beside a file name "read" is enough; in a list of tools it has to say what.
              name: t([`stats.tool.${name}`, `context.tool.${name}`] as unknown as 'context.tool.update_file', name),
              count,
            }))}
          />
          <RankChart
            title={t('stats.byFile')}
            selected={keyOf('file')}
            onSelect={(row) => pick({ kind: 'file', key: row.key, label: row.name })}
            rows={ranked(inTime.flatMap((c) => c.files))
              .slice(0, LISTED)
              .map((file) => ({ key: file.name, ...file }))}
          />
        </div>
        <Failures
          rows={stuck}
          selected={keyOf('failure')}
          onSelect={(row) => pick({ kind: 'failure', key: row.key, label: row.tool })}
        />
        <Unused
          {...uncalled(
            tools,
            calls.map((c) => c.tool),
            others,
          )}
          total={tools.length}
        />
      </div>
      {listed && (
        <Messages
          messages={messages}
          calls={calls}
          steps={state.map.interactions}
          title={picked?.label ?? label(at!)}
          onClear={picked ? () => setPicked(null) : undefined}
        />
      )}
    </main>
  )
}
