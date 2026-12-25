import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { State } from '../../../shared/types.ts'
import type { Act } from '../../api/types.ts'
import { projectHref } from '../shell/address.ts'
import { AREA_HOME } from '../shell/pages.ts'

/** Creates a project. Without a data folder a project is a path, which can also be opened. */
export function ProjectForm({ state, act }: { state: State; act: Act }) {
  const { t } = useTranslation()
  const id = useId()
  const [path, setPath] = useState('')
  /** Into the project, once there is one. */
  const enter = async (action: 'create_project' | 'open_project') => {
    if ((await act(action, { path })) === undefined) return
    // A project in the data folder has an address of its own.
    location.hash = state.dataDir ? projectHref(path) : AREA_HOME.project
  }
  const label = t(state.dataDir ? 'app.projectName' : 'app.projectPath')

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void enter('create_project')
      }}
    >
      <label htmlFor={id}>{t('app.newProject')}</label>
      <div className="row">
        <input id={id} className="grow" placeholder={label} value={path} onChange={(e) => setPath(e.target.value)} />
        <button className="primary" disabled={!path.trim()}>
          {t('app.create')}
        </button>
        {!state.dataDir && (
          <button type="button" disabled={!path.trim()} onClick={() => void enter('open_project')}>
            {t('app.open')}
          </button>
        )}
      </div>
    </form>
  )
}
