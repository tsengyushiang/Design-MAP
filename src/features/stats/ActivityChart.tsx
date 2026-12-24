import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

interface Props {
  title: string
  data: { key: string; label: string; value: number }[]
  selected?: string
  onSelect: (bar: { key: string; label: string }) => void
}

const tick = { fontSize: 12, fill: 'var(--ui-slate-500)' }

/** One measure as columns from zero. Charts of the page point at the same column together. */
export function ActivityChart({ title, data, selected, onSelect }: Props) {
  const bars = data.map((bar) => ({
    ...bar,
    fill: selected && bar.key !== selected ? 'var(--ui-slate-300)' : 'var(--ui-accent-600)',
  }))
  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      <ResponsiveContainer width="100%" height={180}>
        <BarChart data={bars} syncId="activity" margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
          <CartesianGrid vertical={false} stroke="var(--ui-slate-200)" />
          <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: 'var(--ui-slate-300)' }} />
          <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: 'var(--ui-slate-100)' }} />
          <Bar
            dataKey="value"
            name={title}
            radius={[4, 4, 0, 0]}
            maxBarSize={32}
            cursor="pointer"
            onClick={(_, index) => onSelect(data[index])}
          />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  )
}
