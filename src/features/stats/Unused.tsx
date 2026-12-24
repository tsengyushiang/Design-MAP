import { useTranslation } from 'react-i18next'
import type { Elsewhere } from './buckets.ts'

interface Props {
  /** Tools no project ever called, by the name agents know them by. */
  never: string[]
  /** Tools not called here that other projects did call. */
  elsewhere: Elsewhere[]
  /** How many tools there are to call. */
  total: number
}

/** The tools not used here: first those nobody uses anywhere, then, faded, those used elsewhere. */
export function Unused({ never, elsewhere, total }: Props) {
  const { t } = useTranslation()
  if (!never.length && !elsewhere.length) return null
  const chip = (name: string, count: number) => (
    <>
      {t([`stats.tool.${name}`, `context.tool.${name}`] as unknown as 'context.tool.update_file', name)}{' '}
      <code>{name}</code> <b>{count}</b>
    </>
  )
  return (
    <figure className="chart-card">
      <figcaption>{t('stats.unused', { count: never.length, total })}</figcaption>
      <ul className="unused">
        {never.map((name) => (
          <li key={name}>{chip(name, 0)}</li>
        ))}
        {elsewhere.map((tool) => (
          <li key={tool.name} className="elsewhere" title={tool.by.map((p) => `${p.project} ${p.count}`).join('\n')}>
            {chip(tool.name, tool.count)}
          </li>
        ))}
      </ul>
    </figure>
  )
}
