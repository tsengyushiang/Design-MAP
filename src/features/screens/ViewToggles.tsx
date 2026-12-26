import { useTranslation } from 'react-i18next'
import type { ScreenState } from '../../../shared/types.ts'
import { Icon } from '../../components/Icon.tsx'
import type { ICONS } from '../../components/icons.ts'
import { Menu } from '../../components/Menu.tsx'

interface Toggle {
  /** How many there are to show. Without any, there is no switch. */
  count: number
  on: boolean
  onChange: (on: boolean) => void
}

/** Which declared state of the screen shows, or all of them side by side. */
export interface States {
  states: ScreenState[]
  shown: string
  onShow: (shown: string) => void
}

export const BOARD = 'board'
export const stateChoice = (name: string) => `state:${name}`

interface Props {
  steps?: Toggle
  components?: Toggle
  states?: States
}

/**
 * What the preview shows on top of the page, switched at its top right. What is done with the page is
 * in the toolbar below it.
 */
export function ViewToggles({ steps, components, states: view }: Props) {
  const { t } = useTranslation()
  const shown = (
    [
      ['target', 'screens.markSteps', steps],
      ['blocks', 'screens.markComponents', components],
    ] as const
  ).filter(([, , toggle]) => !!toggle?.count)
  const states = view?.states ?? []
  if (!shown.length && !states.length) return null
  const choices = states.length
    ? [
        { value: BOARD, label: t('screens.allStates') },
        ...states.map((s) => ({ value: stateChoice(s.name), label: s.name })),
      ]
    : []
  const current = choices.find((c) => c.value === view?.shown)
  // Chosen again, it goes away.
  const choice = (value: string, label: string) => (
    <button
      key={value}
      className={view!.shown === value ? 'primary' : 'ghost'}
      aria-pressed={view!.shown === value}
      onClick={() => view!.onShow(view!.shown === value ? '' : value)}
    >
      {label}
    </button>
  )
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
      {choices.length > 0 && (
        <span className={current ? 'blocks on' : 'blocks'}>
          <Menu
            label={
              <>
                <Icon name="show" /> {current?.label ?? t('screens.states', { count: states.length })}
              </>
            }
          >
            {choices.map((c) => choice(c.value, c.label))}
          </Menu>
        </span>
      )}
    </div>
  )
}
