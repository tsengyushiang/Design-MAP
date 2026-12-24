import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import type { Count } from './buckets.ts'

interface Props {
  title: string
  rows: Count[]
}

const ROW = 24

/** Names with how often each occurs, the most first. The number stands at the end of its bar. */
export function RankChart({ title, rows }: Props) {
  if (!rows.length) return <figure className="chart-card" />
  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      <ResponsiveContainer width="100%" height={rows.length * ROW + 8}>
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 0 }}>
          <XAxis type="number" hide />
          <YAxis
            type="category"
            dataKey="name"
            width={200}
            interval={0}
            tickLine={false}
            axisLine={{ stroke: 'var(--ui-slate-300)' }}
            tick={{ fontSize: 12, fill: 'var(--ui-slate-700)' }}
          />
          <Bar dataKey="count" fill="var(--ui-accent-600)" radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
            <LabelList dataKey="count" position="right" fontSize={12} fill="var(--ui-slate-700)" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  )
}
