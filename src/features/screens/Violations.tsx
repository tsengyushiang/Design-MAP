import { useTranslation } from 'react-i18next'
import type { Problem } from '../../../shared/types.ts'

/** Why this screen does not follow the design system. */
export function Violations({ problems }: { problems: Problem[] }) {
  const { t } = useTranslation()
  if (!problems.length) return null
  return (
    <details className="violations">
      <summary>⚠ {t('system.violations', { count: problems.length })}</summary>
      <ul>
        {problems.map((p, i) => (
          <li key={i}>{t(`errors.${p.code}` as 'errors.internal', p.params)}</li>
        ))}
      </ul>
      <p className="muted">{t('system.violationsHint')}</p>
    </details>
  )
}
