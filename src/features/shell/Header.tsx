import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { Menu } from '../../components/Menu.tsx'
import { LANGUAGES } from '../../i18n/index.ts'
import { ProjectForm } from '../start/ProjectForm.tsx'
import { AREA_HOME, type Area } from './pages.ts'
import { ProjectSwitcher } from './ProjectSwitcher.tsx'

interface Props {
  state: State
  act: Act
  area: Area
}

export function Header({ state, act, area }: Props) {
  const { t, i18n } = useTranslation()
  const project = area === 'project' && state.path
  return (
    <header>
      <strong>Design MAP</strong>
      <div className="areas" role="navigation" aria-label={t('areas.label')}>
        {(Object.keys(AREA_HOME) as Area[]).map((name) => (
          <a key={name} href={AREA_HOME[name]} aria-current={name === area ? 'true' : undefined}>
            {t(`areas.${name}`)}
          </a>
        ))}
      </div>
      {project && <ProjectSwitcher state={state} act={act} />}
      {project && (
        <Menu label={`+ ${t('app.newProject')}`}>
          <ProjectForm state={state} act={act} />
        </Menu>
      )}
      <span className="spacer" />
      {project && (
        <a className="button" href="/api/download" download>
          {t('app.download')}
        </a>
      )}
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
