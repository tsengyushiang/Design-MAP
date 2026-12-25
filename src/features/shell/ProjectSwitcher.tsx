import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import { Menu } from '../../components/Menu.tsx'
import { projectHref } from './address.ts'
import { NEW_PROJECT } from './pages.ts'

export function ProjectSwitcher({ state, creating }: { state: State; creating: boolean }) {
  const { t } = useTranslation()
  const shown = creating ? '' : state.name
  return (
    <Menu
      title={t('app.project')}
      label={
        <>
          <b>{shown || t('app.newProject')}</b> ▾
        </>
      }
    >
      {state.projects.map((name) => (
        <button
          key={name}
          className="item"
          aria-current={name === shown ? 'true' : undefined}
          onClick={() => (location.hash = projectHref(name))}
        >
          {name}
        </button>
      ))}
      <button className="item" onClick={() => (location.hash = NEW_PROJECT)}>
        + {t('app.newProject')}
      </button>
    </Menu>
  )
}
