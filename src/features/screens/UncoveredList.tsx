import { useTranslation } from 'react-i18next'
import type { Uncovered } from '../../../shared/types.ts'

/** What of this screen none of its states shows. */
export function UncoveredList({ items }: { items: Uncovered[] }) {
  const { t } = useTranslation()
  if (!items.length) return null
  return (
    <details className="uncovered">
      <summary>{t('screens.uncovered', { count: items.length })}</summary>
      <ul>
        {items.map(({ kind, name }, i) => (
          <li key={i}>{kind === 'text' ? `「${name}」` : name}</li>
        ))}
      </ul>
    </details>
  )
}
