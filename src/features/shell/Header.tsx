import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import { LANGUAGES } from '../../i18n/index.ts'
import { Logo } from './Logo.tsx'
import { AREA_HOME, type Area } from './pages.ts'
import { ProjectSwitcher } from './ProjectSwitcher.tsx'

interface Props {
  state: State
  area: Area
  /** A new project is being made: none is in view. */
  creating: boolean
}

export function Header({ state, area, creating }: Props) {
  const { t, i18n } = useTranslation()
  const project = area === 'project' && state.path
  return (
    <header>
      <Logo />
      <div className="areas" role="navigation" aria-label={t('areas.label')}>
        {(Object.keys(AREA_HOME) as Area[]).map((name) => (
          <a key={name} href={AREA_HOME[name]} aria-current={name === area ? 'true' : undefined}>
            {t(`areas.${name}`)}
          </a>
        ))}
      </div>
      {project && <ProjectSwitcher state={state} creating={creating} />}
      <span className="spacer" />
      <select
        aria-label={t('app.language')}
        value={i18n.language}
        onChange={(e) => void i18n.changeLanguage(e.target.value)}
      >
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </select>
    </header>
  )
}
