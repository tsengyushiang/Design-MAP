import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts'

export interface Row {
  key: string
  name: string
  count: number
}

interface Props {
  title: string
  rows: Row[]
  /** The row picked, which the others fade behind. */
  selected?: string
  onSelect: (row: Row) => void
}

const ROW = 24

/** Names with how often each occurs, the most first. The number stands at the end of its bar. */
export function RankChart({ title, rows, selected, onSelect }: Props) {
  if (!rows.length)
    return (
      <figure className="chart-card">
        <figcaption>{title}</figcaption>
      </figure>
    )
  const data = rows.map((row) => ({
    ...row,
    fill: selected && row.key !== selected ? 'var(--ui-slate-300)' : 'var(--ui-accent-600)',
  }))
  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      <ResponsiveContainer width="100%" height={rows.length * ROW + 8}>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 40, bottom: 4, left: 0 }}>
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
          <Bar
            dataKey="count"
            radius={[0, 4, 4, 0]}
            barSize={14}
            isAnimationActive={false}
            cursor="pointer"
            onClick={(_, index) => onSelect(rows[index])}
          >
            <LabelList dataKey="count" position="right" fontSize={12} fill="var(--ui-slate-700)" />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </figure>
  )
}
