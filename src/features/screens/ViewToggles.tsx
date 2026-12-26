import { useTranslation } from 'react-i18next'
import { Icon } from '../../components/Icon.tsx'
import type { ICONS } from '../../components/icons.ts'

interface Toggle {
  /** How many there are to show. Without any, there is no switch. */
  count: number
  on: boolean
  onChange: (on: boolean) => void
}

interface Props {
  steps?: Toggle
  components?: Toggle
  hidden?: Toggle
}

/**
 * What the preview shows on top of the page, switched at its top right. What is done with the page is
 * in the toolbar below it.
 */
export function ViewToggles({ steps, components, hidden }: Props) {
  const { t } = useTranslation()
  const shown = (
    [
      ['target', 'screens.markSteps', steps],
      ['blocks', 'screens.markComponents', components],
      ['show', 'screens.revealHidden', hidden],
    ] as const
  ).filter(([, , toggle]) => !!toggle?.count)
  if (!shown.length) return null
  return (
    <div className="view-toggles" role="group" aria-label={t('screens.display')}>
      {shown.map(([icon, label, toggle]) => (
        <button
          key={icon}
          className={toggle!.on ? 'primary' : 'ghost'}
          aria-pressed={toggle!.on}
          onClick={() => toggle!.onChange(!toggle!.on)}
        >
          <Icon name={icon satisfies keyof typeof ICONS} /> {t(label, { count: toggle!.count })}
        </button>
      ))}
    </div>
  )
}
