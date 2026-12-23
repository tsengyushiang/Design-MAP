import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { Menu } from '../../components/Menu.tsx'

export function ProjectSwitcher({ state, act }: { state: State; act: Act }) {
  const { t } = useTranslation()
  return (
    <Menu
      label={
        <>
          {t('app.project')}: <b>{state.name}</b> ▾
        </>
      }
    >
      {state.projects.map((name) => (
        <button
          key={name}
          className="item"
          aria-current={name === state.name ? 'true' : undefined}
          onClick={() => act('open_project', { path: name })}
        >
          {name}
        </button>
      ))}
      {state.dataDir && (
        <button
          className="item danger"
          onClick={() =>
            window.confirm(t('app.confirmDeleteProject', { name: state.name })) &&
            act('delete_project', { path: state.name })
          }
        >
          {t('app.deleteProject', { name: state.name })}
        </button>
      )}
    </Menu>
  )
}
